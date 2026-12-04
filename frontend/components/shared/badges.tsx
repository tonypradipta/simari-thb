import { ShieldAlert } from 'lucide-react'
import { levelStyle } from '@/lib/risk-engine'
import type { ReportStatus, RiskLevel, RtpStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

export function RiskLevelBadge({ level, score, className }: { level?: RiskLevel | null; score?: number; className?: string }) {
  if (!level) return <span className="text-xs text-muted-foreground">Belum dinilai</span>
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold', levelStyle(level), className)}>
      {score !== undefined && <span className="tabular-nums">{score}</span>}
      {score !== undefined && <span aria-hidden className="opacity-60">·</span>}
      {level}
    </span>
  )
}

const REPORT_STYLE: Record<ReportStatus, string> = {
  Draft: 'bg-muted text-muted-foreground',
  Diajukan: 'bg-accent text-accent-foreground',
  'Dalam Pemeriksaan': 'bg-brand-2/15 text-brand',
  'Perlu Revisi': 'bg-risk-t/15 text-risk-t',
  'Diajukan Ulang': 'bg-sky/20 text-navy-2',
  Disetujui: 'bg-risk-r/15 text-risk-r',
  Dikunci: 'bg-navy text-primary-foreground',
  Dikonsolidasikan: 'bg-navy-2/15 text-navy-2',
}

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  return <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium', REPORT_STYLE[status])}>{status}</span>
}

const RTP_STYLE: Record<string, string> = {
  'Belum Dimulai': 'bg-muted text-muted-foreground',
  Berjalan: 'bg-accent text-brand',
  Selesai: 'bg-risk-r/15 text-risk-r',
  Terlambat: 'bg-risk-st/12 text-risk-st',
  Dibatalkan: 'bg-muted text-subtle line-through',
  'Belum Ada RTP': 'bg-risk-t/12 text-risk-t',
}

export function RtpStatusBadge({ status }: { status: RtpStatus | 'Belum Ada RTP' }) {
  return <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium', RTP_STYLE[status])}>{status}</span>
}

export function FraudBadge() {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-risk-st/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-risk-st">
      <ShieldAlert className="size-3" aria-hidden />
      Fraud
    </span>
  )
}

export function PendingBadge({ children = 'Menunggu konfirmasi organisasi' }: { children?: React.ReactNode }) {
  return <span className="inline-flex whitespace-nowrap rounded-full border border-dashed border-risk-t/50 px-2 py-0.5 text-[10px] font-medium text-risk-t">{children}</span>
}
