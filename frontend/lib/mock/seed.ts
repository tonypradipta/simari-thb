// Ilustrative demo data. Not actual company findings.
import { assess, POLICY_VERSION } from '../risk-engine'
import type {
  AppNotification,
  AppUser,
  Assessment,
  AssessmentStage,
  Attachment,
  AuditLog,
  ConsolidationBatch,
  MasterVersion,
  MonitoringEntry,
  Organization,
  Period,
  ReportStatus,
  Risk,
  RiskCategory,
  RiskContext,
  Rtp,
  UnitReport,
} from '../types'

export const ORGANIZATIONS: Organization[] = [
  { id: 'org-root', code: 'PDAM-THB', name: 'Perumda Air Minum Tirta Hita Buleleng', type: 'perusahaan', parentId: null, active: true },
  { id: 'bid-staf', code: 'SSD', name: 'Satuan Staf Direksi', type: 'bidang', parentId: 'org-root', active: true },
  { id: 'bid-adm', code: 'BAK', name: 'Bidang Administrasi & Keuangan', type: 'bidang', parentId: 'org-root', active: true },
  { id: 'bid-tek', code: 'BTK', name: 'Bidang Teknik', type: 'bidang', parentId: 'org-root', active: true },
  { id: 'cab-srt', code: 'CSR', name: 'Cabang Seririt', type: 'cabang', parentId: 'org-root', active: true },
  { id: 'cab-kbt', code: 'CKB', name: 'Cabang Kubutambahan', type: 'cabang', parentId: 'org-root', active: true },
  { id: 'bag-litbang', code: 'LTB', name: 'Bagian Litbang', type: 'bagian', parentId: 'bid-staf', active: true },
  { id: 'bag-spi', code: 'SPI', name: 'Bagian SPI', type: 'bagian', parentId: 'bid-staf', active: true },
  { id: 'bag-sekper', code: 'SKP', name: 'Bagian Sekretariat Perusahaan', type: 'bagian', parentId: 'bid-adm', active: true },
  { id: 'bag-umum', code: 'UMM', name: 'Bagian Umum', type: 'bagian', parentId: 'bid-adm', active: true },
  { id: 'bag-keu', code: 'KEU', name: 'Bagian Keuangan', type: 'bagian', parentId: 'bid-adm', active: true },
  { id: 'bag-hublang', code: 'HBL', name: 'Bagian Hubungan Langganan', type: 'bagian', parentId: 'bid-adm', active: true },
  { id: 'bag-perencana', code: 'PRT', name: 'Bagian Perencana Teknik', type: 'bagian', parentId: 'bid-tek', active: true },
  { id: 'bag-produksi', code: 'PRD', name: 'Bagian Produksi', type: 'bagian', parentId: 'bid-tek', active: true },
  { id: 'bag-distribusi', code: 'DST', name: 'Bagian Distribusi', type: 'bagian', parentId: 'bid-tek', active: true },
  { id: 'sek-jaringan', code: 'DST-PJ', name: 'Seksi Pemeliharaan Jaringan', type: 'seksi', parentId: 'bag-distribusi', active: true },
  { id: 'sek-nrw', code: 'DST-NRW', name: 'Seksi Pengendalian Kehilangan Air', type: 'seksi', parentId: 'bag-distribusi', active: true },
  { id: 'srt-pelayanan', code: 'CSR-PL', name: 'Seksi Pelayanan Cabang Seririt', type: 'seksi', parentId: 'cab-srt', active: true },
  { id: 'kbt-pelayanan', code: 'CKB-PL', name: 'Seksi Pelayanan Cabang Kubutambahan', type: 'seksi', parentId: 'cab-kbt', active: true },
]

export const REPORTING_UNITS = [
  'bag-sekper',
  'bag-umum',
  'bag-keu',
  'bag-hublang',
  'bag-perencana',
  'bag-produksi',
  'bag-distribusi',
  'bag-spi',
  'bag-litbang',
  'cab-srt',
  'cab-kbt',
]

