import type {
  AppNotification,
  AppUser,
  Assessment,
  AssessmentStage,
  Attachment,
  AuditLog,
  ConsolidationBatch,
  ConsolidationDocument,
  Evaluation,
  ExistingControl,
  MasterCriteria,
  MasterVersion,
  MonitoringEntry,
  Organization,
  Period,
  RcaRecord,
  Risk,
  RiskCategory,
  RiskContext,
  RiskIncident,
  Rtp,
  SystemSettings,
  Triwulan,
  UnitReport,
  UnlockRequest,
} from '@/lib/types'

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000/api').replace(/\/+$/, '')

const TOKEN_KEY = 'simari-token'

export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.sessionStorage.getItem(TOKEN_KEY)
}

export function setAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return
  if (token) window.sessionStorage.setItem(TOKEN_KEY, token)
  else window.sessionStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

/** Jumlah penyimpanan ke server; dipakai agar penyegaran otomatis tidak menimpa data yang baru disimpan. */
export const writes = { started: 0, pending: 0 }

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!init.method || init.method.toUpperCase() === 'GET') return sendRequest<T>(path, init)
  writes.started++
  writes.pending++
  try {
    return await sendRequest<T>(path, init)
  } finally {
    writes.pending--
  }
}

async function sendRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAuthToken()
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  const text = await res.text()
  let payload: Record<string, unknown> = {}
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = { message: text }
    }
  }

  if (!res.ok) {
    const msg =
      (typeof payload.message === 'string' && payload.message) ||
      (payload.errors ? Object.values(payload.errors as Record<string, string[]>).flat()[0] : '') ||
      `Permintaan gagal (${res.status})`
    throw new ApiError(msg, res.status)
  }

  return payload as T
}

