import type { Attachment } from '@/lib/types'

/** Semua foto dokumentasi dibuat 4:3; di kertas menjadi 8 x 6 cm, tiga per baris pada A4 mendatar. */
const PHOTO_WIDTH = 960
const PHOTO_HEIGHT = 720
/** Bagian foto yang boleh terpotong. Lebih dari ini, foto ditampilkan utuh di atas latar abu-abu. */
const MAX_CROP = 0.2

const cache = new Map<string, string>()

export const isPhoto = (att: Attachment) => att.mime.startsWith('image/')

/** Foto 4:3 sebagai data URL JPEG; null bila berkasnya tidak dapat dibuka. */
export async function loadDocPhoto(att: Attachment): Promise<string | null> {
  const cached = cache.get(att.id)
  if (cached) return cached
  if (!att.url) return null
  try {
    const res = await fetch(att.url)
    if (!res.ok) return null
    const image = await createImageBitmap(await res.blob())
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
    cache.set(att.id, dataUrl)
    return dataUrl
  } catch {
    return null
  }
}

/** Hasil per id lampiran. Lampiran yang bukan foto tidak disertakan. */
export async function loadDocPhotos(attachments: Attachment[]): Promise<Record<string, string | null>> {
  const entries = await Promise.all(attachments.filter(isPhoto).map(async (a) => [a.id, await loadDocPhoto(a)] as const))
  return Object.fromEntries(entries)
}
