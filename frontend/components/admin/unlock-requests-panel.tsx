'use client'

import { useState } from 'react'
import { CheckCircle2, Loader2, Lock, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { Field, Panel } from '@/components/shared/page-header'
import { formatDate } from '@/lib/format'
import { useOrgName, useStore, type UnlockAction } from '@/lib/store'
import type { UnlockRequest, UnlockStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS_BADGE: Record<UnlockStatus, { label: string; className: string }> = {
  menunggu: { label: 'Menunggu verifikasi', className: 'bg-action/30 text-navy' },
  disetujui: { label: 'Terbuka untuk divisi', className: 'bg-risk-r/15 text-risk-r' },
  ditolak: { label: 'Ditolak', className: 'bg-destructive/10 text-destructive' },
  selesai: { label: 'Sudah ditutup kembali', className: 'bg-muted text-muted-foreground' },
}

const ACTION_TEXT: Record<UnlockAction, { title: string; confirm: string; done: string }> = {
  setujui: { title: 'Setujui buka kunci', confirm: 'Ya, Setujui', done: 'disetujui' },
  tolak: { title: 'Tolak pengajuan', confirm: 'Ya, Tolak', done: 'ditolak' },
  tutup: { title: 'Tutup kembali', confirm: 'Ya, Tutup', done: 'ditutup kembali' },
}

const HISTORY_LIMIT = 5

/** Verifikasi pengajuan buka kunci triwulan dari divisi (semua tahun, agar tidak ada yang terlewat). */
export function UnlockRequestsPanel() {
  const { unlockRequests, decideUnlock } = useStore()
  const orgName = useOrgName()
  const [target, setTarget] = useState<{ request: UnlockRequest; action: UnlockAction } | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const pending = unlockRequests.filter((r) => r.status === 'menunggu')
  const active = unlockRequests.filter((r) => r.status === 'disetujui')
  const history = unlockRequests.filter((r) => r.status === 'ditolak' || r.status === 'selesai')
  const rows = [...pending, ...active, ...(showAll ? history : history.slice(0, HISTORY_LIMIT))]

  const ask = (request: UnlockRequest, action: UnlockAction) => {
    setNote('')
    setError('')
    setTarget({ request, action })
  }

  const submit = async () => {
    if (!target) return
    const { request, action } = target
    if (action === 'tolak' && !note.trim()) return setError('Alasan penolakan wajib diisi.')
    setSaving(true)
    setError('')
    try {
      await decideUnlock(request.id, action, note.trim())
      toast.success(`Buka kunci Triwulan ${request.triwulan} ${request.year} untuk ${orgName(request.orgId)} ${ACTION_TEXT[action].done}`)
      setTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan')
    } finally {
      setSaving(false)
    }
  }

  const describe = ({ request, action }: NonNullable<typeof target>) => {
    const name = `Triwulan ${request.triwulan} ${request.year}`
    const org = orgName(request.orgId)
    if (action === 'setujui') return `Hanya ${org} yang dapat mengubah progres pengendalian dan keterjadian risiko ${name}, sampai Anda menutupnya kembali.`
    if (action === 'tolak') return `${name} tetap terkunci untuk ${org}. Alasan penolakan akan dikirim ke divisi.`
    return `Buka kunci ${name} untuk ${org} akan diakhiri.`
  }

  return (
    <Panel
      title={`Pengajuan Buka Kunci Triwulan${pending.length > 0 ? ` (${pending.length} menunggu)` : ''}`}
      description="Permintaan divisi untuk mengubah catatan triwulan yang sudah terkunci. Persetujuan hanya berlaku bagi divisi yang mengajukan."
      bodyClassName="p-0"
    >
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground sm:px-5">Belum ada pengajuan buka kunci.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{orgName(r.orgId)}</span>
                  <span className="text-xs text-muted-foreground">Triwulan {r.triwulan} {r.year}</span>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium', STATUS_BADGE[r.status].className)}>
                    {STATUS_BADGE[r.status].label}
                  </span>
                </div>
                <p className="break-words text-xs leading-relaxed text-foreground">{r.reason}</p>
                <p className="break-words text-[11px] text-muted-foreground">
                  Diajukan {r.requestedBy}, {formatDate(r.requestedAt)}
                  {r.decidedBy && ` · ${r.status === 'ditolak' ? 'Ditolak' : 'Disetujui'} ${r.decidedBy}, ${formatDate(r.decidedAt)}`}
                  {r.decisionNote && ` · Catatan: ${r.decisionNote}`}
                </p>
              </div>
              {r.status === 'menunggu' && (
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" onClick={() => ask(r, 'tolak')}>
                    <XCircle /> Tolak
                  </Button>
                  <Button size="sm" variant="approve" onClick={() => ask(r, 'setujui')}>
                    <CheckCircle2 /> Setujui
                  </Button>
                </div>
              )}
              {r.status === 'disetujui' && (
                <Button size="sm" className="shrink-0 self-start bg-navy! bg-none! text-white md:self-center" onClick={() => ask(r, 'tutup')}>
                  <Lock /> Tutup Kembali
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {history.length > HISTORY_LIMIT && (
        <div className="border-t px-4 py-2 text-center">
          <Button size="sm" variant="ghost" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Ringkas riwayat' : `Lihat semua riwayat (${history.length})`}
          </Button>
        </div>
      )}

      <Dialog open={!!target} onOpenChange={(o) => !o && !saving && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{target ? `${ACTION_TEXT[target.action].title}?` : ''}</DialogTitle>
            <DialogDescription>{target ? describe(target) : ''}</DialogDescription>
          </DialogHeader>
          {target && target.action !== 'tutup' && (
            <Field
              label={target.action === 'tolak' ? 'Alasan penolakan' : 'Catatan untuk divisi (opsional)'}
              htmlFor="unlock-note"
              required={target.action === 'tolak'}
            >
              <Textarea id="unlock-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="ghost" disabled={saving} onClick={() => setTarget(null)}>Batal</Button>
            <Button variant={target?.action === 'setujui' ? 'approve' : 'default'} disabled={saving} onClick={submit}>
              {saving && <Loader2 className="animate-spin" />} {target ? ACTION_TEXT[target.action].confirm : ''}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
