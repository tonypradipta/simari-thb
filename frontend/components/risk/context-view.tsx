'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, FileText, Loader2, Lock, Save, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field, PageHeader, Panel } from '@/components/shared/page-header'
import { formatDateTime } from '@/lib/format'
import { useOrgName, useStore } from '@/lib/store'
import type { RiskContext } from '@/lib/types'
import { cn } from '@/lib/utils'

type ContextDraft = Omit<RiskContext, 'orgId' | 'year' | 'status' | 'updatedAt'>

const REQUIRED_ON_SUBMIT: (keyof ContextDraft)[] = [
  'owner',
  'ownerPosition',
  'scope',
  'strategicObjective',
  'businessProcess',
]

function buildInitialDraft(existing: RiskContext | undefined, fallbackOwner: string, fallbackPosition: string): ContextDraft {
  return {
    owner: existing?.owner ?? fallbackOwner,
    ownerPosition: existing?.ownerPosition ?? fallbackPosition,
    coordinator: existing?.coordinator ?? '',
    scope: existing?.scope ?? '',
    strategicObjective: existing?.strategicObjective ?? '',
    program: existing?.program ?? '',
    businessProcess: existing?.businessProcess ?? '',
    kpi: existing?.kpi ?? '',
    internalFactors: existing?.internalFactors ?? '',
    externalFactors: existing?.externalFactors ?? '',
    stakeholders: existing?.stakeholders ?? '',
    regulations: existing?.regulations ?? '',
    policies: existing?.policies ?? '',
    sopRefs: existing?.sopRefs ?? '',
  }
}

