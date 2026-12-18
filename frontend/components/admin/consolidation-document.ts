import { escapeHtml } from '@/lib/export/word'
import { formatDate, formatMonthOnly, formatRtpMonths } from '@/lib/format'
import type { ConsolidationDocument } from '@/lib/types'

export const UNKNOWN_QUARTER = 'Periode tidak tercatat'

/** Keterangan asal isi dokumen; batch tanpa arsip tidak boleh tampil sebagai dokumen asli. */
export const documentNote = (doc: ConsolidationDocument) =>
  doc.archived
    ? `Realisasi ${formatDate(doc.periodStart)} s.d. ${formatDate(doc.periodEnd)}`
    : 'Rekonstruksi dari data terkini, bukan arsip dokumen asli'

export function buildWordBodyHtml({
  doc,
  photos,
}: {
  doc: ConsolidationDocument
  /** Foto 4:3 per id lampiran, lihat lib/export/doc-photo.ts. */
  photos: Record<string, string | null>
}) {
  const { groups } = doc
  const tableRowsHtml = groups
    .map((group) => {
      const headerRow = `<tr class="section-row"><td colspan="8">${escapeHtml(group.orgName.toUpperCase())}</td></tr>`
      if (group.rows.length === 0) {
        return `${headerRow}<tr><td colspan="8" style="text-align:center;color:#555;">Belum ada data pengendalian risiko</td></tr>`
      }
      const itemRows = group.rows
        .map(({ no, event, owner, rtp, realization }) => {
          const controlDesc = rtp?.description || '-'
          const pic = rtp?.pic || owner || '-'
          const indicator = rtp?.outputIndicator || 'Laporan'
          const targetTime = rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'
          const actualTime = realization?.actualDate ? formatMonthOnly(realization.actualDate) : '-'
          const obstacles = realization?.obstacles || '-'

          return `<tr>
            <td style="text-align:center;">${no}</td>
            <td>${escapeHtml(event)}</td>
            <td>${escapeHtml(controlDesc)}</td>
            <td>${escapeHtml(pic)}</td>
            <td style="text-align:center;">${escapeHtml(indicator)}</td>
            <td style="text-align:center;">${escapeHtml(targetTime)}</td>
            <td style="text-align:center;">${escapeHtml(actualTime)}</td>
            <td>${escapeHtml(obstacles)}</td>
          </tr>`
        })
        .join('')
      return `${headerRow}${itemRows}`
    })
    .join('')

  const docsHtml = groups
    .filter((g) => g.docs.length > 0)
    .map((group) => {
      const photoRows: string[] = []
      for (let i = 0; i < group.docs.length; i += 3) {
        const cells = [0, 1, 2].map((n) => {
          const item = group.docs[i + n]
          if (!item) return '<td style="width:8.4cm;"></td>'
          const src = photos[item.attachmentId]
          const photo = src
            ? `<img src="${src}" width="302" height="227" style="width:8cm;height:6cm;" alt="${escapeHtml(item.caption)}" />`
            : `<table style="border-collapse:collapse;"><tr><td style="width:8cm;height:6cm;border:1px solid #bbbbbb;text-align:center;vertical-align:middle;color:#555555;">Berkas foto tidak tersedia</td></tr></table>`
          return `<td style="width:8.4cm;vertical-align:top;padding:0 0.4cm 10pt 0;">
            ${photo}
            <p style="margin:3pt 0 0 0;font-size:9pt;"><b>${item.number}</b> ${escapeHtml(item.caption)}</p>
          </td>`
        })
        photoRows.push(`<tr style="page-break-inside:avoid;">${cells.join('')}</tr>`)
      }
      return `<div class="doc-section">
        <div class="doc-title">Dokumentasi ${escapeHtml(group.orgName)}</div>
        <table style="border-collapse:collapse;">${photoRows.join('')}</table>
      </div>`
    })
    .join('')

  return `
    <h1>DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN</h1>
    <table class="meta-table">
      <tr><td style="width:170pt;font-weight:bold;">Nama Unit Pemilik Resiko</td><td>: ${escapeHtml(doc.unitTitle)}</td></tr>
      <tr><td style="font-weight:bold;">Tahun</td><td>: ${escapeHtml(doc.year)}</td></tr>
      <tr><td style="font-weight:bold;">Triwulan</td><td>: ${escapeHtml(doc.triwulan ?? UNKNOWN_QUARTER)}</td></tr>
      <tr><td style="font-weight:bold;">Keterangan</td><td>: ${escapeHtml(documentNote(doc))}</td></tr>
    </table>
    <table class="main-table">
      <thead>
        <tr>
          <th style="width:28pt;">No</th>
          <th>Pernyataan Risiko</th>
          <th>Kegiatan Pengendalian</th>
          <th>Penanggung Jawab</th>
          <th style="width:72pt;">Indikator Keluaran</th>
          <th style="width:80pt;">Target Waktu</th>
          <th style="width:80pt;">Realisasi Waktu</th>
          <th>Hambatan / Kendala</th>
        </tr>
        <tr>
          <th class="col-num">1</th>
          <th class="col-num">2</th>
          <th class="col-num">3</th>
          <th class="col-num">4</th>
          <th class="col-num">5</th>
          <th class="col-num">6</th>
          <th class="col-num">7</th>
          <th class="col-num">8</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml || '<tr><td colspan="8" style="text-align:center;">Tidak ada data konsolidasi.</td></tr>'}
      </tbody>
    </table>
    ${docsHtml}
  `
}
