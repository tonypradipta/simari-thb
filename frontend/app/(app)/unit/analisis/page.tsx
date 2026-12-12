import { Suspense } from 'react'
import { AnalisisPage } from '@/components/analysis/analysis-page'

export const metadata = { title: 'Analisis Risiko' }

export default function Page() {
  return (
    <Suspense>
      <AnalisisPage />
    </Suspense>
  )
}
