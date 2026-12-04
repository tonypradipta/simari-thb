import { Suspense } from 'react'
import { RcaPage } from '@/components/risk/module-pages'

export const metadata = { title: 'Root Cause Analysis' }

export default function Page() {
  return (
    <Suspense>
      <RcaPage />
    </Suspense>
  )
}
