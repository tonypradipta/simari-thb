'use client'

import { useMemo } from 'react'
import { IMPACT_CRITERIA, LIKELIHOOD_SCALE } from '@/lib/risk-engine'
import { useStore } from '@/lib/store'

/** Kriteria yang berlaku: isian admin di Master Data, atau bawaan sistem bila belum diubah. */
export function useCriteria() {
  const { masterCriteria } = useStore()
  return useMemo(
    () => ({
      likelihood: LIKELIHOOD_SCALE.map((s, i) => ({ ...s, ...masterCriteria.likelihood?.[i] })),
      impact: { ...IMPACT_CRITERIA, ...masterCriteria.impact },
    }),
    [masterCriteria],
  )
}
