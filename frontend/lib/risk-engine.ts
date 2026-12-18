import type { Risk, RiskCategory, RiskLevel, TreatmentStrategy } from './types'

export const POLICY_VERSION = 'PMR-2024 v1.0'

// Official 5x5 matrix from the Risk Management Guideline. Keyed [likelihood][impact].
// Never derive the score by multiplying likelihood and impact.
export const RISK_MATRIX: Record<number, Record<number, number>> = {
  5: { 1: 9, 2: 15, 3: 18, 4: 23, 5: 25 },
  4: { 1: 6, 2: 12, 3: 16, 4: 19, 5: 24 },
  3: { 1: 4, 2: 10, 3: 14, 4: 17, 5: 22 },
  2: { 1: 2, 2: 7, 3: 11, 4: 13, 5: 21 },
  1: { 1: 1, 2: 3, 3: 5, 4: 8, 5: 20 },
}

export function getMatrixScore(likelihood: number, impact: number): number {
  const row = RISK_MATRIX[likelihood]
  if (!row || row[impact] === undefined) {
    throw new Error(`Kombinasi tidak valid: K${likelihood} x D${impact}`)
  }
  return row[impact]
}

export const RISK_LEVELS: { level: RiskLevel; min: number; max: number; token: string; text: string }[] = [
  { level: 'Sangat Tinggi', min: 20, max: 25, token: 'bg-risk-st', text: 'text-white' },
  { level: 'Tinggi', min: 16, max: 19, token: 'bg-risk-t', text: 'text-white' },
  { level: 'Sedang', min: 12, max: 15, token: 'bg-risk-s', text: 'text-foreground' },
  { level: 'Rendah', min: 5, max: 11, token: 'bg-risk-r', text: 'text-white' },
  { level: 'Sangat Rendah', min: 1, max: 4, token: 'bg-risk-sr', text: 'text-white' },
]

export const LEVEL_ORDER: RiskLevel[] = ['Sangat Tinggi', 'Tinggi', 'Sedang', 'Rendah', 'Sangat Rendah']

export const LEVEL_HEX: Record<RiskLevel, string> = {
  'Sangat Tinggi': '#d32f2f',
  Tinggi: '#ef6c00',
  Sedang: '#f2c230',
  Rendah: '#2e9d57',
  'Sangat Rendah': '#2f6fd6',
}

export function classifyScore(score: number): RiskLevel {
  const found = RISK_LEVELS.find((l) => score >= l.min && score <= l.max)
  if (!found) throw new Error(`Skor di luar rentang: ${score}`)
  return found.level
}

export function levelStyle(level: RiskLevel) {
  const l = RISK_LEVELS.find((x) => x.level === level)!
  return `${l.token} ${l.text}`
}

export function assess(likelihood: number, impact: number) {
  const score = getMatrixScore(likelihood, impact)
  return { score, level: classifyScore(score) }
}

export const LIKELIHOOD_SCALE = [
  { score: 1, label: 'Sangat Jarang', freq: 'Lebih dari satu tahun sekali', pct: '0% – 10%' },
  { score: 2, label: 'Jarang', freq: 'Minimal sekali dalam setahun', pct: '>10% – 30%' },
  { score: 3, label: 'Cukup Sering', freq: 'Minimal sekali dalam sebulan', pct: '>30% – 50%' },
  { score: 4, label: 'Sering', freq: 'Minimal sekali dalam seminggu', pct: '>50% – 90%' },
  { score: 5, label: 'Sangat Sering', freq: 'Minimal sekali dalam sehari', pct: '>90%' },
]

export const IMPACT_LABELS = ['Tidak Signifikan', 'Minor', 'Moderat', 'Signifikan', 'Sangat Signifikan']

