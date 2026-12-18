import type { FgdRespondent, Risk } from './types'

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseScore(raw: string, kind: 'likelihood' | 'impact'): number | null {
  const s = (raw ?? '').trim()
  if (!s) return null

  const leadingNum = /^([1-5])(?:\b|[\s\-–.(])/.exec(s)
  if (leadingNum) return Number(leadingNum[1])

  const anyNum = /\b([1-5])\b/.exec(s)
  if (anyNum) return Number(anyNum[1])

  const norm = normalizeText(s)
  if (kind === 'likelihood') {
    if (norm.includes('sangat jarang') || norm.includes('hampir tidak')) return 1
    if (norm.includes('cukup sering') || norm.includes('kadang')) return 3
    if (norm.includes('jarang')) return 2
    if (norm.includes('sangat sering')) return 5
    if (norm.includes('sering')) return 4
  } else {
    if (norm.includes('tidak signifikan') || norm.includes('sangat rendah')) return 1
    if (norm.includes('minor') || norm.includes('rendah')) return 2
    if (norm.includes('moderat') || norm.includes('sedang')) return 3
    if (norm.includes('sangat signifikan') || norm.includes('sangat tinggi')) return 5
    if (norm.includes('signifikan') || norm.includes('tinggi')) return 4
  }
  return null
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell.trim())
      if (row.some((c) => c !== '')) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  row.push(cell.trim())
  if (row.some((c) => c !== '')) rows.push(row)
  return rows
}

async function decompressDeflateRaw(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser tidak mendukung ekstraksi Excel terkompresi. Gunakan format CSV.')
  }
  const copy = new Uint8Array(data.byteLength)
  copy.set(data)
  const ds = new DecompressionStream('deflate-raw')
  const stream = new Blob([copy]).stream().pipeThrough(ds)
  const buf = await new Response(stream).arrayBuffer()
  return new Uint8Array(buf)
}

async function unzipXlsxEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const dec = new TextDecoder('utf-8')

  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('File Excel (.xlsx) tidak valid.')
  }

  const cdOffset = view.getUint32(eocdOffset + 16, true)
  const totalEntries = view.getUint16(eocdOffset + 10, true)
  const entries = new Map<string, string>()

  let ptr = cdOffset
  for (let idx = 0; idx < totalEntries; idx++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) break
    const method = view.getUint16(ptr + 10, true)
    const compSize = view.getUint32(ptr + 20, true)
    const nameLen = view.getUint16(ptr + 28, true)
    const extraLen = view.getUint16(ptr + 30, true)
    const commentLen = view.getUint16(ptr + 32, true)
    const localHeaderOffset = view.getUint32(ptr + 42, true)
    const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen))
    ptr += 46 + nameLen + extraLen + commentLen

    if (!name.endsWith('.xml') && !name.endsWith('.rels')) continue

    const lhNameLen = view.getUint16(localHeaderOffset + 26, true)
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize)

    let outBytes: Uint8Array
    if (method === 0) {
      outBytes = rawSlice
    } else if (method === 8) {
      outBytes = await decompressDeflateRaw(rawSlice)
    } else {
      continue
    }
    entries.set(name, dec.decode(outBytes))
  }

  return entries
}

function colRefToIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0]?.toUpperCase() ?? 'A'
  let col = 0
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64)
  }
  return Math.max(0, col - 1)
}

async function parseXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await unzipXlsxEntries(buffer)
  const parser = new DOMParser()

  const sharedStrings: string[] = []
  const ssXml = entries.get('xl/sharedStrings.xml')
  if (ssXml) {
    const doc = parser.parseFromString(ssXml, 'application/xml')
    const sis = doc.getElementsByTagName('si')
    for (let i = 0; i < sis.length; i++) {
      const ts = sis[i].getElementsByTagName('t')
      let text = ''
      for (let j = 0; j < ts.length; j++) {
        text += ts[j].textContent ?? ''
      }
      sharedStrings.push(text)
    }
  }

  const sheetKey =
    entries.has('xl/worksheets/sheet1.xml')
      ? 'xl/worksheets/sheet1.xml'
      : [...entries.keys()].find((k) => k.startsWith('xl/worksheets/sheet') && k.endsWith('.xml'))
  if (!sheetKey) {
    throw new Error('Worksheet Excel tidak ditemukan.')
  }

  const sheetDoc = parser.parseFromString(entries.get(sheetKey)!, 'application/xml')
  const rowEls = sheetDoc.getElementsByTagName('row')
  const rows: string[][] = []

  for (let r = 0; r < rowEls.length; r++) {
    const cells = rowEls[r].getElementsByTagName('c')
    const rowArr: string[] = []
    for (let c = 0; c < cells.length; c++) {
      const cellEl = cells[c]
      const ref = cellEl.getAttribute('r') ?? ''
      const colIdx = ref ? colRefToIndex(ref) : c
      const type = cellEl.getAttribute('t') ?? ''
      let val = ''

      if (type === 's') {
        const vEl = cellEl.getElementsByTagName('v')[0]
        const idx = Number(vEl?.textContent ?? -1)
        val = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : ''
      } else if (type === 'inlineStr') {
        const ts = cellEl.getElementsByTagName('t')
        for (let k = 0; k < ts.length; k++) val += ts[k].textContent ?? ''
      } else {
        const vEl = cellEl.getElementsByTagName('v')[0]
        val = vEl?.textContent ?? ''
      }
      rowArr[colIdx] = val.trim()
    }
    if (rowArr.some((x) => (x ?? '').trim() !== '')) {
      rows.push(Array.from({ length: rowArr.length }, (_, idx) => rowArr[idx] ?? ''))
    }
  }

  return rows
}

