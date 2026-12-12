import { Suspense } from 'react'
import { FgdAssessmentView } from '@/components/analysis/fgd-view'

export const metadata = { title: 'Penilaian FGD' }

export default function Page() {
  return (
    <Suspense>
      <FgdAssessmentView />
    </Suspense>
  )
}
