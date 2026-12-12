import { downloadXlsxWorkbook, type XlsxCell, type XlsxSheet, type XlsxStyle } from '@/lib/export/xlsx'
import { formatDate, formatMonthOnly, formatRtpMonths, today } from '@/lib/format'
import { IMPACT_LABELS, LEVEL_ORDER, LIKELIHOOD_SCALE, RISK_MATRIX, classifyScore } from '@/lib/risk-engine'
import type { Assessment, ReportStatus, RiskLevel } from '@/lib/types'
import {
  REPORT_MAP_STAGES,
  TRIWULAN_LABELS,
  buildDivisionReport,
  formatEffectiveness,
  isDraftReport,
  risksInCell,
  type DivisionReportInput,
} from './division-report-data'

const STYLE = { text: 0, cell: 4, label: 5, center: 11, banner: 12, header: 13, section: 14, plainCenter: 15 } as const

const levelStyleId = (level: RiskLevel) => (6 + LEVEL_ORDER.indexOf(level)) as XlsxStyle

const filled = (value?: string | null) => (value && value.trim() && value.trim() !== '-' ? value.trim() : '-')
const text = (value?: string | null): XlsxCell => ({ value: filled(value), style: STYLE.cell })
const center = (value: string | number): XlsxCell => ({ value, style: STYLE.center })

/** Empat kolom penilaian: Probabilitas, Dampak, Nilai, Level. */
function assessmentCells(a: Assessment | null): XlsxCell[] {
  if (!a) return [center('-'), center('-'), center('-'), center('-')]
  return [center(a.likelihood), center(a.impact), center(a.score), { value: a.level, style: levelStyleId(a.level) }]
}

const colName = (index: number) => String.fromCharCode(65 + index)

/** Penyusun satu sheet: kop, tabel dengan header gabungan, dan baris risiko yang punya beberapa RTP. */
class ReportSheet {
  private rows: XlsxCell[][] = []
  private heights: (number | undefined)[] = []
  private merges: string[] = []
  private repeat?: [number, number]

  constructor(
    private name: string,
    private widths: number[],
    private footer: string,
  ) {}

  private merge(row1: number, col1: number, row2: number, col2: number) {
    if (row1 === row2 && col1 === col2) return
    this.merges.push(`${colName(col1)}${row1 + 1}:${colName(col2)}${row2 + 1}`)
  }

  private fullRow(value: string, style: XlsxStyle, height?: number) {
    const row = this.rows.length
    this.rows.push(this.widths.map((_, i) => ({ value: i === 0 ? value : '', style })))
    this.heights.push(height)
    this.merge(row, 0, row, this.widths.length - 1)
  }

  blank() {
    this.rows.push([])
    this.heights.push(undefined)
  }

  banner(title: string, subtitle: string) {
    this.fullRow(title, STYLE.banner, 28)
    this.fullRow(subtitle, STYLE.section, 18)
    this.blank()
  }

  section(title: string) {
    this.fullRow(title, STYLE.section, 18)
  }

  /** "<" digabung ke kiri, "^" digabung ke atas. */
  header(grid: string[][], repeat = false) {
    const top = this.rows.length
    grid.forEach((line) => {
      this.rows.push(line.map((v) => ({ value: v === '<' || v === '^' ? '' : v, style: STYLE.header })))
      this.heights.push(grid.length > 1 ? 20 : 30)
    })
    grid.forEach((line, r) =>
      line.forEach((v, c) => {
        if (v === '<' || v === '^') return
        let c2 = c
        while (line[c2 + 1] === '<') c2++
        let r2 = r
        while (grid[r2 + 1]?.[c] === '^') r2++
        this.merge(top + r, c, top + r2, c2)
      }),
    )
    if (repeat) this.repeat = [top + 1, top + grid.length]
  }

  private linesNeeded(value: string | number, width: number) {
    return String(value)
      .split('\n')
      .reduce((sum, line) => sum + Math.max(1, Math.ceil((line.length * 1.15) / width)), 0)
  }

