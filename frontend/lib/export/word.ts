export function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

const wrapLines = (base64: string) => base64.replace(/.{76}/g, '$&\r\n')

/**
 * Word tidak menampilkan gambar data URL di dalam HTML. Dokumen dikemas sebagai MHTML:
 * HTML dan setiap gambar menjadi bagian terpisah dalam satu berkas.
 */
function toMhtml(html: string): string {
  const boundary = '----=_SIMARI_THB'
  const images: { location: string; mime: string; data: string }[] = []
  const linked = html.replace(/src="data:(image\/[a-z]+);base64,([^"]+)"/g, (_, mime: string, data: string) => {
    const location = `file:///C:/simari/foto${images.length + 1}.${mime === 'image/png' ? 'png' : 'jpg'}`
    images.push({ location, mime, data })
    return `src="${location}"`
  })
  const part = (type: string, location: string, data: string) =>
    [`--${boundary}`, `Content-Type: ${type}`, 'Content-Transfer-Encoding: base64', `Content-Location: ${location}`, '', wrapLines(data), ''].join('\r\n')

  return [
    'MIME-Version: 1.0',
    `Content-Type: multipart/related; type="text/html"; boundary="${boundary}"`,
    '',
    part('text/html; charset="utf-8"', 'file:///C:/simari/dokumen.htm', toBase64(linked)),
    ...images.map((img) => part(img.mime, img.location, img.data)),
    `--${boundary}--`,
    '',
  ].join('\r\n')
}

export function downloadWordDoc(filename: string, bodyHtml: string) {
  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(filename)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  /* Word hanya mengenali halaman mendatar lewat section bernama dengan ukuran eksplisit. */
  @page Section1 {
    size: 841.9pt 595.3pt;
    mso-page-orientation: landscape;
    margin: 15mm;
  }
  div.Section1 {
    page: Section1;
  }
  body {
    font-family: Calibri, Arial, sans-serif;
    font-size: 10pt;
    color: #000000;
  }
  h1 {
    text-align: center;
    font-size: 13pt;
    font-weight: bold;
    margin: 0 0 10pt 0;
  }
  .meta-table {
    border-collapse: collapse;
    margin-bottom: 10pt;
    font-size: 10pt;
  }
  .meta-table td {
    padding: 2pt 6pt 2pt 0;
    border: none;
  }
  table.main-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5pt;
  }
  table.main-table th,
  table.main-table td {
    border: 1px solid #000000;
    padding: 4pt 5pt;
    vertical-align: top;
  }
  table.main-table thead th {
    background-color: #d9e1f2;
    font-weight: bold;
    text-align: center;
  }
  .col-num {
    background-color: #edf2f8;
    font-weight: bold;
    text-align: center;
  }
  .section-row td {
    background-color: #f2f4f8;
    font-weight: bold;
    text-transform: uppercase;
  }
  .doc-section {
    margin-top: 16pt;
  }
  .doc-title {
    font-weight: bold;
    font-size: 10.5pt;
    margin: 10pt 0 6pt 0;
    page-break-after: avoid;
  }
</style>
</head>
<body>
<div class="Section1">
${bodyHtml}
</div>
</body>
</html>`

  const blob = new Blob([toMhtml(html)], { type: 'application/msword' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.doc') ? filename : `${filename}.doc`
  a.click()
  URL.revokeObjectURL(url)
}
