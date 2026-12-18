'use client'

import { useState } from 'react'
import { CalendarCheck, CalendarClock, Loader2, Lock, LockOpen } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field, Panel } from '@/components/shared/page-header'
import { formatDate } from '@/lib/format'
import { findTriwulanPeriod, yearStatus } from '@/lib/recap'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'

/** Buka atau tutup satu tahun penuh. Divisi baru dapat mengisi data setelah periode tahunnya dibuka. */
export function AnnualPeriodPanel() {
  const { year, periods, setYearPeriod, savePeriod } = useStore()
  const [dialog, setDialog] = useState<{ year: number; action: 'buka' | 'tutup' | 'batas'; deadline: string } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const status = yearStatus(periods, year)
  const annual = periods.find((p) => p.year === year && p.type === 'tahunan')
  const defaultDeadline = annual?.deadline || findTriwulanPeriod(periods, year, 'IV')?.deadline || `${year + 1}-01-10`
  const open = status === 'aktif'

  const badge = open
    ? { label: 'Dibuka', className: 'bg-risk-r/15 text-risk-r', icon: CalendarCheck }
    : status === 'ditutup'
      ? { label: 'Ditutup', className: 'bg-navy text-primary-foreground', icon: Lock }
      : { label: 'Belum dibuka', className: 'bg-muted text-muted-foreground', icon: Lock }
  const BadgeIcon = badge.icon

  const submit = async () => {
    if (!dialog) return
    if (dialog.action !== 'tutup' && !dialog.deadline) return setError('Batas pengajuan laporan wajib diisi.')
    setSaving(true)
    setError('')
    try {
      if (dialog.action === 'batas') {
        if (!annual) return
        await savePeriod({ ...annual, deadline: dialog.deadline })
        toast.success(`Batas pengajuan laporan ${dialog.year} diperbarui`)
      } else {
        await setYearPeriod(dialog.year, dialog.action, dialog.deadline || undefined)
        toast.success(`Periode ${dialog.year} ${dialog.action === 'buka' ? 'dibuka' : 'ditutup'}`)
      }
      setDialog(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status periode')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel>
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-semibold text-foreground">Periode Tahun {year}</h2>
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium', badge.className)}>
              <BadgeIcon className="size-3" aria-hidden /> {badge.label}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {open
              ? 'Divisi dapat mengisi konteks, risiko, analisis, evaluasi, dan RTP. Progres dan keterjadian risiko mengikuti jadwal triwulan.'
              : status === 'ditutup'
                ? 'Seluruh data tahun ini hanya dapat dibaca oleh divisi.'
                : 'Divisi belum dapat mengisi data apa pun sampai periode ini dibuka.'}
            {annual && ` Batas pengajuan laporan: ${formatDate(annual.deadline)}.`}
          </p>
          <p className="text-[11px] text-muted-foreground">Untuk tahun lain, ganti pilihan periode di bagian atas halaman.</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
        {open && annual && (
          <Button
            variant="outline"
            onClick={() => {
              setError('')
              setDialog({ year, action: 'batas', deadline: annual.deadline })
            }}
          >
            <CalendarClock /> Ubah Batas Pengajuan
          </Button>
        )}
        <Button
          className="bg-navy! bg-none! text-white"
          onClick={() => {
            setError('')
            setDialog({ year, action: open ? 'tutup' : 'buka', deadline: open ? '' : defaultDeadline })
          }}
        >
          {open ? <Lock /> : <LockOpen />} {open ? 'Tutup Periode' : status === 'ditutup' ? 'Buka Kembali Periode' : 'Buka Periode'}
        </Button>
        </div>
      </div>

      <Dialog open={!!dialog} onOpenChange={(o) => !o && !saving && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{!dialog ? '' : dialog.action === 'batas' ? `Ubah batas pengajuan laporan ${dialog.year}` : `${dialog.action === 'buka' ? 'Buka' : 'Tutup'} periode ${dialog.year}?`}</DialogTitle>
            <DialogDescription>
              {dialog?.action === 'tutup'
                ? `Seluruh data ${dialog.year}, dari konteks sampai keterjadian risiko, hanya dapat dibaca oleh divisi, dan laporan tidak dapat diajukan lagi. Periode dapat dibuka kembali kapan saja.`
                : dialog?.action === 'batas'
                ? 'Tanggal ini tampil di dashboard dan halaman Laporan setiap divisi.'
                : 'Divisi dapat mulai mengisi data dan akan menerima notifikasi. Triwulan yang belum ada dibuat otomatis; status triwulan yang sudah ada tidak berubah.'}
            </DialogDescription>
          </DialogHeader>
          {dialog && dialog.action !== 'tutup' && (
            <Field label="Batas pengajuan laporan" htmlFor="annual-deadline" required>
              <Input id="annual-deadline" type="date" value={dialog.deadline} onChange={(e) => setDialog({ ...dialog, deadline: e.target.value })} />
            </Field>
          )}
          {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => setDialog(null)}>Batal</Button>
            <Button variant={dialog?.action === 'tutup' ? 'danger' : 'default'} disabled={saving} onClick={submit}>
              {saving && <Loader2 className="animate-spin" />} {dialog?.action === 'tutup' ? 'Ya, Tutup' : dialog?.action === 'batas' ? 'Simpan' : 'Ya, Buka'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
