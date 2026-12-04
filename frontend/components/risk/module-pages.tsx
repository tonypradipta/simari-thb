'use client'

import { ModuleWorkspace } from '@/components/risk/module-workspace'
import { AssessmentEditor, ControlsEditor, EvaluationEditor, RcaEditor, RtpManager } from '@/components/risk/editors'
import { useStore } from '@/lib/store'

export function AnalisisPage() {
  const { settings } = useStore()
  return (
    <ModuleWorkspace
      title="Analisis Risiko"
      description="Penilaian inheren dan residual menggunakan matriks risiko resmi 5×5. Gunakan FGD untuk penilaian kolektif."
      status={(r) => ({ done: !!r.inherent && !!r.residual, label: r.residual ? 'Inheren & residual dinilai' : r.inherent ? 'Residual belum dinilai' : 'Belum dinilai' })}
    >
      {(risk) => (
        <>
          <AssessmentEditor risk={risk} stage="inheren" />
          <ControlsEditor risk={risk} />
          <AssessmentEditor risk={risk} stage="residual" />
          {settings.treatedAssessmentEnabled && <AssessmentEditor risk={risk} stage="perlakuan" />}
        </>
      )}
    </ModuleWorkspace>
  )
}

export function EvaluasiPage() {
  return (
    <ModuleWorkspace
      title="Evaluasi Risiko"
      description="Bandingkan tingkat risiko dengan selera risiko perusahaan dan tetapkan keputusan perlakuan serta eskalasi."
      status={(r) => ({ done: !!r.evaluation, label: r.evaluation ? r.evaluation.decision : 'Belum dievaluasi' })}
    >
      {(risk) => <EvaluationEditor risk={risk} />}
    </ModuleWorkspace>
  )
}

export function RcaPage() {
  return (
    <ModuleWorkspace
      title="Root Cause Analysis"
      description="Telusuri akar penyebab dengan metode 5 Why dan diagram tulang ikan."
      status={(r) => ({ done: r.rca?.status === 'final', label: r.rca ? `RCA ${r.rca.status}` : 'Belum ada RCA' })}
    >
      {(risk) => <RcaEditor risk={risk} />}
    </ModuleWorkspace>
  )
}

export function RtpPage() {
  const { rtps } = useStore()
  return (
    <ModuleWorkspace
      title="Rencana Perlakuan Risiko"
      description="Susun RTP untuk risiko yang memerlukan perlakuan. Risiko fraud wajib memiliki mitigasi."
      status={(r) => {
        const n = rtps.filter((t) => t.riskId === r.id).length
        return { done: n > 0, label: n ? `${n} RTP` : 'Belum ada RTP' }
      }}
    >
      {(risk) => <RtpManager risk={risk} />}
    </ModuleWorkspace>
  )
}
