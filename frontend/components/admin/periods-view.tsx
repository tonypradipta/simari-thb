'use client'

import { useMemo, useState } from 'react'
import { CalendarRange, CheckCircle2, Loader2, Lock, LockOpen, Pencil, Plus, Save, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDate, today } from '@/lib/format'
import { findTriwulanPeriod, triwulanState, yearStatus, type TriwulanState } from '@/lib/recap'
import { uid, useStore } from '@/lib/store'
import type { Period, PeriodStatus, PeriodType, Triwulan } from '@/lib/types'
import { cn } from '@/lib/utils'

const TRIWULAN_PERIOD_OPTIONS = [
  {
    key: 'I',
    label: 'Triwulan I',
    display: 'Triwulan I (Januari, Februari, Maret)',
    startMonth: '01-01',
    endMonth: '03-31',
    defaultDeadline: (y: number) => `${y}-04-10`,
  },
  {
    key: 'II',
    label: 'Triwulan II',
    display: 'Triwulan II (April, Mei, Juni)',
    startMonth: '04-01',
    endMonth: '06-30',
    defaultDeadline: (y: number) => `${y}-07-10`,
  },
  {
    key: 'III',
    label: 'Triwulan III',
    display: 'Triwulan III (Juli, Agustus, September)',
    startMonth: '07-01',
    endMonth: '09-30',
    defaultDeadline: (y: number) => `${y}-10-10`,
  },
  {
    key: 'IV',
    label: 'Triwulan IV',
    display: 'Triwulan IV (Oktober, November, Desember)',
    startMonth: '10-01',
    endMonth: '12-31',
    defaultDeadline: (y: number) => `${y + 1}-01-10`,
  },
] as const

type TriwulanPeriodKey = (typeof TRIWULAN_PERIOD_OPTIONS)[number]['key']

function inferTriwulanKey(p: Pick<Period, 'label' | 'openDate'>): TriwulanPeriodKey {
  const lbl = p.label.toLowerCase()
  if (lbl.includes('triwulan iv')) return 'IV'
  if (lbl.includes('triwulan iii')) return 'III'
  if (lbl.includes('triwulan ii')) return 'II'
  if (lbl.includes('triwulan i')) return 'I'
  const m = Number((p.openDate || '').slice(5, 7)) || 1
  if (m <= 3) return 'I'
  if (m <= 6) return 'II'
  if (m <= 9) return 'III'
  return 'IV'
}

const MIN_YEAR = 2020
const MAX_YEAR = 2100

const autoName = (label: string, year: number) => `Pelaporan ${label} ${year}`

/** Pindahkan periode ke tahun lain; nama ikut berubah hanya bila masih memuat tahun lama. */
function withYear(p: Period, nextYear: number): Period {
  const shift = (date: string) => {
    const y = Number(date.slice(0, 4))
    return y ? `${y + nextYear - p.year}${date.slice(4)}` : date
  }
  return {
    ...p,
    year: nextYear,
    name: p.name.replace(String(p.year), String(nextYear)),
    openDate: shift(p.openDate),
    closeDate: shift(p.closeDate),
    deadline: shift(p.deadline),
  }
}

const PERIOD_TYPES: { value: PeriodType; label: string }[] = [
  { value: 'tahunan', label: 'Tahunan' },
  { value: 'triwulan', label: 'Triwulan' },
]

const PERIOD_STATUSES: { value: PeriodStatus; label: string }[] = [
  { value: 'aktif', label: 'Aktif' },
  { value: 'ditutup', label: 'Ditutup' },
  { value: 'dibuka', label: 'Dibuka kembali' },
]

const emptyPeriod = (adminName: string, year: number): Period => {
  const tw = TRIWULAN_PERIOD_OPTIONS[0]
  return {
    id: '',
    name: autoName(tw.label, year),
    year,
    type: 'triwulan',
    label: tw.label,
    openDate: `${year}-${tw.startMonth}`,
    closeDate: `${year}-${tw.endMonth}`,
    deadline: tw.defaultDeadline(year),
    status: 'aktif',
    admin: adminName,
  }
}

const TW_STATE_BADGE: Record<TriwulanState, { label: string; className: string }> = {
  berjalan: { label: 'Berjalan', className: 'bg-risk-r/15 text-risk-r' },
  belum: { label: 'Belum dimulai', className: 'bg-muted text-muted-foreground' },
  berakhir: { label: 'Berakhir otomatis', className: 'bg-navy/10 text-navy-2' },
  admin: { label: 'Ditutup admin', className: 'bg-navy text-primary-foreground' },
  dibuka: { label: 'Dibuka kembali', className: 'bg-action/30 text-navy' },
}

