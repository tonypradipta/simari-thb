'use client'

import { isYearNotOpened } from '@/lib/recap'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, ChevronDown, Download, FileText, Loader2, Lock, Plus, Printer, Save, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SimpleSelect } from '@/components/shared/simple-select'
import { Field, PageHeader, Panel } from '@/components/shared/page-header'
import { downloadCsv } from '@/lib/export/csv'
import { formatDateTime } from '@/lib/format'
import { descendantIds, uid, useOrgName, useStore } from '@/lib/store'
import type { ContextStakeholderItem, ContextUnitItem, RiskContext } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ContextDraft {
  owner: string
  ownerPosition: string
  coordinator: string
  coordinatorPosition: string
  riskAppetite: string
  strategicItems: ContextUnitItem[]
  businessProcessItems: ContextUnitItem[]
  stakeholderItems: ContextStakeholderItem[]
  scope: string
  program: string
  kpi: string
  internalFactors: string
  externalFactors: string
  regulations: string
  policies: string
  sopRefs: string
}

const STAKEHOLDER_CATEGORIES = ['Internal', 'Eksternal', 'Internal dan Eksternal']

function parseSelectedUnits(value: string): string[] {
  return value
    .split(/[\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function MultiUnitSelect({
  id,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string
  value: string
  options: { value: string; label: string }[]
  disabled?: boolean
  onChange: (nextValue: string) => void
}) {
  const selected = parseSelectedUnits(value)
  const toggle = (itemValue: string) => {
    const exists = selected.includes(itemValue)
    const next = exists ? selected.filter((v) => v !== itemValue) : [...selected, itemValue]
    onChange(next.join('\n'))
  }

  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label="Pilih satu atau lebih Bidang / Sub Bidang"
            className={cn(
              'flex min-h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-2.5 py-1.5 text-left text-sm transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
            )}
          />
        }
      >
        <div className="flex min-w-0 flex-1 flex-wrap gap-1">
          {selected.length === 0 ? (
            <span className="text-muted-foreground">Pilih Bidang / Sub Bidang...</span>
          ) : (
            selected.map((unit) => (
              <span
                key={unit}
                className="inline-flex max-w-full items-center gap-1 rounded-md bg-pale px-2 py-0.5 text-[11px] font-medium text-brand"
              >
                <span className="truncate">{unit}</span>
                {!disabled && (
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Hapus ${unit}`}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      toggle(unit)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        toggle(unit)
                      }
                    }}
                    className="rounded-xs p-0.5 text-brand/70 hover:bg-brand/15 hover:text-brand"
                  >
                    <X className="size-3" />
                  </span>
                )}
              </span>
            ))
          )}
        </div>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) min-w-64 p-1.5">
        <div className="mb-1 flex items-center justify-between border-b px-2 py-1 text-[11px] text-muted-foreground">
          <span>Pilih 1 atau lebih unit ({selected.length} dipilih)</span>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="font-medium text-brand hover:underline"
            >
              Reset
            </button>
          )}
        </div>
        <div className="max-h-60 overflow-y-auto py-0.5">
          {options.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-muted-foreground">Tidak ada opsi bidang.</p>
          ) : (
            options.map((opt) => {
              const checked = selected.includes(opt.value)
              return (
                <label
                  key={opt.value}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors hover:bg-accent',
                    checked && 'bg-pale/70 font-medium text-foreground',
                  )}
                >
                  <Checkbox checked={checked} onCheckedChange={() => toggle(opt.value)} />
                  <span className="leading-snug">{opt.label}</span>
                </label>
              )
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function parseUnitItems(
  items: ContextUnitItem[] | undefined,
  legacyText: string | undefined,
  defaultUnit: string,
  prefix: string,
): ContextUnitItem[] {
  if (items && items.length > 0) {
    return items.map((item, idx) => ({
      id: item.id || `${prefix}-${idx + 1}`,
      name: item.name ?? '',
      unit: item.unit ?? defaultUnit,
    }))
  }
  const parts = (legacyText ?? '')
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length > 0) {
    return parts.map((name, idx) => ({ id: `${prefix}-${idx + 1}`, name, unit: defaultUnit }))
  }
  return [{ id: `${prefix}-1`, name: '', unit: defaultUnit }]
}

function parseStakeholderItems(
  items: ContextStakeholderItem[] | undefined,
  legacyText: string | undefined,
): ContextStakeholderItem[] {
  if (items && items.length > 0) {
    return items.map((item, idx) => ({
      id: item.id || `sh-${idx + 1}`,
      name: item.name ?? '',
      category: item.category || 'Internal',
    }))
  }
  const parts = (legacyText ?? '')
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (parts.length > 0) {
    return parts.map((name, idx) => ({ id: `sh-${idx + 1}`, name, category: 'Internal dan Eksternal' }))
  }
  return [{ id: 'sh-1', name: '', category: 'Internal' }]
}

function buildInitialDraft(
  existing: RiskContext | undefined,
  fallbackOwner: string,
  fallbackPosition: string,
  fallbackUnit: string,
): ContextDraft {
  const unitFallback = fallbackUnit || existing?.ownerPosition || fallbackPosition
  return {
    owner: existing?.owner ?? fallbackOwner,
    ownerPosition: existing?.ownerPosition ?? fallbackPosition,
    coordinator: existing?.coordinator ?? '',
    coordinatorPosition: existing?.coordinatorPosition ?? '',
    riskAppetite: existing?.riskAppetite ?? '10',
    strategicItems: parseUnitItems(existing?.strategicItems, existing?.strategicObjective, unitFallback, 'str'),
    businessProcessItems: parseUnitItems(existing?.businessProcessItems, existing?.businessProcess, unitFallback, 'bp'),
    stakeholderItems: parseStakeholderItems(existing?.stakeholderItems, existing?.stakeholders),
    scope: existing?.scope ?? '',
    program: existing?.program ?? '',
    kpi: existing?.kpi ?? '',
    internalFactors: existing?.internalFactors ?? '',
    externalFactors: existing?.externalFactors ?? '',
    regulations: existing?.regulations ?? '',
    policies: existing?.policies ?? '',
    sopRefs: existing?.sopRefs ?? '',
  }
}

export function ContextView() {
  const { ready, user, orgs, year, periods, contexts, saveContext, isLocked, logExport } = useStore()
  const orgName = useOrgName()

  const existing = useMemo(
    () => (user ? contexts.find((c) => c.orgId === user.orgId && c.year === year) : undefined),
    [contexts, user, year],
  )

  const unitLabel = user ? orgName(user.orgId) : ''

  const unitOptions = useMemo(() => {
    if (!user) return [] as { value: string; label: string }[]
    const userOrg = orgs.find((o) => o.id === user.orgId)
    let scopedOrgs = orgs
    if (user.role === 'superadmin') {
      scopedOrgs = orgs.filter((o) => o.active && ['bagian', 'cabang', 'seksi'].includes(o.type))
    } else if (userOrg) {
      const ids = descendantIds(orgs, userOrg.id)
      const extras =
        userOrg.type === 'cabang' && userOrg.parentId === 'bid-cabang'
          ? orgs.filter((o) => o.active && o.parentId === 'bid-cabang' && o.type === 'seksi').map((o) => o.id)
          : []
      const allowed = new Set([...ids, ...extras])
      scopedOrgs = orgs.filter((o) => o.active && allowed.has(o.id))
    }
    const seen = new Set<string>()
    return scopedOrgs
      .filter((o) => {
        if (seen.has(o.name)) return false
        seen.add(o.name)
        return true
      })
      .map((o) => ({ value: o.name, label: o.name }))
  }, [orgs, user])

  const optionsForUnit = (currentValue: string) => {
    const selected = parseSelectedUnits(currentValue)
    const missing = selected.filter((s) => !unitOptions.some((o) => o.value === s))
    if (missing.length === 0) return unitOptions
    return [...unitOptions, ...missing.map((m) => ({ value: m, label: m }))]
  }

  const contextLocked = user ? isLocked(user.orgId, year) : true
  const accountName = user?.name ?? ''
  const accountPosition = user?.position ?? ''
  // Pemilik Risiko mengikuti akun divisi; konteks yang terkunci tetap memakai nama saat diajukan.
  const ownerFollowsAccount = user?.role === 'user' && !contextLocked
  const initialDraft = (): ContextDraft => {
    const base = buildInitialDraft(existing, accountName, accountPosition, unitLabel)
    return ownerFollowsAccount ? { ...base, owner: accountName, ownerPosition: accountPosition } : base
  }

  const [draft, setDraft] = useState<ContextDraft>(() =>
    initialDraft(),
  )
  const [tab, setTab] = useState<'input' | 'luaran'>('input')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<'draft' | 'diajukan' | null>(null)

  useEffect(() => {
    setDraft(initialDraft())
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing, accountName, accountPosition, ownerFollowsAccount, unitLabel, year])

  if (!ready || !user) return null

  const locked = contextLocked

  const setField = <K extends keyof ContextDraft>(key: K, value: ContextDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }))
    }
  }

  const updateUnitItem = (
    listKey: 'strategicItems' | 'businessProcessItems',
    id: string,
    patch: Partial<ContextUnitItem>,
  ) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: prev[listKey].map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }))
    if (errors[listKey]) setErrors((prev) => ({ ...prev, [listKey]: '' }))
  }

  const addUnitItem = (listKey: 'strategicItems' | 'businessProcessItems', prefix: string) => {
    const defaultUnit = unitOptions[0]?.value || unitLabel || draft.ownerPosition
    setDraft((prev) => ({
      ...prev,
      [listKey]: [...prev[listKey], { id: uid(prefix), name: '', unit: defaultUnit }],
    }))
  }

  const removeUnitItem = (listKey: 'strategicItems' | 'businessProcessItems', id: string) => {
    setDraft((prev) => ({
      ...prev,
      [listKey]: prev[listKey].length > 1 ? prev[listKey].filter((item) => item.id !== id) : prev[listKey],
    }))
  }

  const updateStakeholder = (id: string, patch: Partial<ContextStakeholderItem>) => {
    setDraft((prev) => ({
      ...prev,
      stakeholderItems: prev.stakeholderItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }))
  }

  const addStakeholder = () => {
    setDraft((prev) => ({
      ...prev,
      stakeholderItems: [...prev.stakeholderItems, { id: uid('sh'), name: '', category: 'Internal' }],
    }))
  }

  const removeStakeholder = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      stakeholderItems: prev.stakeholderItems.length > 1 ? prev.stakeholderItems.filter((item) => item.id !== id) : prev.stakeholderItems,
    }))
  }

  const cleanStrategic = draft.strategicItems.filter((i) => i.name.trim().length > 0)
  const cleanBusiness = draft.businessProcessItems.filter((i) => i.name.trim().length > 0)
  const cleanStakeholders = draft.stakeholderItems.filter((i) => i.name.trim().length > 0)

  const submit = async (status: 'draft' | 'diajukan') => {
    if (locked) return
    const nextErrors: Record<string, string> = {}
    if (status === 'diajukan') {
      if (!draft.owner.trim()) nextErrors.owner = 'Nama pemilik risiko wajib diisi'
      if (!draft.ownerPosition.trim()) nextErrors.ownerPosition = 'Jabatan pemilik risiko wajib diisi'
      if (cleanStrategic.length === 0) nextErrors.strategicItems = 'Minimal 1 Sasaran Strategis / Program wajib diisi'
      if (cleanBusiness.length === 0) nextErrors.businessProcessItems = 'Minimal 1 Proses Bisnis wajib diisi'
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
        owner: draft.owner.trim(),
        ownerPosition: draft.ownerPosition.trim(),
        coordinator: draft.coordinator.trim(),
        coordinatorPosition: draft.coordinatorPosition.trim(),
        riskAppetite: draft.riskAppetite.trim() || '10',
        strategicItems: cleanStrategic,
        businessProcessItems: cleanBusiness,
        stakeholderItems: cleanStakeholders,
        strategicObjective: cleanStrategic.map((i) => i.name.trim()).join('; '),
        businessProcess: cleanBusiness.map((i) => i.name.trim()).join('; '),
        stakeholders: cleanStakeholders.map((i) => i.name.trim()).join('; '),
        scope: draft.scope.trim(),
        program: draft.program.trim(),
        kpi: draft.kpi.trim(),
        internalFactors: draft.internalFactors.trim(),
        externalFactors: draft.externalFactors.trim(),
        regulations: draft.regulations.trim(),
        policies: draft.policies.trim(),
        sopRefs: draft.sopRefs.trim(),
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

  const exportOutputCsv = () => {
    const rows: (string | number)[][] = [
      ['IDENTITAS KONTEKS', '', ''],
      ['Nama Pemilik Risiko', draft.owner || '-', ''],
      ['Jabatan Pemilik Risiko', draft.ownerPosition || '-', ''],
      ['Nama Koordinator Pengelola Risiko', draft.coordinator || '-', ''],
      ['Jabatan Koordinator Pengelola Risiko', draft.coordinatorPosition || '-', ''],
      ['Periode Penerapan', year, ''],
      ['', '', ''],
      ['1. SASARAN STRATEGIS/PROGRAM PEMILIK RISIKO/UNIT', '', ''],
      ['No.', 'Nama Konteks (Sasaran /Program)', 'Unit/Bagian'],
      ...(cleanStrategic.length > 0
        ? cleanStrategic.map((item, idx) => [idx + 1, item.name, parseSelectedUnits(item.unit).join('; ') || '-'])
        : [[1, '-', '-']]),
      ['', '', ''],
      ['2. PROSES BISNIS PEMILIK RISIKO/UNIT', '', ''],
      ['No.', 'Nama Konteks (Proses Bisnis)', 'Unit/Bagian'],
      ...(cleanBusiness.length > 0
        ? cleanBusiness.map((item, idx) => [idx + 1, item.name, parseSelectedUnits(item.unit).join('; ') || '-'])
        : [[1, '-', '-']]),
      ['', '', ''],
      ['3. DAFTAR PEMANGKU KEPENTINGAN', '', ''],
      ['No.', 'Daftar Pemangku Kepentingan (Internal & Eksternal)', 'Keterangan'],
      ...(cleanStakeholders.length > 0
        ? cleanStakeholders.map((item, idx) => [idx + 1, item.name, item.category])
        : [[1, '-', '-']]),
      ['', '', ''],
      ['4. SELERA RISIKO', draft.riskAppetite || '10', ''],
    ]

    downloadCsv(`konteks-manajemen-risiko-${year}.csv`, ['Bagian / No.', 'Uraian / Nama Konteks', 'Unit / Keterangan'], rows)
    logExport(`Luaran Konteks Manajemen Risiko ${orgName(user.orgId)} ${year}`)
    toast.success('Luaran konteks diekspor ke CSV')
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
      <div className="no-print">
        <PageHeader
          title="Konteks Manajemen Risiko"
          description={`${orgName(user.orgId)} – Periode ${year}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {statusBadge}
              <Button variant="outline" size="sm" onClick={() => setTab(tab === 'input' ? 'luaran' : 'input')}>
                <FileText /> {tab === 'input' ? 'Lihat Luaran' : 'Kembali ke Input'}
              </Button>
              <Button variant="outline" size="sm" render={<Link href="/unit/risk-register/baru" />}>
                Tambah Risiko <ArrowRight />
              </Button>
            </div>
          }
        />
      </div>

      {locked && !isYearNotOpened(periods, year) && (
        <p className="no-print flex items-center gap-2 rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          <Lock className="size-4 shrink-0" aria-hidden />
          {`Konteks periode ${year} hanya dapat dibaca karena laporan sudah diajukan/disetujui atau periode sudah ditutup. Hubungi Super Admin untuk membuka kembali bila perlu perubahan.`}
        </p>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'input' | 'luaran')} className="gap-4">
        <div className="no-print overflow-x-auto">
          <TabsList>
            <TabsTrigger value="input">Form Input Konteks</TabsTrigger>
            <TabsTrigger value="luaran">Luaran Konteks Manajemen Risiko</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="input" className="m-0 flex flex-col gap-5">
          <div className="grid gap-3 rounded-xl border bg-card px-5 py-3.5 text-xs md:grid-cols-3 md:items-center">
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] text-muted-foreground">Ringkasan entri terisi</span>
              <span className="font-semibold tabular-nums text-foreground">
                {cleanStrategic.length} Sasaran · {cleanBusiness.length} Proses Bisnis · {cleanStakeholders.length} Pemangku Kepentingan
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-[11px] text-muted-foreground">Pembaruan terakhir</span>
              <span className="font-medium text-foreground">
                {existing?.updatedAt ? formatDateTime(existing.updatedAt) : 'Belum pernah disimpan'}
              </span>
            </div>
            <div className="text-[11px] leading-relaxed text-muted-foreground">
              Seluruh daftar sasaran, proses bisnis, pemangku kepentingan, dan identitas dapat dilihat pada tab <strong>Luaran Konteks Manajemen Risiko</strong>.
            </div>
          </div>

          <Panel
            title="Identitas Pemilik, Koordinator & Selera Risiko"
            description="Header dokumen Konteks Manajemen Risiko untuk periode berjalan"
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Nama Pemilik Risiko" htmlFor="ctx-owner" required error={errors.owner}>
                <Input
                  id="ctx-owner"
                  disabled
                  value={draft.owner}
                  placeholder="Mengikuti nama akun pengguna"
                  aria-invalid={!!errors.owner}
                />
              </Field>
              <Field label="Jabatan Pemilik Risiko" htmlFor="ctx-owner-pos" required error={errors.ownerPosition}>
                <Input
                  id="ctx-owner-pos"
                  disabled
                  value={draft.ownerPosition}
                  placeholder="Mengikuti jabatan akun pengguna"
                  aria-invalid={!!errors.ownerPosition}
                />
              </Field>
              <Field label="Nama Koordinator Pengelola Risiko" htmlFor="ctx-coord">
                <Input
                  id="ctx-coord"
                  disabled={locked}
                  value={draft.coordinator}
                  onChange={(e) => setField('coordinator', e.target.value)}
                  placeholder="Masukkan nama koordinator pengelola risiko"
                />
              </Field>
              <Field label="Periode Penerapan" htmlFor="ctx-year">
                <Input id="ctx-year" disabled value={String(year)} />
              </Field>
              <Field
                label="Jabatan Koordinator Pengelola Risiko"
                htmlFor="ctx-coord-pos"
                className="md:col-span-2"
              >
                <Textarea
                  id="ctx-coord-pos"
                  rows={2}
                  disabled={locked}
                  value={draft.coordinatorPosition}
                  onChange={(e) => setField('coordinatorPosition', e.target.value)}
                  placeholder="Masukkan jabatan koordinator pengelola risiko"
                />
              </Field>
            </div>
          </Panel>

          <Panel
            title="1. Sasaran Strategis / Program Pemilik Risiko / Unit"
            description="Tambahkan daftar sasaran strategis/program beserta unit/bagian penanggung jawabnya"
            actions={
              !locked ? (
                <Button size="sm" variant="outline" onClick={() => addUnitItem('strategicItems', 'str')}>
                  <Plus /> Tambah Sasaran / Program
                </Button>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-3">
              {errors.strategicItems && <p className="text-xs font-medium text-destructive">{errors.strategicItems}</p>}
              {draft.strategicItems.map((item, idx) => (
                <div key={item.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[44px_1.4fr_1fr_auto] md:items-start">
                  <div className="flex h-9 items-center justify-center rounded bg-muted text-xs font-semibold tabular-nums">
                    {idx + 1}
                  </div>
                  <Field label="Nama Konteks (Sasaran / Program)" htmlFor={`str-name-${item.id}`}>
                    <Textarea
                      id={`str-name-${item.id}`}
                      rows={2}
                      disabled={locked}
                      value={item.name}
                      onChange={(e) => updateUnitItem('strategicItems', item.id, { name: e.target.value })}
                      placeholder="Masukkan sasaran strategis"
                    />
                  </Field>
                  <Field label="Unit / Bagian" htmlFor={`str-unit-${item.id}`} hint="Dapat memilih lebih dari 1 bidang/sub bidang">
                    <MultiUnitSelect
                      id={`str-unit-${item.id}`}
                      disabled={locked}
                      value={item.unit}
                      onChange={(v) => updateUnitItem('strategicItems', item.id, { unit: v })}
                      options={optionsForUnit(item.unit)}
                    />
                  </Field>
                  {!locked && draft.strategicItems.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="mt-5"
                      aria-label={`Hapus sasaran ${idx + 1}`}
                      onClick={() => removeUnitItem('strategicItems', item.id)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="2. Proses Bisnis Pemilik Risiko / Unit"
            description="Tambahkan daftar proses bisnis utama yang dijalankan oleh unit/bagian"
            actions={
              !locked ? (
                <Button size="sm" variant="outline" onClick={() => addUnitItem('businessProcessItems', 'bp')}>
                  <Plus /> Tambah Proses Bisnis
                </Button>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-3">
              {errors.businessProcessItems && <p className="text-xs font-medium text-destructive">{errors.businessProcessItems}</p>}
              {draft.businessProcessItems.map((item, idx) => (
                <div key={item.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[44px_1.4fr_1fr_auto] md:items-start">
                  <div className="flex h-9 items-center justify-center rounded bg-muted text-xs font-semibold tabular-nums">
                    {idx + 1}
                  </div>
                  <Field label="Nama Konteks (Proses Bisnis)" htmlFor={`bp-name-${item.id}`}>
                    <Textarea
                      id={`bp-name-${item.id}`}
                      rows={2}
                      disabled={locked}
                      value={item.name}
                      onChange={(e) => updateUnitItem('businessProcessItems', item.id, { name: e.target.value })}
                      placeholder="Masukkan proses bisnis"
                    />
                  </Field>
                  <Field label="Unit / Bagian" htmlFor={`bp-unit-${item.id}`} hint="Dapat memilih lebih dari 1 bidang/sub bidang">
                    <MultiUnitSelect
                      id={`bp-unit-${item.id}`}
                      disabled={locked}
                      value={item.unit}
                      onChange={(v) => updateUnitItem('businessProcessItems', item.id, { unit: v })}
                      options={optionsForUnit(item.unit)}
                    />
                  </Field>
                  {!locked && draft.businessProcessItems.length > 1 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="mt-5"
                      aria-label={`Hapus proses bisnis ${idx + 1}`}
                      onClick={() => removeUnitItem('businessProcessItems', item.id)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="3. Daftar Pemangku Kepentingan"
            description="Tambahkan pihak internal dan eksternal yang terkait beserta keterangannya"
            actions={
              !locked ? (
                <Button size="sm" variant="outline" onClick={addStakeholder}>
                  <Plus /> Tambah Pemangku Kepentingan
                </Button>
              ) : undefined
            }
          >
            <div className="flex flex-col gap-3">
              {draft.stakeholderItems.map((item, idx) => {
                const options = STAKEHOLDER_CATEGORIES.includes(item.category)
                  ? STAKEHOLDER_CATEGORIES
                  : [item.category, ...STAKEHOLDER_CATEGORIES]
                return (
                  <div key={item.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[44px_1.5fr_220px_auto] md:items-start">
                    <div className="flex h-9 items-center justify-center rounded bg-muted text-xs font-semibold tabular-nums">
                      {idx + 1}
                    </div>
                    <Field label="Daftar Pemangku Kepentingan (Internal & Eksternal)" htmlFor={`sh-name-${item.id}`}>
                      <Textarea
                        id={`sh-name-${item.id}`}
                        rows={1}
                        disabled={locked}
                        value={item.name}
                        onChange={(e) => updateStakeholder(item.id, { name: e.target.value })}
                        placeholder="Masukkan pemangku kepentingan"
                      />
                    </Field>
                    <Field label="Keterangan" htmlFor={`sh-cat-${item.id}`}>
                      <SimpleSelect
                        id={`sh-cat-${item.id}`}
                        disabled={locked}
                        value={item.category}
                        onChange={(v) => updateStakeholder(item.id, { category: v })}
                        options={options}
                      />
                    </Field>
                    {!locked && draft.stakeholderItems.length > 1 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="mt-5"
                        aria-label={`Hapus pemangku kepentingan ${idx + 1}`}
                        onClick={() => removeStakeholder(item.id)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>
          </Panel>

          <Panel
            title="4. Selera Risiko"
            description="Batas nilai selera risiko unit atau organisasi pada periode penerapan"
          >
            <div className="max-w-xs">
              <Field label="Selera Risiko" htmlFor="ctx-appetite">
                <Input
                  id="ctx-appetite"
                  disabled={locked}
                  value={draft.riskAppetite}
                  onChange={(e) => setField('riskAppetite', e.target.value)}
                  placeholder="Masukkan nilai selera risiko"
                />
              </Field>
            </div>
          </Panel>

          {!locked && (
            <div className="sticky bottom-16 z-20 -mx-3 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-3 py-3 backdrop-blur-md sm:-mx-5 sm:px-5 md:mx-0 md:rounded-xl md:border lg:bottom-0">
              <Button variant="outline" onClick={() => setTab('luaran')}>
                <FileText /> Pratinjau Luaran
              </Button>
              <Button variant="outline" disabled={saving !== null} onClick={() => submit('draft')}>
                {saving === 'draft' ? <Loader2 className="animate-spin" /> : <Save />} Simpan draft
              </Button>
              <Button variant="action" disabled={saving !== null} onClick={() => submit('diajukan')}>
                {saving === 'diajukan' ? <Loader2 className="animate-spin" /> : <Send />} Ajukan konteks
              </Button>
            </div>
          )}
        </TabsContent>

        <TabsContent value="luaran" className="m-0 flex flex-col gap-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-4 py-3">
            <div className="text-xs text-muted-foreground">
              Luaran Dokumen Konteks Manajemen Risiko — {orgName(user.orgId)} ({year})
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={exportOutputCsv}>
                <Download /> Ekspor CSV
              </Button>
              <Button size="sm" className="bg-brand-gradient" onClick={() => window.print()}>
                <Printer /> Cetak / PDF
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-6 rounded-xl border bg-white p-4 text-black shadow-xs sm:p-6 print:border-0 print:p-0 print:shadow-none">
            <div className="flex flex-col gap-1 border-b pb-3">
              <h2 className="text-base font-bold uppercase tracking-wide">
                Penetapan Konteks Manajemen Risiko
              </h2>
              <p className="text-xs text-neutral-600">{orgName(user.orgId)} · Tahun {year}</p>
            </div>

            <table className="w-full border-collapse text-xs">
              <tbody>
                <tr>
                  <td className="w-36 py-1 font-medium sm:w-64">Nama Pemilik Risiko</td>
                  <td className="py-1">: {draft.owner || '-'}</td>
                </tr>
                <tr>
                  <td className="py-1 font-medium">Jabatan Pemilik Risiko</td>
                  <td className="py-1">: {draft.ownerPosition || '-'}</td>
                </tr>
                <tr>
                  <td className="py-1 font-medium">Nama Koordinator Pengelola Risiko</td>
                  <td className="py-1">: {draft.coordinator || '-'}</td>
                </tr>
                <tr>
                  <td className="py-1 align-top font-medium">Jabatan Koordinator Pengelola Risiko</td>
                  <td className="py-1 whitespace-pre-line">: {draft.coordinatorPosition || '-'}</td>
                </tr>
                <tr>
                  <td className="py-1 font-medium">Periode Penerapan</td>
                  <td className="py-1">: {year}</td>
                </tr>
              </tbody>
            </table>

            {/* 1. Sasaran Strategis */}
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-3 text-xs font-bold">
                <span className="w-6 text-center">1</span>
                <span>Sasaran Strategis/Program Pemilik Risiko/Unit</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-xs">
                  <thead>
                    <tr className="bg-[#9BC2E6] text-center font-bold text-black">
                      <th className="w-12 border border-black px-2 py-1.5">No.</th>
                      <th className="border border-black px-3 py-1.5">Nama Konteks (Sasaran /Program)</th>
                      <th className="w-[38%] border border-black px-3 py-1.5">Unit/Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cleanStrategic.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="border border-black px-3 py-3 text-center italic text-neutral-500">
                          Belum ada data sasaran strategis/program.
                        </td>
                      </tr>
                    ) : (
                      cleanStrategic.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-black px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-black px-3 py-1.5 whitespace-pre-line">{item.name}</td>
                          <td className="border border-black px-3 py-1.5 whitespace-pre-line">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 2. Proses Bisnis */}
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-3 text-xs font-bold">
                <span className="w-6 text-center">2</span>
                <span>Proses Bisnis Pemilik Risiko/Unit</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-xs">
                  <thead>
                    <tr className="bg-[#9BC2E6] text-center font-bold text-black">
                      <th className="w-12 border border-black px-2 py-1.5">No.</th>
                      <th className="border border-black px-3 py-1.5">Nama Konteks (Proses Bisnis)</th>
                      <th className="w-[38%] border border-black px-3 py-1.5">Unit/Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cleanBusiness.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="border border-black px-3 py-3 text-center italic text-neutral-500">
                          Belum ada data proses bisnis.
                        </td>
                      </tr>
                    ) : (
                      cleanBusiness.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-black px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-black px-3 py-1.5 whitespace-pre-line">{item.name}</td>
                          <td className="border border-black px-3 py-1.5 whitespace-pre-line">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 3. Daftar Pemangku Kepentingan */}
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-3 text-xs font-bold">
                <span className="w-6 text-center">3</span>
                <span>Daftar Pemangku Kepentingan</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border border-black text-xs">
                  <thead>
                    <tr className="bg-[#9BC2E6] text-center font-bold text-black">
                      <th className="w-12 border border-black px-2 py-1.5">No.</th>
                      <th className="border border-black px-3 py-1.5">Daftar Pemangku Kepentingan (Internal & Eksternal)</th>
                      <th className="w-[38%] border border-black px-3 py-1.5">Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cleanStakeholders.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="border border-black px-3 py-3 text-center italic text-neutral-500">
                          Belum ada data pemangku kepentingan.
                        </td>
                      </tr>
                    ) : (
                      cleanStakeholders.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-black px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-black px-3 py-1.5 whitespace-pre-line">{item.name}</td>
                          <td className="border border-black px-3 py-1.5">{item.category || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4. Selera Risiko */}
            <div className="flex items-center gap-3 pt-1 text-xs">
              <span className="w-6 text-center font-bold">4</span>
              <span className="w-40 font-bold">Selera Risiko</span>
              <span className="font-semibold tabular-nums">{draft.riskAppetite || '10'}</span>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
