'use client'

import { useState } from 'react'
import { Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Panel } from '@/components/shared/page-header'
import { useStore } from '@/lib/store'
import type { RcaRecord, Risk } from '@/lib/types'
import { useRiskEditable } from '@/hooks/use-risk-editable'

export function RcaEditor({ risk }: { risk: Risk }) {
  const { saveRca } = useStore()
  const editable = useRiskEditable(risk)
  const [r, setR] = useState<RcaRecord>(() => ({
    whys: Array.from({ length: 5 }, (_, idx) => risk.rca?.whys?.[idx] ?? ''),
    rootCause: risk.rca?.rootCause ?? '',
    fishbone: risk.rca?.fishbone ?? {},
    status: risk.rca?.status ?? 'draft',
    updatedAt: risk.rca?.updatedAt ?? '',
  }))
  const rootCause = r.rootCause.trim()
  const whyOptions = r.whys.map((w, i) => ({ value: String(i + 1), label: w.trim() })).filter((o) => o.label)
  // Kesimpulan lama yang diketik manual tetap ditawarkan agar tidak hilang.
  const options =
    rootCause && !whyOptions.some((o) => o.label === rootCause)
      ? [...whyOptions, { value: 'tersimpan', label: rootCause }]
      : whyOptions

  // Bila jawaban yang terpilih sebagai akar penyebab diubah, kesimpulannya ikut berubah.
  const setWhy = (index: number, value: string) =>
    setR((p) => ({
      ...p,
      whys: p.whys.map((x, j) => (j === index ? value : x)),
      rootCause: p.rootCause.trim() && p.rootCause.trim() === p.whys[index].trim() ? value : p.rootCause,
    }))

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Analisis 5 Why" description={`Peristiwa: ${risk.event}`}>
        <ol className="flex flex-col gap-3">
          {r.whys.map((w, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-brand">{i + 1}</span>
              <Textarea
                aria-label={`Analisis ${i + 1}`}
                rows={1}
                disabled={!editable}
                value={w}
                placeholder={`Analisis ${i + 1}`}
                onChange={(e) => setWhy(i, e.target.value)}
              />
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Kesimpulan Akar Penyebab">
        <div className="flex flex-col gap-4">
          {editable ? (
            <Select
              items={options}
              value={options.find((o) => o.label === rootCause)?.value ?? null}
              onValueChange={(v) => {
                const picked = options.find((o) => o.value === v)
                if (picked) setR((p) => ({ ...p, rootCause: picked.label }))
              }}
              disabled={options.length === 0}
            >
              <SelectTrigger
                aria-label="Pilih akar penyebab dari jawaban 5 Why"
                className="w-full min-w-0 bg-card whitespace-normal data-[size=default]:h-auto data-[size=default]:min-h-10 *:data-[slot=select-value]:line-clamp-none"
              >
                <SelectValue placeholder={options.length > 0 ? 'Pilih dari jawaban 5 Why' : 'Isi analisis 5 Why terlebih dahulu'} />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value} className="*:first:shrink *:first:whitespace-normal">
                    {o.value === 'tersimpan' ? o.label : `${o.value}. ${o.label}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <p className="text-sm leading-relaxed">{rootCause || 'Akar penyebab belum ditentukan.'}</p>
          )}
          {editable && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                onClick={async () => {
                  try {
                    // Status ditentukan otomatis: final bila kesimpulan akar penyebab sudah diisi.
                    await saveRca(risk.id, { ...r, status: r.rootCause.trim() ? 'final' : 'draft', fishbone: Object.fromEntries(Object.entries(r.fishbone).map(([k, v]) => [k, v.filter((x) => x.trim())])), updatedAt: new Date().toISOString() })
                    toast.success('RCA disimpan')
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan RCA')
                  }
                }}
              >
                <Save /> Simpan RCA
              </Button>
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}
