'use client'

import { useStore } from '@/lib/store'
import type { Risk } from '@/lib/types'

export function useRiskEditable(risk: Risk) {
  const { user, isLocked } = useStore()
  if (!user || user.role !== 'user') return false
  if (risk.status === 'arsip') return false
  return !isLocked(risk.orgId, risk.year)
}
