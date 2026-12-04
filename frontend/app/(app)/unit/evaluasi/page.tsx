import { Suspense } from 'react'
import { EvaluasiPage } from '@/components/risk/module-pages'

export const metadata = { title: 'Evaluasi Risiko' }

export default function Page() {
  return (
    <Suspense>
      <EvaluasiPage />
    </Suspense>
  )
}
