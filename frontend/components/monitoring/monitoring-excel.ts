import { toast } from 'sonner'
import { downloadXlsxWorkbook, type XlsxSheet } from '@/lib/export/xlsx'
import type { AppUser, Triwulan } from '@/lib/types'
import { TRIWULAN_LIST, entryTriwulan, type RtpRow } from './monitoring-shared'

/** Ekspor Excel Pengendalian Risiko: satu lembar mitigasi beserta progresnya per triwulan. */
export function exportMonitoringExcel({
  mode,
  orgName,
  user,
  twFilter,
  year,
  allScopedRtps,
  logExport,
}: {
  mode: 'unit' | 'company'
  orgName: (id: string) => string
  user: AppUser
  twFilter: 'all' | Triwulan
  year: number
  allScopedRtps: RtpRow[]
  logExport: (record: string) => Promise<void>
}) {
  const ownerLabel =
    mode === 'company' ? 'PERUMDA AIR MINUM TIRTA HITA BULELENG' : orgName(user.orgId).toUpperCase()
  const targetTriwulans = twFilter === 'all' ? TRIWULAN_LIST : [twFilter]
  const sheets: XlsxSheet[] = []

  for (const tw of targetTriwulans) {
    const twNum = tw === 'I' ? '1' : tw === 'II' ? '2' : tw === 'III' ? '3' : '4'
    // Semua RTP tahun ini tampil di setiap triwulan; progresnya diambil dari catatan triwulan tersebut.
    const twRtps = allScopedRtps
    const mitSheetName = `MITIGASI TW ${twNum}`
    const mitRows: XlsxSheet['rows'] = [
      [{ value: `MITIGASI RISIKO - TRIWULAN ${tw}`, style: 1 }],
      [],
      [
        { value: 'NO', style: 2 },
        { value: 'PERNYATAAN RISIKO', style: 2 },
        { value: 'MITIGASI', style: 2 },
        { value: 'BAGIAN', style: 2 },
      ],
    ]

    if (twRtps.length === 0) {
      mitRows.push([
        { value: 1, style: 4 },
        { value: '-', style: 4 },
        { value: `Belum ada rencana mitigasi pada periode ${year}`, style: 4 },
        { value: ownerLabel, style: 4 },
      ])
    } else {
      twRtps.forEach((row, idx) => {
        const progress = row.entries.find((e) => entryTriwulan(e) === tw)
        const mitigasiText = progress?.actualResult
          ? `${row.rtp.description}\nProgres: ${progress.actualResult} (${progress.status})`
          : `${row.rtp.description} (${row.effectiveStatus})`
        mitRows.push([
          { value: idx + 1, style: 4 },
          { value: row.risk.event, style: 4 },
          { value: mitigasiText, style: 4 },
          { value: orgName(row.risk.orgId), style: 4 },
        ])
      })
    }

    sheets.push({
      name: mitSheetName,
      rows: mitRows,
      merges: ['A1:D1'],
      colWidths: [6, 44, 52, 26],
    })
  }

  const suffix = twFilter === 'all' ? 'tw-1-4' : `tw-${twFilter.toLowerCase()}`
  downloadXlsxWorkbook(`pengendalian-risiko-${year}-${suffix}.xlsx`, sheets)
  logExport(`Pengendalian Risiko ${year} (${twFilter === 'all' ? 'TW I-IV' : `TW ${twFilter}`}) [Excel]`)
  toast.success('File Excel (.xlsx) berhasil diunduh')
}
