import { RiskDetail } from '@/components/risk/risk-detail'

export const metadata = { title: 'Detail Risiko' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <RiskDetail id={id} mode="company" />
}
