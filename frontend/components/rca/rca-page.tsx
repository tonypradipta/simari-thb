'use client'

import { ModuleWorkspace } from '@/components/shared/module-workspace'
import { RcaEditor } from '@/components/rca/rca-editor'

export function RcaPage() {
  return (
    <ModuleWorkspace
      title="Root Cause Analysis"
      description="Telusuri akar penyebab dengan metode 5 Why dan tetapkan kesimpulan akar penyebab."
      status={(r) => ({ done: !!r.rca?.rootCause?.trim(), label: r.rca?.rootCause?.trim() ? 'RCA selesai' : r.rca ? 'Akar penyebab belum diisi' : 'Belum ada RCA' })}
    >
      {(risk) => <RcaEditor risk={risk} />}
    </ModuleWorkspace>
  )
}