export const USERS: AppUser[] = [
  { id: 'u-admin', nip: '', name: 'Super Admin', email: 'litbang@thb.id', role: 'superadmin', orgId: 'bag-litbang', position: 'Koordinator Manajemen Risiko', active: true, lastLogin: '2026-03-11T08:12:00' },
  { id: 'u-dst', nip: '19820605 200801 2 007', name: 'Ni Made Sri Wahyuni', email: 'distribusi@thb.id', role: 'user', orgId: 'bag-distribusi', position: 'Kepala Bagian Distribusi', active: true, lastLogin: '2026-03-12T07:45:00' },
  { id: 'u-keu', nip: '19800114 200601 1 002', name: 'Komang Adi Saputra', email: 'keuangan@thb.id', role: 'user', orgId: 'bag-keu', position: 'Kepala Bagian Keuangan', active: true, lastLogin: '2026-03-09T09:00:00' },
  { id: 'u-prd', nip: '19790218 200501 1 004', name: 'Made Wira Dharma', email: 'produksi@thb.id', role: 'user', orgId: 'bag-produksi', position: 'Kepala Bagian Produksi', active: true },
  { id: 'u-hbl', nip: '19840730 200901 2 005', name: 'Kadek Yuliani', email: 'hublang@thb.id', role: 'user', orgId: 'bag-hublang', position: 'Kepala Bagian Hubungan Langganan', active: true },
  { id: 'u-umm', nip: '19810309 200701 1 006', name: 'Wayan Sudarsana', email: 'umum@thb.id', role: 'user', orgId: 'bag-umum', position: 'Kepala Bagian Umum', active: true },
  { id: 'u-skp', nip: '19850121 201001 2 008', name: 'Putu Eka Pratiwi', email: 'sekper@thb.id', role: 'user', orgId: 'bag-sekper', position: 'Kepala Bagian Sekretariat Perusahaan', active: true },
  { id: 'u-prt', nip: '19830511 200801 1 009', name: 'Gede Agus Mahendra', email: 'perencana@thb.id', role: 'user', orgId: 'bag-perencana', position: 'Kepala Bagian Perencana Teknik', active: true },
  { id: 'u-srt', nip: '19870827 201101 1 010', name: 'Ketut Budiarta', email: 'seririt@thb.id', role: 'user', orgId: 'cab-srt', position: 'Kepala Cabang Seririt', active: true },
  { id: 'u-kbt', nip: '19880315 201201 2 012', name: 'Ni Wayan Sukerti', email: 'kubutambahan@thb.id', role: 'user', orgId: 'cab-kbt', position: 'Kepala Cabang Kubutambahan', active: true },
  { id: 'u-spi', nip: '19770903 200401 1 001', name: 'I Nyoman Suarjana', email: 'spi@thb.id', role: 'user', orgId: 'bag-spi', position: 'Kepala SPI', active: true },
  { id: 'u-ltb', nip: '19780412 200501 1 003', name: 'I Gede Putu Arsana', email: 'divisi.litbang@thb.id', role: 'user', orgId: 'bag-litbang', position: 'Kepala Penelitian & Pengembangan', active: true },
]

