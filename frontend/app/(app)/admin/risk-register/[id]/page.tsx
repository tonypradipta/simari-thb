import { Suspense } from 'react'
import { RiskDetail } from '@/components/register/risk-detail'

export const metadata = { title: 'Detail Risiko' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense>
      <RiskDetail id={id} mode="company" />
    </Suspense>
  )
}
