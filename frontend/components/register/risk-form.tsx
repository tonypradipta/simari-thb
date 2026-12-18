'use client'

import { isYearNotOpened } from '@/lib/recap'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ExternalLink, Pencil, Save, Send, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Field, InfoRow, Panel } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { uid, useOrgName, useStore } from '@/lib/store'
import type { Risk, RiskCategory } from '@/lib/types'

type Draft = Pick<
  Risk,
  'objective' | 'businessProcess' | 'category' | 'event' | 'cause' | 'causeType' | 'impactDesc' | 'stakeholders' | 'fraudIndicator' | 'fraudScenario' | 'owner'
>

const REQUIRED: (keyof Draft)[] = ['objective', 'businessProcess', 'event', 'impactDesc', 'owner']

interface ContextPreset {
  id: string
  label: string
  objective: string
  businessProcess: string
  unit: string
}

export function RiskForm({ existing, onClose }: { existing?: Risk; /** Menutup form ubah setelah disimpan atau dibatalkan. */ onClose?: () => void }) {
  const { user, year, orgs, risks, saveRisk, contexts, periods, isLocked } = useStore()
  // Form ubah hanya muncul bila risikonya dapat diubah; form baru dapat dibuka langsung lewat alamatnya.
  const addLocked = !existing && !!user && isLocked(user.orgId, year)
  const orgName = useOrgName()
  const router = useRouter()

  const ctx = contexts.find((c) => c.orgId === user?.orgId && c.year === year)
  const fallbackUnit = ctx?.ownerPosition || (user ? orgName(user.orgId) : '')

  const contextPresets = useMemo<ContextPreset[]>(() => {
    if (!ctx) return []
    const strItems = (ctx.strategicItems ?? []).filter((s) => s.name.trim())
    const bpItems = (ctx.businessProcessItems ?? []).filter((b) => b.name.trim())

    if (bpItems.length > 0) {
      return bpItems.map((bp, idx) => {
        const matchedStr = strItems[idx] ?? strItems.find((s) => s.unit && s.unit === bp.unit) ?? strItems[0]
        const rawUnit = bp.unit || matchedStr?.unit || fallbackUnit
        return {
          id: `bp-${idx}`,
          label: `${idx + 1}. ${bp.name}`,
          objective: matchedStr?.name ?? ctx.strategicObjective ?? bp.name,
          businessProcess: bp.name,
          unit: rawUnit.split(/[\n;]+/).map((s) => s.trim()).filter(Boolean).join(', '),
        }
      })
    }

    if (strItems.length > 0) {
      return strItems.map((s, idx) => ({
        id: `str-${idx}`,
        label: `${idx + 1}. ${s.name}`,
        objective: s.name,
        businessProcess: ctx.businessProcess || s.name,
        unit: (s.unit || fallbackUnit).split(/[\n;]+/).map((v) => v.trim()).filter(Boolean).join(', '),
      }))
    }

    if (ctx.businessProcess || ctx.strategicObjective) {
      return [
        {
          id: 'legacy-0',
          label: ctx.businessProcess || ctx.strategicObjective,
          objective: ctx.strategicObjective,
          businessProcess: ctx.businessProcess,
          unit: fallbackUnit,
        },
      ]
    }

    return []
  }, [ctx, fallbackUnit])

  const stakeholderSuggestions = useMemo(() => {
    const items = (ctx?.stakeholderItems ?? []).map((s) => s.name.trim()).filter(Boolean)
    if (items.length > 0) return items
    return (ctx?.stakeholders ?? '')
      .split(/[;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }, [ctx])

  const initialPreset = !existing ? contextPresets[0] : undefined

  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset?.id ?? '')
  const [d, setD] = useState<Draft>(() =>
    existing
      ? {
          objective: existing.objective,
          businessProcess: existing.businessProcess,
          category: existing.category,
          event: existing.event,
          cause: existing.cause,
          causeType: existing.causeType,
          impactDesc: existing.impactDesc,
          stakeholders: existing.stakeholders,
          fraudIndicator: existing.fraudIndicator,
          fraudScenario: existing.fraudScenario ?? '',
          owner: existing.owner,
        }
      : {
          objective: initialPreset?.objective ?? ctx?.strategicObjective ?? '',
          businessProcess: initialPreset?.businessProcess ?? ctx?.businessProcess ?? '',
          category: 'Risiko Operasional',
          event: '',
          cause: '',
          causeType: 'C',
          impactDesc: '',
          stakeholders: '',
          fraudIndicator: false,
          fraudScenario: '',
          owner: initialPreset?.unit ?? fallbackUnit,
        },
  )

  useEffect(() => {
    if (existing || selectedPresetId || contextPresets.length === 0) return
    const first = contextPresets[0]
    setSelectedPresetId(first.id)
    setD((prev) => ({
      ...prev,
      objective: prev.objective || first.objective,
      businessProcess: prev.businessProcess || first.businessProcess,
      owner: prev.owner || first.unit,
    }))
  }, [contextPresets, existing, selectedPresetId])

  const [editAuto, setEditAuto] = useState(false)
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((p) => ({ ...p, [k]: v }))
    // Tetap terbuka selama diketik, walau isiannya sudah tidak kosong lagi.
    if (k === 'objective' || k === 'businessProcess' || k === 'owner') setEditAuto(true)
    if (errors[k]) {
      setErrors((prev) => ({ ...prev, [k]: undefined }))
    }
  }

  const applyPreset = (presetId: string) => {
    setSelectedPresetId(presetId)
    const preset = contextPresets.find((p) => p.id === presetId)
    if (!preset) return
    setD((prev) => ({
      ...prev,
      objective: preset.objective,
      businessProcess: preset.businessProcess,
      owner: preset.unit,
    }))
    setErrors((prev) => ({ ...prev, objective: undefined, businessProcess: undefined, owner: undefined }))
  }

  const appendStakeholder = (name: string) => {
    const existingList = d.stakeholders
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (existingList.includes(name)) return
    set('stakeholders', [...existingList, name].join(', '))
  }

  const org = orgs.find((o) => o.id === user?.orgId)
  const nextNumberPreview = useMemo(() => {
    if (existing) return existing.number
    // Lanjut dari nomor terbesar, karena risiko di tengah urutan bisa sudah dihapus.
    const next = Math.max(0, ...risks.filter((r) => r.orgId === user?.orgId && r.year === year).map((r) => Number(/-(\d+)$/.exec(r.number)?.[1] ?? 0))) + 1
    return `${org?.code ?? 'UNIT'}-${year}-${String(next).padStart(3, '0')}`
  }, [existing, org?.code, risks, user?.orgId, year])

  const submit = async (status: 'draft' | 'aktif') => {
    if (!user) return
    if (status === 'aktif') {
      const e: typeof errors = {}
      REQUIRED.forEach((k) => {
        if (!String(d[k] ?? '').trim()) e[k] = 'Wajib diisi'
      })
      if (d.event.trim().length > 0 && d.event.trim().length < 10) e.event = 'Uraikan pernyataan risiko minimal 10 karakter'
      setErrors(e)
      if (Object.keys(e).length) {
        toast.error('Lengkapi isian wajib sebelum menyimpan')
        return
      }
    }
    const now = new Date().toISOString()
    const hasFraud = isFraud(d.category, d.fraudIndicator)
    const risk: Risk = existing
      ? {
          ...existing,
          ...d,
          fraudScenario: hasFraud ? (d.fraudScenario ?? '').trim() : '',
          status: existing.status === 'arsip' ? 'arsip' : status,
          updatedAt: now,
        }
      : {
          ...d,
          fraudScenario: hasFraud ? (d.fraudScenario ?? '').trim() : '',
          id: uid('r'),
          number: nextNumberPreview,
          orgId: user.orgId,
          year,
          status,
          controls: [],
          inherent: null,
          residual: null,
          treated: null,
          evaluation: null,
          rca: null,
          occurrence: { triwulan: [0, 0, 0, 0] },
          createdAt: now,
          updatedAt: now,
        }
    setSaving(true)
    try {
      const saved = await saveRisk(risk, !!existing)
      if (existing && onClose) {
        toast.success(`Perubahan risiko ${saved.number} disimpan`)
        onClose()
        return
      }
      toast.success(status === 'draft' ? 'Draft risiko disimpan' : `Risiko ${saved.number} disimpan. Lanjutkan ke RCA.`)
      router.push(`/unit/risk-register/${saved.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan risiko')
    } finally {
      setSaving(false)
    }
  }

  const fraud = isFraud(d.category, d.fraudIndicator)
  // Isian dari Konteks diringkas selama sudah lengkap; dibuka bila ada yang kosong atau pengguna ingin mengubahnya.
  const showAutoFields = editAuto || [d.objective, d.businessProcess, d.owner].some((v) => !v.trim())

  return (
    <div className="flex flex-col gap-5">
      <Panel
        title="Sasaran & Proses Bisnis"
        description="Terisi otomatis dari Konteks Manajemen Risiko"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-muted px-2.5 py-1 tabular-nums text-xs font-semibold text-brand">
              No. {nextNumberPreview}
            </span>
            <Button variant="outline" size="sm" render={<Link href="/unit/konteks" />}>
              Kelola Konteks MR <ExternalLink className="size-3.5" />
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          {contextPresets.length > 0 ? (
            <div className="rounded-lg border border-brand/20 bg-pale/50 p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-brand">
                <Sparkles className="size-3.5" aria-hidden />
                <span>Risiko ini terkait proses bisnis yang mana?</span>
              </div>
              <SimpleSelect
                id="ctx-preset"
                value={selectedPresetId}
                placeholder="Pilih item dari Konteks Manajemen Risiko..."
                onChange={applyPreset}
                options={contextPresets.map((p) => ({ value: p.id, label: p.label }))}
              />
            </div>
          ) : (
            <p className="rounded-lg border border-dashed px-3.5 py-2.5 text-xs text-muted-foreground">
              Data Konteks Manajemen Risiko belum diisi untuk periode {year}. Anda tetap dapat mengisi manual di bawah atau melengkapinya di{' '}
              <Link href="/unit/konteks" className="font-semibold text-brand underline">Konteks Manajemen Risiko</Link>.
            </p>
          )}

          {!showAutoFields ? (
            <div className="flex items-start justify-between gap-4">
              <dl className="grid flex-1 gap-4 md:grid-cols-3">
                <InfoRow label="Sasaran Strategis">{d.objective}</InfoRow>
                <InfoRow label="Proses Bisnis">{d.businessProcess}</InfoRow>
                <InfoRow label="Unit / Bagian">{d.owner}</InfoRow>
              </dl>
              <Button type="button" variant="ghost" size="sm" onClick={() => setEditAuto(true)}><Pencil /> Ubah</Button>
            </div>
          ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Sasaran Strategis" htmlFor="objective" required error={errors.objective} hint="Otomatis terisi dari Konteks MR">
              <Textarea id="objective" aria-invalid={!!errors.objective} value={d.objective} onChange={(e) => set('objective', e.target.value)} rows={2} />
            </Field>
            <Field label="Proses Bisnis" htmlFor="bp" required error={errors.businessProcess} hint="Otomatis terisi dari Konteks MR">
              <Textarea id="bp" aria-invalid={!!errors.businessProcess} value={d.businessProcess} onChange={(e) => set('businessProcess', e.target.value)} rows={2} />
            </Field>
            <Field
              label="Unit / Bagian (Pemilik Risiko)"
              htmlFor="owner"
              required
              error={errors.owner}
              hint="Otomatis terisi dari Unit/Bagian pada Konteks MR"
              className="md:col-span-2"
            >
              <Input id="owner" aria-invalid={!!errors.owner} value={d.owner} onChange={(e) => set('owner', e.target.value)} placeholder="Masukkan nama pemilik risiko / jabatan" />
            </Field>
          </div>
          )}
        </div>
      </Panel>

      <Panel
        title="Identifikasi Risiko"
        description="Penyebab risiko diisi setelah ini, melalui menu RCA"
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Kategori Risiko" htmlFor="cat" required>
            <SimpleSelect id="cat" value={d.category} onChange={(v) => set('category', v as RiskCategory)} options={RISK_CATEGORIES} />
          </Field>

          <Field label="UC / C (Sifat Penyebab)" htmlFor="ct" required>
            <SimpleSelect
              id="ct"
              value={d.causeType}
              onChange={(v) => set('causeType', v as 'UC' | 'C')}
              options={[
                { value: 'C', label: 'C – Dapat dikendalikan (Controllable)' },
                { value: 'UC', label: 'UC – Tidak dapat dikendalikan (Uncontrollable)' },
              ]}
            />
          </Field>

          <Field label="Pernyataan Risiko" htmlFor="event" required error={errors.event} hint="Kejadian yang dapat menghambat pencapaian sasaran" className="md:col-span-2">
            <Textarea id="event" aria-invalid={!!errors.event} value={d.event} onChange={(e) => set('event', e.target.value)} rows={2} placeholder="Masukkan pernyataan risiko" />
          </Field>

          <Field label="Dampak" htmlFor="impact" required error={errors.impactDesc} hint="Akibat yang ditimbulkan apabila risiko terjadi">
            <Textarea id="impact" aria-invalid={!!errors.impactDesc} value={d.impactDesc} onChange={(e) => set('impactDesc', e.target.value)} rows={3} placeholder="Masukkan dampak risiko" />
          </Field>

          <Field label="Pihak yang Terkena" htmlFor="sh" hint="Pilih cepat dari Pemangku Kepentingan Konteks MR atau ketik manual">
            <div className="flex flex-col gap-2">
              <Input id="sh" value={d.stakeholders} onChange={(e) => set('stakeholders', e.target.value)} placeholder="Masukkan pihak yang terkena dampak" />
              {stakeholderSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {stakeholderSuggestions.slice(0, 6).map((sh) => (
                    <button
                      key={sh}
                      type="button"
                      onClick={() => appendStakeholder(sh)}
                      className="rounded-full border bg-muted/60 px-2.5 py-0.5 text-[11px] text-foreground transition-colors hover:border-brand hover:bg-pale"
                    >
                      + {sh}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Field>

          <div className="flex flex-col gap-3 rounded-lg border p-4 md:col-span-2">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="fraud" className="text-sm font-medium">Indikasi Fraud / Korupsi</label>
                <p className="text-xs leading-relaxed text-muted-foreground">Aktifkan bila peristiwa berpotensi melibatkan kecurangan, suap, atau penyalahgunaan wewenang.</p>
              </div>
              <Switch
                id="fraud"
                checked={d.fraudIndicator}
                onCheckedChange={(v) =>
                  setD((p) => ({
                    ...p,
                    fraudIndicator: v,
                    ...(!v && p.category !== 'Risiko Fraud/Korupsi' ? { fraudScenario: '' } : {}),
                  }))
                }
              />
            </div>

            <Field
              label="Skenario Fraud"
              htmlFor="fraud-scenario"
              hint={fraud ? 'Uraikan kemungkinan modus atau skenario fraud yang dapat terjadi' : 'Aktifkan Indikasi Fraud / Korupsi terlebih dahulu untuk mengisi skenario'}
            >
              <Textarea
                id="fraud-scenario"
                rows={2}
                disabled={!fraud}
                value={fraud ? (d.fraudScenario ?? '') : ''}
                onChange={(e) => set('fraudScenario', e.target.value)}
                placeholder={fraud ? 'Uraikan kemungkinan modus/skenario fraud' : 'Kolom nonaktif karena Indikasi Fraud tidak diaktifkan'}
              />
            </Field>
          </div>

          {fraud && (
            <div role="note" className="flex gap-3 rounded-lg border border-lvl-st/30 bg-lvl-st/5 p-4 text-xs leading-relaxed text-foreground md:col-span-2">
              <AlertTriangle className="size-4 shrink-0 text-lvl-st" aria-hidden />
              <p><strong>Zero tolerance.</strong> Risiko fraud/korupsi wajib memiliki minimal satu RTP mitigasi, tidak boleh menggunakan strategi &quot;Menerima Risiko&quot;, dan laporan divisi tidak dapat diajukan sebelum mitigasi tersedia.</p>
            </div>
          )}
        </div>
      </Panel>

      {addLocked && !isYearNotOpened(periods, year) && (
        <p role="note" className="rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          {`Risiko baru tidak dapat ditambahkan karena laporan ${year} sudah diajukan/disetujui atau periode sudah ditutup.`}
        </p>
      )}

      <div className="sticky bottom-16 z-20 -mx-3 flex flex-wrap justify-end gap-2 border-t bg-background/95 px-3 py-3 backdrop-blur-md sm:-mx-5 sm:px-5 md:mx-0 md:rounded-xl md:border lg:bottom-0">
        <Button variant="ghost" onClick={() => (onClose ? onClose() : router.back())}>Batal</Button>
        <Button variant="outline" disabled={saving || addLocked} onClick={() => submit('draft')}><Save /> Simpan draft</Button>
        <Button className="bg-brand-gradient" disabled={saving || addLocked} onClick={() => submit('aktif')}><Send /> Simpan risiko</Button>
      </div>
    </div>
  )
}
