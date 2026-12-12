import { escapeHtml } from '@/lib/export/word'
import { isPhoto } from '@/lib/export/doc-photo'
import { formatMonthOnly, formatRtpMonths } from '@/lib/format'
import { descendantIds } from '@/lib/store'
import type { Attachment, MonitoringEntry, Risk, Rtp } from '@/lib/types'

export interface ConsolidationDoc {
  /** "1.2" = kegiatan nomor 1 pada tabel, dokumentasi ke-2. */
  number: string
  caption: string
  attachment: Attachment
}

export interface ConsolidationGroup {
  orgId: string
  orgName: string
  rows: {
    no: number
    risk: Risk
    rtp?: Rtp
    latestMon?: MonitoringEntry
  }[]
  docs: ConsolidationDoc[]
}

// Keterangan bawaan sistem; kurang informatif, jadi diganti uraian kegiatan pengendaliannya.
const GENERIC_CAPTIONS = ['Bukti pendukung', 'Bukti monitoring pengendalian', 'Bukti pelaksanaan kegiatan pengendalian']

function buildDocs(rows: ConsolidationGroup['rows'], attachments: Attachment[], monitoring: MonitoringEntry[]): ConsolidationDoc[] {
  const rowOf = (a: Attachment) => {
    const linked = monitoring.filter((m) => m.attachmentIds.includes(a.id)).map((m) => m.rtpId)
    return rows.find((r) => r.rtp && (r.rtp.id === a.rtpId || linked.includes(r.rtp.id))) ?? rows.find((r) => r.risk.id === a.riskId)
  }
  // Dokumentasi hanya berupa foto, urut waktu unggah.
  const sorted = attachments.filter(isPhoto).sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt))
  return rows.flatMap((row) =>
    sorted
      .filter((a) => rowOf(a) === row)
      .map((attachment, idx) => {
        const description = attachment.description.trim()
        return {
          number: `${row.no}.${idx + 1}`,
          caption: !description || GENERIC_CAPTIONS.includes(description) ? row.rtp?.description || row.risk.event : description,
          attachment,
        }
      }),
  )
}

export function buildConsolidationGroups({
  orgIds,
  batchYear,
  orgs,
  orgName,
  risks,
  rtps,
  monitoring,
  attachments,
}: {
  orgIds: string[]
  batchYear: number
  orgs: { id: string }[]
  orgName: (id: string) => string
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  attachments: Attachment[]
}): ConsolidationGroup[] {
  return orgIds.map((unitId) => {
    const scope = new Set(descendantIds(orgs as Parameters<typeof descendantIds>[0], unitId))
    const unitRisks = risks.filter((r) => scope.has(r.orgId) && r.year === batchYear && r.status !== 'arsip')
    const rows: ConsolidationGroup['rows'] = []
    let counter = 1

    unitRisks.forEach((risk) => {
      const unitRtps = rtps.filter((t) => t.riskId === risk.id && t.status !== 'Dibatalkan')
      if (unitRtps.length === 0) {
        rows.push({ no: counter++, risk })
      } else {
        unitRtps.forEach((rtp) => {
          const latestMon = monitoring.find((m) => m.rtpId === rtp.id)
          rows.push({ no: counter++, risk, rtp, latestMon })
        })
      }
    })

    const unitRiskIds = new Set(unitRisks.map((r) => r.id))
    const unitAttachments = attachments.filter((a) => unitRiskIds.has(a.riskId))

    return {
      orgId: unitId,
      orgName: orgName(unitId),
      rows,
      docs: buildDocs(rows, unitAttachments, monitoring),
    }
  })
}

