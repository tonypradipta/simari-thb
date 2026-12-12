import { Suspense } from 'react'
import { EvaluasiPage } from '@/components/evaluation/evaluation-page'

export const metadata = { title: 'Evaluasi Risiko' }

export default function Page() {
  return (
    <Suspense>
      <EvaluasiPage />
    </Suspense>
  )
}
