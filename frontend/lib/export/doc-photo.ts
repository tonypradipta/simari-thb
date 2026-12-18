import { apiBlob } from '@/lib/api'
import type { Attachment, ConsolidationDocument } from '@/lib/types'

/** Semua foto dokumentasi dibuat 4:3; di kertas menjadi 8 x 6 cm, tiga per baris pada A4 mendatar. */
const PHOTO_WIDTH = 960
const PHOTO_HEIGHT = 720
/** Bagian foto yang boleh terpotong. Lebih dari ini, foto ditampilkan utuh di atas latar abu-abu. */
const MAX_CROP = 0.2

const cache = new Map<string, string>()

export const isPhoto = (att: Attachment) => att.mime.startsWith('image/')

/** Foto 4:3 sebagai data URL JPEG; null bila berkasnya tidak dapat dibuka. */
async function loadDocPhoto(batchId: string, attachmentId: string): Promise<string | null> {
  const key = `${batchId}/${attachmentId}`
  const cached = cache.get(key)
  if (cached) return cached
  try {
    const image = await createImageBitmap(await apiBlob(`/consolidations/${batchId}/photos/${attachmentId}`))
    const canvas = document.createElement('canvas')
    canvas.width = PHOTO_WIDTH
    canvas.height = PHOTO_HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) return null

    const fitX = PHOTO_WIDTH / image.width
    const fitY = PHOTO_HEIGHT / image.height
    const cropped = 1 - Math.min(fitX, fitY) / Math.max(fitX, fitY)
    const scale = cropped <= MAX_CROP ? Math.max(fitX, fitY) : Math.min(fitX, fitY)
    const width = image.width * scale
    const height = image.height * scale
    ctx.fillStyle = '#f1f5f9'
    ctx.fillRect(0, 0, PHOTO_WIDTH, PHOTO_HEIGHT)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, (PHOTO_WIDTH - width) / 2, (PHOTO_HEIGHT - height) / 2, width, height)
    image.close()

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
    cache.set(key, dataUrl)
    return dataUrl
  } catch {
    return null
  }
}

/** Foto dokumen konsolidasi per id lampiran. */
export async function loadDocPhotos(doc: ConsolidationDocument): Promise<Record<string, string | null>> {
  const ids = [...new Set(doc.groups.flatMap((g) => g.docs.map((d) => d.attachmentId)))]
  return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await loadDocPhoto(doc.batchId, id)] as const)))
}
