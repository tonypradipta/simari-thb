'use client'

import { useState } from 'react'
import { Loader2, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, Panel } from '@/components/shared/page-header'
import { RtpStatusBadge } from '@/components/shared/badges'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { SimpleSelect } from '@/components/shared/simple-select'
import { TREATMENT_STRATEGIES, isFraud } from '@/lib/risk-engine'
import { uid, useStore } from '@/lib/store'
import { MONTH_OPTIONS, currentYear, today, datesForMonthRange, formatRtpMonths, monthOfDate } from '@/lib/format'
import { effectiveRtpStatus, rtpTriwulan } from '@/lib/recap'
import type { Risk, Rtp, TreatmentStrategy } from '@/lib/types'
import { useRiskEditable } from '@/hooks/use-risk-editable'

const MAIN_STRATEGIES: TreatmentStrategy[] = ['Mengurangi Dampak', 'Mengurangi Kemungkinan']

const TRIWULAN_OPTIONS = [
  { value: 'I', label: 'Triwulan I (Januari – Maret)', startMonth: 1 },
  { value: 'II', label: 'Triwulan II (April – Juni)', startMonth: 4 },
  { value: 'III', label: 'Triwulan III (Juli – September)', startMonth: 7 },
  { value: 'IV', label: 'Triwulan IV (Oktober – Desember)', startMonth: 10 },
]

/** Jadwal satu triwulan penuh. */
const triwulanSchedule = (year: number, value: string) => {
  const start = TRIWULAN_OPTIONS.find((o) => o.value === value)?.startMonth ?? 1
  const { startDate, endDate } = datesForMonthRange(year, start, start + 2)
  return { startDate, endDate, target: `Triwulan ${value}` }
}

const emptyRtp = (riskId: string): Rtp => ({
  id: '',
  riskId,
  strategy: 'Mengurangi Kemungkinan',
  description: '',
  outputIndicator: '',
  target: '',
  pic: '',
  startDate: today(),
  endDate: `${currentYear()}-12-31`,
  budget: '',
  expectedLevel: 'Rendah',
  approvalRef: '',
  status: 'Belum Dimulai',
})

