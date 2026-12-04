'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { AlertTriangle, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Field, Panel } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { uid, useStore } from '@/lib/store'
import type { Risk, RiskCategory } from '@/lib/types'

type Draft = Pick<Risk, 'objective' | 'businessProcess' | 'category' | 'event' | 'cause' | 'causeType' | 'impactDesc' | 'stakeholders' | 'fraudIndicator' | 'owner'>

const REQUIRED: (keyof Draft)[] = ['objective', 'businessProcess', 'event', 'cause', 'impactDesc', 'owner']

export function RiskForm({ existing }: { existing?: Risk }) {
  const { user, year, orgs, risks, saveRisk, contexts } = useStore()
  const router = useRouter()
  const ctx = contexts.find((c) => c.orgId === user?.orgId && c.year === year)
  const [d, setD] = useState<Draft>(
    existing ?? {
      objective: ctx?.strategicObjective ?? '',
      businessProcess: ctx?.businessProcess ?? '',
      category: 'Risiko Operasional',
      event: '',
      cause: '',
      causeType: 'C',
      impactDesc: '',
      stakeholders: '',
      fraudIndicator: false,
      owner: ctx?.owner ?? '',
    },
  )
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }))

  const submit = async (status: 'draft' | 'aktif') => {
    if (!user) return
    if (status === 'aktif') {
      const e: typeof errors = {}
      REQUIRED.forEach((k) => {
        if (!String(d[k]).trim()) e[k] = 'Wajib diisi'
      })
      if (d.event.trim().length > 0 && d.event.trim().length < 10) e.event = 'Uraikan peristiwa risiko minimal 10 karakter'
      setErrors(e)
      if (Object.keys(e).length) {
        toast.error('Lengkapi isian wajib sebelum menyimpan')
        return
      }
    }
    const org = orgs.find((o) => o.id === user.orgId)
    const count = risks.filter((r) => r.orgId === user.orgId && r.year === year).length + 1
    const now = new Date().toISOString()
    const risk: Risk = existing
      ? { ...existing, ...d, status: existing.status === 'arsip' ? 'arsip' : status, updatedAt: now }
      : {
          ...d,
          id: uid('r'),
          number: `${org?.code ?? 'UNIT'}-${year}-${String(count).padStart(3, '0')}`,
          orgId: user.orgId,
          year,
          status,
          controls: [],
          inherent: null,
          residual: null,
          treated: null,
          evaluation: null,
          rca: null,
          occurrence: { semester1: 0, semester2: 0 },
          createdAt: now,
          updatedAt: now,
        }
    try {
      const saved = await saveRisk(risk, !!existing)
      toast.success(status === 'draft' ? 'Draft risiko disimpan' : `Risiko ${saved.number} disimpan. Lanjutkan ke penilaian inheren.`)
      router.push(`/unit/risk-register/${saved.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan risiko')
    }
  }

  const fraud = isFraud(d.category, d.fraudIndicator)

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Konteks risiko" description="Diambil dari Konteks Manajemen Risiko divisi bila tersedia">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Sasaran / tujuan" htmlFor="objective" required error={errors.objective}>
            <Textarea id="objective" aria-invalid={!!errors.objective} value={d.objective} onChange={(e) => set('objective', e.target.value)} rows={2} />
          </Field>
          <Field label="Proses bisnis" htmlFor="bp" required error={errors.businessProcess}>
            <Textarea id="bp" aria-invalid={!!errors.businessProcess} value={d.businessProcess} onChange={(e) => set('businessProcess', e.target.value)} rows={2} />
          </Field>
        </div>
      </Panel>

      <Panel title="Identifikasi risiko">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Kategori risiko" htmlFor="cat" required>
            <SimpleSelect id="cat" value={d.category} onChange={(v) => set('category', v as RiskCategory)} options={RISK_CATEGORIES} />
          </Field>
          <Field label="Pemilik risiko" htmlFor="owner" required error={errors.owner}>
            <Input id="owner" aria-invalid={!!errors.owner} value={d.owner} onChange={(e) => set('owner', e.target.value)} placeholder="Jabatan pemilik risiko" />
          </Field>
          <Field label="Peristiwa risiko" htmlFor="event" required error={errors.event} hint="Kejadian yang dapat menghambat pencapaian sasaran" className="md:col-span-2">
            <Textarea id="event" aria-invalid={!!errors.event} value={d.event} onChange={(e) => set('event', e.target.value)} rows={2} />
          </Field>
          <Field label="Penyebab" htmlFor="cause" required error={errors.cause}>
            <Textarea id="cause" aria-invalid={!!errors.cause} value={d.cause} onChange={(e) => set('cause', e.target.value)} rows={3} />
          </Field>
          <div className="flex flex-col gap-4">
            <Field label="Sifat penyebab" htmlFor="ct" hint="UC: tidak dapat dikendalikan · C: dapat dikendalikan">
              <SimpleSelect id="ct" value={d.causeType} onChange={(v) => set('causeType', v as 'UC' | 'C')} options={[{ value: 'C', label: 'C – Dapat dikendalikan' }, { value: 'UC', label: 'UC – Tidak dapat dikendalikan' }]} />
            </Field>
            <Field label="Pemangku kepentingan terdampak" htmlFor="sh">
              <Input id="sh" value={d.stakeholders} onChange={(e) => set('stakeholders', e.target.value)} />
            </Field>
          </div>
          <Field label="Dampak" htmlFor="impact" required error={errors.impactDesc} className="md:col-span-2">
            <Textarea id="impact" aria-invalid={!!errors.impactDesc} value={d.impactDesc} onChange={(e) => set('impactDesc', e.target.value)} rows={2} />
          </Field>
          <div className="flex items-start justify-between gap-4 rounded-lg border p-4 md:col-span-2">
            <div className="flex flex-col gap-1">
              <label htmlFor="fraud" className="text-sm font-medium">Indikasi fraud / korupsi</label>
              <p className="text-xs leading-relaxed text-muted-foreground">Aktifkan bila peristiwa berpotensi melibatkan kecurangan, suap, atau penyalahgunaan wewenang.</p>
            </div>
            <Switch id="fraud" checked={d.fraudIndicator} onCheckedChange={(v) => set('fraudIndicator', v)} />
          </div>
          {fraud && (
            <div role="note" className="flex gap-3 rounded-lg border border-lvl-st/30 bg-lvl-st/5 p-4 text-xs leading-relaxed text-foreground md:col-span-2">
              <AlertTriangle className="size-4 shrink-0 text-lvl-st" aria-hidden />
              <p><strong>Zero tolerance.</strong> Risiko fraud/korupsi wajib memiliki minimal satu RTP mitigasi, tidak boleh menggunakan strategi &quot;Menerima Risiko&quot;, dan laporan divisi tidak dapat diajukan sebelum mitigasi tersedia.</p>
            </div>
          )}
        </div>
      </Panel>

      <div className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-xl md:border">
        <Button variant="ghost" onClick={() => router.back()}>Batal</Button>
        <Button variant="outline" onClick={() => submit('draft')}><Save /> Simpan draft</Button>
        <Button className="bg-brand-gradient" onClick={() => submit('aktif')}><Send /> Simpan risiko</Button>
      </div>
    </div>
  )
}