export const RISK_CATEGORIES: RiskCategory[] = [
  'Risiko Strategis',
  'Risiko Kebijakan',
  'Risiko Kepatuhan',
  'Risiko Legal/Hukum',
  'Risiko Fraud/Korupsi',
  'Risiko Reputasi',
  'Risiko Operasional',
  'Risiko Keuangan',
  'Risiko SDM',
  'Risiko Keselamatan Kerja (K3)',
  'Risiko Aset',
  'Risiko Kinerja',
  'Risiko HSSE',
]

export const CATEGORY_SHORT: Record<RiskCategory, string> = {
  'Risiko Strategis': 'Strategis',
  'Risiko Kebijakan': 'Kebijakan',
  'Risiko Kepatuhan': 'Kepatuhan',
  'Risiko Legal/Hukum': 'Legal',
  'Risiko Fraud/Korupsi': 'Fraud',
  'Risiko Reputasi': 'Reputasi',
  'Risiko Operasional': 'Operasional',
  'Risiko Keuangan': 'Keuangan',
  'Risiko SDM': 'SDM',
  'Risiko Keselamatan Kerja (K3)': 'K3',
  'Risiko Aset': 'Aset',
  'Risiko Kinerja': 'Kinerja',
  'Risiko HSSE': 'HSSE',
}

// Contoh bawaan, belum dikonfirmasi perusahaan. Admin mengubah atau mengonfirmasinya di Master Data (lihat hooks/use-criteria.ts).
export const IMPACT_CRITERIA: Record<RiskCategory, string[]> = {
  'Risiko Strategis': [
    'Pencapaian sasaran strategis tidak terpengaruh',
    'Deviasi sasaran strategis < 5%',
    'Deviasi sasaran strategis 5% – 10%',
    'Deviasi sasaran strategis > 10% – 20%',
    'Deviasi sasaran strategis > 20% / sasaran gagal',
  ],
  'Risiko Kebijakan': [
    'Tidak ada dampak terhadap pelaksanaan kebijakan',
    'Kebijakan perlu penyesuaian minor',
    'Kebijakan perlu revisi tingkat bagian',
    'Kebijakan perlu revisi tingkat direksi',
    'Kebijakan tidak dapat dilaksanakan',
  ],
  'Risiko Kepatuhan': [
    'Tidak ada pelanggaran',
    'Teguran lisan dari regulator',
    'Teguran tertulis dari regulator',
    'Sanksi administratif / denda',
    'Pencabutan izin / sanksi berat',
  ],
  'Risiko Legal/Hukum': [
    'Tidak ada tuntutan hukum',
    'Somasi tanpa tindak lanjut',
    'Gugatan perdata dapat diselesaikan non-litigasi',
    'Gugatan perdata di pengadilan',
    'Tuntutan pidana terhadap perusahaan/pejabat',
  ],
  'Risiko Fraud/Korupsi': [
    'Indikasi tanpa kerugian',
    'Kerugian < Rp10 juta',
    'Kerugian Rp10 – 50 juta',
    'Kerugian Rp50 – 250 juta',
    'Kerugian > Rp250 juta / proses hukum',
  ],
  'Risiko Reputasi': [
    'Keluhan internal',
    'Keluhan pelanggan lokal terbatas',
    'Pemberitaan media lokal',
    'Pemberitaan media regional',
    'Pemberitaan media nasional / viral',
  ],
  'Risiko Operasional': [
    'Gangguan layanan < 1 jam',
    'Gangguan layanan 1 – 6 jam',
    'Gangguan layanan > 6 – 24 jam',
    'Gangguan layanan > 1 – 3 hari',
    'Gangguan layanan > 3 hari',
  ],
  'Risiko Keuangan': [
    'Kerugian < 0,1% pendapatan',
    'Kerugian 0,1% – 0,5% pendapatan',
    'Kerugian > 0,5% – 1% pendapatan',
    'Kerugian > 1% – 5% pendapatan',
    'Kerugian > 5% pendapatan',
  ],
  'Risiko SDM': [
    'Tidak berdampak pada kinerja pegawai',
    'Penurunan kinerja individu',
    'Penurunan kinerja satu seksi',
    'Penurunan kinerja satu bagian',
    'Penurunan kinerja perusahaan',
  ],
  'Risiko Keselamatan Kerja (K3)': [
    'Tidak ada cedera',
    'Cedera ringan (P3K)',
    'Cedera perlu perawatan medis',
    'Cedera berat / cacat',
    'Fatalitas',
  ],
  'Risiko Aset': [
    'Kerusakan aset dapat diperbaiki < 1 hari',
    'Kerusakan aset nilai < Rp25 juta',
    'Kerusakan aset Rp25 – 100 juta',
    'Kerusakan aset Rp100 – 500 juta',
    'Kerusakan aset > Rp500 juta',
  ],
  'Risiko Kinerja': [
    'Capaian KPI ≥ 100%',
    'Capaian KPI 95% – < 100%',
    'Capaian KPI 85% – < 95%',
    'Capaian KPI 75% – < 85%',
    'Capaian KPI < 75%',
  ],
  'Risiko HSSE': [
    'Tidak ada dampak lingkungan',
    'Dampak lingkungan terlokalisasi, pulih < 1 minggu',
    'Dampak lingkungan pulih < 1 bulan',
    'Dampak lingkungan pulih < 1 tahun',
    'Dampak lingkungan permanen',
  ],
}