export function RtpManager({ risk, embedded = false, autoOpen = false, onSaved }: {
  risk: Risk
  /** Versi ringkas di dalam Evaluasi Risiko: tanpa panel, dua strategi utama, jadwal per triwulan. */
  embedded?: boolean
  /** Buka form tambah saat pertama tampil, hanya bila belum ada rencana. */
  autoOpen?: boolean
  onSaved?: (rtp: Rtp) => void | Promise<void>
}) {
  const { rtps, saveRtp, deleteRtp } = useStore()
  const editable = useRiskEditable(risk)
  const list = rtps.filter((t) => t.riskId === risk.id)
  const newForm = (): Rtp => ({
    ...emptyRtp(risk.id),
    ...(embedded ? { ...triwulanSchedule(risk.year, 'I'), pic: risk.evaluation?.responsible || risk.owner } : {}),
  })
  const [form, setForm] = useState<Rtp | null>(() =>
    autoOpen && editable && !list.some((t) => t.status !== 'Dibatalkan') ? newForm() : null,
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Rtp | null>(null)
  const fraud = isFraud(risk.category, risk.fraudIndicator)

  const submit = async () => {
    if (!form) return
    if (fraud && form.strategy === 'Menerima Risiko') {
      return setError('Risiko fraud/korupsi berlaku prinsip zero tolerance: strategi "Menerima Risiko" tidak diperbolehkan.')
    }
    const sm = monthOfDate(form.startDate, 1)
    const em = Math.max(sm, monthOfDate(form.endDate, 12))
    const range = datesForMonthRange(risk.year, sm, em)
    // Jadwal lama dipertahankan persis selama tidak diganti.
    const previous = list.find((t) => t.id === form.id)
    const keepDates = !!previous && previous.startDate === form.startDate && previous.endDate === form.endDate
    const { startDate, endDate } = keepDates ? previous : range
    const target = form.target.trim() || range.label
    if (!form.description.trim() || !form.outputIndicator.trim() || !picTrim(form.pic)) {
      return setError('Perlakuan, uraian, indikator keluaran, jadwal, dan penanggung jawab wajib diisi.')
    }
    if (endDate < startDate) return setError('Bulan selesai tidak boleh sebelum bulan mulai.')
    const rtp: Rtp = {
      ...form,
      description: form.description.trim(),
      outputIndicator: form.outputIndicator.trim(),
      pic: picTrim(form.pic),
      target,
      startDate,
      endDate,
      id: form.id || uid('rtp'),
    }
    setSaving(true)
    try {
      const res = await saveRtp(rtp)
      if (!res.ok) return setError(res.message ?? 'Gagal menyimpan')
      await onSaved?.(rtp)
      toast.success('Rencana pengendalian disimpan')
      setForm(null)
    } finally {
      setSaving(false)
    }
  }

  const openNew = () => {
    setError('')
    setForm(newForm())
  }

  function picTrim(v: string) {
    return v.trim()
  }

  const addButton = editable ? (
    <Button size="sm" className="w-fit" variant={embedded && list.length > 0 ? 'outline' : 'default'} onClick={openNew}>
      <Plus /> Tambah Rencana
    </Button>
  ) : undefined
  const keptStrategy = form?.id ? list.find((t) => t.id === form.id)?.strategy : undefined
  // Strategi lama di luar dua pilihan utama tetap ditawarkan supaya tidak terganti diam-diam.
  const strategies = embedded ? [...new Set([...MAIN_STRATEGIES, ...(keptStrategy ? [keptStrategy] : [])])] : TREATMENT_STRATEGIES

  const content = (
    <>
      <ul className="divide-y">
        {list.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Belum ada rencana pengendalian untuk risiko ini.</li>}
        {list.map((t) => {
          return (
            <li key={t.id} className="flex flex-col gap-2 px-5 py-4 md:flex-row md:items-start md:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-[13px] font-medium leading-snug">{t.description}</span>
                <span className="text-[11px] text-muted-foreground">
                  Perlakuan: {t.strategy} · Jadwal: {formatRtpMonths(t.target, t.startDate, t.endDate)} · Penanggung Jawab: {t.pic}
                </span>
                <span className="text-[11px] text-muted-foreground">Indikator Keluaran: {t.outputIndicator}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <RtpStatusBadge status={effectiveRtpStatus(t)} />
                {editable && (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label="Ubah RTP" onClick={() => { setError(''); setForm(t) }}><Pencil /></Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Hapus RTP"
                      onClick={() => setDeleteTarget(t)}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Ubah Rencana Pengendalian (RTP)' : 'Tambah Rencana Pengendalian (RTP)'}</DialogTitle>
            <DialogDescription>{risk.number} · {risk.event}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Perlakuan" htmlFor="st" required className="md:col-span-2">
                <SimpleSelect id="st" value={form.strategy} onChange={(v) => setForm({ ...form, strategy: v as TreatmentStrategy })} options={strategies.map((s) => ({ value: s, label: fraud && s === 'Menerima Risiko' ? `${s} (tidak diizinkan)` : s }))} />
              </Field>
              <Field label="Uraian" htmlFor="desc" required className="md:col-span-2">
                <Textarea id="desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Uraian rencana tindak pengendalian" />
              </Field>
              <Field label="Indikator Keluaran" htmlFor="oi" required>
                <Input id="oi" value={form.outputIndicator} onChange={(e) => setForm({ ...form, outputIndicator: e.target.value })} placeholder="Masukkan indikator keluaran" />
              </Field>
              {embedded ? (
                <Field label="Jadwal Pelaksanaan" htmlFor="tw" required>
                  <SimpleSelect
                    id="tw"
                    value={rtpTriwulan(form)}
                    onChange={(v) => setForm({ ...form, ...triwulanSchedule(risk.year, v) })}
                    options={TRIWULAN_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                  />
                </Field>
              ) : (
              <>
              <Field label="Bulan Mulai Rencana" htmlFor="sd" required>
                <SimpleSelect
                  id="sd"
                  value={String(monthOfDate(form.startDate, 1))}
                  onChange={(v) => {
                    const sm = Number(v)
                    const em = Math.max(sm, monthOfDate(form.endDate, sm))
                    const range = datesForMonthRange(risk.year, sm, em)
                    setForm({ ...form, startDate: range.startDate, endDate: range.endDate, target: range.label })
                  }}
                  options={MONTH_OPTIONS}
                />
              </Field>
              <Field label="Bulan Selesai Rencana" htmlFor="ed" required>
                <SimpleSelect
                  id="ed"
                  value={String(Math.max(monthOfDate(form.startDate, 1), monthOfDate(form.endDate, 12)))}
                  onChange={(v) => {
                    const sm = monthOfDate(form.startDate, 1)
                    const em = Math.max(sm, Number(v))
                    const range = datesForMonthRange(risk.year, sm, em)
                    setForm({ ...form, startDate: range.startDate, endDate: range.endDate, target: range.label })
                  }}
                  options={MONTH_OPTIONS}
                />
              </Field>
              <Field label="Jadwal (Ringkasan Bulan)" htmlFor="tg" required>
                <Input id="tg" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="Masukkan jadwal pelaksanaan" />
              </Field>
              </>
              )}
              <Field label="Penanggung Jawab" htmlFor="pic" required>
                <Input id="pic" value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} placeholder="Masukkan penanggung jawab" />
              </Field>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={saving} onClick={submit}>{saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Rencana</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Hapus rencana pengendalian?"
        description={deleteTarget ? `"${deleteTarget.description}" akan dihapus dan tidak dapat dikembalikan.` : ''}
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={async () => {
          if (!deleteTarget) return
          const res = await deleteRtp(deleteTarget.id)
          if (res.ok) toast.success('Rencana pengendalian dihapus')
          else toast.error(res.message ?? 'Rencana tidak dapat dihapus')
          setDeleteTarget(null)
        }}
      />
    </>
  )

  if (embedded) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-lg border">{content}</div>
        {addButton}
      </div>
    )
  }

  return (
    <Panel
      title="Rencana Tindak Pengendalian (RTP)"
      description={fraud ? 'Risiko fraud: minimal satu mitigasi wajib, strategi "Menerima Risiko" tidak diizinkan' : 'Tindakan untuk menurunkan tingkat risiko'}
      actions={addButton}
      bodyClassName="p-0"
    >
      {content}
    </Panel>
  )
}
