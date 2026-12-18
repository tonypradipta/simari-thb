import { Suspense } from 'react'
import { MonitoringView } from '@/components/monitoring/monitoring-view'

export const metadata = { title: 'Pengendalian Risiko' }

export default function Page() {
  return (
    <Suspense>
      <MonitoringView mode="company" section="pengendalian" />
    </Suspense>
  )
}