export const PERIODS: Period[] = [
  { id: 'p-2026', name: 'Periode Manajemen Risiko 2026', year: 2026, type: 'tahunan', label: 'Tahunan', openDate: '2026-01-05', closeDate: '2026-12-31', deadline: '2026-03-31', status: 'aktif', admin: 'I Gede Putu Arsana' },
  { id: 'p-2026-s1', name: 'Monitoring Semester I 2026', year: 2026, type: 'semester', label: 'Semester I', openDate: '2026-01-01', closeDate: '2026-06-30', deadline: '2026-07-15', status: 'aktif', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2026-s2', name: 'Monitoring Semester II 2026', year: 2026, type: 'semester', label: 'Semester II', openDate: '2026-07-01', closeDate: '2026-12-31', deadline: '2027-01-15', status: 'draft', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2026-q1', name: 'Pelaporan Triwulan I 2026', year: 2026, type: 'triwulan', label: 'Triwulan I', openDate: '2026-01-01', closeDate: '2026-03-31', deadline: '2026-04-10', status: 'aktif', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2026-q2', name: 'Pelaporan Triwulan II 2026', year: 2026, type: 'triwulan', label: 'Triwulan II', openDate: '2026-04-01', closeDate: '2026-06-30', deadline: '2026-07-10', status: 'draft', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2026-q3', name: 'Pelaporan Triwulan III 2026', year: 2026, type: 'triwulan', label: 'Triwulan III', openDate: '2026-07-01', closeDate: '2026-09-30', deadline: '2026-10-10', status: 'draft', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2026-q4', name: 'Pelaporan Triwulan IV 2026', year: 2026, type: 'triwulan', label: 'Triwulan IV', openDate: '2026-10-01', closeDate: '2026-12-31', deadline: '2027-01-10', status: 'draft', admin: 'Ni Luh Putu Ayu Lestari' },
  { id: 'p-2025', name: 'Periode Manajemen Risiko 2025', year: 2025, type: 'tahunan', label: 'Tahunan', openDate: '2025-01-06', closeDate: '2025-12-31', deadline: '2025-03-31', status: 'ditutup', admin: 'I Gede Putu Arsana' },
]

function a(stage: AssessmentStage, l: number, i: number, date: string, fgd = false): Assessment {
  const { score, level } = assess(l, i)
  return {
    stage,
    likelihood: l,
    impact: i,
    score,
    level,
    date,
    method: fgd ? 'fgd' : 'langsung',
    policyVersion: POLICY_VERSION,
    fgd: fgd
      ? {
          date,
          notes: 'FGD dihadiri pemilik risiko dan staf terkait. Skor akhir ditetapkan dengan modus.',
          respondents: [
            { name: 'Responden 1', likelihood: l, impact: i },
            { name: 'Responden 2', likelihood: l, impact: i },
            { name: 'Responden 3', likelihood: Math.max(1, l - 1), impact: i },
            { name: 'Responden 4', likelihood: l, impact: Math.min(5, i + 1) },
            { name: 'Responden 5', likelihood: l, impact: i },
            { name: 'Responden 6', likelihood: Math.min(5, l + 1), impact: i },
          ],
        }
      : undefined,
  }
}

interface RiskSeed {
  org: string
  year?: number
  cat: RiskCategory
  event: string
  cause: string
  causeType?: 'UC' | 'C'
  impact: string
  objective: string
  process: string
  stakeholders: string
  owner: string
  inh: [number, number]
  res?: [number, number]
  fraud?: boolean
}

const RISK_SEEDS: RiskSeed[] = [
  { org: 'bag-distribusi', cat: 'Risiko Operasional', event: 'Gangguan distribusi air kepada pelanggan', cause: 'Kebocoran pipa transmisi akibat usia pipa melebihi umur teknis', causeType: 'C', impact: 'Pelanggan tidak menerima suplai air lebih dari 24 jam dan meningkatnya pengaduan', objective: 'Meningkatkan kontinuitas layanan 24 jam', process: 'Distribusi air bersih', stakeholders: 'Pelanggan, Bagian Hubungan Langganan', owner: 'Ni Made Sri Wahyuni', inh: [4, 4], res: [3, 4] },
  { org: 'bag-distribusi', cat: 'Risiko Kinerja', event: 'Keterlambatan penyelesaian pekerjaan pemeliharaan jaringan', cause: 'Keterbatasan material dan jumlah tenaga teknisi lapangan', causeType: 'C', impact: 'Target pemeliharaan triwulanan tidak tercapai', objective: 'Menjaga keandalan jaringan distribusi', process: 'Pemeliharaan jaringan', stakeholders: 'Bagian Umum, Bagian Perencana Teknik', owner: 'Ni Made Sri Wahyuni', inh: [4, 3], res: [3, 3] },
  { org: 'bag-distribusi', cat: 'Risiko Aset', event: 'Kerusakan aset infrastruktur distribusi', cause: 'Pekerjaan galian pihak ketiga tanpa koordinasi', causeType: 'UC', impact: 'Kerugian aset dan biaya perbaikan tidak terencana', objective: 'Mengamankan aset jaringan', process: 'Pengamanan aset jaringan', stakeholders: 'Pemerintah daerah, kontraktor', owner: 'Ni Made Sri Wahyuni', inh: [3, 4], res: [2, 4] },
  { org: 'bag-distribusi', cat: 'Risiko Keuangan', event: 'Tingkat kehilangan air (NRW) melebihi target', cause: 'Meter pelanggan tidak akurat dan sambungan ilegal', causeType: 'C', impact: 'Pendapatan air tidak tertagih dan efisiensi menurun', objective: 'Menurunkan NRW menjadi < 25%', process: 'Pengendalian kehilangan air', stakeholders: 'Bagian Keuangan, Bagian Hubungan Langganan', owner: 'Ni Made Sri Wahyuni', inh: [5, 4], res: [4, 4] },
  { org: 'bag-distribusi', cat: 'Risiko Keselamatan Kerja (K3)', event: 'Kecelakaan kerja saat perbaikan pipa di jalan raya', cause: 'Penggunaan APD dan rambu kerja belum konsisten', causeType: 'C', impact: 'Cedera pekerja dan terhentinya pekerjaan', objective: 'Zero accident', process: 'Perbaikan kebocoran', stakeholders: 'Pekerja lapangan, pengguna jalan', owner: 'Ni Made Sri Wahyuni', inh: [2, 4], res: [1, 4] },
  { org: 'bag-distribusi', cat: 'Risiko Fraud/Korupsi', event: 'Penyalahgunaan material pipa untuk kepentingan pribadi', cause: 'Pencatatan keluar-masuk material gudang lapangan belum terintegrasi', causeType: 'C', impact: 'Kerugian keuangan dan potensi proses hukum', objective: 'Tata kelola aset yang akuntabel', process: 'Pengelolaan material lapangan', stakeholders: 'Bagian Umum, SPI', owner: 'Ni Made Sri Wahyuni', inh: [2, 3], res: [2, 2], fraud: true },
  { org: 'bag-keu', cat: 'Risiko Keuangan', event: 'Keterlambatan penagihan rekening pelanggan', cause: 'Proses rekonsiliasi pembayaran dari mitra loket memerlukan waktu lama', causeType: 'C', impact: 'Arus kas operasional terganggu', objective: 'Efektivitas penagihan ≥ 95%', process: 'Penagihan dan penerimaan', stakeholders: 'Mitra loket, pelanggan', owner: 'Komang Adi Saputra', inh: [4, 3], res: [3, 3] },
  { org: 'bag-keu', cat: 'Risiko Fraud/Korupsi', event: 'Manipulasi pencatatan penerimaan kas loket', cause: 'Pemisahan fungsi kasir dan pencatat belum memadai', causeType: 'C', impact: 'Kerugian keuangan dan reputasi perusahaan', objective: 'Pengelolaan keuangan yang akuntabel', process: 'Penerimaan kas', stakeholders: 'SPI, auditor eksternal', owner: 'Komang Adi Saputra', inh: [2, 5], res: [1, 5], fraud: true },
  { org: 'bag-keu', cat: 'Risiko Kepatuhan', event: 'Keterlambatan penyampaian laporan keuangan kepada KPM', cause: 'Penutupan buku bulanan bergantung pada data unit lain', causeType: 'C', impact: 'Teguran tertulis dari pemilik modal', objective: 'Pelaporan keuangan tepat waktu', process: 'Pelaporan keuangan', stakeholders: 'Pemerintah Kabupaten Buleleng', owner: 'Komang Adi Saputra', inh: [3, 3], res: [2, 3] },
  { org: 'bag-umum', cat: 'Risiko Operasional', event: 'Ketidaksesuaian pencatatan persediaan', cause: 'Stock opname belum dilakukan secara berkala', causeType: 'C', impact: 'Kekurangan material saat dibutuhkan', objective: 'Ketersediaan material yang andal', process: 'Pengelolaan gudang', stakeholders: 'Bagian Distribusi, Bagian Produksi', owner: 'Wayan Sudarsana', inh: [3, 3], res: [2, 3] },
  { org: 'bag-umum', cat: 'Risiko SDM', event: 'Kekurangan tenaga teknis bersertifikat', cause: 'Banyak pegawai teknis memasuki masa pensiun', causeType: 'UC', impact: 'Kualitas pekerjaan teknis menurun', objective: 'SDM yang kompeten', process: 'Pengelolaan SDM', stakeholders: 'Seluruh bagian teknis', owner: 'Wayan Sudarsana', inh: [3, 4], res: [3, 3] },
  { org: 'bag-produksi', cat: 'Risiko Operasional', event: 'Penurunan debit air baku pada musim kemarau', cause: 'Perubahan iklim dan alih fungsi lahan daerah tangkapan air', causeType: 'UC', impact: 'Kapasitas produksi turun hingga 30%', objective: 'Menjamin kuantitas air baku', process: 'Produksi air bersih', stakeholders: 'Pelanggan, Pemerintah daerah', owner: 'Made Wira Dharma', inh: [4, 5], res: [4, 4] },
  { org: 'bag-produksi', cat: 'Risiko HSSE', event: 'Kualitas air produksi tidak memenuhi baku mutu', cause: 'Kekeruhan air baku tinggi saat musim hujan', causeType: 'UC', impact: 'Keluhan pelanggan dan sanksi dari Dinas Kesehatan', objective: 'Air memenuhi standar Permenkes', process: 'Pengolahan air', stakeholders: 'Dinas Kesehatan, pelanggan', owner: 'Made Wira Dharma', inh: [3, 5], res: [2, 5] },
  { org: 'bag-hublang', cat: 'Risiko Reputasi', event: 'Meningkatnya pengaduan pelanggan di media sosial', cause: 'Respons penanganan pengaduan melebihi SLA', causeType: 'C', impact: 'Pemberitaan negatif di media regional', objective: 'Kepuasan pelanggan ≥ 80%', process: 'Penanganan pengaduan', stakeholders: 'Pelanggan, media', owner: 'Kadek Yuliani', inh: [4, 3], res: [3, 3] },
  { org: 'bag-hublang', cat: 'Risiko Operasional', event: 'Kesalahan pembacaan meter pelanggan', cause: 'Pencatatan manual dan rute baca meter terlalu luas', causeType: 'C', impact: 'Tagihan tidak akurat dan keberatan pelanggan', objective: 'Akurasi baca meter ≥ 98%', process: 'Pembacaan meter', stakeholders: 'Pelanggan', owner: 'Kadek Yuliani', inh: [4, 2], res: [3, 2] },
  { org: 'bag-sekper', cat: 'Risiko Legal/Hukum', event: 'Gugatan atas perjanjian kerja sama yang belum diperbarui', cause: 'Monitoring masa berlaku perjanjian belum tersistem', causeType: 'C', impact: 'Gugatan perdata dan kerugian', objective: 'Kepastian hukum kerja sama', process: 'Administrasi perjanjian', stakeholders: 'Mitra kerja sama', owner: 'Putu Eka Pratiwi', inh: [2, 4], res: [1, 4] },
  { org: 'bag-perencana', cat: 'Risiko Strategis', event: 'Proyek pengembangan SPAM tidak selesai sesuai jadwal', cause: 'Perubahan desain dan pembebasan lahan', causeType: 'UC', impact: 'Target cakupan layanan tidak tercapai', objective: 'Cakupan layanan 85% tahun 2027', process: 'Perencanaan investasi', stakeholders: 'Direksi, Pemerintah daerah', owner: 'Gede Agus Mahendra', inh: [3, 4], res: [3, 3] },
  { org: 'cab-srt', cat: 'Risiko Operasional', event: 'Gangguan pompa booster di wilayah layanan Seririt', cause: 'Fluktuasi tegangan listrik PLN', causeType: 'UC', impact: 'Tekanan air rendah di wilayah dataran tinggi', objective: 'Kontinuitas layanan cabang', process: 'Operasional pompa', stakeholders: 'Pelanggan Cabang Seririt, PLN', owner: 'Ketut Budiarta', inh: [4, 3], res: [3, 2] },
  { org: 'cab-kbt', cat: 'Risiko Kepatuhan', event: 'Ketidakpatuhan terhadap prosedur operasional', cause: 'Sosialisasi SOP baru belum menyeluruh', causeType: 'C', impact: 'Temuan audit internal berulang', objective: 'Kepatuhan SOP 100%', process: 'Pelayanan cabang', stakeholders: 'SPI, pegawai cabang', owner: 'Ni Wayan Sukerti', inh: [3, 2], res: [2, 2] },
  { org: 'bag-spi', cat: 'Risiko Kebijakan', event: 'Rekomendasi hasil audit internal tidak ditindaklanjuti tepat waktu', cause: 'Belum ada mekanisme pemantauan tindak lanjut terintegrasi', causeType: 'C', impact: 'Kelemahan pengendalian berulang', objective: 'Tindak lanjut rekomendasi 100%', process: 'Audit internal', stakeholders: 'Direksi, seluruh unit', owner: 'I Nyoman Suarjana', inh: [3, 3], res: [2, 3] },
  { org: 'bag-distribusi', year: 2025, cat: 'Risiko Operasional', event: 'Gangguan distribusi air saat perbaikan jaringan utama', cause: 'Tidak tersedia jalur bypass', causeType: 'C', impact: 'Gangguan layanan > 24 jam', objective: 'Kontinuitas layanan', process: 'Distribusi air bersih', stakeholders: 'Pelanggan', owner: 'Ni Made Sri Wahyuni', inh: [4, 5], res: [3, 4] },
  { org: 'bag-keu', year: 2025, cat: 'Risiko Keuangan', event: 'Piutang pelanggan tak tertagih meningkat', cause: 'Penertiban pelanggan menunggak belum optimal', causeType: 'C', impact: 'Kerugian piutang', objective: 'Kolektibilitas piutang', process: 'Penagihan', stakeholders: 'Pelanggan', owner: 'Komang Adi Saputra', inh: [4, 4], res: [3, 3] },
  { org: 'bag-produksi', year: 2025, cat: 'Risiko Aset', event: 'Kerusakan panel listrik IPA', cause: 'Pemeliharaan preventif belum terjadwal', causeType: 'C', impact: 'Produksi terhenti', objective: 'Keandalan instalasi', process: 'Pemeliharaan IPA', stakeholders: 'Bagian Umum', owner: 'Made Wira Dharma', inh: [3, 5], res: [2, 4] },
]

const orgCode = (id: string) => ORGANIZATIONS.find((o) => o.id === id)?.code ?? 'UNT'

export function buildRisks(): Risk[] {
  const counters: Record<string, number> = {}
  return RISK_SEEDS.map((s, idx) => {
    const year = s.year ?? 2026
    const key = `${s.org}-${year}`
    counters[key] = (counters[key] ?? 0) + 1
    const n = String(counters[key]).padStart(3, '0')
    const inherent = a('inheren', s.inh[0], s.inh[1], `${year}-02-1${idx % 9}`, idx % 3 === 0)
    const residual = s.res ? a('residual', s.res[0], s.res[1], `${year}-02-2${idx % 9}`) : null
    const evaluated = residual ?? inherent
    const needs = ['Sangat Tinggi', 'Tinggi', 'Sedang'].includes(evaluated.level) || s.fraud
    return {
      id: `r-${idx + 1}`,
      number: `R-${orgCode(s.org)}-${year}-${n}`,
      orgId: s.org,
      year,
      objective: s.objective,
      businessProcess: s.process,
      category: s.cat,
      event: s.event,
      cause: s.cause,
      causeType: s.causeType ?? 'C',
      impactDesc: s.impact,
      stakeholders: s.stakeholders,
      fraudIndicator: !!s.fraud,
      owner: s.owner,
      status: 'aktif',
      controls: [
        { id: `c-${idx}-1`, type: 'SOP', description: `SOP ${s.process} yang berlaku`, effectiveness: 'Efektif' },
        { id: `c-${idx}-2`, type: 'Monitoring Operasional', description: 'Laporan harian dan rapat koordinasi mingguan', effectiveness: idx % 2 ? 'Efektif' : 'Kurang Efektif' },
      ],
      inherent,
      residual,
      treated: null,
      evaluation:
        idx % 5 === 4
          ? null
          : {
              appetite: needs ? 'Memerlukan perlakuan risiko' : 'Dapat diterima tanpa mitigasi khusus, tetap dipantau',
              tolerance: 'Toleransi mengikuti keputusan Direksi (menunggu konfirmasi)',
              priority: (idx % 6) + 1,
              decision: needs ? 'Perlu Perlakuan' : 'Diterima (Dipantau)',
              escalation: evaluated.level === 'Sangat Tinggi' ? 'Keputusan Tingkat Direksi' : 'Dikelola Pemilik Risiko',
              reason: 'Sesuai selera risiko pada Pedoman Manajemen Risiko',
              responsible: s.owner,
              notes: '',
              date: `${year}-02-28`,
            },
      rca:
        idx % 4 === 0
          ? {
              whys: [
                `Mengapa ${s.event.toLowerCase()}? ${s.cause}.`,
                'Mengapa hal tersebut terjadi? Program peremajaan belum diprioritaskan dalam anggaran.',
                'Mengapa belum diprioritaskan? Data kondisi aset belum lengkap sebagai dasar perencanaan.',
              ],
              rootCause: 'Data kondisi aset belum terdokumentasi lengkap sebagai dasar perencanaan.',
              fishbone: { Manusia: ['Jumlah teknisi terbatas'], Metode: ['Belum ada jadwal pemeliharaan preventif'], Material: ['Pipa melebihi umur teknis'], Mesin: [], Lingkungan: ['Tekanan lalu lintas di atas jalur pipa'], Pengukuran: ['Data aset belum lengkap'] },
              status: 'final',
              updatedAt: `${year}-02-15`,
            }
          : null,
      occurrence: { semester1: (idx * 3) % 7, semester2: year === 2025 ? (idx * 2) % 5 : 0 },
      createdAt: `${year}-01-2${idx % 9}`,
      updatedAt: `${year}-03-0${(idx % 9) + 1}`,
    }
  })
}

export function buildRtps(risks: Risk[]): Rtp[] {
  const list: Rtp[] = []
  const statuses: Rtp['status'][] = ['Berjalan', 'Selesai', 'Belum Dimulai', 'Terlambat', 'Berjalan', 'Selesai']
  risks.forEach((r, i) => {
    const lvl = (r.residual ?? r.inherent)?.level
    if (!lvl || ['Rendah', 'Sangat Rendah'].includes(lvl)) {
      if (!r.fraudIndicator && r.category !== 'Risiko Fraud/Korupsi') return
    }
    const count = i % 3 === 0 ? 2 : 1
    for (let k = 0; k < count; k++) {
      const startMonth = (i % 3) + 2
      const endMonth = (i % 4) + 5
      const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
      list.push({
        id: `rtp-${i + 1}-${k + 1}`,
        riskId: r.id,
        strategy: k === 0 ? 'Mengurangi Kemungkinan' : 'Mengurangi Dampak',
        description:
          k === 0
            ? `Penyusunan dan pelaksanaan program mitigasi untuk ${r.event.toLowerCase()}`
            : `Penyiapan rencana kontinjensi dan komunikasi untuk ${r.businessProcess.toLowerCase()}`,
        outputIndicator: k === 0 ? 'Dokumen program & laporan pelaksanaan' : 'SOP kontinjensi disahkan',
        target: `${monthNames[startMonth - 1]} - ${monthNames[endMonth - 1]}`,
        pic: r.owner,
        startDate: `${r.year}-0${startMonth}-01`,
        endDate: `${r.year}-0${endMonth}-30`,
        budget: k === 0 ? `Rp${(i + 2) * 15}.000.000` : '-',
        expectedLevel: 'Rendah',
        approvalRef: `ND/${100 + i}/MR/${r.year}`,
        status: r.year === 2025 ? 'Selesai' : statuses[(i + k) % statuses.length],
      })
    }
  })
  return list
}

export function buildMonitoring(rtps: Rtp[]): MonitoringEntry[] {
  return rtps
    .filter((r) => r.status !== 'Belum Dimulai')
    .map((r, i) => ({
      id: `mon-${i + 1}`,
      rtpId: r.id,
      reportDate: r.startDate.replace(/-01$/, '-25'),
      actualDate: r.status === 'Selesai' ? r.endDate : '',
      actualResult: r.status === 'Selesai' ? 'Kegiatan telah dilaksanakan sesuai rencana' : 'Pelaksanaan mencapai ±60% dari rencana',
      status: r.status,
      obstacles: r.status === 'Terlambat' ? 'Pengadaan material mengalami keterlambatan dari penyedia' : '-',
      effectiveness: r.status === 'Selesai' ? 'Efektif' : 'Kurang Efektif',
      attachmentIds: i < 4 ? [`att-${i + 1}`] : [],
      by: r.pic,
    }))
}

export function buildAttachments(rtps: Rtp[], risks: Risk[]): Attachment[] {
  const names = ['BA_Pemeliharaan_Jaringan.pdf', 'Foto_Perbaikan_Pipa.jpg', 'Laporan_Stock_Opname.xlsx', 'Notulen_FGD_Risiko.docx']
  return rtps.slice(0, 4).map((r, i) => {
    const risk = risks.find((x) => x.id === r.riskId)!
    const name = names[i]
    const ext = name.split('.').pop()!
    return {
      id: `att-${i + 1}`,
      name,
      mime: ext === 'pdf' ? 'application/pdf' : ext === 'jpg' ? 'image/jpeg' : ext === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      size: 180_000 + i * 95_000,
      description: 'Bukti pelaksanaan kegiatan pengendalian',
      uploadedAt: `2026-03-0${i + 2}T10:1${i}:00`,
      uploadedBy: r.pic,
      riskId: r.riskId,
      rtpId: r.id,
      orgId: risk.orgId,
    }
  })
}

const REPORT_STATUS_SEED: Record<string, ReportStatus> = {
  'bag-distribusi': 'Draft',
  'bag-keu': 'Diajukan',
  'bag-produksi': 'Dalam Pemeriksaan',
  'bag-hublang': 'Perlu Revisi',
  'bag-umum': 'Disetujui',
  'bag-sekper': 'Dikunci',
  'bag-perencana': 'Diajukan Ulang',
  'cab-srt': 'Dikunci',
  'cab-kbt': 'Disetujui',
  'bag-spi': 'Draft',
  'bag-litbang': 'Draft',
}

export const CHECKLIST_ITEMS = [
  'Konteks manajemen risiko lengkap',
  'Pernyataan risiko terstruktur (peristiwa, penyebab, dampak)',
  'Penilaian inheren & residual menggunakan matriks resmi',
  'Evaluasi dan keputusan perlakuan terisi',
  'RTP tersedia untuk risiko yang memerlukan perlakuan',
  'Risiko fraud memiliki mitigasi',
  'Bukti pendukung monitoring dilampirkan',
]

export function buildReports(): UnitReport[] {
  const list: UnitReport[] = []
  REPORTING_UNITS.forEach((orgId) => {
    const status = REPORT_STATUS_SEED[orgId]
    const reviewed = !['Draft', 'Diajukan'].includes(status)
    list.push({
      id: `rep-${orgId}-2026`,
      orgId,
      year: 2026,
      status,
      submittedAt: status === 'Draft' ? undefined : '2026-03-0' + ((orgId.length % 8) + 1) + 'T09:30:00',
      checklist: Object.fromEntries(CHECKLIST_ITEMS.map((c, i) => [c, reviewed && (status !== 'Perlu Revisi' || i < 4)])),
      reviewerNotes: reviewed ? 'Telah diperiksa oleh Bagian Litbang.' : '',
      revisionComments: status === 'Perlu Revisi' ? 'Lengkapi bukti pendukung monitoring dan perbaiki rumusan penyebab risiko R-HBL-2026-002.' : '',
      history:
        status === 'Draft'
          ? []
          : [
              { id: `h-${orgId}-1`, ts: '2026-03-02T09:30:00', by: 'Pemilik Risiko', action: 'Diajukan', note: 'Pengajuan laporan periode 2026' },
              ...(reviewed ? [{ id: `h-${orgId}-2`, ts: '2026-03-05T13:10:00', by: 'I Gede Putu Arsana', action: status, note: status === 'Perlu Revisi' ? 'Perlu kelengkapan bukti' : 'Pemeriksaan laporan' }] : []),
            ],
    })
    list.push({
      id: `rep-${orgId}-2025`,
      orgId,
      year: 2025,
      status: 'Dikonsolidasikan',
      submittedAt: '2025-03-20T09:00:00',
      checklist: Object.fromEntries(CHECKLIST_ITEMS.map((c) => [c, true])),
      reviewerNotes: 'Laporan final 2025',
      revisionComments: '',
      history: [{ id: `h-${orgId}-25`, ts: '2025-04-02T10:00:00', by: 'I Gede Putu Arsana', action: 'Dikonsolidasikan', note: 'Batch KONS-2025-001' }],
    })
  })
  return list
}

export const CONSOLIDATIONS: ConsolidationBatch[] = [
  { id: 'KONS-2025-001', year: 2025, orgIds: REPORTING_UNITS, riskCount: 3, generatedAt: '2025-04-02T10:00:00', by: 'I Gede Putu Arsana', flagged: false },
]

export const AUDIT_LOGS: AuditLog[] = [
  { id: 'log-1', ts: '2026-03-12T07:45:00', userName: 'Ni Made Sri Wahyuni', role: 'user', action: 'Login', record: '-', prev: '-', next: '-', reason: '' },
  { id: 'log-2', ts: '2026-03-11T15:02:00', userName: 'Ni Made Sri Wahyuni', role: 'user', action: 'Perubahan Skor Risiko', record: 'R-DST-2026-001 (Residual)', prev: 'K4 x D4 = 19 (Tinggi)', next: 'K3 x D4 = 17 (Tinggi)', reason: 'Hasil FGD residual' },
  { id: 'log-3', ts: '2026-03-10T10:20:00', userName: 'I Gede Putu Arsana', role: 'superadmin', action: 'Permintaan Revisi', record: 'Laporan Bagian Hubungan Langganan 2026', prev: 'Dalam Pemeriksaan', next: 'Perlu Revisi', reason: 'Bukti pendukung belum lengkap' },
  { id: 'log-4', ts: '2026-03-09T09:00:00', userName: 'I Gede Putu Arsana', role: 'superadmin', action: 'Kunci Laporan', record: 'Laporan Bagian Sekretariat Perusahaan 2026', prev: 'Disetujui', next: 'Dikunci', reason: '' },
  { id: 'log-5', ts: '2026-03-05T11:40:00', userName: 'Ni Luh Putu Ayu Lestari', role: 'superadmin', action: 'Perubahan Master Data', record: 'Kriteria Dampak – Risiko Operasional', prev: 'v0.9', next: 'v1.0', reason: 'Penyesuaian pedoman' },
  { id: 'log-6', ts: '2026-01-05T08:00:00', userName: 'I Gede Putu Arsana', role: 'superadmin', action: 'Buat Data', record: 'Periode Manajemen Risiko 2026', prev: '-', next: 'Aktif', reason: '' },
  { id: 'log-7', ts: '2025-04-02T10:00:00', userName: 'I Gede Putu Arsana', role: 'superadmin', action: 'Konsolidasi', record: 'KONS-2025-001', prev: '-', next: '11 unit', reason: '' },
]

export const NOTIFICATIONS: AppNotification[] = [
  { id: 'n-1', ts: '2026-03-10T10:20:00', title: 'Revisi diminta', body: 'Laporan unit Anda memerlukan revisi.', href: '/unit/laporan', read: false, audience: { role: 'user', orgId: 'bag-hublang' } },
  { id: 'n-2', ts: '2026-03-08T08:00:00', title: 'Tenggat pengajuan mendekat', body: 'Batas pengajuan laporan periode 2026: 31 Maret 2026.', href: '/unit/laporan', read: false, audience: { role: 'user' } },
  { id: 'n-3', ts: '2026-03-07T09:00:00', title: 'RTP terlambat', body: 'Terdapat rencana perlakuan yang melewati target waktu.', href: '/unit/monitoring', read: false, audience: { role: 'user', orgId: 'bag-distribusi' } },
  { id: 'n-4', ts: '2026-03-09T14:00:00', title: 'Laporan diajukan', body: 'Bagian Keuangan mengajukan laporan periode 2026.', href: '/admin/pemeriksaan', read: false, audience: { role: 'superadmin' } },
  { id: 'n-5', ts: '2026-03-06T09:30:00', title: 'Laporan diajukan ulang', body: 'Bagian Perencana Teknik mengajukan ulang laporan.', href: '/admin/pemeriksaan', read: true, audience: { role: 'superadmin' } },
  { id: 'n-6', ts: '2026-01-05T08:00:00', title: 'Periode baru dibuka', body: 'Periode Manajemen Risiko 2026 telah dibuka.', href: '/unit/dashboard', read: true, audience: { role: 'user' } },
]

export const MASTER_VERSIONS: MasterVersion[] = [
  { id: 'mv-1', key: 'matrix', name: 'Matriks Risiko 5×5', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: 'Sesuai Pedoman Manajemen Risiko', editor: 'I Gede Putu Arsana' },
  { id: 'mv-2', key: 'classification', name: 'Klasifikasi Tingkat Risiko', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: 'Rentang 1–4, 5–11, 12–15, 16–19, 20–25', editor: 'I Gede Putu Arsana' },
  { id: 'mv-3', key: 'likelihood', name: 'Kriteria Kemungkinan', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: 'Frekuensi & persentase', editor: 'I Gede Putu Arsana' },
  { id: 'mv-4', key: 'impact', name: 'Kriteria Dampak per Kategori', version: 'v1.0', effectiveDate: '2026-03-05', status: 'Berlaku', description: 'Penyesuaian kriteria Risiko Operasional', editor: 'Ni Luh Putu Ayu Lestari' },
  { id: 'mv-5', key: 'impact', name: 'Kriteria Dampak per Kategori', version: 'v0.9', effectiveDate: '2024-01-01', status: 'Tidak Berlaku', description: 'Versi awal', editor: 'I Gede Putu Arsana' },
  { id: 'mv-6', key: 'categories', name: 'Kategori Risiko (13)', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: '13 kategori resmi', editor: 'I Gede Putu Arsana' },
  { id: 'mv-7', key: 'appetite', name: 'Selera & Toleransi Risiko', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: 'Toleransi menunggu keputusan organisasi', editor: 'I Gede Putu Arsana' },
  { id: 'mv-8', key: 'treatment', name: 'Strategi Perlakuan Risiko', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: '5 opsi perlakuan', editor: 'I Gede Putu Arsana' },
  { id: 'mv-9', key: 'assessment', name: 'Konfigurasi Penilaian (FGD)', version: 'v1.0', effectiveDate: '2024-01-01', status: 'Berlaku', description: '6 responden, agregasi modus', editor: 'I Gede Putu Arsana' },
]

export const CONTEXTS: RiskContext[] = [
  {
    orgId: 'bag-distribusi',
    year: 2026,
    owner: 'Ni Made Sri Wahyuni',
    ownerPosition: 'Kepala Bagian Distribusi',
    coordinator: 'Gede Ariawan (Kepala Seksi Pemeliharaan Jaringan)',
    scope: 'Seluruh proses distribusi air bersih dari reservoir hingga sambungan pelanggan',
    strategicObjective: 'Meningkatkan kontinuitas dan kualitas layanan air minum',
    program: 'Program peremajaan pipa dan penurunan NRW',
    businessProcess: 'Distribusi air bersih; Pemeliharaan jaringan; Pengendalian kehilangan air',
    kpi: 'Kontinuitas 24 jam ≥ 90%; NRW < 25%',
    internalFactors: 'Usia pipa > 25 tahun di beberapa zona; keterbatasan teknisi',
    externalFactors: 'Pembangunan jalan oleh pihak ketiga; musim kemarau',
    stakeholders: 'Pelanggan, Pemerintah Kabupaten, kontraktor',
    regulations: 'PP No. 122 Tahun 2015 tentang SPAM; Permendagri No. 37 Tahun 2018',
    policies: 'Pedoman Manajemen Risiko Perumda',
    sopRefs: 'SOP-DST-01 Perbaikan Kebocoran; SOP-DST-04 Pengaliran',
    status: 'draft',
    updatedAt: '2026-02-10T10:00:00',
  },
]
