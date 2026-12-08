'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Building2, Database, ExternalLink, Loader2, Plus, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { RiskLevelBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { LevelLegend, RiskMatrix } from '@/components/risk/risk-matrix'
import { formatDate } from '@/lib/format'
import {
  APPETITE_RULES,
  IMPACT_CRITERIA,
  IMPACT_LABELS,
  LEVEL_ORDER,
  LIKELIHOOD_SCALE,
  POLICY_VERSION,
  RISK_CATEGORIES,
  RISK_LEVELS,
  TREATMENT_STRATEGIES,
} from '@/lib/risk-engine'
import { uid, useStore } from '@/lib/store'
import type { MasterVersion, RiskCategory } from '@/lib/types'
import { cn } from '@/lib/utils'

const MASTER_KEYS = [
  { value: 'matrix', label: 'Matriks Risiko 5×5' },
  { value: 'classification', label: 'Klasifikasi Tingkat Risiko' },
  { value: 'likelihood', label: 'Kriteria Kemungkinan' },
  { value: 'impact', label: 'Kriteria Dampak per Kategori' },
  { value: 'categories', label: 'Kategori Risiko (13)' },
  { value: 'appetite', label: 'Selera & Toleransi Risiko' },
  { value: 'treatment', label: 'Strategi Perlakuan Risiko' },
  { value: 'assessment', label: 'Konfigurasi Penilaian (FGD)' },
]

