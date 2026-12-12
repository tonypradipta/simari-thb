export const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export const MONTH_OPTIONS = MONTHS.map((label, idx) => ({ value: String(idx + 1), label }))

export function monthOfDate(value?: string, fallback = 1): number {
  if (!value) return fallback
  const match = /^(\d{4})-(\d{2})/.exec(value)
  if (match) {
    const m = Number(match[2])
    if (m >= 1 && m <= 12) return m
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fallback
  return d.getMonth() + 1
}

export function datesForMonthRange(year: number, startMonth: number, endMonth: number) {
  const sm = Math.min(12, Math.max(1, startMonth))
  const em = Math.min(12, Math.max(sm, endMonth))
  const lastDay = new Date(year, em, 0).getDate()
  return {
    startDate: `${year}-${String(sm).padStart(2, '0')}-01`,
    endDate: `${year}-${String(em).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    label: sm === em ? MONTHS[sm - 1] : `${MONTHS[sm - 1]} - ${MONTHS[em - 1]}`,
  }
}

export function formatMonthOnly(value?: string) {
  if (!value) return '-'
  const match = /^(\d{4})-(\d{2})/.exec(value)
  if (match) {
    const m = Number(match[2])
    if (m >= 1 && m <= 12) return `${MONTHS[m - 1]} ${match[1]}`
  }
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function formatRtpMonths(target?: string, startDate?: string, endDate?: string) {
  const raw = (target ?? '').trim()
  const hasMonthName = MONTHS.some((m) => raw.toLowerCase().includes(m.toLowerCase()))
  if (hasMonthName || raw.toLowerCase().includes('triwulan')) return raw
  if (startDate || endDate) {
    const sm = monthOfDate(startDate || endDate, 1)
    const em = monthOfDate(endDate || startDate, sm)
    return sm === em ? MONTHS[sm - 1] : `${MONTHS[sm - 1]} - ${MONTHS[em - 1]}`
  }
  return raw || '-'
}

export function formatDate(value?: string) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

export function formatDateShort(value?: string) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

export function formatDateTime(value?: string) {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return `${formatDate(value)}, ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')} WITA`
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

const WITA_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Tanggal hari ini (WITA) dalam format YYYY-MM-DD. */
export function today(): string {
  return WITA_DATE.format(new Date())
}

export function currentYear(): number {
  return Number(today().slice(0, 4))
}

export function isOverdue(endDate: string, status: string) {
  return status !== 'Selesai' && status !== 'Dibatalkan' && endDate < today()
}
