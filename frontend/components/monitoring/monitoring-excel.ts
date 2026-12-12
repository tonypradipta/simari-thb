import { toast } from 'sonner'
import { downloadXlsxWorkbook, type XlsxSheet } from '@/lib/export/xlsx'
import { formatDate } from '@/lib/format'
import type { AppUser, Risk, RiskIncident, Triwulan } from '@/lib/types'
import { TRIWULAN_LIST, PROBABILITY_LABELS, IMPACT_SCORE_LABELS, type RtpRow } from './monitoring-shared'

export function exportMonitoringExcel({
  mode,
  orgName,
  user,
  twFilter,
  allScopedIncidents,
  year,
  risks,
  allScopedRtps,
  logExport,
}: {
  mode: 'unit' | 'company'
  orgName: (id: string) => string
  user: AppUser
  twFilter: 'all' | Triwulan
  allScopedIncidents: RiskIncident[]
  year: number
  risks: Risk[]
  allScopedRtps: RtpRow[]
  logExport: (record: string) => Promise<void>
}) {
  const ownerLabel =
    mode === 'company' ? 'PERUMDA AIR MINUM TIRTA HITA BULELENG' : orgName(user.orgId).toUpperCase()
  const targetTriwulans = twFilter === 'all' ? TRIWULAN_LIST : [twFilter]
  const sheets: XlsxSheet[] = []

  for (const tw of targetTriwulans) {
    const twIncidents = allScopedIncidents
      .filter((i) => i.triwulan === tw)
      .sort((a, b) => (a.incidentDate || '').localeCompare(b.incidentDate || ''))
    const twNum = tw === 'I' ? '1' : tw === 'II' ? '2' : tw === 'III' ? '3' : '4'
    const incSheetName = tw === 'I' ? 'KETERJADIAN RISIKO TRIWULAN I' : `KETERJADIAN RISIKO TW ${twNum}`

    const incRows: XlsxSheet['rows'] = [
      [{ value: 'PEMANTAUAN TERHADAP KETERJADIAN RISIKO', style: 1 }],
      [],
      [{ value: 'Nama Unit Pemilik Risiko', style: 0 }, '', { value: `: ${ownerLabel}`, style: 0 }],
      [{ value: 'Tahun', style: 0 }, '', { value: `: ${year}`, style: 0 }],
      [{ value: 'Periode', style: 0 }, '', { value: `: TRIWULAN ${tw}`, style: 0 }],
      [],
      [
        { value: 'No', style: 2 },
        { value: 'Bagian / Unit', style: 2 },
        { value: 'Nama Kejadian', style: 2 },
        { value: 'Pernyataan Risiko', style: 2 },
        { value: 'Waktu Kejadian', style: 2 },
        { value: 'Tempat Kejadian', style: 2 },
        { value: 'Skor Probability', style: 2 },
        { value: 'Skor Dampak', style: 2 },
        { value: 'Pemicu Kejadian', style: 2 },
      ],
      [
        { value: '1', style: 3 },
        { value: '', style: 3 },
        { value: '2', style: 3 },
        { value: '3', style: 3 },
        { value: '4', style: 3 },
        { value: '5', style: 3 },
        { value: '6', style: 3 },
        { value: '', style: 3 },
        { value: '7', style: 3 },
      ],
    ]

    if (twIncidents.length === 0) {
      incRows.push([
        { value: 1, style: 4 },
        { value: ownerLabel, style: 4 },
        { value: 'NIHIL (Belum ada keterjadian tercatat)', style: 4 },
        { value: '-', style: 4 },
        { value: '-', style: 4 },
        { value: '-', style: 4 },
        { value: '-', style: 4 },
        { value: '-', style: 4 },
        { value: '-', style: 4 },
      ])
    } else {
      twIncidents.forEach((inc, idx) => {
        const risk = risks.find((r) => r.id === inc.riskId)
        const probText = inc.probabilityNote
          ? `${inc.probabilityNote} (${inc.probabilityScore} - ${PROBABILITY_LABELS[inc.probabilityScore] ?? ''})`
          : `${inc.probabilityScore} (${PROBABILITY_LABELS[inc.probabilityScore] ?? ''})`
        const impText = `${inc.impactScore} (${IMPACT_SCORE_LABELS[inc.impactScore] ?? ''})`
        incRows.push([
          { value: idx + 1, style: 4 },
          { value: orgName(inc.orgId), style: 4 },
          { value: inc.isNihil ? 'NIHIL' : inc.incidentName, style: 4 },
          { value: risk?.event ?? '-', style: 4 },
          { value: inc.isNihil ? `Belum ada kejadian selama Triwulan ${tw}` : formatDate(inc.incidentDate), style: 4 },
          { value: inc.location || '-', style: 4 },
          { value: inc.isNihil ? '-' : probText, style: 4 },
          { value: inc.isNihil ? '-' : impText, style: 4 },
          { value: inc.trigger || '-', style: 4 },
        ])
      })
    }

    sheets.push({
      name: incSheetName,
      rows: incRows,
      merges: ['A1:I1', 'G8:H8'],
      colWidths: [6, 24, 34, 38, 22, 26, 26, 18, 38],
    })

    const twRtps = allScopedRtps.filter((r) => r.triwulan === tw)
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
        { value: 'Belum ada rencana mitigasi pada triwulan ini', style: 4 },
        { value: ownerLabel, style: 4 },
      ])
    } else {
      twRtps.forEach((row, idx) => {
        const mitigasiText = row.latestMonitoring?.actualResult
          ? `${row.rtp.description}\nProgres: ${row.latestMonitoring.actualResult} (${row.effectiveStatus})`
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
  downloadXlsxWorkbook(`monitoring-pengendalian-${year}-${suffix}.xlsx`, sheets)
  logExport(`Monitoring & Keterjadian Risiko ${year} (${twFilter === 'all' ? 'TW I-IV' : `TW ${twFilter}`}) [Excel]`)
  toast.success('File Excel (.xlsx) berhasil diunduh')
}
