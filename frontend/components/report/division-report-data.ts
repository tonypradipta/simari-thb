import { effectiveRtpStatus } from '@/lib/recap'
import { LEVEL_ORDER } from '@/lib/risk-engine'
import type { Attachment, MonitoringEntry, ReportStatus, Risk, RiskContext, Rtp, RtpStatus } from '@/lib/types'

/** Sumber data laporan divisi. Dipakai bersama oleh template cetak (PDF) dan ekspor Excel agar isinya selalu sama. */

export interface DivisionReportInput {
  divisionName: string
  context?: RiskContext
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  attachments: Attachment[]
}

export interface ReportRtp {
  rtp: Rtp
  status: RtpStatus
  latest?: MonitoringEntry
  documents: string[]
}

export interface ReportRiskRow {
  /** Nomor urut tetap untuk risiko ini di semua bab. */
  no: number
  risk: Risk
  rtps: ReportRtp[]
  /** Jumlah kejadian Triwulan I–IV. */
  quarters: number[]
  occurrenceTotal: number
}

const APPROVED: ReportStatus[] = ['Disetujui', 'Dikunci', 'Dikonsolidasikan']

export const isDraftReport = (status: ReportStatus) => !APPROVED.includes(status)

/** RTP yang dibatalkan tidak ikut dilaporkan maupun dihitung. */
export const activeRtps = (rtps: Rtp[]) => rtps.filter((t) => t.status !== 'Dibatalkan')

export const TRIWULAN_LABELS = ['TW I', 'TW II', 'TW III', 'TW IV']

export const quarterlyOccurrences = (r: Risk) => r.occurrence?.triwulan ?? [0, 0, 0, 0]

const occurrences = (r: Risk) => quarterlyOccurrences(r).reduce((a, b) => a + b, 0)

/** Persentase risiko yang ditangani dan tidak terjadi; null bila belum ada risiko yang ditangani. */
export function handlingEffectiveness(risks: Risk[], rtps: Rtp[]): number | null {
  const active = activeRtps(rtps)
  const handled = risks.filter(
    (r) => active.some((t) => t.riskId === r.id) || r.evaluation?.decision === 'Perlu Perlakuan',
  )
  if (handled.length === 0) return null
  const occurred = handled.filter((r) => occurrences(r) > 0).length
  return Math.round(((handled.length - occurred) / handled.length) * 100)
}

export const formatEffectiveness = (pct: number | null) => (pct === null ? '-' : `${pct}%`)

const splitLines = (value?: string) =>
  (value ?? '')
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)

export function buildDivisionReport({ divisionName, context, risks, rtps, monitoring, attachments }: DivisionReportInput) {
  const active = activeRtps(rtps)

  const rows: ReportRiskRow[] = [...risks]
    .sort((a, b) => ((b.residual ?? b.inherent)?.score ?? 0) - ((a.residual ?? a.inherent)?.score ?? 0))
    .map((risk, idx) => ({
      no: idx + 1,
      risk,
      rtps: active
        .filter((t) => t.riskId === risk.id)
        .map((rtp) => {
          const entries = monitoring.filter((m) => m.rtpId === rtp.id)
          const attachmentIds = new Set(entries.flatMap((m) => m.attachmentIds ?? []))
          return {
            rtp,
            status: effectiveRtpStatus(rtp),
            latest: entries[0],
            documents: attachments
              .filter((a) => a.rtpId === rtp.id || attachmentIds.has(a.id))
              .map((a) => a.description?.trim() || a.name),
          }
        }),
      quarters: quarterlyOccurrences(risk),
      occurrenceTotal: occurrences(risk),
    }))

  const defaultUnit = context?.ownerPosition || divisionName
  const strategicItems = (context?.strategicItems ?? []).filter((i) => i.name.trim())
  const businessItems = (context?.businessProcessItems ?? []).filter((i) => i.name.trim())
  const stakeholderItems = (context?.stakeholderItems ?? []).filter((i) => i.name.trim())

  return {
    rows,
    /** Risiko yang dipantau: punya RTP aktif, perlu perlakuan, atau pernah terjadi. */
    monitoredRows: rows.filter(
      (r) => r.rtps.length > 0 || r.risk.evaluation?.decision === 'Perlu Perlakuan' || r.occurrenceTotal > 0,
    ),
    rtpCount: active.length,
    effectiveness: handlingEffectiveness(risks, rtps),
    totalOccurrences: risks.reduce((acc, r) => acc + occurrences(r), 0),
    byLevel: LEVEL_ORDER.map((level) => ({
      level,
      count: risks.filter((r) => (r.residual ?? r.inherent)?.level === level).length,
    })),
    strategicRows:
      strategicItems.length > 0
        ? strategicItems
        : splitLines(context?.strategicObjective).map((name, i) => ({ id: `str-${i}`, name, unit: defaultUnit })),
    businessRows:
      businessItems.length > 0
        ? businessItems
        : splitLines(context?.businessProcess).map((name, i) => ({ id: `bp-${i}`, name, unit: defaultUnit })),
    stakeholderRows:
      stakeholderItems.length > 0
        ? stakeholderItems
        : splitLines(context?.stakeholders).map((name, i) => ({ id: `sh-${i}`, name, category: 'Internal dan Eksternal' })),
  }
}

export const REPORT_MAP_STAGES = [
  { key: 'inherent', label: 'Risiko Inheren' },
  { key: 'residual', label: 'Risiko Residual' },
  { key: 'treated', label: 'Treated Risk' },
] as const

/** Nomor urut risiko yang berada di satu sel matriks 5×5. */
export function risksInCell(
  rows: ReportRiskRow[],
  stage: (typeof REPORT_MAP_STAGES)[number]['key'],
  likelihood: number,
  impact: number,
): number[] {
  return rows
    .filter(({ risk }) => risk[stage]?.likelihood === likelihood && risk[stage]?.impact === impact)
    .map((r) => r.no)
}