export function buildWordBodyHtml({
  unitOwnerTitle,
  year,
  triwulan,
  groups,
  photos,
}: {
  unitOwnerTitle: string
  year: number
  triwulan: string
  groups: ConsolidationGroup[]
  /** Foto 4:3 per id lampiran, lihat lib/export/doc-photo.ts. */
  photos: Record<string, string | null>
}) {
  const tableRowsHtml = groups
    .map((group) => {
      const headerRow = `<tr class="section-row"><td colspan="8">${escapeHtml(group.orgName.toUpperCase())}</td></tr>`
      if (group.rows.length === 0) {
        return `${headerRow}<tr><td colspan="8" style="text-align:center;color:#555;">Belum ada data pengendalian risiko</td></tr>`
      }
      const itemRows = group.rows
        .map(({ no, risk, rtp, latestMon }) => {
          const controlDesc = rtp?.description || '-'
          const pic = rtp?.pic || risk.owner || '-'
          const indicator = rtp?.outputIndicator || 'Laporan'
          const targetTime = rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'
          const actualTime = latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'
          const obstacles = latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'

          return `<tr>
            <td style="text-align:center;">${no}</td>
            <td>${escapeHtml(risk.event)}</td>
            <td>${escapeHtml(controlDesc)}</td>
            <td>${escapeHtml(pic)}</td>
            <td style="text-align:center;">${escapeHtml(indicator)}</td>
            <td style="text-align:center;">${escapeHtml(targetTime)}</td>
            <td style="text-align:center;">${escapeHtml(actualTime)}</td>
            <td>${escapeHtml(obstacles)}</td>
          </tr>`
        })
        .join('')
      return `${headerRow}${itemRows}`
    })
    .join('')

  const docsHtml = groups
    .filter((g) => g.docs.length > 0)
    .map((group) => {
      const photoRows: string[] = []
      for (let i = 0; i < group.docs.length; i += 3) {
        const cells = [0, 1, 2].map((n) => {
          const doc = group.docs[i + n]
          if (!doc) return '<td style="width:8.4cm;"></td>'
          const src = photos[doc.attachment.id]
          const photo = src
            ? `<img src="${src}" width="302" height="227" style="width:8cm;height:6cm;" alt="${escapeHtml(doc.caption)}" />`
            : `<table style="border-collapse:collapse;"><tr><td style="width:8cm;height:6cm;border:1px solid #bbbbbb;text-align:center;vertical-align:middle;color:#555555;">Berkas foto tidak tersedia</td></tr></table>`
          return `<td style="width:8.4cm;vertical-align:top;padding:0 0.4cm 10pt 0;">
            ${photo}
            <p style="margin:3pt 0 0 0;font-size:9pt;"><b>${doc.number}</b> ${escapeHtml(doc.caption)}</p>
          </td>`
        })
        photoRows.push(`<tr style="page-break-inside:avoid;">${cells.join('')}</tr>`)
      }
      return `<div class="doc-section">
        <div class="doc-title">Dokumentasi ${escapeHtml(group.orgName)}</div>
        <table style="border-collapse:collapse;">${photoRows.join('')}</table>
      </div>`
    })
    .join('')

  return `
    <h1>DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN</h1>
    <table class="meta-table">
      <tr><td style="width:170pt;font-weight:bold;">Nama Unit Pemilik Resiko</td><td>: ${escapeHtml(unitOwnerTitle)}</td></tr>
      <tr><td style="font-weight:bold;">Tahun</td><td>: ${escapeHtml(year)}</td></tr>
      <tr><td style="font-weight:bold;">Triwulan</td><td>: ${escapeHtml(triwulan)}</td></tr>
    </table>
    <table class="main-table">
      <thead>
        <tr>
          <th style="width:28pt;">No</th>
          <th>Pernyataan Risiko</th>
          <th>Kegiatan Pengendalian</th>
          <th>Penanggung Jawab</th>
          <th style="width:72pt;">Indikator Keluaran</th>
          <th style="width:80pt;">Target Waktu</th>
          <th style="width:80pt;">Realisasi Waktu</th>
          <th>Hambatan / Kendala</th>
        </tr>
        <tr>
          <th class="col-num">1</th>
          <th class="col-num">2</th>
          <th class="col-num">3</th>
          <th class="col-num">4</th>
          <th class="col-num">5</th>
          <th class="col-num">6</th>
          <th class="col-num">7</th>
          <th class="col-num">8</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml || '<tr><td colspan="8" style="text-align:center;">Tidak ada data konsolidasi.</td></tr>'}
      </tbody>
    </table>
    ${docsHtml}
  `
}