/** Periode triwulan baru dengan rentang dan tenggat bawaan. */
const triwulanPeriod = (key: Triwulan, year: number, adminName: string, status: PeriodStatus): Period => {
  const tw = TRIWULAN_PERIOD_OPTIONS.find((o) => o.key === key) ?? TRIWULAN_PERIOD_OPTIONS[0]
  return {
    id: uid('p'),
    name: autoName(tw.label, year),
    year,
    type: 'triwulan',
    label: tw.label,
    openDate: `${year}-${tw.startMonth}`,
    closeDate: `${year}-${tw.endMonth}`,
    deadline: tw.defaultDeadline(year),
    status,
    admin: adminName,
  }
}

export function PeriodsView() {
  const { ready, user, year, periods, savePeriod, deletePeriod } = useStore()

  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [form, setForm] = useState<Period | null>(null)
  const [yearText, setYearText] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<Period | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [twAction, setTwAction] = useState<{ tw: Triwulan; close: boolean } | null>(null)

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

  const todayStr = today()
  const twRows = TRIWULAN_PERIOD_OPTIONS.map((opt) => {
    const period = findTriwulanPeriod(periods, year, opt.key)
    const end = period?.closeDate || `${year}-${opt.endMonth}`
    return { opt, period, state: triwulanState(periods, year, opt.key, todayStr), ended: todayStr > end }
  })

  /**
   * Periode triwulan setelah ditutup / dibuka; dibuat baru bila belum ada.
   * Triwulan yang sudah lewat dibuka dengan status `dibuka` (izin admin untuk mengubah catatannya),
   * dan ditutup lagi dengan kembali ke jadwal (`aktif`) sehingga otomatis tertutup oleh tanggalnya.
   */
  const nextTwPeriod = (tw: Triwulan, close: boolean): Period => {
    const existing = findTriwulanPeriod(periods, year, tw)
    const ended = twRows.find((r) => r.opt.key === tw)?.ended ?? false
    const status: PeriodStatus = close ? (ended ? 'aktif' : 'ditutup') : ended ? 'dibuka' : 'aktif'
    return existing ? { ...existing, status, admin: user.name } : triwulanPeriod(tw, year, user.name, status)
  }

  // Bila tanpa periode tahunan dan semua periode tahun ini ditutup, seluruh data tahun itu ikut terkunci.
  const closesWholeYear = (tw: Triwulan) => {
    const next = nextTwPeriod(tw, true)
    const simulated = periods.some((p) => p.id === next.id) ? periods.map((p) => (p.id === next.id ? next : p)) : [...periods, next]
    return yearStatus(periods, year) !== 'ditutup' && yearStatus(simulated, year) === 'ditutup'
  }

  const applyTwAction = async () => {
    if (!twAction) return
    try {
      await savePeriod(nextTwPeriod(twAction.tw, twAction.close))
      toast.success(`Triwulan ${twAction.tw} ${year} ${twAction.close ? 'ditutup' : 'dibuka kembali'}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status triwulan')
    } finally {
      setTwAction(null)
    }
  }

  const submit = async () => {
    if (!form) return
    if (!form.name.trim() || !form.deadline) {
      setError('Nama periode dan batas pengajuan (deadline) wajib diisi.')
      return
    }
    if (Number(yearText) !== form.year) {
      setError(`Tahun harus antara ${MIN_YEAR} dan ${MAX_YEAR}.`)
      return
    }
    setSaving(true)
    setError('')
    try {
      await savePeriod({
        ...form,
        id: form.id || uid('p'),
        name: form.name.trim(),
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
                : p.status === 'dibuka'
                  ? 'bg-action/30 text-navy'
                  : 'bg-muted text-muted-foreground',
          )}
        >
          {p.status === 'aktif' && <CheckCircle2 className="size-3" />}
          {p.status === 'ditutup' && <Lock className="size-3" />}
          {p.status === 'dibuka' && <LockOpen className="size-3" />}
          {p.status === 'dibuka' ? 'dibuka kembali' : p.status}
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
              setYearText(String(p.year))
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
              setYearText(String(year))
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

      <Panel
        title={`Penutupan Triwulan ${year}`}
        description="Triwulan otomatis tertutup setelah tanggal akhirnya lewat. Tutup lebih awal bila pencatatan progres pengendalian dan keterjadian risiko triwulan itu sudah selesai; divisi tidak dapat lagi mencatat, mengubah, atau menghapus data triwulan yang ditutup. Bila divisi perlu memperbaiki catatan triwulan yang sudah lewat, setujui dengan Buka Kembali lalu tutup kembali setelah selesai."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {twRows.map(({ opt, period, state, ended }) => {
            const badge = TW_STATE_BADGE[state]
            return (
              <div key={opt.key} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-foreground">{opt.label}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDate(period?.openDate || `${year}-${opt.startMonth}`)} – {formatDate(period?.closeDate || `${year}-${opt.endMonth}`)}
                    </span>
                  </div>
                  <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium', badge.className)}>
                    {(state === 'admin' || state === 'berakhir') && <Lock className="size-3" aria-hidden />}
                    {state === 'dibuka' && <LockOpen className="size-3" aria-hidden />}
                    {badge.label}
                  </span>
                </div>
                {state === 'admin' || state === 'berakhir' ? (
                  <>
                    {state === 'berakhir' && (
                      <p className="text-[11px] text-muted-foreground">Ditutup otomatis sejak {formatDate(period?.closeDate || `${year}-${opt.endMonth}`)}.</p>
                    )}
                    <Button size="sm" variant="outline" onClick={() => setTwAction({ tw: opt.key, close: false })}>
                      <LockOpen /> Buka Kembali
                    </Button>
                  </>
                ) : state === 'dibuka' ? (
                  <>
                    <p className="text-[11px] text-muted-foreground">Divisi dapat mengubah atau menghapus catatan triwulan ini sampai ditutup kembali.</p>
                    <Button size="sm" variant="outline" onClick={() => setTwAction({ tw: opt.key, close: true })}>
                      <Lock /> Tutup Kembali
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setTwAction({ tw: opt.key, close: true })}>
                    <Lock /> Tutup Triwulan
                  </Button>
                )}
              </div>
            )
          })}
        </div>
      </Panel>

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
                <Input
                  id="p-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Masukkan nama periode pelaporan"
                />
              </Field>
              <Field label="Tahun" htmlFor="p-year" required>
                <Input
                  id="p-year"
                  type="number"
                  min={MIN_YEAR}
                  max={MAX_YEAR}
                  value={yearText}
                  onChange={(e) => {
                    setYearText(e.target.value)
                    const y = Number(e.target.value)
                    if (Number.isInteger(y) && y >= MIN_YEAR && y <= MAX_YEAR) setForm(withYear(form, y))
                  }}
                />
              </Field>
              {form.type === 'triwulan' && <Field label="Jenis (Triwulan)" htmlFor="p-type" required>
                <SimpleSelect
                  id="p-type"
                  value={inferTriwulanKey(form)}
                  onChange={(v) => {
                    const tw = TRIWULAN_PERIOD_OPTIONS.find((o) => o.key === v) ?? TRIWULAN_PERIOD_OPTIONS[0]
                    const yr = form.year || year
                    setForm({
                      ...form,
                      type: 'triwulan',
                      label: tw.label,
                      name: form.name === autoName(form.label, form.year) ? autoName(tw.label, yr) : form.name,
                      openDate: `${yr}-${tw.startMonth}`,
                      closeDate: `${yr}-${tw.endMonth}`,
                      deadline: form.id ? form.deadline : tw.defaultDeadline(yr),
                    })
                  }}
                  options={TRIWULAN_PERIOD_OPTIONS.map((o) => ({ value: o.key, label: o.display }))}
                />
              </Field>}
              <Field label="Status" htmlFor="p-status" required>
                <SimpleSelect
                  id="p-status"
                  value={form.status}
                  onChange={(v) => setForm({ ...form, status: v as PeriodStatus })}
                  options={PERIOD_STATUSES}
                />
              </Field>
              <Field label="Batas Pengajuan (Deadline)" htmlFor="p-dead" required>
                <Input
                  id="p-dead"
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                />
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
        open={!!twAction}
        onOpenChange={(o) => !o && setTwAction(null)}
        title={twAction ? `${twAction.close ? 'Tutup' : 'Buka kembali'} Triwulan ${twAction.tw} ${year}?` : ''}
        description={
          !twAction
            ? ''
            : twAction.close
              ? `Seluruh divisi tidak dapat lagi mencatat, mengubah, atau menghapus progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw}. Divisi akan menerima notifikasi.${
                  closesWholeYear(twAction.tw) ? ` Karena tidak ada periode tahunan dan semua periode ${year} kini ditutup, seluruh data periode ${year} juga ikut terkunci.` : ''
                }`
              : twRows.find((r) => r.opt.key === twAction.tw)?.ended
                ? `Triwulan ${twAction.tw} sudah lewat. Dengan persetujuan ini, seluruh divisi dapat kembali mencatat, mengubah, atau menghapus progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw} sampai Anda menutupnya kembali. Divisi akan menerima notifikasi.`
                : `Divisi dapat kembali mencatat progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw} sampai tanggal akhir triwulan. Divisi akan menerima notifikasi.`
        }
        confirmLabel={twAction?.close ? 'Ya, Tutup' : 'Ya, Buka Kembali'}
        destructive={!!twAction?.close}
        onConfirm={applyTwAction}
      />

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
