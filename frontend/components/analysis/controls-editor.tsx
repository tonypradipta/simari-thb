'use client'

import { useState } from 'react'
import { Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Panel } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { uid, useStore } from '@/lib/store'
import type { ControlTarget, ExistingControl, Risk } from '@/lib/types'
import { useRiskEditable } from '@/hooks/use-risk-editable'

const CONTROL_TARGETS: ControlTarget[] = ['Kemungkinan', 'Dampak']

const EFFECTIVENESS: ExistingControl['effectiveness'][] = ['Efektif', 'Kurang Efektif']

export function ControlsEditor({ risk }: { risk: Risk }) {
  const { saveControls } = useStore()
  const editable = useRiskEditable(risk)
  const [list, setList] = useState<ExistingControl[]>(risk.controls)
  const update = (id: string, patch: Partial<ExistingControl>) => setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  return (
    <Panel
      title="Pengendalian yang Ada"
      description="Kontrol yang sudah berjalan (untuk kemungkinan atau dampak) dan dipertimbangkan dalam penilaian residual"
      actions={
        editable ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setList((l) => [
                ...l,
                { id: uid('c'), type: 'SOP', target: 'Kemungkinan', description: '', effectiveness: '' as ExistingControl['effectiveness'] },
              ])
            }
          >
            <Plus /> Tambah
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {list.length === 0 && <p className="text-xs text-muted-foreground">Belum ada pengendalian tercatat.</p>}
        {list.map((c, idx) => (
          <div
            key={c.id}
            className={
              editable
                ? 'grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_165px_170px_auto] md:items-start'
                : 'grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_auto_auto] md:items-start'
            }
          >
            {editable ? (
              <>
                <Textarea aria-label={`Uraian kontrol ${idx + 1}`} rows={1} value={c.description} onChange={(e) => update(c.id, { description: e.target.value })} placeholder="Uraian pengendalian" />
                <SimpleSelect
                  ariaLabel={`Target pengendalian ${idx + 1}`}
                  value={c.target ?? 'Kemungkinan'}
                  onChange={(v) => update(c.id, { target: v as ControlTarget })}
                  options={CONTROL_TARGETS.map((t) => ({ value: t, label: `Untuk ${t}` }))}
                />
                <SimpleSelect
                  ariaLabel={`Efektivitas kontrol ${idx + 1}`}
                  placeholder="Pilih efektivitas"
                  value={EFFECTIVENESS.includes(c.effectiveness) ? c.effectiveness : ''}
                  onChange={(v) => update(c.id, { effectiveness: v as ExistingControl['effectiveness'] })}
                  options={EFFECTIVENESS}
                />
                <Button variant="ghost" size="icon" aria-label="Hapus kontrol" onClick={() => setList((l) => l.filter((x) => x.id !== c.id))}><Trash2 /></Button>
              </>
            ) : (
              <>
                <span className="text-[13px] leading-relaxed">{c.description}</span>
                <span className="inline-flex w-fit items-center rounded-full bg-pale px-2.5 py-0.5 text-[11px] font-medium text-brand">
                  Untuk {c.target ?? 'Kemungkinan'}
                </span>
                <span className="text-xs text-muted-foreground md:text-right">{c.effectiveness}</span>
              </>
            )}
          </div>
        ))}
        {editable && (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={async () => {
                if (list.some((c) => !c.description.trim())) return toast.error('Uraian pengendalian wajib diisi')
                if (list.some((c) => !EFFECTIVENESS.includes(c.effectiveness))) return toast.error('Efektivitas pengendalian wajib dipilih')
                try {
                  await saveControls(
                    risk.id,
                    list.map((c) => ({ ...c, target: c.target ?? 'Kemungkinan' })),
                  )
                  toast.success('Pengendalian disimpan')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengendalian')
                }
              }}
            >
              <Save /> Simpan pengendalian
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}
