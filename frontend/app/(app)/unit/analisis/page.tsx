import { Suspense } from 'react'
import { AnalisisPage } from '@/components/risk/module-pages'

export const metadata = { title: 'Analisis Risiko' }

export default function Page() {
  return (
    <Suspense>
      <AnalisisPage />
    </Suspense>
  )
}
