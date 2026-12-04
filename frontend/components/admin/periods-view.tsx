'use client'

import { useMemo, useState } from 'react'
import { CalendarRange, CheckCircle2, Loader2, Lock, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDate } from '@/lib/format'
import { uid, useStore } from '@/lib/store'
import type { Period, PeriodStatus, PeriodType } from '@/lib/types'
import { cn } from '@/lib/utils'

const PERIOD_TYPES: { value: PeriodType; label: string }[] = [
  { value: 'tahunan', label: 'Tahunan' },
  { value: 'semester', label: 'Semester' },
  { value: 'triwulan', label: 'Triwulan' },
]

const PERIOD_STATUSES: { value: PeriodStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'aktif', label: 'Aktif' },
  { value: 'ditutup', label: 'Ditutup' },
]

const emptyPeriod = (adminName: string, year: number): Period => ({
  id: '',
  name: `Periode Manajemen Risiko ${year}`,
  year,
  type: 'tahunan',
  label: 'Tahunan',
  openDate: `${year}-01-01`,
  closeDate: `${year}-12-31`,
  deadline: `${year}-03-31`,
  status: 'draft',
  admin: adminName,
})

export function PeriodsView() {
  const { ready, user, year, periods, savePeriod, deletePeriod } = useStore()

  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [form, setForm] = useState<Period | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Period | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const rows = useMemo(
    () =>
      periods.filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false
        if (typeFilter !== 'all' && p.type !== typeFilter) return false
        return true
      }),
    [periods, statusFilter, typeFilter],
  )

  if (!ready || !user) return null

  const activeCount = periods.filter((p) => p.status === 'aktif').length
  const draftCount = periods.filter((p) => p.status === 'draft').length
  const closedCount = periods.filter((p) => p.status === 'ditutup').length

  const submit = async () => {
    if (!form) return
    if (!form.name.trim() || !form.label.trim()) {
      setError('Nama dan label periode wajib diisi.')
      return
    }
    if (form.closeDate < form.openDate) {
      setError('Tanggal tutup tidak boleh sebelum tanggal buka.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await savePeriod({
        ...form,
        id: form.id || uid('p'),
        name: form.name.trim(),
        label: form.label.trim(),
        admin: form.admin.trim() || user.name,
      })
      toast.success(form.id ? 'Periode diperbarui' : 'Periode ditambahkan')
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan periode')
    } finally {
      setSaving(false)
    }
  }

  const columns: Column<Period>[] = [
    {
      key: 'name',
      header: 'Periode',
      sortValue: (p) => p.year,
      cell: (p) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{p.name}</span>
          <span className="text-[11px] text-muted-foreground">Tahun {p.year} · {p.label}</span>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Jenis',
      sortValue: (p) => p.type,
      cell: (p) => <span className="capitalize text-xs text-muted-foreground">{p.type}</span>,
    },
    {
      key: 'range',
      header: 'Rentang Pelaksanaan',
      className: 'text-xs text-muted-foreground whitespace-nowrap',
      cell: (p) => `${formatDate(p.openDate)} – ${formatDate(p.closeDate)}`,
    },
    {
      key: 'deadline',
      header: 'Batas Pengajuan',
      sortValue: (p) => p.deadline,
      className: 'text-xs font-medium whitespace-nowrap',
      cell: (p) => formatDate(p.deadline),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (p) => p.status,
      cell: (p) => (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize',
            p.status === 'aktif'
              ? 'bg-risk-r/15 text-risk-r'
              : p.status === 'ditutup'
                ? 'bg-navy text-primary-foreground'
                : 'bg-muted text-muted-foreground',
          )}
        >
          {p.status === 'aktif' && <CheckCircle2 className="size-3" />}
          {p.status === 'ditutup' && <Lock className="size-3" />}
          {p.status}
        </span>
      ),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-24 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (p) => (
        <div className="inline-flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ubah ${p.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setError('')
              setForm({ ...p })
            }}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            aria-label={`Hapus ${p.name}`}
            onClick={(e) => {
              e.stopPropagation()
              setConfirmDelete(p)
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
        title="Periode Manajemen Risiko"
        description="Buka, jadwalkan tenggat pelaporan, atau tutup periode pelaporan manajemen risiko"
        actions={
          <Button
            className="bg-brand-gradient"
            onClick={() => {
              setError('')
              setForm(emptyPeriod(user.name, year))
            }}
          >
            <Plus /> Tambah Periode
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Total Periode" value={periods.length} icon={CalendarRange} />
        <StatCard label="Aktif" value={activeCount} />
        <StatCard label="Draft" value={draftCount} />
        <StatCard label="Ditutup" value={closedCount} />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <SimpleSelect
            ariaLabel="Filter jenis"
            className="w-44"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[{ value: 'all', label: 'Semua jenis' }, ...PERIOD_TYPES]}
          />
          <SimpleSelect
            ariaLabel="Filter status"
            className="w-40"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[{ value: 'all', label: 'Semua status' }, ...PERIOD_STATUSES]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          emptyTitle="Belum ada periode terdaftar"
          emptyDescription="Tambahkan periode baru untuk mengatur jadwal buka/tutup pelaporan dan tenggat pengajuan divisi."
        />
      </Panel>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Ubah Periode' : 'Tambah Periode Baru'}</DialogTitle>
            <DialogDescription>Periode aktif baru otomatis mengirimkan notifikasi ke seluruh Divisi.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nama Periode" htmlFor="p-name" required className="sm:col-span-2">
                <Input id="p-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="Tahun" htmlFor="p-year" required>
                <Input id="p-year" type="number" min={2020} max={2100} value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} />
              </Field>
              <Field label="Jenis" htmlFor="p-type" required>
                <SimpleSelect id="p-type" value={form.type} onChange={(v) => setForm({ ...form, type: v as PeriodType })} options={PERIOD_TYPES} />
              </Field>
              <Field label="Label" htmlFor="p-label" required>
                <Input id="p-label" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Tahunan / Semester I / Triwulan I" />
              </Field>
              <Field label="Status" htmlFor="p-status" required>
                <SimpleSelect id="p-status" value={form.status} onChange={(v) => setForm({ ...form, status: v as PeriodStatus })} options={PERIOD_STATUSES} />
              </Field>
              <Field label="Tanggal Buka" htmlFor="p-open" required>
                <Input id="p-open" type="date" value={form.openDate} onChange={(e) => setForm({ ...form, openDate: e.target.value })} />
              </Field>
              <Field label="Tanggal Tutup" htmlFor="p-close" required>
                <Input id="p-close" type="date" value={form.closeDate} onChange={(e) => setForm({ ...form, closeDate: e.target.value })} />
              </Field>
              <Field label="Batas Pengajuan (Deadline)" htmlFor="p-dead" required className="sm:col-span-2">
                <Input id="p-dead" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              </Field>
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
        title="Hapus periode manajemen risiko?"
        description={`Periode "${confirmDelete?.name}" (${confirmDelete?.year}) akan dihapus permanen dari daftar periode.`}
        confirmLabel="Ya, Hapus"
        destructive
        onConfirm={async () => {
          if (!confirmDelete) return
          try {
            await deletePeriod(confirmDelete.id)
            toast.success(`Periode "${confirmDelete.name}" berhasil dihapus`)
            setConfirmDelete(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus periode')
            setConfirmDelete(null)
          }
        }}
      />
    </div>
  )
}
