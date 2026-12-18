'use client'

import { useSearchParams } from 'next/navigation'
import { ModuleWorkspace } from '@/components/shared/module-workspace'
import { EvaluationEditor } from '@/components/evaluation/evaluation-editor'
import { isLowRisk } from '@/lib/risk-engine'
import type { Risk } from '@/lib/types'

// Risiko yang sudah Rendah / Sangat Rendah (dan bukan fraud) tidak perlu dievaluasi.
const needsEvaluation = (r: Risk) => !isLowRisk(r)

export function EvaluasiPage() {
  const params = useSearchParams()
  const focusTreated = params.get('tab') === 'fgd'
  const openPlanForm = params.get('form') === 'rencana'

  return (
    <ModuleWorkspace
      title="Evaluasi Risiko"
      description="Putuskan penanganan setiap risiko, susun rencana pengendalian, lalu perkirakan hasilnya."
      include={needsEvaluation}
      hiddenNote={(n) => `${n} risiko tidak ditampilkan karena tingkat risikonya sudah Rendah / Sangat Rendah.`}
      status={(r) => ({
        done: !!r.evaluation,
        label: r.evaluation ? (r.evaluation.decision === 'Perlu Perlakuan' ? 'Perlu perlakuan' : 'Diterima, dipantau') : 'Belum dievaluasi',
      })}
    >
      {(risk, goNext) => <EvaluationEditor risk={risk} focusTreated={focusTreated} openPlanForm={openPlanForm} onNext={goNext} />}
    </ModuleWorkspace>
  )
}
