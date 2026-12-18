'use client'

import { useState } from 'react'
import { CalendarClock, Loader2, Lock, LockOpen, Save } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { Field, PageHeader, Panel } from '@/components/shared/page-header'
import { formatDate, today } from '@/lib/format'
import { TRIWULAN_RANGE, findTriwulanPeriod, triwulanState, yearStatus, type TriwulanState } from '@/lib/recap'
import { uid, useStore } from '@/lib/store'
import type { Period, PeriodStatus, Triwulan } from '@/lib/types'
import { cn } from '@/lib/utils'
import { AnnualPeriodPanel } from './annual-period-panel'
import { UnlockRequestsPanel } from './unlock-requests-panel'

const TRIWULAN_KEYS: Triwulan[] = ['I', 'II', 'III', 'IV']

const TW_STATE_BADGE: Record<TriwulanState, { label: string; className: string }> = {
  berjalan: { label: 'Berjalan', className: 'bg-risk-r/15 text-risk-r' },
  belum: { label: 'Belum dimulai', className: 'bg-muted text-muted-foreground' },
  berakhir: { label: 'Berakhir otomatis', className: 'bg-navy/10 text-navy-2' },
  admin: { label: 'Ditutup admin', className: 'bg-navy text-primary-foreground' },
  dibuka: { label: 'Dibuka kembali', className: 'bg-action/30 text-navy' },
}

/** Periode triwulan dengan jadwal bawaan, dipakai bila barisnya belum ada. */
const defaultTriwulanPeriod = (tw: Triwulan, year: number, adminName: string): Period => ({
  id: uid('p'),
  name: `Pelaporan Triwulan ${tw} ${year}`,
  year,
  type: 'triwulan',
  label: `Triwulan ${tw}`,
  openDate: `${year}-${TRIWULAN_RANGE[tw].start}`,
  closeDate: `${year}-${TRIWULAN_RANGE[tw].end}`,
  deadline: `${year}-${TRIWULAN_RANGE[tw].end}`,
  status: 'aktif',
  admin: adminName,
})