  /** Nilai tunggal digabung tegak ke seluruh baris grup; array mengisi tiap baris. */
  group(columns: (XlsxCell | XlsxCell[])[]) {
    const size = Math.max(1, ...columns.map((c) => (Array.isArray(c) ? c.length : 1)))
    const top = this.rows.length
    const lines = new Array<number>(size).fill(1)
    let mergedLines = 1
    for (let i = 0; i < size; i++) {
      this.rows.push(
        columns.map((c, ci) => {
          if (Array.isArray(c)) {
            const cell = c[i] ?? text('-')
            lines[i] = Math.max(lines[i], this.linesNeeded(cell.value, this.widths[ci]))
            return cell
          }
          if (i === 0) mergedLines = Math.max(mergedLines, this.linesNeeded(c.value, this.widths[ci]))
          return i === 0 ? c : { value: '', style: c.style }
        }),
      )
    }
    // Excel tidak menyesuaikan tinggi sel gabungan, jadi kekurangannya dibagi rata ke baris grup.
    const missing = Math.max(0, mergedLines - lines.reduce((a, b) => a + b, 0))
    lines.forEach((n) => this.heights.push(Math.min(400, Math.ceil((n + missing / size) * 13.5 + 5))))
    if (size > 1) columns.forEach((c, ci) => !Array.isArray(c) && this.merge(top, ci, top + size - 1, ci))
  }

  empty(message: string) {
    const row = this.rows.length
    this.rows.push(this.widths.map((_, i) => ({ value: i === 0 ? message : '', style: STYLE.center })))
    this.heights.push(22)
    this.merge(row, 0, row, this.widths.length - 1)
  }

  /** Baris bebas dengan penggabungan mendatar [kolom awal, kolom akhir]. */
  free(cells: XlsxCell[], merges: [number, number][] = [], height?: number) {
    const row = this.rows.length
    this.rows.push(cells)
    this.heights.push(height)
    merges.forEach(([a, b]) => this.merge(row, a, row, b))
  }

  build(): XlsxSheet {
    return {
      name: this.name,
      rows: this.rows,
      rowHeights: this.heights,
      merges: this.merges,
      colWidths: this.widths,
      repeatRows: this.repeat,
      printFooter: this.footer,
    }
  }
}

