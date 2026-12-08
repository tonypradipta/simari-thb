'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { PageHeader } from '@/components/shared/page-header'
import { ModuleWorkspace } from '@/components/risk/module-workspace'
import { AssessmentEditor, ControlsEditor, EvaluationEditor, RcaEditor, RtpManager } from '@/components/risk/editors'
import { TreatedAssessmentForm } from '@/components/risk/fgd-view'
import { useStore } from '@/lib/store'

export function AnalisisPage() {
  return (
    <ModuleWorkspace
      title="Analisis Risiko"
      description="Penilaian inheren dan residual menggunakan matriks risiko resmi 5×5. Gunakan FGD untuk penilaian kolektif."
      status={(r) => ({ done: !!r.inherent && !!r.residual, label: r.residual ? 'Inheren & residual dinilai' : r.inherent ? 'Residual belum dinilai' : 'Belum dinilai' })}
    >
      {(risk) => {
        const showTreated = !!risk.residual && ['Sedang', 'Tinggi', 'Sangat Tinggi'].includes(risk.residual.level)
        return (
          <>
            <AssessmentEditor risk={risk} stage="inheren" />
            <ControlsEditor risk={risk} />
            <AssessmentEditor risk={risk} stage="residual" />
            {showTreated && <AssessmentEditor risk={risk} stage="perlakuan" />}
          </>
        )
      }}
    </ModuleWorkspace>
  )
}

export function EvaluasiPage() {
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const tabParam = params.get('tab')
  const activeTab = tabParam === 'fgd' ? 'fgd' : 'keputusan'

  const setTab = (next: string) => {
    const sp = new URLSearchParams(params.toString())
    sp.set('tab', next)
    router.replace(`${pathname}?${sp.toString()}`, { scroll: false })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Evaluasi Risiko"
        description="Tetapkan keputusan evaluasi terhadap selera risiko dan lakukan penilaian Treated Risk."
      />

      <Tabs value={activeTab} onValueChange={setTab} className="gap-4">
        <div className="no-print overflow-x-auto">
          <TabsList>
            <TabsTrigger value="keputusan">Form Evaluasi Risiko</TabsTrigger>
            <TabsTrigger value="fgd">Formulir FGD Treated Risk</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="keputusan" className="m-0 flex flex-col gap-4">
          <ModuleWorkspace
            hideHeader
            title="Evaluasi Risiko"
            description="Bandingkan tingkat risiko dengan selera risiko perusahaan dan tetapkan keputusan perlakuan serta eskalasi."
            status={(r) => ({ done: !!r.evaluation, label: r.evaluation ? r.evaluation.decision : 'Belum dievaluasi' })}
          >
            {(risk) => <EvaluationEditor risk={risk} />}
          </ModuleWorkspace>
        </TabsContent>

        <TabsContent value="fgd" className="m-0 flex flex-col gap-4">
          <ModuleWorkspace
            hideHeader
            title="Formulir FGD Treated Risk"
            description="Penilaian proyeksi tingkat risiko setelah rencana tindak pengendalian dilaksanakan."
            status={(r) => ({ done: !!r.treated, label: r.treated ? `Treated ${r.treated.score} (${r.treated.level})` : 'Belum dinilai' })}
          >
            {(risk) => <TreatedAssessmentForm risk={risk} />}
          </ModuleWorkspace>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export function RcaPage() {
  return (
    <ModuleWorkspace
      title="Root Cause Analysis"
      description="Telusuri akar penyebab dengan metode 5 Why dan tetapkan kesimpulan akar penyebab."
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