/** Pengaturan periode: buka/tutup tahun, verifikasi buka kunci per divisi, dan jadwal triwulan. */
export function PeriodsView() {
  const { ready, user, year, periods, savePeriod, refresh } = useStore()

  const [twAction, setTwAction] = useState<{ tw: Triwulan; close: boolean } | null>(null)
  const [schedule, setSchedule] = useState<{ tw: Triwulan; period: Period } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!ready || !user) return null

  const todayStr = today()
  const yearOpen = yearStatus(periods, year) === 'aktif'
  const periodOf = (tw: Triwulan) => findTriwulanPeriod(periods, year, tw) ?? defaultTriwulanPeriod(tw, year, user.name)
  const isEnded = (tw: Triwulan) => todayStr > periodOf(tw).closeDate

  /**
   * Triwulan yang sudah lewat dibuka dengan status `dibuka` (izin admin untuk mengubah catatannya),
   * dan ditutup lagi dengan kembali ke jadwal (`aktif`) sehingga otomatis tertutup oleh tanggalnya.
   */
  const applyTwAction = async () => {
    if (!twAction) return
    const { tw, close } = twAction
    const ended = isEnded(tw)
    const status: PeriodStatus = close ? (ended ? 'aktif' : 'ditutup') : ended ? 'dibuka' : 'aktif'
    try {
      await savePeriod({ ...periodOf(tw), status, admin: user.name })
      toast.success(`Triwulan ${tw} ${year} ${close ? 'ditutup' : 'dibuka kembali'}`)
      // Menutup triwulan juga mengakhiri buka kunci per divisi di server.
      if (close) await refresh().catch(() => undefined)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengubah status triwulan')
    } finally {
      setTwAction(null)
    }
  }

  const saveSchedule = async () => {
    if (!schedule) return
    const { tw, period } = schedule
    if (!period.openDate || !period.closeDate) return setError('Tanggal mulai dan tanggal akhir wajib diisi.')
    if (period.closeDate < period.openDate) return setError('Tanggal akhir tidak boleh sebelum tanggal mulai.')
    setSaving(true)
    setError('')
    try {
      await savePeriod({ ...period, admin: user.name })
      toast.success(`Jadwal Triwulan ${tw} ${period.year} diperbarui`)
      setSchedule(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan jadwal')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Periode Manajemen Risiko"
        description="Buka atau tutup periode tahunan, verifikasi pengajuan buka kunci, dan atur jadwal triwulan"
      />

      <AnnualPeriodPanel />

      <UnlockRequestsPanel />

      <Panel
        title={`Penutupan Triwulan ${year}`}
        description="Mengatur pencatatan progres pengendalian dan keterjadian risiko. Triwulan otomatis tertutup setelah tanggal akhirnya lewat. Buka Kembali berlaku untuk semua divisi; untuk satu divisi saja, setujui pengajuannya di atas."
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {TRIWULAN_KEYS.map((tw) => {
            const period = periodOf(tw)
            const state = triwulanState(periods, year, tw, todayStr)
            const badge = TW_STATE_BADGE[state]
            const canReopen = state === 'admin' || state === 'berakhir'
            return (
              <div key={tw} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-semibold text-foreground">Triwulan {tw}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDate(period.openDate)} – {formatDate(period.closeDate)}
                    </span>
                  </div>
                  <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium', badge.className)}>
                    {canReopen && <Lock className="size-3" aria-hidden />}
                    {state === 'dibuka' && <LockOpen className="size-3" aria-hidden />}
                    {badge.label}
                  </span>
                </div>
                {state === 'berakhir' && (
                  <p className="text-[11px] text-muted-foreground">Ditutup otomatis sejak {formatDate(period.closeDate)}.</p>
                )}
                {state === 'dibuka' && (
                  <p className="text-[11px] text-muted-foreground">Divisi dapat mengubah atau menghapus catatan triwulan ini sampai ditutup kembali.</p>
                )}
                {yearOpen ? (
                  <div className="mt-auto flex flex-col gap-2">
                    <Button size="sm" className="bg-navy! bg-none! text-white" onClick={() => setTwAction({ tw, close: !canReopen })}>
                      {canReopen ? <LockOpen /> : <Lock />}
                      {canReopen ? 'Buka Kembali' : state === 'dibuka' ? 'Tutup Kembali' : 'Tutup Triwulan'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setError('')
                        setSchedule({ tw, period })
                      }}
                    >
                      <CalendarClock /> Ubah Jadwal
                    </Button>
                  </div>
                ) : (
                  <p className="text-[11px] text-muted-foreground">Buka periode {year} terlebih dahulu.</p>
                )}
              </div>
            )
          })}
        </div>
      </Panel>

      <Dialog open={!!schedule} onOpenChange={(o) => !o && !saving && setSchedule(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{schedule ? `Ubah Jadwal Triwulan ${schedule.tw} ${schedule.period.year}` : ''}</DialogTitle>
            <DialogDescription>
              Divisi dapat mencatat progres dan kejadian triwulan ini dari tanggal mulai sampai tanggal akhir, lalu terkunci otomatis.
            </DialogDescription>
          </DialogHeader>
          {schedule && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Tanggal mulai" htmlFor="tw-open" required>
                <Input
                  id="tw-open"
                  type="date"
                  value={schedule.period.openDate}
                  onChange={(e) => setSchedule({ ...schedule, period: { ...schedule.period, openDate: e.target.value } })}
                />
              </Field>
              <Field label="Tanggal akhir" htmlFor="tw-close" required>
                <Input
                  id="tw-close"
                  type="date"
                  value={schedule.period.closeDate}
                  onChange={(e) => setSchedule({ ...schedule, period: { ...schedule.period, closeDate: e.target.value } })}
                />
              </Field>
            </div>
          )}
          {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => setSchedule(null)}>Batal</Button>
            <Button disabled={saving} onClick={saveSchedule}>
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
              ? `Seluruh divisi tidak dapat lagi mencatat, mengubah, atau menghapus progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw}. Divisi akan menerima notifikasi.`
              : isEnded(twAction.tw)
                ? `Triwulan ${twAction.tw} sudah lewat. Dengan persetujuan ini, seluruh divisi dapat kembali mencatat, mengubah, atau menghapus progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw} sampai Anda menutupnya kembali. Divisi akan menerima notifikasi.`
                : `Divisi dapat kembali mencatat progres pengendalian dan keterjadian risiko Triwulan ${twAction.tw} sampai tanggal akhir triwulan. Divisi akan menerima notifikasi.`
        }
        confirmLabel={twAction?.close ? 'Ya, Tutup' : 'Ya, Buka Kembali'}
        destructive={!!twAction?.close}
        onConfirm={applyTwAction}
      />
    </div>
  )
}
