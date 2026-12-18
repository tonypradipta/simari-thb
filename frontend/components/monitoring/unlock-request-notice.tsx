'use client'

import { useState } from 'react'
import { Clock, Loader2, Lock, LockOpen, Send, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDate } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Triwulan } from '@/lib/types'

/** Keterangan triwulan yang tertutup bagi divisi, beserta pengajuan buka kunci dan statusnya. */
export function UnlockRequestNotice({
  closedTws: allClosedTws,
  openTws: allOpenTws,
  selectedTw,
  subject,
}: {
  closedTws: Triwulan[]
  openTws: Triwulan[]
  /** Triwulan yang sedang dipilih; keterangan dan tombol hanya menyangkut triwulan ini. Null berarti semua triwulan. */
  selectedTw: Triwulan | null
  subject: string
}) {
  const { user, year, unlockRequests, requestUnlock } = useStore()
  const [form, setForm] = useState<{ tw: Triwulan; reason: string } | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const inView = (tw: Triwulan) => !selectedTw || tw === selectedTw
  const closedTws = allClosedTws.filter(inView)
  const openTws = allOpenTws.filter(inView)

  // Daftar dari server urut terbaru, jadi yang pertama ditemukan adalah pengajuan terakhir.
  const latest = (tw: Triwulan) => unlockRequests.find((r) => r.orgId === user?.orgId && r.year === year && r.triwulan === tw)
  const requestable = closedTws.filter((tw) => latest(tw)?.status !== 'menunggu')
  const shown = [...closedTws, ...openTws]
    .sort()
    .map(latest)
    .filter((r) => !!r && (r.status === 'menunggu' || r.status === 'disetujui' || (r.status === 'ditolak' && closedTws.includes(r.triwulan))))

  if (closedTws.length === 0 && shown.length === 0) return null

  const submit = async () => {
    if (!form) return
    if (!form.reason.trim()) return setError('Alasan pengajuan wajib diisi.')
    setSaving(true)
    setError('')
    try {
      await requestUnlock(year, form.tw, form.reason.trim())
      toast.success(`Pengajuan buka kunci Triwulan ${form.tw} ${year} dikirim ke Super Admin`)
      setForm(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pengajuan')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
      {closedTws.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 flex-1 basis-64 items-center gap-2">
            <Lock className="size-4 shrink-0" aria-hidden />
            <span>
              Triwulan {closedTws.join(', ')} {year} sudah ditutup, sehingga {subject} tidak dapat dicatat, diubah, atau dihapus lagi.
              {selectedTw && requestable.length > 0 ? ' Ajukan buka kunci bila ada yang perlu diubah.' : ''}
              {openTws.length > 0 ? ` Pencatatan masih terbuka untuk Triwulan ${openTws.join(', ')}.` : ''}
            </span>
          </p>
          {requestable.length > 0 && (
            <Button
              size="sm"
              className="bg-navy! bg-none! text-white"
              onClick={() => {
                setError('')
                setForm({ tw: requestable[0], reason: '' })
              }}
            >
              <LockOpen /> Ajukan Buka Kunci
            </Button>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {shown.map((r) =>
            !r ? null : (
              <li key={r.id} className="flex items-start gap-2 text-foreground">
                {r.status === 'menunggu' && <Clock className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />}
                {r.status === 'disetujui' && <LockOpen className="mt-0.5 size-3.5 shrink-0 text-risk-r" aria-hidden />}
                {r.status === 'ditolak' && <XCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />}
                <span className="min-w-0 break-words">
                  <strong className="font-semibold">Triwulan {r.triwulan}:</strong>{' '}
                  {r.status === 'menunggu' && `menunggu verifikasi Super Admin sejak ${formatDate(r.requestedAt)}.`}
                  {r.status === 'disetujui' && 'buka kunci disetujui. Catatan dapat diubah sampai Super Admin menutupnya kembali.'}
                  {r.status === 'ditolak' && `pengajuan ditolak. Alasan: ${r.decisionNote}`}
                </span>
              </li>
            ),
          )}
        </ul>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && !saving && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajukan Buka Kunci Triwulan</DialogTitle>
            <DialogDescription>
              Bila disetujui Super Admin, progres pengendalian dan keterjadian risiko triwulan ini dapat diubah oleh divisi Anda.
            </DialogDescription>
          </DialogHeader>
          {form && (
            <div className="flex flex-col gap-4">
              <Field label="Triwulan" htmlFor="unlock-tw" required>
                <SimpleSelect
                  id="unlock-tw"
                  value={form.tw}
                  onChange={(v) => setForm({ ...form, tw: v as Triwulan })}
                  options={requestable.map((tw) => ({ value: tw, label: `Triwulan ${tw} ${year}` }))}
                />
              </Field>
              <Field label="Alasan perubahan" htmlFor="unlock-reason" required error={error || undefined}>
                <Textarea
                  id="unlock-reason"
                  rows={4}
                  maxLength={1000}
                  value={form.reason}
                  placeholder="Catatan apa yang perlu diubah dan mengapa"
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                />
              </Field>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => setForm(null)}>Batal</Button>
            <Button disabled={saving} onClick={submit}>
              {saving ? <Loader2 className="animate-spin" /> : <Send />} Kirim Pengajuan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
