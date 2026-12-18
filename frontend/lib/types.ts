export type Role = 'user' | 'superadmin'

export type OrgType = 'perusahaan' | 'bidang' | 'cabang' | 'bagian' | 'seksi'

export interface Organization {
  id: string
  code: string
  name: string
  type: OrgType
  parentId: string | null
  active: boolean
  isReportingUnit?: boolean
}

export interface AppUser {
  id: string
  nip: string
  phone: string
  name: string
  email: string
  role: Role
  orgId: string
  position: string
  active: boolean
  lastLogin?: string
}

export type PeriodType = 'tahunan' | 'triwulan'
/** `dibuka`: triwulan yang sudah lewat dibuka kembali oleh Super Admin agar catatannya dapat diubah. */
export type PeriodStatus = 'draft' | 'aktif' | 'ditutup' | 'dibuka'

export interface Period {
  id: string
  name: string
  year: number
  type: PeriodType
  label: string
  openDate: string
  closeDate: string
  deadline: string
  status: PeriodStatus
  admin: string
}

/** `disetujui`: triwulan terbuka bagi divisi pengaju sampai Super Admin menutupnya (`selesai`). */
export type UnlockStatus = 'menunggu' | 'disetujui' | 'ditolak' | 'selesai'

/** Pengajuan divisi untuk membuka kunci satu triwulan. */
export interface UnlockRequest {
  id: string
  orgId: string
  year: number
  triwulan: Triwulan
  reason: string
  status: UnlockStatus
  requestedBy: string
  requestedAt: string
  decidedBy: string
  decidedAt: string
  decisionNote: string
  closedAt: string
}

export type RiskLevel = 'Sangat Tinggi' | 'Tinggi' | 'Sedang' | 'Rendah' | 'Sangat Rendah'

export type RiskCategory =
  | 'Risiko Strategis'
  | 'Risiko Kebijakan'
  | 'Risiko Kepatuhan'
  | 'Risiko Legal/Hukum'
  | 'Risiko Fraud/Korupsi'
  | 'Risiko Reputasi'
  | 'Risiko Operasional'
  | 'Risiko Keuangan'
  | 'Risiko SDM'
  | 'Risiko Keselamatan Kerja (K3)'
  | 'Risiko Aset'
  | 'Risiko Kinerja'
  | 'Risiko HSSE'

export type AssessmentStage = 'inheren' | 'residual' | 'perlakuan'

export interface FgdRespondent {
  name: string
  likelihood: number
  impact: number
}

export interface FgdSession {
  date: string
  respondents: FgdRespondent[]
  notes: string
  tieResolution?: string
}

export interface Assessment {
  stage: AssessmentStage
  likelihood: number
  impact: number
  score: number
  level: RiskLevel
  date: string
  method: 'langsung' | 'fgd'
  policyVersion: string
  fgd?: FgdSession
}

export type ControlTarget = 'Kemungkinan' | 'Dampak'
export type ControlEffectiveness = 'Efektif' | 'Kurang Efektif'

export interface ExistingControl {
  id: string
  type: 'SOP' | 'Pengawasan Internal' | 'Reviu Berkala' | 'Kontrol Regulasi' | 'Monitoring Operasional' | 'Preventif' | 'Korektif'
  target?: ControlTarget
  description: string
  effectiveness: ControlEffectiveness
}

export type EscalationDecision =
  | 'Dikelola Pemilik Risiko'
  | 'Eskalasi ke Manajemen Atas'
  | 'Keputusan Tingkat Direksi'
  | 'Keputusan Dewan Pengawas / Tata Kelola Lain'

export interface Evaluation {
  appetite: string
  tolerance: string
  priority: number
  decision: 'Diterima (Dipantau)' | 'Perlu Perlakuan'
  escalation: EscalationDecision
  reason: string
  responsible: string
  notes: string
  date: string
}

export interface RcaRecord {
  whys: string[]
  rootCause: string
  fishbone: Record<string, string[]>
  status: 'draft' | 'direviu' | 'final'
  updatedAt: string
}

export interface Risk {
  id: string
  number: string
  orgId: string
  year: number
  objective: string
  businessProcess: string
  category: RiskCategory
  event: string
  cause: string
  causeType: 'UC' | 'C'
  impactDesc: string
  stakeholders: string
  fraudIndicator: boolean
  fraudScenario?: string
  owner: string
  status: 'draft' | 'aktif' | 'arsip'
  controls: ExistingControl[]
  inherent: Assessment | null
  residual: Assessment | null
  treated: Assessment | null
  evaluation: Evaluation | null
  rca: RcaRecord | null
  /** `triwulan` berisi jumlah kejadian Triwulan I–IV secara berurutan. */
  occurrence: { triwulan: number[] }
  createdAt: string
  updatedAt: string
}

export type TreatmentStrategy =
  | 'Mengurangi Kemungkinan'
  | 'Mengurangi Dampak'
  | 'Mengalihkan / Berbagi Risiko'
  | 'Menghindari Risiko'
  | 'Menerima Risiko'

export type RtpStatus = 'Belum Dimulai' | 'Berjalan' | 'Selesai' | 'Terlambat' | 'Dibatalkan'

