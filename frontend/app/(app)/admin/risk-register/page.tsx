import { RiskRegisterList } from '@/components/register/risk-register-list'

export const metadata = { title: 'Seluruh Risk Register' }

export default function Page() {
  return <RiskRegisterList mode="company" />
}
