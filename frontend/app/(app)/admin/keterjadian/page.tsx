import { Suspense } from 'react'
import { MonitoringView } from '@/components/monitoring/monitoring-view'

export const metadata = { title: 'Keterjadian Risiko' }

export default function Page() {
  return (
    <Suspense>
      <MonitoringView mode="company" section="keterjadian" />
    </Suspense>
  )
}
