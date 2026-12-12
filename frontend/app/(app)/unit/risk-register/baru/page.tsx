import { PageHeader } from '@/components/shared/page-header'
import { RiskForm } from '@/components/register/risk-form'

export const metadata = { title: 'Tambah Risiko' }

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <PageHeader title="Tambah Risiko" description="Identifikasi risiko baru untuk divisi Anda. Nomor risiko dibuat otomatis." />
      <RiskForm />
    </div>
  )
}
