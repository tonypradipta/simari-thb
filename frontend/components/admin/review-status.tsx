'use client'

import type { ReportStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

export type ReviewDisplayStatus = 'Belum Diperiksa' | 'Dalam Pemeriksaan' | 'Disetujui' | 'Perlu Revisi'

export const REVIEW_STATUS_FILTERS: ReviewDisplayStatus[] = [
  'Belum Diperiksa',
  'Dalam Pemeriksaan',
  'Disetujui',
  'Perlu Revisi',
]

export function toReviewDisplayStatus(status: ReportStatus): ReviewDisplayStatus {
  if (status === 'Perlu Revisi' || status === 'Dalam Pemeriksaan') return status
  if (['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)) return 'Disetujui'
  return 'Belum Diperiksa'
}

export function isApprovedReport(status: ReportStatus): boolean {
  return ['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)
}

export function ReviewStatusBadge({ status }: { status: ReviewDisplayStatus }) {
  const cls =
    status === 'Disetujui'
      ? 'bg-risk-r/15 text-risk-r'
      : status === 'Perlu Revisi'
        ? 'bg-risk-t/15 text-risk-t'
        : status === 'Dalam Pemeriksaan'
          ? 'bg-action/30 text-navy'
          : 'bg-accent text-accent-foreground'
  return (
    <span className={cn('inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium', cls)}>
      {status}
    </span>
  )
}