export function MasterDataView() {
  const { ready, user, orgs, masterVersions, addMasterVersion } = useStore()

  const [selectedCategory, setSelectedCategory] = useState<RiskCategory>(RISK_CATEGORIES[0])
  const [form, setForm] = useState<MasterVersion | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!ready || !user) return null

  const activeCount = masterVersions.filter((m) => m.status === 'Berlaku').length

  const submit = async () => {
    if (!form) return
    if (!form.name.trim() || !form.version.trim()) {
      setError('Nama dan nomor versi wajib diisi.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await addMasterVersion({
        ...form,
        id: uid('mv'),
        name: form.name.trim(),
        version: form.version.trim(),
        editor: user.name,
      })
      toast.success(`Versi master data ${form.version} disimpan`)
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan master data')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<MasterVersion>[] = [
    {
      key: 'name',
      header: 'Komponen Master Data',
      sortValue: (m) => m.name,
      cell: (m) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{m.name}</span>
          <span className="font-mono text-[11px] text-muted-foreground">key: {m.key}</span>
        </div>
      ),
    },
    {
      key: 'version',
      header: 'Versi',
      sortValue: (m) => m.version,
      cell: (m) => <span className="font-mono text-xs font-semibold text-brand">{m.version}</span>,
    },
    {
      key: 'effective',
      header: 'Tanggal Berlaku',
      sortValue: (m) => m.effectiveDate,
      className: 'text-xs whitespace-nowrap',
      cell: (m) => formatDate(m.effectiveDate),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (m) => m.status,
      cell: (m) => (
        <span
          className={cn(
            'inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium',
            m.status === 'Berlaku'
              ? 'bg-risk-r/15 text-risk-r'
              : m.status === 'Draft'
                ? 'bg-accent text-brand'
                : 'bg-muted text-muted-foreground',
          )}
        >
          {m.status}
        </span>
      ),
    },
    {
      key: 'desc',
      header: 'Keterangan & Penyunting',
      cell: (m) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span>{m.description || '-'}</span>
          <span className="text-[11px] text-muted-foreground">Oleh {m.editor}</span>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Master Data Risiko"
        description={`Referensi pedoman (${POLICY_VERSION}), matriks 5×5, kriteria kemungkinan/dampak, selera risiko, dan riwayat versi`}
        actions={
          <Button
            className="bg-brand-gradient"
            onClick={() => {
              setError('')
              setForm({
                id: '',
                key: 'impact',
                name: 'Kriteria Dampak per Kategori',
                version: 'v1.1',
                effectiveDate: new Date().toISOString().slice(0, 10),
                status: 'Berlaku',
                description: '',
                editor: user.name,
              })
            }}
          >
            <Plus /> Tambah Versi Master
          </Button>
        }
      />

      <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard tone="brand" label="Versi Tersimpan" value={masterVersions.length} icon={Database} />
        <StatCard label="Versi Berlaku" value={activeCount} />
        <StatCard label="Kategori Risiko" value={RISK_CATEGORIES.length} />
        <StatCard label="Strategi Perlakuan" value={TREATMENT_STRATEGIES.length} />
        <StatCard label="Unit Organisasi" value={orgs.filter((o) => o.active).length} icon={Building2} hint="Direktorat, Bidang & Sub Bidang" />
      </div>

      <Tabs defaultValue="versions" className="gap-4">
        <div className="no-scrollbar overflow-x-auto">
          <TabsList>
            <TabsTrigger value="versions">Riwayat Versi ({masterVersions.length})</TabsTrigger>
            <TabsTrigger value="orgs">Struktur Organisasi ({orgs.length})</TabsTrigger>
            <TabsTrigger value="matrix">Matriks 5×5 & Kemungkinan</TabsTrigger>
            <TabsTrigger value="criteria">Kategori & Kriteria Dampak</TabsTrigger>
            <TabsTrigger value="appetite">Selera Risiko & Strategi</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="versions">
          <Panel bodyClassName="p-0">
            <DataTable
              columns={columns}
              rows={masterVersions}
              emptyTitle="Belum ada catatan versi master"
              emptyDescription="Tambahkan versi master data baru untuk mencatat pembaruan pedoman manajemen risiko."
            />
          </Panel>
        </TabsContent>

        <TabsContent value="orgs">
          <Panel
            title="Struktur Organisasi PDAM Tirta Hita Buleleng"
            description="Master data Direksi, Bidang/Satuan, Cabang, dan Sub Bidang"
            actions={
              <Button variant="outline" size="sm" render={<Link href="/admin/organisasi" />}>
                Kelola Organisasi <ExternalLink />
              </Button>
            }
          >
            <div className="grid gap-3 md:grid-cols-2">
              {orgs
                .filter((o) => o.type === 'bagian' || o.type === 'cabang')
                .map((parent) => {
                  const children = orgs.filter((c) => c.parentId === parent.id && c.type === 'seksi')
                  const parentOrg = orgs.find((p) => p.id === parent.parentId)
                  return (
                    <div key={parent.id} className="flex flex-col gap-2 rounded-xl border p-4 text-xs">
                      <div className="flex items-start justify-between gap-2 border-b pb-2">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-foreground">{parent.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {parent.code}{parentOrg ? ` · Induk: ${parentOrg.name}` : ''}
                          </span>
                        </div>
                        {parent.isReportingUnit && (
                          <span className="shrink-0 rounded-full bg-pale px-2 py-0.5 text-[10px] font-semibold text-brand">
                            Unit Pelapor
                          </span>
                        )}
                      </div>
                      {children.length > 0 ? (
                        <ul className="flex flex-col gap-1 pl-1">
                          {children.map((ch) => (
                            <li key={ch.id} className="flex items-center gap-2 text-muted-foreground">
                              <span className="size-1.5 shrink-0 rounded-full bg-brand-2" aria-hidden />
                              <span className="font-mono text-[10px] text-brand">{ch.code}</span>
                              <span className="text-foreground">{ch.name}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] italic text-muted-foreground">Menginduk pada Sub Bidang Cabang</p>
                      )}
                    </div>
                  )
                })}
            </div>
          </Panel>
        </TabsContent>

        <TabsContent value="matrix" className="flex flex-col gap-4">
          <div className="grid gap-4 lg:grid-cols-5">
            <Panel title="Matriks Risiko Resmi 5×5" description="Skor mengikuti tabel pedoman (bukan perkalian sederhana)" className="lg:col-span-3">
              <div className="flex flex-col gap-4">
                <RiskMatrix />
                <LevelLegend />
              </div>
            </Panel>
            <Panel title="Klasifikasi Tingkat Risiko" className="lg:col-span-2" bodyClassName="p-0">
              <ul className="divide-y">
                {RISK_LEVELS.map((lvl) => (
                  <li key={lvl.level} className="flex items-center justify-between px-5 py-3 text-xs">
                    <RiskLevelBadge level={lvl.level} />
                    <span className="font-mono font-semibold tabular-nums">Skor {lvl.min} – {lvl.max}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title="Skala Kriteria Kemungkinan" bodyClassName="p-0">
            <ul className="divide-y">
              {LIKELIHOOD_SCALE.map((l) => (
                <li key={l.score} className="grid gap-2 px-5 py-3 text-xs md:grid-cols-[80px_160px_1fr_140px]">
                  <span className="font-mono font-semibold text-brand">Skor {l.score}</span>
                  <span className="font-medium text-foreground">{l.label}</span>
                  <span className="text-muted-foreground">{l.freq}</span>
                  <span className="font-medium md:text-right">{l.pct}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="criteria">
          <Panel
            title="Kriteria Dampak per Kategori Risiko"
            description="Pilih kategori untuk meninjau deskripsi dampak skala 1–5"
            actions={
              <SimpleSelect
                ariaLabel="Pilih kategori risiko"
                className="w-full sm:w-64"
                value={selectedCategory}
                onChange={(v) => setSelectedCategory(v as RiskCategory)}
                options={RISK_CATEGORIES}
              />
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y">
              {IMPACT_CRITERIA[selectedCategory].map((desc, idx) => (
                <li key={idx} className="grid gap-2 px-5 py-3.5 text-xs md:grid-cols-[80px_180px_1fr]">
                  <span className="font-mono font-semibold text-brand">Dampak {idx + 1}</span>
                  <span className="font-medium text-foreground">{IMPACT_LABELS[idx]}</span>
                  <span className="leading-relaxed text-muted-foreground">{desc}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="appetite" className="grid gap-4 lg:grid-cols-2">
          <Panel title="Selera & Toleransi Risiko" bodyClassName="p-0">
            <ul className="divide-y">
              {LEVEL_ORDER.map((lvl) => {
                const rule = APPETITE_RULES[lvl]
                return (
                  <li key={lvl} className="flex flex-col gap-1.5 px-5 py-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <RiskLevelBadge level={lvl} />
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {rule.requiresTreatment ? 'Wajib Perlakuan' : 'Dipantau'}{rule.requiresEscalation ? ' + Eskalasi' : ''}
                      </span>
                    </div>
                    <p className="text-foreground">{rule.appetite}</p>
                  </li>
                )
              })}
            </ul>
          </Panel>

          <Panel title="Opsi Strategi Perlakuan Risiko" description="Risiko fraud dilarang menggunakan strategi Menerima Risiko" bodyClassName="p-0">
            <ul className="divide-y">
              {TREATMENT_STRATEGIES.map((s, idx) => (
                <li key={s} className="flex items-center justify-between px-5 py-3.5 text-xs">
                  <span className="font-medium text-foreground">{idx + 1}. {s}</span>
                  {s === 'Menerima Risiko' && (
                    <span className="rounded bg-risk-st/10 px-2 py-0.5 text-[10px] font-semibold text-risk-st">
                      Dilarang untuk Fraud
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>
      </Tabs>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Versi Master Data</DialogTitle>
            <DialogDescription>Jika status diatur &quot;Berlaku&quot;, versi berlaku sebelumnya pada komponen yang sama otomatis dinonaktifkan.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Komponen" htmlFor="mv-key" required className="sm:col-span-2">
                <SimpleSelect
                  id="mv-key"
                  value={form.key}
                  onChange={(v) => {
                    const found = MASTER_KEYS.find((k) => k.value === v)
                    setForm({ ...form, key: v, name: found?.label ?? form.name })
                  }}
                  options={MASTER_KEYS}
                />
              </Field>
              <Field label="Nama Dokumen / Aturan" htmlFor="mv-name" required className="sm:col-span-2">
                <Input id="mv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Nomor Versi" htmlFor="mv-ver" required>
                <Input id="mv-ver" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} placeholder="Masukkan nomor versi" />
              </Field>
              <Field label="Tanggal Berlaku" htmlFor="mv-date" required>
                <Input id="mv-date" type="date" value={form.effectiveDate} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} />
              </Field>
              <Field label="Status" htmlFor="mv-status" required className="sm:col-span-2">
                <SimpleSelect
                  id="mv-status"
                  value={form.status}
                  onChange={(v) => setForm({ ...form, status: v as MasterVersion['status'] })}
                  options={['Berlaku', 'Draft', 'Tidak Berlaku']}
                />
              </Field>
              <Field label="Keterangan Perubahan" htmlFor="mv-desc" className="sm:col-span-2">
                <Textarea id="mv-desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive sm:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Versi
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
