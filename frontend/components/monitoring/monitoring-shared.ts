import { monthOfDate } from '@/lib/format'
import { triwulanOfMonth } from '@/lib/recap'
import { IMPACT_LABELS, LIKELIHOOD_SCALE } from '@/lib/risk-engine'
import { today } from '@/lib/format'
import type { MonitoringEntry, Risk, Rtp, RtpStatus, Triwulan } from '@/lib/types'

export const RTP_STATUSES: RtpStatus[] = ['Berjalan', 'Selesai']

export const EFFECTIVENESS_OPTIONS: MonitoringEntry['effectiveness'][] = ['Efektif', 'Kurang Efektif']

export const TRIWULAN_LIST: Triwulan[] = ['I', 'II', 'III', 'IV']

/** Bukti hanya berupa foto karena ditampilkan sebagai gambar pada konsolidasi laporan. */
export const ALLOWED_FILES = ['image/png', 'image/jpeg']

// Istilahnya sama dengan Master Data supaya satu skor hanya punya satu nama.
export const PROBABILITY_LABELS: Record<number, string> = Object.fromEntries(LIKELIHOOD_SCALE.map((s) => [s.score, s.label]))

export const IMPACT_SCORE_LABELS: Record<number, string> = Object.fromEntries(IMPACT_LABELS.map((label, i) => [i + 1, label]))

export function inferTriwulanFromDate(dateStr?: string): Triwulan {
  return dateStr ? triwulanOfMonth(monthOfDate(dateStr, 1)) : 'I'
}

export function triwulanLabel(tw: Triwulan) {
  if (tw === 'I') return 'Triwulan I (Jan–Mar)'
  if (tw === 'II') return 'Triwulan II (Apr–Jun)'
  if (tw === 'III') return 'Triwulan III (Jul–Sep)'
  return 'Triwulan IV (Okt–Des)'
}

export function triwulanStarted(year: number, tw: Triwulan) {
  return `${year}-${{ I: '01', II: '04', III: '07', IV: '10' }[tw]}-01` <= today()
}

export interface RtpRow {
  id: string
  rtp: Rtp
  risk: Risk
  triwulan: Triwulan
  latestMonitoring?: MonitoringEntry
  effectiveStatus: RtpStatus
  hasNote: boolean
  hasPhoto: boolean
  /** Catatan dan foto sudah ada, atau RTP dibatalkan sehingga tidak perlu dipantau. */
  complete: boolean
}

export interface MonitoringHistoryRow {
  id: string
  entry: MonitoringEntry
  rtp?: Rtp
  risk?: Risk
}

export interface MonitoringFormState {
  /** Terisi bila mengubah catatan yang sudah ada. */
  entryId?: string
  rtp: Rtp
  risk: Risk
  reportDate: string
  actualDate: string
  status: RtpStatus
  effectiveness: MonitoringEntry['effectiveness']
  actualResult: string
  obstacles: string
  attachmentIds: string[]
}

export interface IncidentFormState {
  id?: string
  riskId: string
  isNihil: boolean
  incidentDate: string
  triwulan: Triwulan
  incidentName: string
  location: string
  probabilityScore: number
  probabilityNote: string
  impactScore: number
  trigger: string
}
