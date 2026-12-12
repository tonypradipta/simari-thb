import { Suspense } from 'react'
import { RcaPage } from '@/components/rca/rca-page'

export const metadata = { title: 'Root Cause Analysis' }

export default function Page() {
  return (
    <Suspense>
      <RcaPage />
    </Suspense>
  )
}
