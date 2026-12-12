'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { ModuleWorkspace } from '@/components/shared/module-workspace'
import { AssessmentEditor } from '@/components/analysis/assessment-editor'
import { ControlsEditor } from '@/components/analysis/controls-editor'
import type { Risk } from '@/lib/types'

/** `focusStage` menggulir langsung ke form penilaian yang dituju. */
function AnalysisForms({ risk, focusStage }: { risk: Risk; focusStage: string | null }) {
  const residualRef = useRef<HTMLDivElement>(null)
  const inherentRef = useRef<HTMLDivElement>(null)
  const showTreated = !!risk.residual && ['Sedang', 'Tinggi', 'Sangat Tinggi'].includes(risk.residual.level)

  useEffect(() => {
    const target = focusStage === 'residual' ? residualRef : focusStage === 'inheren' ? inherentRef : null
    target?.current?.scrollIntoView({ block: 'start' })
  }, [focusStage])

  return (
    <>
      <div ref={inherentRef} className="scroll-mt-24">
        <AssessmentEditor risk={risk} stage="inheren" />
      </div>
      <ControlsEditor risk={risk} />
      <div ref={residualRef} className="scroll-mt-24">
        <AssessmentEditor risk={risk} stage="residual" />
      </div>
      {showTreated && <AssessmentEditor risk={risk} stage="perlakuan" />}
    </>
  )
}

export function AnalisisPage() {
  const focusStage = useSearchParams().get('stage')

  return (
    <ModuleWorkspace
      title="Analisis Risiko"
      description="Penilaian inheren dan residual menggunakan matriks risiko resmi 5×5. Gunakan FGD untuk penilaian kolektif."
      status={(r) => ({ done: !!r.inherent && !!r.residual, label: r.residual ? 'Inheren & residual dinilai' : r.inherent ? 'Residual belum dinilai' : 'Belum dinilai' })}
    >
      {(risk) => <AnalysisForms risk={risk} focusStage={focusStage} />}
    </ModuleWorkspace>
  )
}
