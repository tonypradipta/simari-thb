'use client'

import type { Dispatch, SetStateAction } from 'react'
import { AlertTriangle, ClipboardCheck, FileUp, Loader2, Lock, Pencil, Trash2 } from 'lucide-react'
import { AttachmentThumbnail } from '@/components/shared/attachment-file'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RtpStatusBadge } from '@/components/shared/badges'
import { Field } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { formatDate, formatRtpMonths } from '@/lib/format'
import { isRtpStarted } from '@/lib/recap'
import type { Attachment, MonitoringEntry, RtpStatus, Triwulan } from '@/lib/types'
import { RTP_STATUSES, EFFECTIVENESS_OPTIONS, type MonitoringFormState } from './monitoring-shared'

export function ProgressDialog({
  activeDialog,
  setActiveDialog,
  canEdit,
  uploadingFile,
  handleUploadInDialog,
  dialogAttachments,
  monError,
  dialogHistory,
  savingMon,
  submitMonitoring,
  onEditEntry,
  onDeleteEntry,
  entryAccess,
  dialogTriwulan,
}: {
  activeDialog: MonitoringFormState | null
  setActiveDialog: Dispatch<SetStateAction<MonitoringFormState | null>>
  canEdit: boolean
  uploadingFile: boolean
  handleUploadInDialog: (file: File | undefined) => Promise<void>
  dialogAttachments: Attachment[]
  monError: string
  dialogHistory: MonitoringEntry[]
  savingMon: boolean
  submitMonitoring: () => Promise<void>
  onEditEntry: (entry: MonitoringEntry) => void
  onDeleteEntry: (entry: MonitoringEntry) => void
  /** Catatan pada triwulan yang sudah lewat terkunci sampai Super Admin membuka kembali triwulannya. */
  entryAccess: (entry: MonitoringEntry) => 'editable' | 'locked' | 'readonly'
  /** Triwulan dari tanggal pelaporan di form; foto bukti yang tampil hanya milik triwulan ini. */
  dialogTriwulan: Triwulan | null
}) {
  // Lampiran lama selain foto tidak dapat ditautkan ke catatan baru.
  const dialogPhotos = dialogAttachments.filter((a) => a.mime.startsWith('image/'))
  const hasPhoto =
    !!activeDialog &&
    (dialogPhotos.some((p) => p.rtpId === activeDialog.rtp.id) || dialogPhotos.some((p) => activeDialog.attachmentIds.includes(p.id)))

  return (
    <Dialog open={!!activeDialog} onOpenChange={(o) => !o && setActiveDialog(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pemantauan Mitigasi — {activeDialog?.risk.number}</DialogTitle>
          <DialogDescription>
            {activeDialog?.risk.event}
          </DialogDescription>
        </DialogHeader>

        {activeDialog && (
          <div className="flex flex-col gap-5">
            <div className="grid gap-3 rounded-lg bg-muted/50 p-3.5 text-xs md:grid-cols-2">
              <div className="md:col-span-2">
                <span className="text-muted-foreground">Uraian dari Evaluasi Risiko: </span>
                <strong className="text-foreground">{activeDialog.rtp.description}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Strategi: </span>
                <strong className="text-foreground">{activeDialog.rtp.strategy}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Penanggung Jawab: </span>
                <strong className="text-foreground">{activeDialog.rtp.pic}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Jadwal Rencana: </span>
                <strong className="text-foreground">
                  {formatRtpMonths(activeDialog.rtp.target, activeDialog.rtp.startDate, activeDialog.rtp.endDate)}
                </strong>
              </div>
              <div>
                <span className="text-muted-foreground">Indikator Keluaran: </span>
                <strong className="text-foreground">{activeDialog.rtp.outputIndicator}</strong>
              </div>
            </div>

            {canEdit && (
              <div className="grid gap-4 rounded-lg border p-4 md:grid-cols-2">
                <Field label="Tanggal pelaporan" htmlFor="mon-rdate" required>
                  <Input
                    id="mon-rdate"
                    type="date"
                    value={activeDialog.reportDate}
                    onChange={(e) => setActiveDialog({ ...activeDialog, reportDate: e.target.value })}
                  />
                </Field>
                <Field label="Status pelaksanaan RTP" htmlFor="mon-status" required>
                  <SimpleSelect
                    id="mon-status"
                    value={activeDialog.status}
                    onChange={(v) => setActiveDialog({ ...activeDialog, status: v as RtpStatus })}
                    options={[...new Set([...RTP_STATUSES, activeDialog.status])]}
                  />
                </Field>
                <Field label="Waktu realisasi" htmlFor="mon-adate">
                  <Input
                    id="mon-adate"
                    type="date"
                    value={activeDialog.actualDate}
                    onChange={(e) => setActiveDialog({ ...activeDialog, actualDate: e.target.value })}
                  />
                </Field>
                <Field label="Efektivitas pengendalian" htmlFor="mon-eff" required>
                  <SimpleSelect
                    id="mon-eff"
                    placeholder="Pilih efektivitas"
                    value={EFFECTIVENESS_OPTIONS.includes(activeDialog.effectiveness) ? activeDialog.effectiveness : ''}
                    onChange={(v) =>
                      setActiveDialog({ ...activeDialog, effectiveness: v as MonitoringEntry['effectiveness'] })
                    }
                    options={EFFECTIVENESS_OPTIONS}
                  />
                </Field>
                <Field label="Hasil realisasi / progres" htmlFor="mon-res" required className="md:col-span-2">
                  <Textarea
                    id="mon-res"
                    rows={3}
                    value={activeDialog.actualResult}
                    onChange={(e) => setActiveDialog({ ...activeDialog, actualResult: e.target.value })}
                    placeholder="Uraikan capaian progres, realisasi output, dan hasil mitigasi"
                  />
                </Field>
                <Field label="Kendala & tindak lanjut" htmlFor="mon-obs" className="md:col-span-2">
                  <Textarea
                    id="mon-obs"
                    rows={2}
                    value={activeDialog.obstacles}
                    onChange={(e) => setActiveDialog({ ...activeDialog, obstacles: e.target.value })}
                    placeholder="Isi '-' bila tidak ada kendala"
                  />
                </Field>

                <div className="flex flex-col gap-2 md:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-foreground">
                      Foto bukti <span className="font-normal text-muted-foreground">(JPG atau PNG)</span>
                    </span>
                    <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-card px-3 text-xs font-medium hover:bg-accent">
                      {uploadingFile ? <Loader2 className="size-3.5 animate-spin" /> : <FileUp className="size-3.5" />}
                      Unggah foto bukti
                      <input
                        type="file"
                        className="sr-only"
                        disabled={uploadingFile}
                        accept="image/png,image/jpeg"
                        onChange={(e) => {
                          handleUploadInDialog(e.target.files?.[0])
                          e.target.value = ''
                        }}
                      />
                    </label>
                  </div>
                  {!hasPhoto && (
                    <p role="note" className="flex items-start gap-2 rounded-md bg-risk-t/10 px-3 py-2 text-xs text-foreground">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-risk-t" aria-hidden />
                      Belum ada foto bukti untuk Triwulan {dialogTriwulan}. {isRtpStarted(activeDialog.rtp)
                        ? 'Catatan tetap bisa disimpan, tetapi laporan divisi belum bisa diajukan sampai fotonya ada.'
                        : 'Jadwal RTP ini belum mulai, jadi fotonya belum wajib.'}
                    </p>
                  )}
                  {dialogPhotos.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      Belum ada foto bukti untuk Triwulan {dialogTriwulan}. Unggah foto di atas; foto triwulan sebelumnya tidak ditampilkan di sini dan tetap tersimpan pada catatannya.
                    </p>
                  ) : (
                    <div className="flex max-h-44 flex-col gap-1.5 overflow-y-auto rounded-lg border p-2.5">
                      {dialogPhotos.map((att) => {
                        const checked = activeDialog.attachmentIds.includes(att.id)
                        return (
                          <label key={att.id} className="flex cursor-pointer items-center gap-2 text-xs">
                            <Checkbox
                              checked={checked}
                              onCheckedChange={(v) =>
                                setActiveDialog((prev) => {
                                  if (!prev) return prev
                                  const nextIds = v
                                    ? [...prev.attachmentIds, att.id]
                                    : prev.attachmentIds.filter((x) => x !== att.id)
                                  return { ...prev, attachmentIds: nextIds }
                                })
                              }
                            />
                            {att.url && <AttachmentThumbnail attachment={att} className="size-9 shrink-0 rounded border object-cover" />}
                            <span className="truncate font-medium">{att.name}</span>
                            <span className="truncate text-[11px] text-muted-foreground">({att.description})</span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>

                {monError && (
                  <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">
                    {monError}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Riwayat Catatan ({dialogHistory.length})
              </h3>
              {dialogHistory.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-5 text-center text-xs text-muted-foreground">
                  Belum ada catatan monitoring untuk RTP ini.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {dialogHistory.map((m) => (
                    <li key={m.id} className="flex flex-col gap-1.5 px-4 py-3 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <RtpStatusBadge status={m.status} />
                        <span className="font-medium">{formatDate(m.reportDate)}</span>
                        <span className="text-muted-foreground">· {m.effectiveness} · {m.by}</span>
                        {activeDialog.entryId === m.id && (
                          <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-brand">Sedang diubah</span>
                        )}
                        {entryAccess(m) === 'editable' ? (
                          <span className="ml-auto flex items-center gap-1">
                            <Button variant="ghost" size="icon-sm" aria-label="Ubah catatan" onClick={() => onEditEntry(m)}><Pencil /></Button>
                            <Button variant="ghost" size="icon-sm" aria-label="Hapus catatan" onClick={() => onDeleteEntry(m)}><Trash2 /></Button>
                          </span>
                        ) : entryAccess(m) === 'locked' && (
                          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground" title="Triwulan sudah ditutup. Minta Super Admin membukanya kembali untuk mengubah catatan ini.">
                            <Lock className="size-3" aria-hidden /> Terkunci
                          </span>
                        )}
                      </div>
                      <p className="leading-relaxed text-foreground">{m.actualResult}</p>
                      {m.obstacles && m.obstacles !== '-' && (
                        <p className="text-muted-foreground">Kendala: {m.obstacles}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => setActiveDialog(null)}>
            {canEdit ? 'Batal' : 'Tutup'}
          </Button>
          {canEdit && (
            <Button className="bg-brand-gradient" disabled={savingMon} onClick={submitMonitoring}>
              {savingMon ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}
              {savingMon ? 'Menyimpan...' : activeDialog?.entryId ? 'Simpan Perubahan' : 'Simpan Catatan'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
