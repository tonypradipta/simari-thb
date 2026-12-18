import { isOverdue, monthOfDate, today } from './format'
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

/** Jadwal RTP sudah mulai pada tanggal ini, sehingga catatan progres dan foto buktinya wajib ada (ReportReadiness di backend). */
export function isRtpStarted(rtp: Pick<Rtp, 'startDate'>, date: string = today()): boolean {
  return (rtp.startDate ?? '') <= date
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

/**
 * Status periode satu tahun; null berarti belum dibuka Super Admin sehingga divisi belum dapat mengisi data.
 * Mengikuti periode tahunan bila ada. Aturan yang sama dipakai backend (SimariService::yearStatus).
 */
export function yearStatus(periods: Period[], year: number): 'aktif' | 'ditutup' | null {
  const ofYear = periods.filter((p) => p.year === year)
  const annual = ofYear.find((p) => p.type === 'tahunan')
  const relevant = annual ? [annual] : ofYear
  if (relevant.some((p) => p.status === 'aktif' || p.status === 'dibuka')) return 'aktif'
  if (relevant.length > 0 && relevant.every((p) => p.status === 'ditutup')) return 'ditutup'
  return null
}

/** Tahun terbaru yang periodenya masih aktif; null bila tidak ada yang aktif. */
export function latestActiveYear(periods: Period[]): number | null {
  const active = periods.map((p) => p.year).filter((y) => yearStatus(periods, y) === 'aktif')
  return active.length > 0 ? Math.max(...active) : null
}

/** Periode tahun ini belum dibuka Super Admin, sehingga divisi belum dapat mengisi data (lihat PeriodNotOpenedBanner). */
export function isYearNotOpened(periods: Period[], year: number): boolean {
  return yearStatus(periods, year) === null
}

export const TRIWULAN_RANGE: Record<Triwulan, { start: string; end: string }> = {
  I: { start: '01-01', end: '03-31' },
  II: { start: '04-01', end: '06-30' },
  III: { start: '07-01', end: '09-30' },
  IV: { start: '10-01', end: '12-31' },
}

/** Triwulan sebuah periode berjenis triwulan, dibaca dari labelnya atau tanggal mulainya. */
export function periodTriwulan(p: Pick<Period, 'label' | 'openDate'>): Triwulan {
  const lbl = p.label.toLowerCase()
  if (lbl.includes('triwulan iv')) return 'IV'
  if (lbl.includes('triwulan iii')) return 'III'
  if (lbl.includes('triwulan ii')) return 'II'
  if (lbl.includes('triwulan i')) return 'I'
  return triwulanOfMonth(monthOfDate(p.openDate, 1))
}

export function findTriwulanPeriod(periods: Period[], year: number, tw: Triwulan): Period | undefined {
  return periods.find((p) => p.year === year && p.type === 'triwulan' && periodTriwulan(p) === tw)
}

/**
 * Status pencatatan satu triwulan bagi divisi:
 * - `admin`: ditutup Super Admin lewat Periode Manajemen Risiko;
 * - `berakhir`: tanggal hari ini sudah melewati akhir triwulan;
 * - `belum`: triwulan belum dimulai;
 * - `berjalan`: progres dan kejadian masih dapat dicatat;
 * - `dibuka`: sudah lewat, tetapi dibuka kembali Super Admin sehingga catatannya dapat dicatat, diubah, atau dihapus.
 * Aturan yang sama dipakai backend (SimariService::triwulanState).
 */
export type TriwulanState = 'berjalan' | 'belum' | 'berakhir' | 'admin' | 'dibuka'

export function triwulanState(periods: Period[], year: number, tw: Triwulan, today: string): TriwulanState {
  const period = findTriwulanPeriod(periods, year, tw)
  if (period?.status === 'ditutup') return 'admin'
  if (period?.status === 'dibuka') return 'dibuka'
  const end = period?.closeDate || `${year}-${TRIWULAN_RANGE[tw].end}`
  if (today > end) return 'berakhir'
  const start = period?.openDate || `${year}-${TRIWULAN_RANGE[tw].start}`
  if (today < start) return 'belum'
  return 'berjalan'
}

/** Triwulan yang sudah tertutup untuk pencatatan (berakhir atau ditutup admin). */
export function isTriwulanClosed(periods: Period[], year: number, tw: Triwulan, today: string): boolean {
  const state = triwulanState(periods, year, tw, today)
  return state === 'admin' || state === 'berakhir'
}

/** Tenggat laporan: periode tahunan bila ada, jika tidak tenggat periode aktif yang terdekat. */
export function reportDeadline(periods: Period[], year: number, today: string): string | null {
  const ofYear = periods.filter((p) => p.year === year && p.deadline)
  const annual = ofYear.find((p) => p.type === 'tahunan')
  if (annual) return annual.deadline
  const deadlines = ofYear.filter((p) => p.status === 'aktif').map((p) => p.deadline).sort()
  return deadlines.find((d) => d >= today) ?? deadlines[deadlines.length - 1] ?? null
}