export interface Rtp {
  id: string
  riskId: string
  strategy: TreatmentStrategy
  description: string
  outputIndicator: string
  target: string
  pic: string
  startDate: string
  endDate: string
  budget: string
  expectedLevel: RiskLevel
  approvalRef: string
  status: RtpStatus
}

export interface Attachment {
  id: string
  name: string
  mime: string
  size: number
  description: string
  uploadedAt: string
  uploadedBy: string
  riskId: string
  rtpId: string
  orgId: string
  url?: string
}

export interface MonitoringEntry {
  id: string
  rtpId: string
  reportDate: string
  actualDate: string
  actualResult: string
  status: RtpStatus
  obstacles: string
  effectiveness: ControlEffectiveness
  attachmentIds: string[]
  by: string
}

export type ReportStatus =
  | 'Draft'
  | 'Diajukan'
  | 'Dalam Pemeriksaan'
  | 'Perlu Revisi'
  | 'Diajukan Ulang'
  | 'Disetujui'
  | 'Dikunci'
  | 'Dikonsolidasikan'

export interface ReviewEvent {
  id: string
  ts: string
  by: string
  action: string
  note: string
}

export interface UnitReport {
  id: string
  orgId: string
  year: number
  status: ReportStatus
  submittedAt?: string
  checklist: Record<string, boolean>
  reviewerNotes: string
  revisionComments: string
  history: ReviewEvent[]
  changedAfterReopen?: boolean
}

export interface ConsolidationDoc {
  /** "1.2" = kegiatan nomor 1 pada tabel, dokumentasi ke-2. */
  number: string
  caption: string
  attachmentId: string
  name: string
}

export interface ConsolidationGroup {
  orgId: string
  orgName: string
  rows: {
    no: number
    riskId: string
    event: string
    owner: string
    rtp: Pick<Rtp, 'id' | 'description' | 'pic' | 'outputIndicator' | 'target' | 'startDate' | 'endDate'> | null
    realization: { id: string; reportDate: string; actualDate: string; obstacles: string } | null
  }[]
  docs: ConsolidationDoc[]
}

/** Isi dokumen konsolidasi yang diseleksi di server; dipakai pratinjau, Word, dan cetak. */
export interface ConsolidationDocument {
  batchId: string
  /** false: batch lama tanpa arsip, isinya disusun ulang dari data terkini. */
  archived: boolean
  year: number
  triwulan: Triwulan | null
  periodStart: string
  periodEnd: string
  unitTitle: string
  groups: ConsolidationGroup[]
  review: { orgName: string; riskNumber: string; type: string; name: string; reason: string }[]
}

export interface ConsolidationBatch {
  id: string
  year: number
  /** null: batch lama yang triwulannya tidak pernah disimpan. */
  triwulan: Triwulan | null
  archived: boolean
  orgIds: string[]
  riskCount: number
  generatedAt: string
  by: string
  flagged: boolean
  flagReason?: string
}

export interface AuditLog {
  id: string
  ts: string
  userName: string
  role: Role
  action: string
  record: string
  prev: string
  next: string
  reason: string
}

export interface AppNotification {
  id: string
  ts: string
  title: string
  body: string
  href: string
  read: boolean
  audience: { role: Role; orgId?: string }
}

export interface ContextUnitItem {
  id: string
  name: string
  unit: string
}

export interface ContextStakeholderItem {
  id: string
  name: string
  category: string
}

export interface RiskContext {
  orgId: string
  year: number
  owner: string
  ownerPosition: string
  coordinator: string
  coordinatorPosition?: string
  scope: string
  strategicObjective: string
  program: string
  businessProcess: string
  kpi: string
  internalFactors: string
  externalFactors: string
  stakeholders: string
  regulations: string
  policies: string
  sopRefs: string
  riskAppetite?: string
  strategicItems?: ContextUnitItem[]
  businessProcessItems?: ContextUnitItem[]
  stakeholderItems?: ContextStakeholderItem[]
  status: 'draft' | 'diajukan'
  updatedAt: string
}

export interface MasterVersion {
  id: string
  key: string
  name: string
  version: string
  effectiveDate: string
  status: 'Berlaku' | 'Draft' | 'Tidak Berlaku'
  description: string
  editor: string
}

/** Kriteria yang sudah diubah atau dikonfirmasi admin; bagian yang kosong memakai bawaan sistem. */
export interface MasterCriteria {
  likelihood?: { freq: string; pct: string }[]
  impact?: Partial<Record<RiskCategory, string[]>>
}

export type Triwulan = 'I' | 'II' | 'III' | 'IV'

export interface RiskIncident {
  id: string
  riskId: string
  orgId: string
  year: number
  triwulan: Triwulan
  incidentName: string
  isNihil: boolean
  incidentDate: string
  location: string
  probabilityScore: number
  probabilityNote?: string
  impactScore: number
  trigger: string
  by: string
}

export interface SystemSettings {
  fgdRespondents: number
  treatedAssessmentEnabled: boolean
  autosaveDraft: boolean
  maxUploadMb: number
}
