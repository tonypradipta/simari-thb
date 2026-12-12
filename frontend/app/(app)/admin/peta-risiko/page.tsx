import { RiskMapView } from '@/components/risk-map/risk-map-view'

export const metadata = { title: 'Peta Risiko Perusahaan' }

export default function Page() {
  return <RiskMapView mode="company" />
}