export function exportDivisionReportExcel({
  year,
  status,
  fallbackSignerName,
  fallbackSignerPosition,
  ...input
}: DivisionReportInput & {
  year: number
  status: ReportStatus
  fallbackSignerName: string
  fallbackSignerPosition: string
}) {
  const { divisionName, context } = input
  const report = buildDivisionReport(input)
  const draft = isDraftReport(status)
  const subtitle = `${divisionName} · Periode Penerapan ${year} · Status: ${status}${draft ? ' (DRAF – BELUM DISETUJUI)' : ''}`
  const footer = `${divisionName} - Periode ${year}${draft ? ' - DRAF' : ''}`
  const process = (r: { businessProcess: string; objective: string }) => text(r.businessProcess || r.objective)

  // 1. Penetapan Konteks
  const konteks = new ReportSheet('1. Penetapan Konteks', [6, 34, 60, 44], footer)
  konteks.banner('PENETAPAN KONTEKS MANAJEMEN RISIKO', subtitle)
  const identity: [string, string][] = [
    ['Nama Pemilik Risiko', filled(context?.owner)],
    ['Jabatan Pemilik Risiko', filled(context?.ownerPosition)],
    ['Nama Koordinator Pengelola Risiko', filled(context?.coordinator)],
    ['Jabatan Koordinator Pengelola Risiko', filled(context?.coordinatorPosition)],
    ['Periode Penerapan', String(year)],
    ['Selera Risiko', context?.riskAppetite || '10'],
    ['Total Risiko', String(report.rows.length)],
    ['Total RTP', String(report.rtpCount)],
    ['Efektivitas Penanganan Risiko', formatEffectiveness(report.effectiveness)],
    ['Total Kejadian Risiko', String(report.totalOccurrences)],
  ]
  identity.forEach(([label, value]) =>
    konteks.free(
      [
        { value: label, style: STYLE.label },
        { value: '', style: STYLE.label },
        { value, style: STYLE.cell },
        { value: '', style: STYLE.cell },
      ],
      [
        [0, 1],
        [2, 3],
      ],
      value.length > 100 ? 32 : 18,
    ),
  )
  const contextTable = (title: string, nameHeader: string, lastHeader: string, items: { name: string; last?: string }[]) => {
    konteks.blank()
    konteks.section(title)
    konteks.header([['No.', nameHeader, '<', lastHeader]])
    if (items.length === 0) konteks.empty('-')
    items.forEach((item, idx) =>
      konteks.free(
        [center(idx + 1), text(item.name), { value: '', style: STYLE.cell }, text(item.last)],
        [[1, 2]],
        Math.max(1, Math.ceil(item.name.length / 80), Math.ceil((item.last ?? '').length / 38), (item.last ?? '').split('\n').length) * 13.5 + 5,
      ),
    )
  }
  contextTable(
    '1. Sasaran Strategis / Program Pemilik Risiko / Unit',
    'Nama Konteks (Sasaran / Program)',
    'Unit / Bagian',
    report.strategicRows.map((i) => ({ name: i.name, last: i.unit })),
  )
  contextTable(
    '2. Proses Bisnis Pemilik Risiko / Unit',
    'Nama Konteks (Proses Bisnis)',
    'Unit / Bagian',
    report.businessRows.map((i) => ({ name: i.name, last: i.unit })),
  )
  contextTable(
    '3. Daftar Pemangku Kepentingan',
    'Daftar Pemangku Kepentingan (Internal & Eksternal)',
    'Keterangan',
    report.stakeholderRows.map((i) => ({ name: i.name, last: i.category })),
  )
  const sign = (left: string, right: string, height?: number) =>
    konteks.free(
      [
        { value: left, style: STYLE.plainCenter },
        { value: '', style: STYLE.plainCenter },
        { value: right, style: STYLE.plainCenter },
        { value: '', style: STYLE.plainCenter },
      ],
      [
        [0, 1],
        [2, 3],
      ],
      height,
    )
  konteks.blank()
  sign('Disusun oleh,', `Buleleng, ${formatDate(today())}`)
  sign('Koordinator Pengelola Risiko', 'Mengetahui, Pemilik Risiko')
  sign('', '', 54)
  sign(context?.coordinator || fallbackSignerName, context?.owner || fallbackSignerName, 30)
  sign(context?.coordinatorPosition || fallbackSignerPosition, context?.ownerPosition || divisionName, 44)

  // 2. Identifikasi Risiko
  const identifikasi = new ReportSheet('2. Identifikasi Risiko', [6, 16, 34, 26, 20, 38, 34, 8, 34, 24, 34], footer)
  identifikasi.banner('IDENTIFIKASI RISIKO', subtitle)
  identifikasi.header(
    [['No', 'No. Risiko', 'Sasaran / Proses Bisnis', 'Unit / Bagian', 'Kategori Risiko', 'Pernyataan Risiko', 'Sebab', 'UC/C', 'Dampak', 'Pihak yang Terkena', 'Skenario Fraud']],
    true,
  )
  if (report.rows.length === 0) identifikasi.empty('Belum ada risiko tercatat.')
  report.rows.forEach(({ no, risk: r }) =>
    identifikasi.group([
      center(no),
      text(r.number),
      process(r),
      text(r.owner || divisionName),
      text(r.category),
      text(r.event),
      text(r.cause),
      center(r.causeType),
      text(r.impactDesc),
      text(r.stakeholders),
      text(r.fraudScenario),
    ]),
  )

  // 2a. RCA
  const rca = new ReportSheet('2a. RCA', [6, 16, 40, 26, 26, 26, 26, 26, 36], footer)
  rca.banner('ANALISIS AKAR MASALAH (5 WHY)', subtitle)
  rca.header([['No', 'No. Risiko', 'Pernyataan Risiko', 'Why 1', 'Why 2', 'Why 3', 'Why 4', 'Why 5', 'Akar Penyebab']], true)
  if (report.rows.length === 0) rca.empty('Belum ada analisis akar masalah.')
  report.rows.forEach(({ no, risk: r }) =>
    rca.group([center(no), text(r.number), text(r.event), ...[0, 1, 2, 3, 4].map((w) => text(r.rca?.whys?.[w])), text(r.rca?.rootCause)]),
  )

  // 3. Analisis Risiko
  const analisis = new ReportSheet('3. Analisis Risiko', [6, 16, 30, 24, 18, 34, 30, 8, 30, 8, 8, 8, 14, 40, 14, 8, 8, 8, 14], footer)
  analisis.banner('ANALISIS RISIKO', subtitle)
  analisis.header(
    [
      ['No', 'No. Risiko', 'Sasaran / Proses Bisnis', 'Unit / Bagian', 'Kategori Risiko', 'Pernyataan Risiko', 'Sebab', 'UC/C', 'Dampak', 'Skor Inherent Risk', '<', '<', '<', 'Pengendalian yang Ada', '<', 'Skor Residual Risk', '<', '<', '<'],
      ['^', '^', '^', '^', '^', '^', '^', '^', '^', 'Prob.', 'Dampak', 'Nilai', 'Level', 'Uraian', 'Efektivitas', 'Prob.', 'Dampak', 'Nilai', 'Level'],
    ],
    true,
  )
  if (report.rows.length === 0) analisis.empty('Belum ada data analisis.')
  report.rows.forEach(({ no, risk: r }) =>
    analisis.group([
      center(no),
      text(r.number),
      process(r),
      text(r.owner || divisionName),
      text(r.category),
      text(r.event),
      text(r.cause),
      center(r.causeType),
      text(r.impactDesc),
      ...assessmentCells(r.inherent),
      r.controls.length > 0 ? r.controls.map((c) => text(c.description)) : [text('-')],
      r.controls.length > 0 ? r.controls.map((c) => center(c.effectiveness)) : [center('-')],
      ...assessmentCells(r.residual),
    ]),
  )

  // 4. Evaluasi Risiko
  const evaluasi = new ReportSheet('4. Evaluasi Risiko', [6, 16, 30, 24, 18, 34, 30, 8, 8, 8, 8, 14, 20, 40, 18, 16, 24, 8, 8, 8, 14], footer)
  evaluasi.banner('EVALUASI RISIKO DAN RENCANA TINDAK PENGENDALIAN', subtitle)
  evaluasi.header(
    [
      ['No', 'No. Risiko', 'Sasaran / Proses Bisnis', 'Unit / Bagian', 'Kategori Risiko', 'Pernyataan Risiko', 'Penyebab', 'UC/C', 'Residual Risk', '<', '<', '<', 'Rencana Tindak Pengendalian', '<', '<', '<', '<', 'Treated Risk', '<', '<', '<'],
      ['^', '^', '^', '^', '^', '^', '^', '^', 'Prob.', 'Dampak', 'Nilai', 'Level', 'Perlakuan', 'Uraian', 'Indikator Keluaran', 'Jadwal', 'Penanggung Jawab', 'Prob.', 'Dampak', 'Nilai', 'Level'],
    ],
    true,
  )
  if (report.rows.length === 0) evaluasi.empty('Belum ada data evaluasi.')
  report.rows.forEach(({ no, risk: r, rtps }) => {
    const perRtp = (pick: (item: (typeof rtps)[number]) => string) => (rtps.length > 0 ? rtps.map((t) => text(pick(t))) : [text('-')])
    evaluasi.group([
      center(no),
      text(r.number),
      process(r),
      text(r.owner || divisionName),
      text(r.category),
      text(r.event),
      text(r.cause),
      center(r.causeType),
      ...assessmentCells(r.residual),
      perRtp((t) => t.rtp.strategy),
      perRtp((t) => t.rtp.description),
      perRtp((t) => t.rtp.outputIndicator),
      perRtp((t) => formatRtpMonths(t.rtp.target, t.rtp.startDate, t.rtp.endDate)),
      perRtp((t) => t.rtp.pic),
      ...assessmentCells(r.treated),
    ])
  })

  // 5. Pemantauan Pengendalian Risiko
  const pemantauan = new ReportSheet('5. Pemantauan Pengendalian', [6, 16, 38, 40, 40, 16, 16, 24, 30, 30, 14, 9, 9, 9, 9, 9], footer)
  pemantauan.banner('PEMANTAUAN PENGENDALIAN RISIKO', `${subtitle} · Efektivitas Penanganan: ${formatEffectiveness(report.effectiveness)}`)
  pemantauan.header(
    [
      ['No', 'No. Risiko', 'Risiko Prioritas', 'Pemantauan RTP', '<', '<', '<', '<', '<', '<', '<', 'Pemantauan Keterjadian Risiko', '<', '<', '<', '<'],
      ['^', '^', '^', 'Uraian Tindak Pengendalian', '<', 'Waktu Tindak Pengendalian', '<', 'Penanggung Jawab', 'Dokumen Pendukung', 'Kendala', 'Status RTP', 'Risiko yang Terjadi', '<', '<', '<', '<'],
      ['^', '^', '^', 'Rencana', 'Realisasi', 'Rencana', 'Realisasi', '^', '^', '^', '^', ...TRIWULAN_LABELS, 'Total'],
    ],
    true,
  )
  if (report.monitoredRows.length === 0) pemantauan.empty('Belum ada RTP dalam pemantauan.')
  report.monitoredRows.forEach(({ no, risk: r, rtps, quarters, occurrenceTotal }) => {
    const perRtp = (pick: (item: (typeof rtps)[number]) => string, none = '-') => (rtps.length > 0 ? rtps.map((t) => text(pick(t))) : [text(none)])
    pemantauan.group([
      center(no),
      text(r.number),
      text(r.event),
      perRtp((t) => t.rtp.description, 'Belum ada RTP'),
      perRtp((t) => t.latest?.actualResult || 'Belum ada realisasi'),
      perRtp((t) => formatRtpMonths(t.rtp.target, t.rtp.startDate, t.rtp.endDate)),
      perRtp((t) => formatMonthOnly(t.latest?.actualDate)),
      perRtp((t) => t.rtp.pic),
      perRtp((t) => (t.documents.length > 0 ? t.documents.join('\n') : 'Belum ada bukti')),
      perRtp((t) => t.latest?.obstacles ?? '-'),
      perRtp((t) => t.status),
      ...quarters.map((count) => center(count)),
      center(occurrenceTotal),
    ])
  })

  // 6. Peta Risiko
  const peta = new ReportSheet('6. Peta Risiko', [14, 22, 20, 20, 20, 20, 20], footer)
  peta.banner('PETA RISIKO', subtitle)
  REPORT_MAP_STAGES.forEach(({ key, label }) => {
    peta.section(`${label} (${report.rows.filter((r) => r.risk[key]).length} dari ${report.rows.length} risiko dinilai)`)
    peta.header([
      ['Kemungkinan', '<', 'Dampak', '<', '<', '<', '<'],
      ['^', '<', ...IMPACT_LABELS.map((name, i) => `${i + 1} - ${name}`)],
    ])
    ;[5, 4, 3, 2, 1].forEach((l) =>
      peta.free(
        [
          { value: l, style: STYLE.header },
          { value: LIKELIHOOD_SCALE[l - 1].label, style: STYLE.header },
          ...[1, 2, 3, 4, 5].map((i): XlsxCell => {
            const score = RISK_MATRIX[l][i]
            const numbers = risksInCell(report.rows, key, l, i)
            return {
              value: numbers.length > 0 ? `Skor ${score}\nRisiko No. ${numbers.join(', ')}` : `Skor ${score}`,
              style: levelStyleId(classifyScore(score)),
            }
          }),
        ],
        [],
        42,
      ),
    )
    peta.blank()
  })
  peta.section('Nomor risiko mengikuti kolom "No" pada sheet Identifikasi Risiko.')

  downloadXlsxWorkbook(
    `laporan-divisi-${divisionName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${year}.xlsx`,
    [konteks, identifikasi, rca, analisis, evaluasi, pemantauan, peta].map((s) => s.build()),
  )
}