/** Berkas privat; dikirim server hanya bila sesinya aktif dan berwenang. */
export async function apiBlob(path: string): Promise<Blob> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${getAuthToken() ?? ''}` },
  })
  if (!res.ok) throw new ApiError(`Berkas tidak dapat dibuka (${res.status})`, res.status)
  return res.blob()
}

export interface BootstrapPayload {
  user: AppUser
  orgs: Organization[]
  users: AppUser[]
  periods: Period[]
  unlockRequests: UnlockRequest[]
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  incidents: RiskIncident[]
  attachments: Attachment[]
  reports: UnitReport[]
  consolidations: ConsolidationBatch[]
  notifications: AppNotification[]
  contexts: RiskContext[]
  masterVersions: MasterVersion[]
  masterCriteria: MasterCriteria
  settings: SystemSettings
}

export const simariApi = {
  login: (body: { email: string; password: string }) =>
    apiFetch<{ token: string; user: AppUser }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }),
  logout: () => apiFetch<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  updateProfile: (body: { name: string; position: string; nip: string; phone: string }) =>
    apiFetch<{ user: AppUser }>('/auth/profile', { method: 'PUT', body: JSON.stringify(body) }),
  changePassword: (body: { currentPassword: string; newPassword: string; newPassword_confirmation: string }) =>
    apiFetch<{ ok: boolean; message: string }>('/auth/password', { method: 'PUT', body: JSON.stringify(body) }),
  bootstrap: () => apiFetch<BootstrapPayload>('/bootstrap'),

  createRisk: (risk: Partial<Risk>) =>
    apiFetch<{ risk: Risk }>('/risks', { method: 'POST', body: JSON.stringify(risk) }),
  updateRisk: (id: string, risk: Partial<Risk>) =>
    apiFetch<{ risk: Risk }>(`/risks/${id}`, { method: 'PUT', body: JSON.stringify(risk) }),
  archiveRisk: (id: string) =>
    apiFetch<{ risk: Risk }>(`/risks/${id}/archive`, { method: 'POST' }),
  deleteRisk: (id: string) =>
    apiFetch<{ ok: boolean }>(`/risks/${id}`, { method: 'DELETE' }),
  duplicateRisk: (id: string) =>
    apiFetch<{ risk: Risk }>(`/risks/${id}/duplicate`, { method: 'POST' }),

  saveAssessment: (riskId: string, stage: AssessmentStage, assessment: Assessment) =>
    apiFetch<{ risk: Risk }>(`/risks/${riskId}/assessment`, {
      method: 'PUT',
      body: JSON.stringify({
        stage,
        likelihood: assessment.likelihood,
        impact: assessment.impact,
        date: assessment.date,
        method: assessment.method,
        fgd: assessment.fgd,
      }),
    }),
  saveControls: (riskId: string, controls: ExistingControl[]) =>
    apiFetch<{ risk: Risk }>(`/risks/${riskId}/controls`, { method: 'PUT', body: JSON.stringify({ controls }) }),
  saveEvaluation: (riskId: string, evaluation: Evaluation) =>
    apiFetch<{ risk: Risk }>(`/risks/${riskId}/evaluation`, { method: 'PUT', body: JSON.stringify(evaluation) }),
  saveRca: (riskId: string, rca: RcaRecord) =>
    apiFetch<{ risk: Risk }>(`/risks/${riskId}/rca`, { method: 'PUT', body: JSON.stringify(rca) }),

  saveRtp: (rtp: Rtp, isEdit: boolean) =>
    apiFetch<{ ok: boolean; rtp?: Rtp; message?: string }>(isEdit ? `/rtps/${rtp.id}` : '/rtps', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(rtp),
    }),
  deleteRtp: (id: string) =>
    apiFetch<{ ok: boolean; message?: string }>(`/rtps/${id}`, { method: 'DELETE' }),

  addMonitoring: (entry: MonitoringEntry) =>
    apiFetch<{ entry: MonitoringEntry; rtp: Rtp }>('/monitoring', { method: 'POST', body: JSON.stringify(entry) }),
  updateMonitoring: (entry: MonitoringEntry) =>
    apiFetch<{ entry: MonitoringEntry; rtp: Rtp }>(`/monitoring/${entry.id}`, { method: 'PUT', body: JSON.stringify(entry) }),
  deleteMonitoring: (id: string) => apiFetch<{ ok: boolean; rtp: Rtp }>(`/monitoring/${id}`, { method: 'DELETE' }),

  saveIncident: (incident: Partial<RiskIncident> & { riskId: string }, isEdit: boolean) =>
    apiFetch<{ incident: RiskIncident; risk: Risk; removedIds: string[] }>(isEdit && incident.id ? `/incidents/${incident.id}` : '/incidents', {
      method: isEdit && incident.id ? 'PUT' : 'POST',
      body: JSON.stringify(incident),
    }),
  markNihil: (year: number, triwulan: Triwulan) =>
    apiFetch<{ incidents: RiskIncident[] }>('/incidents/nihil', { method: 'POST', body: JSON.stringify({ year, triwulan }) }),
  deleteIncident: (id: string) =>
    apiFetch<{ ok: boolean; risk: Risk }>(`/incidents/${id}`, { method: 'DELETE' }),

  uploadAttachment: (file: File, riskId: string, rtpId: string, description: string) => {
    const form = new FormData()
    form.append('file', file)
    form.append('riskId', riskId)
    if (rtpId) form.append('rtpId', rtpId)
    if (description) form.append('description', description)
    return apiFetch<{ attachment: Attachment }>('/attachments', { method: 'POST', body: form })
  },
  deleteAttachment: (id: string) =>
    apiFetch<{ ok: boolean }>(`/attachments/${id}`, { method: 'DELETE' }),

  saveContext: (ctx: RiskContext) =>
    apiFetch<{ context: RiskContext }>('/contexts', { method: 'PUT', body: JSON.stringify(ctx) }),

  submitReport: (orgId: string, year: number) =>
    apiFetch<{ ok: boolean; report?: UnitReport; message?: string }>('/reports/submit', {
      method: 'POST',
      body: JSON.stringify({ orgId, year }),
    }),
  reviewReport: (reportId: string, action: string, note: string) =>
    apiFetch<{ report: UnitReport }>(`/reports/${reportId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, note }),
    }),
  updateReport: (reportId: string, patch: Partial<UnitReport>) =>
    apiFetch<{ report: UnitReport }>(`/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteReport: (reportId: string) =>
    apiFetch<{ ok: boolean }>(`/reports/${reportId}`, { method: 'DELETE' }),

  createConsolidation: (year: number, triwulan: Triwulan, orgIds: string[], unitTitle: string) =>
    apiFetch<{ batch: ConsolidationBatch; reports: UnitReport[] }>('/consolidations', {
      method: 'POST',
      body: JSON.stringify({ year, triwulan, orgIds, unitTitle }),
    }),
  consolidationDocument: (id: string) => apiFetch<{ document: ConsolidationDocument }>(`/consolidations/${id}/document`),
  deleteConsolidation: (id: string) =>
    apiFetch<{ ok: boolean; reports: UnitReport[] }>(`/consolidations/${id}`, {
      method: 'DELETE',
    }),

  saveOrg: (org: Organization, isEdit: boolean) =>
    apiFetch<{ organization: Organization }>(isEdit ? `/organizations/${org.id}` : '/organizations', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(org),
    }),
  deleteOrg: (id: string) =>
    apiFetch<{ ok: boolean }>(`/organizations/${id}`, { method: 'DELETE' }),
  saveUser: (user: AppUser & { password?: string }, isEdit: boolean) =>
    apiFetch<{ user: AppUser }>(isEdit ? `/users/${user.id}` : '/users', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(user),
    }),
  deleteUser: (id: string) =>
    apiFetch<{ ok: boolean }>(`/users/${id}`, { method: 'DELETE' }),
  savePeriod: (period: Period, isEdit: boolean) =>
    apiFetch<{ period: Period }>(isEdit ? `/periods/${period.id}` : '/periods', {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(period),
    }),
  setYearPeriod: (year: number, action: 'buka' | 'tutup', deadline?: string) =>
    apiFetch<{ periods: Period[] }>(`/periods/year/${year}`, { method: 'POST', body: JSON.stringify({ action, deadline }) }),
  requestUnlock: (year: number, triwulan: Triwulan, reason: string) =>
    apiFetch<{ request: UnlockRequest }>('/unlock-requests', { method: 'POST', body: JSON.stringify({ year, triwulan, reason }) }),
  decideUnlock: (id: string, action: 'setujui' | 'tolak' | 'tutup', note: string) =>
    apiFetch<{ request: UnlockRequest }>(`/unlock-requests/${id}/decision`, { method: 'POST', body: JSON.stringify({ action, note }) }),
  saveLikelihoodCriteria: (levels: { freq: string; pct: string }[], reason: string) =>
    apiFetch<{ masterCriteria: MasterCriteria; masterVersions: MasterVersion[] }>('/master-criteria/likelihood', {
      method: 'PUT',
      body: JSON.stringify({ levels, reason }),
    }),
  saveImpactCriteria: (category: RiskCategory, levels: string[], reason: string) =>
    apiFetch<{ masterCriteria: MasterCriteria; masterVersions: MasterVersion[] }>('/master-criteria/impact', {
      method: 'PUT',
      body: JSON.stringify({ category, levels, reason }),
    }),
  updateSettings: (patch: Partial<SystemSettings>) =>
    apiFetch<{ settings: SystemSettings }>('/settings', { method: 'PUT', body: JSON.stringify(patch) }),

  markNotification: (id: string) =>
    apiFetch<{ notification: AppNotification }>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllNotifications: () =>
    apiFetch<{ ok: boolean }>('/notifications/read-all', { method: 'POST' }),
  auditLogs: (params = '') => apiFetch<{ data: AuditLog[] }>(`/audit-logs${params}`),
  logExport: (record: string) =>
    apiFetch<{ auditLog: AuditLog }>('/audit-logs/export', { method: 'POST', body: JSON.stringify({ record }) }),
  resetAuditLogs: () =>
    apiFetch<{ ok: boolean }>('/audit-logs', { method: 'DELETE' }),
}