export function ContextView() {
  const { ready, user, year, contexts, saveContext, isLocked } = useStore()
  const orgName = useOrgName()

  const existing = useMemo(
    () => (user ? contexts.find((c) => c.orgId === user.orgId && c.year === year) : undefined),
    [contexts, user, year],
  )

  const [draft, setDraft] = useState<ContextDraft>(() =>
    buildInitialDraft(existing, user?.name ?? '', user?.position ?? ''),
  )
  const [errors, setErrors] = useState<Partial<Record<keyof ContextDraft, string>>>({})
  const [saving, setSaving] = useState<'draft' | 'diajukan' | null>(null)

  useEffect(() => {
    setDraft(buildInitialDraft(existing, user?.name ?? '', user?.position ?? ''))
    setErrors({})
  }, [existing, user?.name, user?.position, year])

  if (!ready || !user) return null

  const locked = isLocked(user.orgId, year)
  const set = <K extends keyof ContextDraft>(key: K, value: ContextDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: undefined }))
    }
  }

  const filledCount = Object.values(draft).filter((v) => v.trim().length > 0).length
  const totalFields = Object.keys(draft).length

  const submit = async (status: 'draft' | 'diajukan') => {
    if (locked) return
    if (status === 'diajukan') {
      const nextErrors: Partial<Record<keyof ContextDraft, string>> = {}
      REQUIRED_ON_SUBMIT.forEach((key) => {
        if (!draft[key].trim()) nextErrors[key] = 'Wajib diisi sebelum mengajukan konteks'
      })
      setErrors(nextErrors)
      if (Object.keys(nextErrors).length > 0) {
        toast.error('Lengkapi seluruh isian wajib sebelum mengajukan konteks')
        return
      }
    }

    setSaving(status)
    try {
      await saveContext({
        orgId: user.orgId,
        year,
        ...draft,
        status,
        updatedAt: new Date().toISOString(),
      })
      toast.success(
        status === 'draft'
          ? 'Draft konteks manajemen risiko disimpan'
          : 'Konteks manajemen risiko berhasil diajukan',
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan konteks manajemen risiko')
    } finally {
      setSaving(null)
    }
  }

  const statusBadge = existing ? (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
        existing.status === 'diajukan'
          ? 'bg-risk-r/15 text-risk-r'
          : 'bg-muted text-muted-foreground',
      )}
    >
      {existing.status === 'diajukan' ? <CheckCircle2 className="size-3.5" aria-hidden /> : <FileText className="size-3.5" aria-hidden />}
      {existing.status === 'diajukan' ? 'Diajukan' : 'Draft'}
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full bg-risk-t/12 px-2.5 py-0.5 text-[11px] font-medium text-risk-t">
      Belum Diisi
    </span>
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Konteks Manajemen Risiko"
        description={`${orgName(user.orgId)} – Periode ${year}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {statusBadge}
            <Button variant="outline" size="sm" render={<Link href="/unit/risk-register/baru" />}>
              Tambah Risiko <ArrowRight />
            </Button>
          </div>
        }
      />

      {locked && (
        <p className="flex items-center gap-2 rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          <Lock className="size-4 shrink-0" aria-hidden />
          Laporan divisi periode {year} telah disetujui/dikunci. Konteks manajemen risiko hanya dapat dibaca. Hubungi Super Admin untuk membuka kembali bila perlu perubahan.
        </p>
      )}

      <div className="grid gap-3 rounded-xl border bg-card px-5 py-3.5 text-xs md:grid-cols-3 md:items-center">
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">Kelengkapan isian</span>
          <span className="font-semibold tabular-nums text-foreground">
            {filledCount} / {totalFields} kolom terisi
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] text-muted-foreground">Pembaruan terakhir</span>
          <span className="font-medium text-foreground">
            {existing?.updatedAt ? formatDateTime(existing.updatedAt) : 'Belum pernah disimpan'}
          </span>
        </div>
        <div className="text-[11px] leading-relaxed text-muted-foreground">
          Sasaran strategis, proses bisnis, dan pemilik risiko pada halaman ini otomatis mengisi formulir Risk Register baru.
        </div>
      </div>

      <Panel
        title="Identitas & Ruang Lingkup Divisi"
        description="Penanggung jawab manajemen risiko dan batasan penerapan pada divisi"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Pemilik risiko" htmlFor="ctx-owner" required error={errors.owner}>
            <Input
              id="ctx-owner"
              disabled={locked}
              value={draft.owner}
              onChange={(e) => set('owner', e.target.value)}
              placeholder="Nama pemilik risiko"
              aria-invalid={!!errors.owner}
            />
          </Field>
          <Field label="Jabatan pemilik risiko" htmlFor="ctx-owner-pos" required error={errors.ownerPosition}>
            <Input
              id="ctx-owner-pos"
              disabled={locked}
              value={draft.ownerPosition}
              onChange={(e) => set('ownerPosition', e.target.value)}
              placeholder="mis. Kepala Bagian Distribusi"
              aria-invalid={!!errors.ownerPosition}
            />
          </Field>
          <Field
            label="Koordinator manajemen risiko"
            htmlFor="ctx-coord"
            hint="Pejabat/staf yang mengoordinasikan penyusunan risk register divisi"
            className="md:col-span-2"
          >
            <Input
              id="ctx-coord"
              disabled={locked}
              value={draft.coordinator}
              onChange={(e) => set('coordinator', e.target.value)}
              placeholder="Nama & jabatan koordinator"
            />
          </Field>
          <Field
            label="Ruang lingkup"
            htmlFor="ctx-scope"
            required
            error={errors.scope}
            className="md:col-span-2"
          >
            <Textarea
              id="ctx-scope"
              rows={2}
              disabled={locked}
              value={draft.scope}
              onChange={(e) => set('scope', e.target.value)}
              placeholder="Cakupan proses, layanan, atau wilayah operasional yang dikelola risikonya"
              aria-invalid={!!errors.scope}
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title="Sasaran, Program & Proses Bisnis"
        description="Acuan sasaran divisi dan proses bisnis utama untuk identifikasi risiko"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Sasaran strategis"
            htmlFor="ctx-obj"
            required
            error={errors.strategicObjective}
          >
            <Textarea
              id="ctx-obj"
              rows={3}
              disabled={locked}
              value={draft.strategicObjective}
              onChange={(e) => set('strategicObjective', e.target.value)}
              placeholder="Sasaran utama divisi pada periode berjalan"
              aria-invalid={!!errors.strategicObjective}
            />
          </Field>
          <Field label="Program / kegiatan utama" htmlFor="ctx-prog">
            <Textarea
              id="ctx-prog"
              rows={3}
              disabled={locked}
              value={draft.program}
              onChange={(e) => set('program', e.target.value)}
              placeholder="Program kerja atau inisiatif strategis divisi"
            />
          </Field>
          <Field
            label="Proses bisnis"
            htmlFor="ctx-bp"
            required
            error={errors.businessProcess}
            hint="Pisahkan beberapa proses bisnis dengan titik koma (;)"
          >
            <Textarea
              id="ctx-bp"
              rows={3}
              disabled={locked}
              value={draft.businessProcess}
              onChange={(e) => set('businessProcess', e.target.value)}
              placeholder="mis. Distribusi air bersih; Pemeliharaan jaringan; Pengendalian kehilangan air"
              aria-invalid={!!errors.businessProcess}
            />
          </Field>
          <Field label="Indikator kinerja utama (KPI)" htmlFor="ctx-kpi">
            <Textarea
              id="ctx-kpi"
              rows={3}
              disabled={locked}
              value={draft.kpi}
              onChange={(e) => set('kpi', e.target.value)}
              placeholder="Target KPI atau standar layanan divisi"
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title="Faktor Konteks & Pemangku Kepentingan"
        description="Lingkungan internal, eksternal, dan pihak terkait yang memengaruhi pencapaian sasaran"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Faktor internal"
            htmlFor="ctx-int"
            hint="Sumber daya manusia, kondisi aset/infrastruktur, sistem informasi, anggaran"
          >
            <Textarea
              id="ctx-int"
              rows={3}
              disabled={locked}
              value={draft.internalFactors}
              onChange={(e) => set('internalFactors', e.target.value)}
              placeholder="Kekuatan dan kelemahan internal divisi"
            />
          </Field>
          <Field
            label="Faktor eksternal"
            htmlFor="ctx-ext"
            hint="Regulasi pemerintah, cuaca/iklim, vendor/kontraktor, kondisi pelanggan"
          >
            <Textarea
              id="ctx-ext"
              rows={3}
              disabled={locked}
              value={draft.externalFactors}
              onChange={(e) => set('externalFactors', e.target.value)}
              placeholder="Peluang dan ancaman eksternal"
            />
          </Field>
          <Field label="Pemangku kepentingan" htmlFor="ctx-sh" className="md:col-span-2">
            <Textarea
              id="ctx-sh"
              rows={2}
              disabled={locked}
              value={draft.stakeholders}
              onChange={(e) => set('stakeholders', e.target.value)}
              placeholder="Pelanggan, pemerintah daerah, regulator, mitra kerja, SPI, dll."
            />
          </Field>
        </div>
      </Panel>

      <Panel
        title="Dasar Hukum & Referensi Tata Kelola"
        description="Regulasi, kebijakan perusahaan, dan SOP yang berlaku pada divisi"
      >
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Peraturan perundang-undangan" htmlFor="ctx-reg">
            <Textarea
              id="ctx-reg"
              rows={3}
              disabled={locked}
              value={draft.regulations}
              onChange={(e) => set('regulations', e.target.value)}
              placeholder="PP, Permendagri, Perda, atau standar teknis terkait"
            />
          </Field>
          <Field label="Kebijakan & pedoman" htmlFor="ctx-pol">
            <Textarea
              id="ctx-pol"
              rows={3}
              disabled={locked}
              value={draft.policies}
              onChange={(e) => set('policies', e.target.value)}
              placeholder="Pedoman Manajemen Risiko, SK Direksi, kebijakan internal"
            />
          </Field>
          <Field label="Referensi SOP" htmlFor="ctx-sop">
            <Textarea
              id="ctx-sop"
              rows={3}
              disabled={locked}
              value={draft.sopRefs}
              onChange={(e) => set('sopRefs', e.target.value)}
              placeholder="Kode dan judul SOP operasional divisi"
            />
          </Field>
        </div>
      </Panel>

      {!locked && (
        <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:mx-0 md:rounded-xl md:border">
          <Button
            variant="outline"
            disabled={saving !== null}
            onClick={() => submit('draft')}
          >
            {saving === 'draft' ? <Loader2 className="animate-spin" /> : <Save />} Simpan draft
          </Button>
          <Button
            className="bg-brand-gradient"
            disabled={saving !== null}
            onClick={() => submit('diajukan')}
          >
            {saving === 'diajukan' ? <Loader2 className="animate-spin" /> : <Send />} Ajukan konteks
          </Button>
        </div>
      )}
    </div>
  )
}