function scoreHeaderMatch(header: string, targetRisk: Risk): number {
  const h = normalizeText(header)
  const ev = normalizeText(targetRisk.event)
  const num = normalizeText(targetRisk.number)
  if (num && h.includes(num)) return 100
  const evWords = ev.split(' ').filter((w) => w.length >= 4)
  if (evWords.length === 0) return 0
  let hits = 0
  for (const w of evWords) {
    if (h.includes(w)) hits++
  }
  return Math.round((hits / evWords.length) * 80)
}

function rowMatchesRisk(cellValue: string, targetRisk: Risk): boolean {
  const v = normalizeText(cellValue)
  if (!v) return false
  const num = normalizeText(targetRisk.number)
  const ev = normalizeText(targetRisk.event)
  if (num && v.includes(num)) return true
  if (ev && (v.includes(ev) || ev.includes(v))) return true
  const evWords = ev.split(' ').filter((w) => w.length >= 4)
  if (evWords.length === 0) return false
  const hits = evWords.filter((w) => v.includes(w)).length
  return hits / evWords.length >= 0.5
}

export interface FgdImportResult {
  respondents: FgdRespondent[]
  totalRows: number
  /** Baris yang nilai Kemungkinan atau Dampaknya kosong atau tidak dikenali. */
  skippedRows: number
  matchedRisk: boolean
}

export async function parseFgdQuestionnaireFile(file: File, targetRisk: Risk): Promise<FgdImportResult> {
  const name = file.name.toLowerCase()
  let rows: string[][]

  if (name.endsWith('.csv')) {
    const text = await file.text()
    rows = parseCsvRows(text)
  } else if (name.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer()
    rows = await parseXlsxRows(buf)
  } else {
    throw new Error('Format file harus .xlsx atau .csv hasil ekspor Google Form.')
  }

  if (rows.length < 2) {
    throw new Error('File tidak memiliki baris data responden.')
  }

  const headers = rows[0].map((h) => h.trim())
  const dataRows = rows.slice(1)

  const nameIdx = (() => {
    const exact = headers.findIndex((h) => /^(nama|nama lengkap|nama responden|responden)$/i.test(h.trim()))
    if (exact !== -1) return exact
    const byName = headers.findIndex((h) => /nama|responden|penilai|peserta/i.test(h))
    if (byName !== -1) return byName
    return headers.findIndex((h) => /email/i.test(h))
  })()

  const riskColIdx = headers.findIndex(
    (h) => /risiko|pernyataan|no\.?\s*risiko/i.test(h) && !/kemungkinan|probabilit|likelihood|dampak|impact/i.test(h),
  )

  const lCandidates = headers
    .map((h, idx) => ({ h, idx }))
    .filter(({ h }) => /kemungkinan|probabilit|likelihood|frekuensi|peluang/i.test(h))
  const iCandidates = headers
    .map((h, idx) => ({ h, idx }))
    .filter(({ h }) => /dampak|impact|akibat|konsekuensi/i.test(h))

  const pickBestCol = (cands: { h: string; idx: number }[]) => {
    if (cands.length === 0) return -1
    if (cands.length === 1) return cands[0].idx
    return [...cands].sort((a, b) => scoreHeaderMatch(b.h, targetRisk) - scoreHeaderMatch(a.h, targetRisk))[0].idx
  }

  const lIdx = pickBestCol(lCandidates)
  const iIdx = pickBestCol(iCandidates)

  if (lIdx === -1 || iIdx === -1) {
    throw new Error(
      'Kolom Kemungkinan dan Dampak tidak ditemukan. Pastikan header kolom mengandung kata "Kemungkinan" dan "Dampak".',
    )
  }

  let candidateRows = dataRows
  let matchedRisk = false
  if (riskColIdx !== -1) {
    const matched = dataRows.filter((r) => rowMatchesRisk(r[riskColIdx] ?? '', targetRisk))
    if (matched.length > 0) {
      candidateRows = matched
      matchedRisk = true
    }
  }

  const respondents: FgdRespondent[] = []
  candidateRows.forEach((r, idx) => {
    const lVal = parseScore(r[lIdx] ?? '', 'likelihood')
    const iVal = parseScore(r[iIdx] ?? '', 'impact')
    if (lVal === null || iVal === null) return

    const rawName = nameIdx !== -1 ? (r[nameIdx] ?? '').trim() : ''
    respondents.push({
      name: rawName || `Responden ${respondents.length + 1}`,
      likelihood: lVal,
      impact: iVal,
    })
  })

  if (respondents.length === 0) {
    throw new Error('Tidak ada baris dengan nilai Kemungkinan dan Dampak (1–5) yang valid.')
  }

  return {
    respondents,
    totalRows: dataRows.length,
    skippedRows: candidateRows.length - respondents.length,
    matchedRisk,
  }
}
