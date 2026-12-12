'use client'

import { useState, type ReactNode } from 'react'
import { Building2, ChevronRight, Loader2, Pencil, Plus, Save, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Field, PageHeader, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { descendantIds, uid, useStore } from '@/lib/store'
import type { OrgType, Organization } from '@/lib/types'
import { cn } from '@/lib/utils'

const TYPE_LABEL: Record<OrgType, string> = {
  perusahaan: 'Perusahaan',
  bidang: 'Direktorat',
  bagian: 'Bidang / Satuan',
  cabang: 'Cabang',
  seksi: 'Sub Bidang / Unit',
}

/** Tingkat induk yang boleh; harus sama dengan PARENT_TYPES di OrganizationController.php. */
const PARENT_TYPES: Record<OrgType, OrgType[]> = {
  perusahaan: [],
  bidang: ['perusahaan', 'bidang'],
  bagian: ['bidang', 'perusahaan'],
  cabang: ['cabang', 'bidang', 'perusahaan'],
  seksi: ['bagian', 'cabang'],
}

const isMain = (o: Organization) => o.type === 'bagian' || o.type === 'cabang'
const canReport = (type: OrgType) => type === 'bagian' || type === 'cabang'
const byCode = (a: Organization, b: Organization) => a.code.localeCompare(b.code, 'id', { numeric: true })

const newOrg = (type: OrgType, parentId: string): Organization => ({
  id: '',
  code: '',
  name: '',
  type,
  parentId,
  active: true,
  isReportingUnit: canReport(type),
})

function RowActions({ org, onEdit, onDelete }: { org: Organization; onEdit: (o: Organization) => void; onDelete: (o: Organization) => void }) {
  return (
    <span className="flex shrink-0 items-center">
      <Button variant="ghost" size="icon-sm" aria-label={`Ubah ${org.name}`} onClick={() => onEdit(org)}><Pencil /></Button>
      {org.type !== 'perusahaan' && (
        <Button variant="ghost" size="icon-sm" className="text-destructive hover:text-destructive" aria-label={`Hapus ${org.name}`} onClick={() => onDelete(org)}>
          <Trash2 />
        </Button>
      )}
    </span>
  )
}

function InactiveBadge({ org }: { org: Organization }) {
  if (org.active) return null
  return <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Nonaktif</span>
}

export function OrganizationsView() {
  const { ready, orgs, saveOrg, deleteOrg } = useStore()

  const [q, setQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [opened, setOpened] = useState<Set<string>>(new Set())
  const [form, setForm] = useState<Organization | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Organization | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!ready) return null

  const childrenOf = (id: string) => orgs.filter((o) => o.parentId === id).sort(byCode)
  const subsOf = (id: string) => childrenOf(id).filter((o) => o.type === 'seksi')

  // Kelompok = organisasi yang membawahi bidang/cabang: direktorat, dan "Cabang" yang membawahi semua cabang.
  const groups = orgs
    .filter((o) => o.type !== 'seksi' && childrenOf(o.id).some(isMain))
    .sort(
      (a, b) =>
        Number(a.type === 'cabang') - Number(b.type === 'cabang') ||
        // Direktur Utama membawahi paling banyak, jadi tampil lebih dulu.
        descendantIds(orgs, b.id).length - descendantIds(orgs, a.id).length ||
        byCode(a, b),
    )
  const groupIds = new Set(groups.map((g) => g.id))
  // Organisasi yang induknya hilang atau belum punya isi tetap harus terlihat supaya bisa diperbaiki.
  const placed = new Set<string>()
  groups.forEach((g) => {
    placed.add(g.id)
    childrenOf(g.id).filter((o) => isMain(o) || o.type === 'seksi').forEach((o) => {
      placed.add(o.id)
      subsOf(o.id).forEach((s) => placed.add(s.id))
    })
  })
  const company = orgs.find((o) => o.type === 'perusahaan')
  const unplaced = orgs.filter((o) => !placed.has(o.id) && o.id !== company?.id).sort(byCode)

  const query = q.trim().toLowerCase()
  const filtering = !!query || statusFilter !== 'all'
  const matches = (o: Organization) =>
    (statusFilter === 'all' || o.active === (statusFilter === 'active')) &&
    (!query || o.name.toLowerCase().includes(query) || o.code.toLowerCase().includes(query))

  const openForm = (org: Organization) => {
    setError('')
    setForm(org)
  }
  const toggle = (id: string) =>
    setOpened((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const parentOptions = form
    ? orgs
        .filter((o) => PARENT_TYPES[form.type].includes(o.type))
        .filter((o) => !form.id || !descendantIds(orgs, form.id).includes(o.id))
        .sort(byCode)
        .map((o) => ({ value: o.id, label: `${o.name} (${o.code})` }))
    : []

  const submit = async () => {
    if (!form) return
    if (!form.code.trim() || !form.name.trim()) return setError('Kode dan nama wajib diisi.')
    if (form.type !== 'perusahaan' && !parentOptions.some((o) => o.value === form.parentId)) return setError('Pilih induk organisasi.')
    setSaving(true)
    setError('')
    try {
      await saveOrg({
        ...form,
        id: form.id || uid('org'),
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        parentId: form.type === 'perusahaan' ? null : form.parentId,
        isReportingUnit: canReport(form.type) && !!form.isReportingUnit,
      })
      // Sub bidang yang baru disimpan langsung terlihat di bidangnya.
      if (form.type === 'seksi' && form.parentId) {
        const parentId = form.parentId
        setOpened((prev) => new Set(prev).add(parentId))
      }
      toast.success(form.id ? 'Organisasi diperbarui' : `${TYPE_LABEL[form.type]} ditambahkan`)
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan organisasi')
    } finally {
      setSaving(false)
    }
  }

  /** Baris bidang/cabang beserta sub bidangnya; null bila tidak cocok dengan pencarian. */
  const renderUnit = (org: Organization, subs: Organization[], label: ReactNode, editable: boolean) => {
    const self = editable && matches(org)
    const hits = subs.filter(matches)
    if (filtering && !self && hits.length === 0) return null
    const shown = filtering && !self ? hits : subs
    const isOpen = opened.has(org.id) || (filtering && hits.length > 0)
    return (
      <li key={`${org.id}-${editable ? 'unit' : 'umum'}`}>
        <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => toggle(org.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} aria-hidden />
            <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="text-sm font-medium text-foreground">{label}</span>
              {editable && <span className="text-xs tabular-nums text-muted-foreground">{org.code}</span>}
              {editable && <InactiveBadge org={org} />}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {subs.length > 0 ? `${subs.length} sub bidang` : editable && org.type === 'cabang' ? '' : 'Belum ada sub bidang'}
            </span>
            {editable && org.isReportingUnit && (
              <span className="hidden shrink-0 rounded-full bg-pale px-2 py-0.5 text-[11px] font-semibold text-brand sm:inline">Pelapor</span>
            )}
          </button>
          {editable && <RowActions org={org} onEdit={(o) => openForm({ ...o })} onDelete={setConfirmDelete} />}
        </div>
        {isOpen && (
          <ul className="mb-3 ml-7 mr-3 flex flex-col border-l pl-3 sm:ml-9 sm:mr-4">
            {shown.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-0.5">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  <span className="text-foreground">{s.name}</span>
                  <span className="tabular-nums text-muted-foreground">{s.code}</span>
                  <InactiveBadge org={s} />
                </span>
                <RowActions org={s} onEdit={(o) => openForm({ ...o })} onDelete={setConfirmDelete} />
              </li>
            ))}
            <li className="pt-1">
              <Button variant="ghost" size="sm" className="text-brand" onClick={() => openForm(newOrg('seksi', org.id))}>
                <Plus /> Tambah Sub Bidang
              </Button>
            </li>
          </ul>
        )}
      </li>
    )
  }

  const sections = groups
    .map((group) => {
      const rows = childrenOf(group.id)
        .filter((o) => isMain(o) && !groupIds.has(o.id))
        .map((o) => renderUnit(o, subsOf(o.id), o.name, true))
        .filter(Boolean)
      const shared = subsOf(group.id)
      const sharedRow = shared.length > 0 ? renderUnit(group, shared, 'Sub bidang untuk semua cabang', false) : null
      const visible = rows.length > 0 || !!sharedRow
      return { group, rows, sharedRow, visible: visible || (filtering && matches(group)) }
    })
    .filter((s) => s.visible)
  const visibleUnplaced = filtering ? unplaced.filter(matches) : unplaced

  const reportingCount = orgs.filter((o) => o.isReportingUnit && o.active).length
  const subCount = orgs.filter((o) => o.type === 'seksi').length
  const inactiveCount = orgs.filter((o) => !o.active).length
  const deletingChildren = confirmDelete ? childrenOf(confirmDelete.id).length : 0
  const typeOptions: OrgType[] = form?.type === 'perusahaan' ? ['perusahaan'] : ['bagian', 'cabang', 'seksi', 'bidang']

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Manajemen Organisasi"
        description="Struktur perusahaan: direktorat, bidang, cabang, dan sub bidangnya"
        actions={
          <Button className="bg-brand-gradient" onClick={() => openForm(newOrg('bagian', ''))}>
            <Plus /> Tambah Bidang / Cabang
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard tone="brand" label="Divisi Pelapor" value={reportingCount} icon={Building2} hint="Menyusun laporan manajemen risiko" />
        <StatCard label="Sub Bidang" value={subCount} />
        <StatCard label="Nonaktif" value={inactiveCount} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari bidang, cabang, atau sub bidang..." className="bg-card pl-9" aria-label="Cari organisasi" />
        </div>
        <SimpleSelect
          ariaLabel="Filter status"
          className="w-full sm:w-40"
          value={statusFilter}
          onChange={setStatusFilter}
          options={[
            { value: 'all', label: 'Semua status' },
            { value: 'active', label: 'Aktif' },
            { value: 'inactive', label: 'Nonaktif' },
          ]}
        />
      </div>

      {company && !filtering && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-gradient px-4 py-3 text-primary-foreground">
          <span className="text-sm font-semibold">{company.name}</span>
          <Button variant="ghost" size="icon-sm" className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground" aria-label={`Ubah ${company.name}`} onClick={() => openForm({ ...company })}>
            <Pencil />
          </Button>
        </div>
      )}

      {sections.map(({ group, rows, sharedRow }) => (
        <section key={group.id} className="rounded-xl border bg-card">
          <header className="flex items-center justify-between gap-3 border-b px-4 py-2.5">
            <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              {group.name} <InactiveBadge org={group} />
            </h2>
            <RowActions org={group} onEdit={(o) => openForm({ ...o })} onDelete={setConfirmDelete} />
          </header>
          <ul className="divide-y">
            {rows}
            {sharedRow}
          </ul>
        </section>
      ))}

      {visibleUnplaced.length > 0 && (
        <section className="rounded-xl border bg-card">
          <header className="border-b px-4 py-2.5">
            <h2 className="text-sm font-semibold text-foreground">Belum dikelompokkan</h2>
            <p className="text-xs text-muted-foreground">Belum membawahi bidang, atau induknya perlu diperbaiki</p>
          </header>
          <ul className="divide-y">
            {visibleUnplaced.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 px-4 py-2">
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
                  <span className="font-medium text-foreground">{o.name}</span>
                  <span className="text-xs text-muted-foreground">{o.code} · {TYPE_LABEL[o.type]}</span>
                  <InactiveBadge org={o} />
                </span>
                <RowActions org={o} onEdit={(x) => openForm({ ...x })} onDelete={setConfirmDelete} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {sections.length === 0 && visibleUnplaced.length === 0 && (
        <p className="rounded-xl border border-dashed bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          Tidak ada organisasi yang cocok dengan pencarian.
        </p>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form ? `${form.id ? 'Ubah' : 'Tambah'} ${TYPE_LABEL[form.type]}` : ''}</DialogTitle>
            <DialogDescription>Susunan ini menentukan data risiko mana yang masuk ke laporan setiap divisi.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama" htmlFor="org-name" required className="sm:col-span-2">
                <Input id="org-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={form.type === 'seksi' ? 'Contoh: Sub Bidang Lab' : 'Contoh: Bidang Produksi'} />
              </Field>
              <Field label="Kode" htmlFor="org-code" required hint={form.type === 'seksi' ? 'Contoh: PRD-LB' : 'Contoh: PRD. Dipakai pada nomor risiko'}>
                <Input id="org-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </Field>
              <Field label="Tingkat" htmlFor="org-type" required>
                <SimpleSelect
                  id="org-type"
                  value={form.type}
                  disabled={form.type === 'perusahaan'}
                  onChange={(v) => {
                    const type = v as OrgType
                    const parent = orgs.find((o) => o.id === form.parentId)
                    const keepParent = !!parent && PARENT_TYPES[type].includes(parent.type)
                    setForm({ ...form, type, parentId: keepParent ? form.parentId : '', isReportingUnit: canReport(type) && (form.isReportingUnit || !form.id) })
                  }}
                  options={typeOptions.map((t) => ({ value: t, label: TYPE_LABEL[t] }))}
                />
              </Field>
              {form.type !== 'perusahaan' && (
                <Field label={form.type === 'seksi' ? 'Di bawah bidang / cabang' : 'Di bawah'} htmlFor="org-parent" required className="sm:col-span-2">
                  <SimpleSelect id="org-parent" value={form.parentId ?? ''} placeholder="Pilih induk" onChange={(v) => setForm({ ...form, parentId: v })} options={parentOptions} />
                </Field>
              )}
              {canReport(form.type) && (
                <label htmlFor="org-report" className="flex items-center justify-between gap-4 rounded-lg border p-3 sm:col-span-2">
                  <span className="flex flex-col gap-0.5">
                    <span className="text-xs font-medium">Divisi pelapor</span>
                    <span className="text-[11px] text-muted-foreground">Wajib menyusun dan mengajukan laporan manajemen risiko.</span>
                  </span>
                  <Switch id="org-report" checked={!!form.isReportingUnit} onCheckedChange={(v) => setForm({ ...form, isReportingUnit: v })} />
                </label>
              )}
              {form.type !== 'perusahaan' && (
                <label htmlFor="org-active" className="flex items-center justify-between gap-4 rounded-lg border p-3 sm:col-span-2">
                  <span className="text-xs font-medium">Aktif</span>
                  <Switch id="org-active" checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
                </label>
              )}
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive sm:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button className="bg-brand-gradient" disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={`Hapus ${confirmDelete?.name ?? ''}?`}
        description={
          deletingChildren > 0
            ? `${confirmDelete?.name} masih membawahi ${deletingChildren} organisasi. Pindahkan atau hapus dulu yang di bawahnya.`
            : 'Data akan dihapus permanen. Organisasi yang masih punya akun atau data risiko tidak dapat dihapus.'
        }
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          try {
            await deleteOrg(confirmDelete.id)
            toast.success(`${confirmDelete.name} dihapus`)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus organisasi')
          } finally {
            setConfirmDelete(null)
          }
        }}
      />
    </div>
  )
}
