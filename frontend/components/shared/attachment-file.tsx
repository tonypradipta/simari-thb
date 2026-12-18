'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { apiBlob } from '@/lib/api'
import type { Attachment } from '@/lib/types'

const pathOf = (att: Attachment) => `/attachments/${att.id}/download`

/** Berkas hanya dapat dibuka dengan sesi aktif, jadi diunduh lewat API lalu disimpan oleh browser. */
export async function downloadAttachment(att: Attachment) {
  try {
    const url = URL.createObjectURL(await apiBlob(pathOf(att)))
    const link = document.createElement('a')
    link.href = url
    link.download = att.name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch (err) {
    toast.error(err instanceof Error ? err.message : 'Gagal membuka berkas')
  }
}

/** Alamat sementara (blob) sebuah lampiran; berkas diambil lewat API karena hanya dapat dibuka dengan sesi aktif. */
function useAttachmentUrl(attachment: Attachment | null) {
  const [src, setSrc] = useState('')
  const path = attachment ? pathOf(attachment) : ''
  useEffect(() => {
    setSrc('')
    if (!path) return
    let url = ''
    let active = true
    apiBlob(path)
      .then((blob) => {
        if (!active) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch(() => {})
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [path])
  return src
}

export function AttachmentThumbnail({ attachment, className }: { attachment: Attachment; className?: string }) {
  const src = useAttachmentUrl(attachment)
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className={className} /> : null
}

/** Pratinjau foto bukti dalam pop up; unduhan hanya lewat tombol Unduh di dalamnya. */
export function AttachmentPreviewDialog({ attachment, onClose }: { attachment: Attachment | null; onClose: () => void }) {
  const src = useAttachmentUrl(attachment)
  return (
    <Dialog open={!!attachment} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">{attachment?.name}</DialogTitle>
          {attachment?.description && <DialogDescription>{attachment.description}</DialogDescription>}
        </DialogHeader>
        <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-lg bg-muted/40">
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={attachment?.description || attachment?.name || 'Foto bukti'} className="max-h-[70vh] w-auto object-contain" />
          ) : (
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-label="Memuat foto" />
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Tutup</Button>
          {attachment && (
            <Button variant="outline" onClick={() => downloadAttachment(attachment)}>
              <Download /> Unduh
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