export const TREATMENT_STRATEGIES: TreatmentStrategy[] = [
  'Mengurangi Kemungkinan',
  'Mengurangi Dampak',
  'Mengalihkan / Berbagi Risiko',
  'Menghindari Risiko',
  'Menerima Risiko',
]

export const APPETITE_RULES: Record<RiskLevel, { appetite: string; requiresTreatment: boolean; requiresEscalation: boolean }> = {
  'Sangat Rendah': { appetite: 'Dapat diterima tanpa mitigasi khusus, tetap dipantau', requiresTreatment: false, requiresEscalation: false },
  Rendah: { appetite: 'Dapat diterima tanpa mitigasi khusus, tetap dipantau', requiresTreatment: false, requiresEscalation: false },
  Sedang: { appetite: 'Memerlukan perlakuan risiko', requiresTreatment: true, requiresEscalation: false },
  Tinggi: { appetite: 'Memerlukan perlakuan risiko', requiresTreatment: true, requiresEscalation: false },
  'Sangat Tinggi': { appetite: 'Memerlukan perlakuan risiko dan eskalasi yang sesuai', requiresTreatment: true, requiresEscalation: true },
}

/**
 * MODE aggregation following the workbook. Returns null when multiple modes exist,
 * so the facilitator must confirm the final score instead of the system picking one.
 */
export function computeMode(values: number[]): { mode: number | null; candidates: number[] } {
  if (values.length === 0) return { mode: null, candidates: [] }
  const counts = new Map<number, number>()
  values.forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1))
  const max = Math.max(...counts.values())
  const candidates = [...counts.entries()].filter(([, c]) => c === max).map(([v]) => v).sort()
  return { mode: candidates.length === 1 ? candidates[0] : null, candidates }
}

export function isFraud(category: RiskCategory, fraudIndicator: boolean) {
  return category === 'Risiko Fraud/Korupsi' || fraudIndicator
}

/**
 * Risiko yang tingkat terkininya (residual, atau inheren bila belum ada) sudah Rendah / Sangat Rendah dan bukan fraud
 * tidak perlu dievaluasi, jadi tidak tampil di Evaluasi Risiko. Sama dengan ReportReadiness::isLowRisk di backend.
 */
export function isLowRisk(r: Pick<Risk, 'residual' | 'inherent' | 'category' | 'fraudIndicator'>) {
  const level = (r.residual ?? r.inherent)?.level
  return (level === 'Rendah' || level === 'Sangat Rendah') && !isFraud(r.category, r.fraudIndicator)
}
