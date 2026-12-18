'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2, Pencil, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RiskLevelBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { LevelLegend, RiskMatrix } from '@/components/risk-map/risk-matrix'
import { useCriteria } from '@/hooks/use-criteria'
import { formatDate } from '@/lib/format'
import {
  APPETITE_RULES,
  IMPACT_LABELS,
  LEVEL_ORDER,
  LIKELIHOOD_SCALE,
  POLICY_VERSION,
  RISK_CATEGORIES,
  RISK_LEVELS,
  TREATMENT_STRATEGIES,
} from '@/lib/risk-engine'
import { useStore } from '@/lib/store'
import type { MasterVersion, RiskCategory } from '@/lib/types'
import { cn } from '@/lib/utils'

type CriteriaForm =
  | { kind: 'likelihood'; levels: { freq: string; pct: string }[]; reason: string }
  | { kind: 'impact'; category: RiskCategory; levels: string[]; reason: string }

const VERSION_COLUMNS: Column<MasterVersion>[] = [
  {
    key: 'effective',
    header: 'Tanggal',
    sortValue: (m) => m.effectiveDate,
    className: 'text-xs whitespace-nowrap',
    cell: (m) => formatDate(m.effectiveDate),
  },
  {
    key: 'name',
    header: 'Acuan',
    sortValue: (m) => m.name,
    cell: (m) => (
      <span className="font-medium text-foreground">
        {m.name} <span className="text-xs font-semibold tabular-nums text-brand">{m.version}</span>
      </span>
    ),
  },
  {
    key: 'desc',
    header: 'Alasan / Keterangan',
    cell: (m) => (
      <div className="flex flex-col gap-0.5 text-xs">
        <span>{m.description || '-'}</span>
        <span className="text-[11px] text-muted-foreground">Oleh {m.editor}</span>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    sortValue: (m) => m.status,
    cell: (m) => (
      <span
        className={cn(
          'inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
          m.status === 'Berlaku' ? 'bg-risk-r/15 text-risk-r' : 'bg-muted text-muted-foreground',
        )}
      >
        {m.status}
      </span>
    ),
  },
]

export function MasterDataView() {
  const { ready, user, masterCriteria, masterVersions, saveLikelihoodCriteria, saveImpactCriteria } = useStore()
  const criteria = useCriteria()

  const [category, setCategory] = useState<RiskCategory>(RISK_CATEGORIES[0])
  const [form, setForm] = useState<CriteriaForm | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!ready || !user) return null

  const isConfirmed = (c: RiskCategory) => !!masterCriteria.impact?.[c]
  const unconfirmed = RISK_CATEGORIES.filter((c) => !isConfirmed(c))

  const openLikelihood = () => {
    setError('')
    setForm({ kind: 'likelihood', levels: criteria.likelihood.map(({ freq, pct }) => ({ freq, pct })), reason: '' })
  }

  const openImpact = () => {
    setError('')
    setForm({ kind: 'impact', category, levels: [...criteria.impact[category]], reason: '' })
  }

  const submit = async () => {
    if (!form) return
    const filled =
      form.kind === 'impact' ? form.levels.every((l) => l.trim()) : form.levels.every((l) => l.freq.trim() && l.pct.trim())
    if (!filled) return setError('Semua skor 1–5 wajib diisi.')
    if (!form.reason.trim()) return setError('Alasan perubahan wajib diisi supaya tercatat di riwayat.')
    setSaving(true)
    setError('')
    try {
      if (form.kind === 'impact') await saveImpactCriteria(form.category, form.levels, form.reason.trim())
      else await saveLikelihoodCriteria(form.levels, form.reason.trim())
      toast.success('Kriteria disimpan dan langsung dipakai pada penilaian')
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kriteria')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Master Data Risiko"
        description={`Acuan penilaian risiko yang dipakai semua divisi (${POLICY_VERSION})`}
        actions={
          <Button variant="outline" render={<Link href="/admin/organisasi" />}>
            Kelola Organisasi <ExternalLink />
          </Button>
        }
      />

      <Tabs defaultValue="matrix" className="gap-4">
        <div className="no-scrollbar overflow-x-auto">
          <TabsList>
            <TabsTrigger value="matrix">Matriks Risiko</TabsTrigger>
            <TabsTrigger value="likelihood">Kriteria Kemungkinan</TabsTrigger>
            <TabsTrigger value="criteria">Kriteria Dampak</TabsTrigger>
            <TabsTrigger value="appetite">Selera Risiko &amp; Strategi</TabsTrigger>
            <TabsTrigger value="versions">Riwayat Perubahan</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="matrix" className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-5">
            <Panel title="Matriks Risiko 5×5" description="Skor mengikuti tabel pedoman, bukan hasil perkalian" className="lg:col-span-3">
              <div className="flex flex-col gap-4">
                <RiskMatrix />
                <LevelLegend />
              </div>
            </Panel>
            <Panel title="Tingkat Risiko" className="lg:col-span-2" bodyClassName="p-0">
              <ul className="divide-y">
                {RISK_LEVELS.map((lvl) => (
                  <li key={lvl.level} className="flex items-center justify-between px-5 py-3 text-xs">
                    <RiskLevelBadge level={lvl.level} />
                    <span className="font-semibold tabular-nums">Skor {lvl.min} – {lvl.max}</span>
                  </li>
                ))}
              </ul>
              <p className="border-t px-5 py-3 text-xs leading-relaxed text-muted-foreground">
                Matriks dan tingkat risiko tidak dapat diubah di sini, karena akan mengubah arti skor risiko yang sudah dinilai.
              </p>
            </Panel>
          </div>
        </TabsContent>

        <TabsContent value="likelihood" className="flex flex-col gap-4">
          <Panel
            title="Kriteria Kemungkinan"
            description="Seberapa sering risiko bisa terjadi"
            actions={<Button variant="outline" size="sm" onClick={openLikelihood}><Pencil /> Ubah</Button>}
            bodyClassName="p-0"
          >
            <ul className="divide-y">
              {criteria.likelihood.map((l) => (
                <li key={l.score} className="grid gap-1 px-5 py-3 text-xs md:grid-cols-[180px_1fr_140px] md:gap-3">
                  <span className="font-medium text-foreground">
                    <span className="tabular-nums text-brand">{l.score}</span> – {l.label}
                  </span>
                  <span className="text-muted-foreground">{l.freq}</span>
                  <span className="font-medium md:text-right">{l.pct}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="criteria" className="flex flex-col gap-4">
          {unconfirmed.length > 0 && (
            <div role="note" className="flex items-start gap-3 rounded-xl border border-risk-t/30 bg-risk-t/8 p-4 text-xs leading-relaxed text-foreground">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-t" aria-hidden />
              <span>
                <strong>{unconfirmed.length} dari {RISK_CATEGORIES.length} kategori masih memakai contoh bawaan sistem.</strong>{' '}
                Cocokkan dengan pedoman resmi perusahaan, lalu simpan. Bila isinya sudah sesuai, simpan tanpa mengubah untuk menandainya terkonfirmasi.
              </span>
            </div>
          )}
          <Panel
            title={`Kriteria Dampak – ${category}`}
            description="Seberapa besar akibatnya bila risiko terjadi"
            actions={
              <>
                <SimpleSelect
                  ariaLabel="Pilih kategori risiko"
                  className="w-full sm:w-72"
                  value={category}
                  onChange={(v) => setCategory(v as RiskCategory)}
                  options={RISK_CATEGORIES.map((c) => ({ value: c, label: isConfirmed(c) ? c : `${c} (contoh)` }))}
                />
                <Button variant="outline" size="sm" onClick={openImpact}><Pencil /> Ubah</Button>
              </>
            }
            bodyClassName="p-0"
          >
            <p className={cn('flex items-center gap-1.5 border-b px-5 py-2.5 text-xs font-medium', isConfirmed(category) ? 'text-risk-r' : 'text-risk-t')}>
              {isConfirmed(category) ? <CheckCircle2 className="size-3.5" aria-hidden /> : <AlertTriangle className="size-3.5" aria-hidden />}
              {isConfirmed(category) ? 'Sudah dikonfirmasi admin' : 'Contoh bawaan sistem, belum dikonfirmasi'}
            </p>
            <ul className="divide-y">
              {criteria.impact[category].map((desc, idx) => (
                <li key={idx} className="grid gap-1 px-5 py-3.5 text-xs md:grid-cols-[180px_1fr] md:gap-3">
                  <span className="font-medium text-foreground">
                    <span className="tabular-nums text-brand">{idx + 1}</span> – {IMPACT_LABELS[idx]}
                  </span>
                  <span className="leading-relaxed text-muted-foreground">{desc}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="appetite" className="grid gap-4 lg:grid-cols-2">
          <Panel title="Selera Risiko" description="Tindakan yang diwajibkan untuk setiap tingkat risiko" bodyClassName="p-0">
            <ul className="divide-y">
              {LEVEL_ORDER.map((lvl) => {
                const rule = APPETITE_RULES[lvl]
                return (
                  <li key={lvl} className="flex flex-col gap-1.5 px-5 py-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <RiskLevelBadge level={lvl} />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {rule.requiresTreatment ? 'Wajib perlakuan' : 'Dipantau'}{rule.requiresEscalation ? ' + eskalasi' : ''}
                      </span>
                    </div>
                    <p className="text-foreground">{rule.appetite}</p>
                  </li>
                )
              })}
            </ul>
          </Panel>

          <Panel title="Strategi Perlakuan" description="Risiko fraud tidak boleh memakai Menerima Risiko" bodyClassName="p-0">
            <ul className="divide-y">
              {TREATMENT_STRATEGIES.map((s, idx) => (
                <li key={s} className="flex items-center justify-between px-5 py-3.5 text-xs">
                  <span className="font-medium text-foreground">{idx + 1}. {s}</span>
                  {s === 'Menerima Risiko' && (
                    <span className="rounded bg-risk-st/10 px-2 py-0.5 text-[11px] font-semibold text-risk-st">Dilarang untuk fraud</span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="versions">
          <Panel title="Riwayat Perubahan" description="Tercatat otomatis setiap kali kriteria disimpan" bodyClassName="p-0">
            <DataTable
              columns={VERSION_COLUMNS}
              rows={masterVersions}
              emptyTitle="Belum ada perubahan"
              emptyDescription="Perubahan kriteria akan tercatat di sini beserta alasannya."
            />
          </Panel>
        </TabsContent>
      </Tabs>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.kind === 'impact' ? `Ubah Kriteria Dampak – ${form.category}` : 'Ubah Kriteria Kemungkinan'}</DialogTitle>
            <DialogDescription>
              Berlaku untuk semua divisi begitu disimpan. Skor risiko yang sudah dinilai tidak berubah.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="flex flex-col gap-4">
              {form.kind === 'impact'
                ? form.levels.map((value, i) => (
                    <Field key={i} label={`${i + 1} – ${IMPACT_LABELS[i]}`} htmlFor={`mc-impact-${i}`} required>
                      <Textarea
                        id={`mc-impact-${i}`}
                        rows={2}
                        maxLength={500}
                        value={value}
                        onChange={(e) => setForm({ ...form, levels: form.levels.map((l, j) => (j === i ? e.target.value : l)) })}
                      />
                    </Field>
                  ))
                : form.levels.map((value, i) => {
                    const change = (patch: Partial<typeof value>) =>
                      setForm({ ...form, levels: form.levels.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
                    const title = `${LIKELIHOOD_SCALE[i].score} – ${LIKELIHOOD_SCALE[i].label}`
                    return (
                      <div key={i} className="grid gap-3 sm:grid-cols-[1fr_180px]">
                        <Field label={title} htmlFor={`mc-freq-${i}`} required>
                          <Input id={`mc-freq-${i}`} maxLength={255} value={value.freq} onChange={(e) => change({ freq: e.target.value })} />
                        </Field>
                        <Field label="Persentase" htmlFor={`mc-pct-${i}`} required>
                          <Input id={`mc-pct-${i}`} maxLength={64} value={value.pct} onChange={(e) => change({ pct: e.target.value })} />
                        </Field>
                      </div>
                    )
                  })}
              <Field label="Alasan perubahan" htmlFor="mc-reason" required hint="Tercatat di Riwayat Perubahan">
                <Textarea
                  id="mc-reason"
                  rows={2}
                  maxLength={500}
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  placeholder="Contoh: disesuaikan dengan pedoman manajemen risiko perusahaan"
                />
              </Field>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button className="bg-brand-gradient" disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Kriteria
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
