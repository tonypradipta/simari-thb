import { Suspense } from 'react'
import { RtpPage } from '@/components/risk/module-pages'

export const metadata = { title: 'Rencana Perlakuan Risiko' }

export default function Page() {
  return (
    <Suspense>
      <RtpPage />
    </Suspense>
  )
}
