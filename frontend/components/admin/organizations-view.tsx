'use client'

import { useMemo, useState } from 'react'
import { Building2, CheckCircle2, Loader2, Pencil, Plus, Save, Search, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { uid, useOrgName, useStore } from '@/lib/store'
import type { OrgType, Organization } from '@/lib/types'
import { cn } from '@/lib/utils'

const ORG_TYPES: { value: OrgType; label: string }[] = [
  { value: 'perusahaan', label: 'Perusahaan' },
  { value: 'bidang', label: 'Direktorat' },
  { value: 'bagian', label: 'Bidang / Satuan' },
  { value: 'cabang', label: 'Cabang' },
  { value: 'seksi', label: 'Sub Bidang / Unit' },
]

const emptyOrg = (): Organization => ({
  id: '',
  code: '',
  name: '',
  type: 'bagian',
  parentId: 'org-root',
  active: true,
  isReportingUnit: false,
})

export function OrganizationsView() {
  const { ready, orgs, saveOrg, deleteOrg } = useStore()
  const orgName = useOrgName()

  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [form, setForm] = useState<Organization | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Organization | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return orgs.filter((o) => {
      if (typeFilter !== 'all' && o.type !== typeFilter) return false
      if (statusFilter === 'active' && !o.active) return false
      if (statusFilter === 'inactive' && o.active) return false
      if (query && ![o.code, o.name, o.type].some((v) => v.toLowerCase().includes(query))) return false
      return true
    })
  }, [orgs, q, typeFilter, statusFilter])

  if (!ready) return null

  const activeCount = orgs.filter((o) => o.active).length
  const reportingCount = orgs.filter((o) => o.isReportingUnit).length

  const submit = async () => {
    if (!form) return
    if (!form.code.trim() || !form.name.trim()) {
      setError('Kode dan nama organisasi wajib diisi.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await saveOrg({
        ...form,
        id: form.id || uid('org'),
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        parentId: form.parentId || null,
      })
      toast.success(form.id ? 'Organisasi diperbarui' : 'Organisasi ditambahkan')
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan organisasi')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<Organization>[] = [
    {
      key: 'code',
      header: 'Kode',
      sortValue: (o) => o.code,
      className: 'whitespace-nowrap',
      cell: (o) => <span className="font-mono text-xs font-semibold text-brand">{o.code}</span>,
    },
    {
      key: 'name',
      header: 'Nama Divisi',
      sortValue: (o) => o.name,
      cell: (o) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{o.name}</span>
          {o.isReportingUnit && (
            <span className="text-[11px] font-medium text-brand">Divisi Pelapor Manajemen Risiko</span>
          )}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Tingkat',
      sortValue: (o) => o.type,
      cell: (o) => (
        <span className="text-xs text-muted-foreground">
          {ORG_TYPES.find((t) => t.value === o.type)?.label ?? o.type}
        </span>
      ),
    },
    {
      key: 'parent',
      header: 'Induk Organisasi',
      sortValue: (o) => (o.parentId ? orgName(o.parentId) : ''),
      cell: (o) => <span className="text-xs text-muted-foreground">{o.parentId ? orgName(o.parentId) : '– (Puncak)'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (o) => (o.active ? 1 : 0),
      cell: (o) => (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
            o.active ? 'bg-risk-r/15 text-risk-r' : 'bg-muted text-muted-foreground',
          )}
        >
          {o.active ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
          {o.active ? 'Aktif' : 'Nonaktif'}
        </span>
      ),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-24 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (o) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ubah ${o.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setError('')
              setForm({ ...o })
            }}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            aria-label={`Hapus ${o.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setConfirmDelete(o)
            }}
          >
            <Trash2 />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Manajemen Organisasi"
        description="Kelola struktur hierarki perusahaan, direktorat, bidang, cabang, dan sub bidang"
        actions={
          <Button
            className="bg-brand-gradient"
            onClick={() => {
              setError('')
              setForm(emptyOrg())
            }}
          >
            <Plus /> Tambah Divisi
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Total Divisi" value={orgs.length} icon={Building2} />
        <StatCard label="Divisi Aktif" value={activeCount} />
        <StatCard label="Divisi Nonaktif" value={orgs.length - activeCount} />
        <StatCard label="Divisi Pelapor" value={reportingCount} hint="Wajib lapor tahunan" />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari kode atau nama divisi..."
              className="pl-9"
              aria-label="Cari organisasi"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <SimpleSelect
              ariaLabel="Filter tingkat"
              className="w-44"
              value={typeFilter}
              onChange={setTypeFilter}
              options={[{ value: 'all', label: 'Semua tingkat' }, ...ORG_TYPES]}
            />
            <SimpleSelect
              ariaLabel="Filter status"
              className="w-40"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'Semua status' },
                { value: 'active', label: 'Aktif' },
                { value: 'inactive', label: 'Nonaktif' },
              ]}
            />
          </div>
        </div>
        <DataTable columns={columns} rows={rows} emptyTitle="Tidak ada divisi" emptyDescription="Ubah filter atau tambahkan divisi baru." />
      </Panel>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Ubah Divisi Organisasi' : 'Tambah Divisi Organisasi'}</DialogTitle>
            <DialogDescription>Struktur organisasi menentukan cakupan Risk Register dan pelaporan divisi.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Kode Divisi" htmlFor="org-code" required>
                <Input id="org-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Masukkan kode unit / divisi" />
              </Field>
              <Field label="Tingkat" htmlFor="org-type" required>
                <SimpleSelect id="org-type" value={form.type} onChange={(v) => setForm({ ...form, type: v as OrgType })} options={ORG_TYPES} />
              </Field>
              <Field label="Nama Divisi" htmlFor="org-name" required className="sm:col-span-2">
                <Input id="org-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Masukkan nama unit / divisi" />
              </Field>
              <Field label="Induk Organisasi" htmlFor="org-parent" className="sm:col-span-2">
                <SimpleSelect
                  id="org-parent"
                  value={form.parentId ?? ''}
                  onChange={(v) => setForm({ ...form, parentId: v || null })}
                  options={[
                    { value: '', label: 'Tidak ada (Organisasi Puncak)' },
                    ...orgs.filter((o) => o.id !== form.id).map((o) => ({ value: o.id, label: `${o.code} – ${o.name}` })),
                  ]}
                />
              </Field>
              <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium">Divisi Pelapor Manajemen Risiko</span>
                  <span className="text-[11px] text-muted-foreground">Divisi wajib menyusun dan mengajukan laporan tahunan.</span>
                </div>
                <Switch checked={!!form.isReportingUnit} onCheckedChange={(v) => setForm({ ...form, isReportingUnit: v })} />
              </div>
              <div className="flex items-center justify-between rounded-lg border p-3 sm:col-span-2">
                <span className="text-xs font-medium">Status Aktif</span>
                <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              </div>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive sm:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title="Hapus divisi organisasi?"
        description={`Divisi "${confirmDelete?.name}" (${confirmDelete?.code}) akan dihapus permanen. Pastikan tidak ada sub-divisi, pengguna, atau data risiko terkait.`}
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          try {
            await deleteOrg(confirmDelete.id)
            toast.success(`Divisi "${confirmDelete.name}" berhasil dihapus`)
            setConfirmDelete(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus organisasi')
            setConfirmDelete(null)
          }
        }}
      />
    </div>
  )
}
