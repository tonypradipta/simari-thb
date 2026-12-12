import { Suspense } from 'react'
import { MonitoringView } from '@/components/monitoring/monitoring-view'

export const metadata = { title: 'Monitoring Pengendalian' }

export default function Page() {
  return (
    <Suspense>
      <MonitoringView mode="company" />
    </Suspense>
  )
}
