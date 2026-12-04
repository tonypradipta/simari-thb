import { RiskRegisterList } from '@/components/risk/risk-register-list'

export const metadata = { title: 'Seluruh Risk Register' }

export default function Page() {
  return <RiskRegisterList mode="company" />
}
