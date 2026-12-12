import { isOverdue, monthOfDate } from './format'
import type { Period, Risk, RiskIncident, Rtp, RtpStatus, Triwulan } from './types'

/**
 * Satu sumber perhitungan rekapitulasi untuk Dashboard, Monitoring, dan Laporan,
 * supaya angka di setiap halaman selalu sama.
 */

export const RTP_STATUS_LIST: RtpStatus[] = ['Belum Dimulai', 'Berjalan', 'Selesai', 'Terlambat', 'Dibatalkan']

/** Setiap RTP hanya punya satu status: yang melewati tenggat dihitung Terlambat, bukan Berjalan. */
export function effectiveRtpStatus(rtp: Pick<Rtp, 'endDate' | 'status'>): RtpStatus {
  return isOverdue(rtp.endDate, rtp.status) ? 'Terlambat' : rtp.status
}

export function countRtpStatuses(rtps: Pick<Rtp, 'endDate' | 'status'>[]): Record<RtpStatus, number> {
  const counts: Record<RtpStatus, number> = { 'Belum Dimulai': 0, Berjalan: 0, Selesai: 0, Terlambat: 0, Dibatalkan: 0 }
  rtps.forEach((t) => {
    counts[effectiveRtpStatus(t)] += 1
  })
  return counts
}

export function triwulanOfMonth(month: number): Triwulan {
  if (month <= 3) return 'I'
  if (month <= 6) return 'II'
  if (month <= 9) return 'III'
  return 'IV'
}

/** RTP dicatat pada satu triwulan, yaitu triwulan dimulainya rencana. */
export function rtpTriwulan(rtp: Pick<Rtp, 'target' | 'startDate'>): Triwulan {
  const t = (rtp.target ?? '').toLowerCase()
  if (t.includes('triwulan iv')) return 'IV'
  if (t.includes('triwulan iii')) return 'III'
  if (t.includes('triwulan ii')) return 'II'
  if (t.includes('triwulan i')) return 'I'
  return triwulanOfMonth(monthOfDate(rtp.startDate, 1))
}

/** Jumlah kejadian per triwulan selalu dihitung dari catatan Keterjadian Risiko. */
export function withRecordedOccurrences(risks: Risk[], incidents: RiskIncident[]): Risk[] {
  const empty = () => ({ triwulan: [0, 0, 0, 0] })
  const byRisk = new Map<string, ReturnType<typeof empty>>()
  incidents.forEach((inc) => {
    if (inc.isNihil) return
    const o = byRisk.get(inc.riskId) ?? empty()
    o.triwulan[['I', 'II', 'III', 'IV'].indexOf(inc.triwulan)] += 1
    byRisk.set(inc.riskId, o)
  })
  return risks.map((r) => ({ ...r, occurrence: byRisk.get(r.id) ?? empty() }))
}

const FIRST_YEAR = 2024

/** Tahun pada menu periode: bertambah otomatis tiap pergantian tahun, ditambah semua tahun yang punya data. */
export function periodYears(currentYear: number, extraYears: number[]): number[] {
  const years = new Set(extraYears)
  for (let y = FIRST_YEAR; y <= currentYear + 1; y++) years.add(y)
  return [...years].sort((a, b) => b - a)
}

export function yearStatus(periods: Period[], year: number): 'aktif' | 'ditutup' | null {
  const ofYear = periods.filter((p) => p.year === year)
  const annual = ofYear.find((p) => p.type === 'tahunan')
  const relevant = annual ? [annual] : ofYear
  if (relevant.some((p) => p.status === 'aktif')) return 'aktif'
  if (relevant.length > 0 && relevant.every((p) => p.status === 'ditutup')) return 'ditutup'
  return null
}

/** Tenggat laporan: periode tahunan bila ada, jika tidak tenggat periode aktif yang terdekat. */
export function reportDeadline(periods: Period[], year: number, today: string): string | null {
  const ofYear = periods.filter((p) => p.year === year && p.deadline)
  const annual = ofYear.find((p) => p.type === 'tahunan')
  if (annual) return annual.deadline
  const deadlines = ofYear.filter((p) => p.status === 'aktif').map((p) => p.deadline).sort()
  return deadlines.find((d) => d >= today) ?? deadlines[deadlines.length - 1] ?? null
}
