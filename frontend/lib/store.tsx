'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { ApiError, getAuthToken, setAuthToken, simariApi, writes } from '@/lib/api'
import { currentYear } from './format'
import { latestActiveYear, withRecordedOccurrences, yearStatus } from './recap'
import type {
  AppNotification,
  AppUser,
  Assessment,
  AssessmentStage,
  Attachment,
  ConsolidationBatch,
  Evaluation,
  ExistingControl,
  MasterCriteria,
  MasterVersion,
  MonitoringEntry,
  Organization,
  Period,
  RcaRecord,
  ReportStatus,
  Risk,
  RiskContext,
  RiskIncident,
  Rtp,
  SystemSettings,
  UnitReport,
  UnlockRequest,
  Triwulan,
  RiskCategory,
} from './types'

interface DataState {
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

const emptyData: DataState = {
  orgs: [],
  users: [],
  periods: [],
  unlockRequests: [],
  risks: [],
  rtps: [],
  monitoring: [],
  incidents: [],
  attachments: [],
  reports: [],
  consolidations: [],
  notifications: [],
  contexts: [],
  masterVersions: [],
  masterCriteria: {},
  settings: {
    fgdRespondents: 6,
    treatedAssessmentEnabled: false,
    autosaveDraft: true,
    maxUploadMb: 10,
  },
}

let seq = 1000
export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`

export type UnlockAction = 'setujui' | 'tolak' | 'tutup'

export type ReviewAction = 'mulai' | 'setujui' | 'revisi' | 'kunci' | 'buka'

interface StoreValue extends DataState {
  ready: boolean
  user: AppUser | null
  year: number
  setYear: (y: number) => void
  /** Menandai notifikasi terbaca, memilih tahun periodenya, dan mengembalikan alamat halaman tujuannya. */
  openNotification: (n: AppNotification) => string
  login: (email: string, password: string) => Promise<{ ok: boolean; user?: AppUser; message?: string }>
  logout: () => Promise<void>
  updateProfile: (patch: { name: string; position: string; nip: string; phone: string }) => Promise<AppUser>
  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) => Promise<{ ok: boolean; message: string }>
  refresh: () => Promise<void>
  scopeOrgIds: string[]
  isLocked: (orgId: string, year: number) => boolean
  isMonitoringLocked: (orgId: string, year: number) => boolean
  reportFor: (orgId: string, year: number) => UnitReport | undefined
  saveRisk: (risk: Risk, isEdit?: boolean) => Promise<Risk>
  archiveRisk: (id: string) => Promise<void>
  deleteRisk: (id: string) => Promise<void>
  duplicateRisk: (id: string) => Promise<Risk | null>
  saveAssessment: (riskId: string, stage: AssessmentStage, a: Assessment) => Promise<Risk>
  saveControls: (riskId: string, controls: ExistingControl[]) => Promise<Risk>
  saveEvaluation: (riskId: string, e: Evaluation) => Promise<Risk>
  saveRca: (riskId: string, r: RcaRecord) => Promise<Risk>
  saveRtp: (rtp: Rtp) => Promise<{ ok: boolean; message?: string }>
  deleteRtp: (id: string) => Promise<{ ok: boolean; message?: string }>
  addMonitoring: (entry: MonitoringEntry) => Promise<void>
  updateMonitoring: (entry: MonitoringEntry) => Promise<void>
  deleteMonitoring: (id: string) => Promise<void>
  /** Menandai NIHIL semua risiko divisi yang belum punya catatan; mengembalikan jumlahnya. */
  markNihil: (year: number, triwulan: Triwulan) => Promise<number>
  saveIncident: (incident: Partial<RiskIncident> & { riskId: string }, isEdit?: boolean) => Promise<RiskIncident>
  deleteIncident: (id: string) => Promise<void>
  uploadAttachment: (file: File, riskId: string, rtpId: string, description: string) => Promise<Attachment>
  deleteAttachment: (id: string) => Promise<void>
  saveContext: (ctx: RiskContext) => Promise<void>
  submitReport: (orgId: string, year: number) => Promise<{ ok: boolean; message?: string }>
  reviewReport: (reportId: string, action: ReviewAction, note: string) => Promise<void>
  updateReportReview: (reportId: string, patch: Partial<UnitReport>) => Promise<void>
  deleteReport: (reportId: string) => Promise<void>
  createConsolidation: (year: number, triwulan: Triwulan, orgIds: string[], unitTitle: string) => Promise<ConsolidationBatch>
  deleteConsolidation: (id: string) => Promise<void>
  saveOrg: (o: Organization) => Promise<void>
  deleteOrg: (id: string) => Promise<void>
  saveUser: (u: AppUser & { password?: string }) => Promise<void>
  deleteUser: (id: string) => Promise<void>
  savePeriod: (p: Period) => Promise<void>
  /** Membuka atau menutup satu tahun penuh untuk semua divisi. */
  setYearPeriod: (year: number, action: 'buka' | 'tutup', deadline?: string) => Promise<void>
  /** Divisi mengajukan buka kunci triwulan; Super Admin memutuskannya lewat `decideUnlock`. */
  requestUnlock: (year: number, triwulan: Triwulan, reason: string) => Promise<void>
  decideUnlock: (id: string, action: UnlockAction, note: string) => Promise<void>
  saveLikelihoodCriteria: (levels: { freq: string; pct: string }[], reason: string) => Promise<void>
  saveImpactCriteria: (category: RiskCategory, levels: string[], reason: string) => Promise<void>
  updateSettings: (s: Partial<SystemSettings>) => Promise<void>
  markAllNotifications: () => Promise<void>
  logExport: (record: string) => Promise<void>
  myNotifications: AppNotification[]
}

const StoreContext = createContext<StoreValue | null>(null)

export function descendantIds(orgs: Organization[], rootId: string): string[] {
  const out = [rootId]
  const walk = (id: string) => {
    orgs.filter((o) => o.parentId === id).forEach((c) => {
      out.push(c.id)
      walk(c.id)
    })
  }
  walk(rootId)
  return out
}

const LOCKED_FOR_USER: ReportStatus[] = ['Diajukan', 'Dalam Pemeriksaan', 'Diajukan Ulang', 'Disetujui', 'Dikunci', 'Dikonsolidasikan']
// Monitoring & Keterjadian Risiko tetap terbuka setelah laporan disetujui, sampai periode ditutup.
const LOCKED_FOR_MONITORING: ReportStatus[] = ['Diajukan', 'Dalam Pemeriksaan', 'Diajukan Ulang', 'Dikunci']

const REFRESH_INTERVAL_MS = 30_000

function stableJson(value: unknown): string {
  return JSON.stringify(value, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  )
}

/** Pakai ulang objek lama bila isinya sama, supaya form yang sedang diisi tidak ter-reset saat penyegaran. */
function keepUnchanged<T>(prev: T, next: T): T {
  if (stableJson(prev) === stableJson(next)) return prev
  if (!Array.isArray(prev) || !Array.isArray(next)) return next
  const known = new Map(prev.map((item) => [stableJson(item), item]))
  return next.map((item) => known.get(stableJson(item)) ?? item) as T
}

const YEAR_KEY = 'simari_year'

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<DataState>(emptyData)
  const [user, setUser] = useState<AppUser | null>(null)
  const [ready, setReady] = useState(false)
  const [year, setYearState] = useState(currentYear)
  // Pilihan tahun bertahan saat halaman dimuat ulang, sampai tab ditutup atau pengguna keluar.
  const setYear = useCallback((y: number) => {
    setYearState(y)
    window.sessionStorage.setItem(YEAR_KEY, String(y))
  }, [])

  const applyBootstrap = useCallback((payload: Awaited<ReturnType<typeof simariApi.bootstrap>>) => {
    setUser((prev) => keepUnchanged<AppUser | null>(prev, payload.user))
    const next: DataState = {
      orgs: payload.orgs,
      users: payload.users,
      periods: payload.periods,
      unlockRequests: payload.unlockRequests ?? [],
      risks: payload.risks,
      rtps: payload.rtps,
      monitoring: payload.monitoring,
      incidents: payload.incidents ?? [],
      attachments: payload.attachments,
      reports: payload.reports,
      consolidations: payload.consolidations,
      notifications: payload.notifications,
      contexts: payload.contexts,
      masterVersions: payload.masterVersions,
      masterCriteria: payload.masterCriteria ?? {},
      settings: payload.settings,
    }
    setData((prev) => {
      const merged = { ...next }
      const merge = <K extends keyof DataState>(key: K) => {
        merged[key] = keepUnchanged(prev[key], next[key])
      }
      ;(Object.keys(next) as (keyof DataState)[]).forEach(merge)
      return merged
    })
  }, [])

  const refresh = useCallback(async () => {
    const payload = await simariApi.bootstrap()
    applyBootstrap(payload)
  }, [applyBootstrap])

  useEffect(() => {
    let active = true
    ;(async () => {
      const savedYear = Number(window.sessionStorage.getItem(YEAR_KEY))
      const hasSavedYear = savedYear >= 2020 && savedYear <= 2100
      if (hasSavedYear) setYearState(savedYear)
      const token = getAuthToken()
      if (token) {
        try {
          const payload = await simariApi.bootstrap()
          if (active) {
            applyBootstrap(payload)
            if (!hasSavedYear) setYearState(latestActiveYear(payload.periods) ?? currentYear())
          }
        } catch {
          setAuthToken(null)
          if (active) setUser(null)
        }
      }
      if (active) setReady(true)
    })()
    return () => {
      active = false
    }
  }, [applyBootstrap])

  // Penyegaran otomatis: perubahan admin dan user saling terlihat tanpa memuat ulang halaman.
  const signedIn = !!user
  const syncFromServer = useCallback(async () => {
    const token = getAuthToken()
    if (!token || writes.pending > 0) return
    const startedBefore = writes.started
    try {
      const payload = await simariApi.bootstrap()
      if (writes.started === startedBefore && getAuthToken() === token) applyBootstrap(payload)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && getAuthToken() === token) {
        setAuthToken(null)
        setUser(null)
        setData(emptyData)
      }
    }
  }, [applyBootstrap])

  const pathname = usePathname()
  useEffect(() => {
    if (signedIn) void syncFromServer()
  }, [pathname, signedIn, syncFromServer])

  useEffect(() => {
    if (!signedIn) return
    const syncIfVisible = () => {
      if (document.visibilityState === 'visible') void syncFromServer()
    }
    const timer = window.setInterval(syncIfVisible, REFRESH_INTERVAL_MS)
    window.addEventListener('focus', syncIfVisible)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', syncIfVisible)
    }
  }, [signedIn, syncFromServer])

  const completeLogin = useCallback(
    async (body: { email: string; password: string }) => {
      try {
        const res = await simariApi.login(body)
        setAuthToken(res.token)
        const payload = await simariApi.bootstrap()
        applyBootstrap(payload)
        // Setelah masuk, langsung tampilkan periode terbaru yang masih aktif.
        setYear(latestActiveYear(payload.periods) ?? currentYear())
        return { ok: true, user: payload.user }
      } catch (err) {
        const message = err instanceof ApiError ? err.message : 'Gagal masuk ke server.'
        return { ok: false, message }
      }
    },
    [applyBootstrap, setYear],
  )

  const login = useCallback((email: string, password: string) => completeLogin({ email, password }), [completeLogin])

  const logout = useCallback(async () => {
    try {
      if (getAuthToken()) await simariApi.logout()
    } catch {
      // Ignore logout network error when clearing session locally.
    }
    setAuthToken(null)
    setUser(null)
    setData(emptyData)
    window.sessionStorage.removeItem(YEAR_KEY)
    setYearState(currentYear())
  }, [])

  const updateProfile = useCallback(async (patch: { name: string; position: string; nip: string; phone: string }) => {
    const res = await simariApi.updateProfile(patch)
    setUser(res.user)
    setData((d) => ({
      ...d,
      users: d.users.map((u) => (u.id === res.user.id ? res.user : u)),
    }))
    return res.user
  }, [])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string, confirmPassword: string) => {
    return simariApi.changePassword({
      currentPassword,
      newPassword,
      newPassword_confirmation: confirmPassword,
    })
  }, [])

  const scopeOrgIds = useMemo(() => {
    if (!user) return []
    if (user.role === 'superadmin') return data.orgs.map((o) => o.id)
    return descendantIds(data.orgs, user.orgId)
  }, [user, data.orgs])

  const reportFor = useCallback(
    (orgId: string, y: number) => data.reports.find((r) => r.orgId === orgId && r.year === y),
    [data.reports],
  )

  const lockedByStatus = useCallback(
    (orgId: string, y: number, lockedStatuses: ReportStatus[]) => {
      if (user?.role === 'superadmin') return false
      // Data hanya dapat diisi selama periode tahunnya dibuka Super Admin.
      if (yearStatus(data.periods, y) !== 'aktif') return true
      const unitRoot = data.orgs.find((o) => o.id === orgId)
      const reportOrg = data.reports.find((r) => r.year === y && (r.orgId === orgId || r.orgId === unitRoot?.parentId))
      if (!reportOrg) return false
      return lockedStatuses.includes(reportOrg.status)
    },
    [data.reports, data.orgs, data.periods, user],
  )
  const isLocked = useCallback((orgId: string, y: number) => lockedByStatus(orgId, y, LOCKED_FOR_USER), [lockedByStatus])
  const isMonitoringLocked = useCallback(
    (orgId: string, y: number) => lockedByStatus(orgId, y, LOCKED_FOR_MONITORING),
    [lockedByStatus],
  )

  const upsertLocalRisk = useCallback((saved: Risk) => {
    setData((d) => {
      const exists = d.risks.some((r) => r.id === saved.id)
      return {
        ...d,
        risks: exists ? d.risks.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...d.risks],
      }
    })
  }, [])

  const saveRisk = useCallback(
    async (risk: Risk, isEdit?: boolean) => {
      const exists = isEdit ?? data.risks.some((r) => r.id === risk.id)
      const res = exists ? await simariApi.updateRisk(risk.id, risk) : await simariApi.createRisk(risk)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [data.risks, upsertLocalRisk],
  )

  const archiveRisk = useCallback(
    async (id: string) => {
      const res = await simariApi.archiveRisk(id)
      upsertLocalRisk(res.risk)
    },
    [upsertLocalRisk],
  )

  const deleteRisk = useCallback(async (id: string) => {
    await simariApi.deleteRisk(id)
    setData((d) => {
      const rtpIds = new Set(d.rtps.filter((t) => t.riskId === id).map((t) => t.id))
      return {
        ...d,
        risks: d.risks.filter((x) => x.id !== id),
        rtps: d.rtps.filter((t) => t.riskId !== id),
        monitoring: d.monitoring.filter((m) => !rtpIds.has(m.rtpId)),
        incidents: d.incidents.filter((i) => i.riskId !== id),
        attachments: d.attachments.filter((a) => a.riskId !== id),
      }
    })
  }, [])

  const duplicateRisk = useCallback(
    async (id: string) => {
      const res = await simariApi.duplicateRisk(id)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [upsertLocalRisk],
  )

  const saveAssessment = useCallback(
    async (riskId: string, stage: AssessmentStage, as: Assessment) => {
      const res = await simariApi.saveAssessment(riskId, stage, as)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [upsertLocalRisk],
  )

  const saveControls = useCallback(
    async (riskId: string, controls: ExistingControl[]) => {
      const res = await simariApi.saveControls(riskId, controls)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [upsertLocalRisk],
  )

  const saveEvaluation = useCallback(
    async (riskId: string, e: Evaluation) => {
      const res = await simariApi.saveEvaluation(riskId, e)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [upsertLocalRisk],
  )

  const saveRca = useCallback(
    async (riskId: string, rca: RcaRecord) => {
      const res = await simariApi.saveRca(riskId, rca)
      upsertLocalRisk(res.risk)
      return res.risk
    },
    [upsertLocalRisk],
  )

  const saveRtp = useCallback(
    async (rtp: Rtp) => {
      try {
        const exists = data.rtps.some((t) => t.id === rtp.id)
        const res = await simariApi.saveRtp(rtp, exists)
        if (res.rtp) {
          const saved = res.rtp
          setData((d) => ({
            ...d,
            rtps: exists ? d.rtps.map((t) => (t.id === saved.id ? saved : t)) : [...d.rtps, saved],
          }))
        }
        return { ok: true }
      } catch (err) {
        return { ok: false, message: err instanceof ApiError ? err.message : 'Gagal menyimpan RTP' }
      }
    },
    [data.rtps],
  )

  const deleteRtp = useCallback(async (id: string) => {
    try {
      await simariApi.deleteRtp(id)
      setData((d) => ({
        ...d,
        rtps: d.rtps.filter((t) => t.id !== id),
        monitoring: d.monitoring.filter((m) => m.rtpId !== id),
      }))
      return { ok: true }
    } catch (err) {
      return { ok: false, message: err instanceof ApiError ? err.message : 'RTP tidak dapat dihapus' }
    }
  }, [])

  const addMonitoring = useCallback(async (entry: MonitoringEntry) => {
    const res = await simariApi.addMonitoring(entry)
    setData((d) => ({
      ...d,
      monitoring: [res.entry, ...d.monitoring],
      rtps: d.rtps.map((t) => (t.id === res.rtp.id ? res.rtp : t)),
    }))
  }, [])

  const updateMonitoring = useCallback(async (entry: MonitoringEntry) => {
    const res = await simariApi.updateMonitoring(entry)
    setData((d) => ({
      ...d,
      monitoring: d.monitoring.map((m) => (m.id === res.entry.id ? res.entry : m)),
      rtps: d.rtps.map((t) => (t.id === res.rtp.id ? res.rtp : t)),
    }))
  }, [])

  const deleteMonitoring = useCallback(async (id: string) => {
    const res = await simariApi.deleteMonitoring(id)
    setData((d) => ({
      ...d,
      monitoring: d.monitoring.filter((m) => m.id !== id),
      rtps: d.rtps.map((t) => (t.id === res.rtp.id ? res.rtp : t)),
    }))
  }, [])

  const markNihil = useCallback(async (y: number, triwulan: Triwulan) => {
    const res = await simariApi.markNihil(y, triwulan)
    setData((d) => ({ ...d, incidents: [...res.incidents, ...d.incidents] }))
    return res.incidents.length
  }, [])

  const saveIncident = useCallback(
    async (incident: Partial<RiskIncident> & { riskId: string }, isEdit = false) => {
      const res = await simariApi.saveIncident(incident, isEdit)
      setData((d) => {
        const exists = d.incidents.some((x) => x.id === res.incident.id)
        return {
          ...d,
          incidents: exists
            ? d.incidents.map((x) => (x.id === res.incident.id ? res.incident : x))
            : [res.incident, ...d.incidents.filter((x) => !res.removedIds.includes(x.id))],
          risks: d.risks.map((r) => (r.id === res.risk.id ? res.risk : r)),
        }
      })
      return res.incident
    },
    [],
  )

  const deleteIncident = useCallback(async (id: string) => {
    const res = await simariApi.deleteIncident(id)
    setData((d) => ({
      ...d,
      incidents: d.incidents.filter((x) => x.id !== id),
      risks: d.risks.map((r) => (r.id === res.risk.id ? res.risk : r)),
    }))
  }, [])

  const uploadAttachment = useCallback(async (file: File, riskId: string, rtpId: string, description: string) => {
    const res = await simariApi.uploadAttachment(file, riskId, rtpId, description)
    setData((d) => ({ ...d, attachments: [res.attachment, ...d.attachments] }))
    return res.attachment
  }, [])

  const deleteAttachment = useCallback(async (id: string) => {
    await simariApi.deleteAttachment(id)
    setData((d) => ({
      ...d,
      attachments: d.attachments.filter((a) => a.id !== id),
      monitoring: d.monitoring.map((m) => ({ ...m, attachmentIds: m.attachmentIds.filter((x) => x !== id) })),
    }))
  }, [])

  const saveContext = useCallback(async (ctx: RiskContext) => {
    const res = await simariApi.saveContext(ctx)
    setData((d) => {
      const exists = d.contexts.some((c) => c.orgId === res.context.orgId && c.year === res.context.year)
      return {
        ...d,
        contexts: exists
          ? d.contexts.map((c) => (c.orgId === res.context.orgId && c.year === res.context.year ? res.context : c))
          : [...d.contexts, res.context],
      }
    })
  }, [])

  const submitReport = useCallback(async (orgId: string, y: number) => {
    try {
      const res = await simariApi.submitReport(orgId, y)
      if (res.report) {
        setData((d) => ({
          ...d,
          reports: d.reports.some((r) => r.id === res.report!.id)
            ? d.reports.map((r) => (r.id === res.report!.id ? res.report! : r))
            : [...d.reports, res.report!],
        }))
      }
      return { ok: true }
    } catch (err) {
      return { ok: false, message: err instanceof ApiError ? err.message : 'Gagal mengajukan laporan.' }
    }
  }, [])

  const reviewReport = useCallback(async (reportId: string, action: ReviewAction, note: string) => {
    const res = await simariApi.reviewReport(reportId, action, note)
    setData((d) => ({
      ...d,
      reports: d.reports.map((r) => (r.id === reportId ? res.report : r)),
    }))
  }, [])

  const updateReportReview = useCallback(async (reportId: string, patch: Partial<UnitReport>) => {
    const res = await simariApi.updateReport(reportId, patch)
    setData((d) => ({
      ...d,
      reports: d.reports.map((r) => (r.id === reportId ? res.report : r)),
    }))
  }, [])

  const deleteReport = useCallback(async (reportId: string) => {
    await simariApi.deleteReport(reportId)
    setData((d) => ({
      ...d,
      reports: d.reports.filter((r) => r.id !== reportId),
    }))
  }, [])

  const createConsolidation = useCallback(async (y: number, triwulan: Triwulan, orgIds: string[], unitTitle: string) => {
    const res = await simariApi.createConsolidation(y, triwulan, orgIds, unitTitle)
    setData((d) => ({
      ...d,
      consolidations: [res.batch, ...d.consolidations],
      reports: d.reports.map((r) => res.reports.find((u) => u.id === r.id) ?? r),
    }))
    return res.batch
  }, [])

  const deleteConsolidation = useCallback(async (id: string) => {
    const res = await simariApi.deleteConsolidation(id)
    setData((d) => ({
      ...d,
      consolidations: d.consolidations.filter((c) => c.id !== id),
      reports: d.reports.map((r) => res.reports.find((u) => u.id === r.id) ?? r),
    }))
  }, [])

  const saveOrg = useCallback(
    async (o: Organization) => {
      const exists = data.orgs.some((x) => x.id === o.id)
      const res = await simariApi.saveOrg(o, exists)
      setData((d) => ({
        ...d,
        orgs: exists ? d.orgs.map((x) => (x.id === res.organization.id ? res.organization : x)) : [...d.orgs, res.organization],
      }))
    },
    [data.orgs],
  )

  const deleteOrg = useCallback(async (id: string) => {
    await simariApi.deleteOrg(id)
    setData((d) => ({ ...d, orgs: d.orgs.filter((x) => x.id !== id) }))
  }, [])

  const saveUser = useCallback(
    async (u: AppUser & { password?: string }) => {
      const exists = data.users.some((x) => x.id === u.id)
      const res = await simariApi.saveUser(u, exists)
      setData((d) => ({
        ...d,
        users: exists ? d.users.map((x) => (x.id === res.user.id ? res.user : x)) : [...d.users, res.user],
      }))
    },
    [data.users],
  )

  const deleteUser = useCallback(async (id: string) => {
    await simariApi.deleteUser(id)
    setData((d) => ({ ...d, users: d.users.filter((x) => x.id !== id) }))
  }, [])

  const savePeriod = useCallback(
    async (p: Period) => {
      const exists = data.periods.some((x) => x.id === p.id)
      const res = await simariApi.savePeriod(p, exists)
      setData((d) => ({
        ...d,
        periods: exists ? d.periods.map((x) => (x.id === res.period.id ? res.period : x)) : [...d.periods, res.period],
      }))
    },
    [data.periods],
  )

  const setYearPeriod = useCallback(async (y: number, action: 'buka' | 'tutup', deadline?: string) => {
    const res = await simariApi.setYearPeriod(y, action, deadline)
    setData((d) => ({
      ...d,
      periods: res.periods,
      // Menutup tahun juga mengakhiri buka kunci triwulan per divisi di server.
      unlockRequests:
        action === 'tutup'
          ? d.unlockRequests.map((r) => (r.year === y && r.status === 'disetujui' ? { ...r, status: 'selesai' } : r))
          : d.unlockRequests,
    }))
  }, [])

  const requestUnlock = useCallback(async (y: number, triwulan: Triwulan, reason: string) => {
    const res = await simariApi.requestUnlock(y, triwulan, reason)
    setData((d) => ({ ...d, unlockRequests: [res.request, ...d.unlockRequests] }))
  }, [])

  const decideUnlock = useCallback(async (id: string, action: UnlockAction, note: string) => {
    const res = await simariApi.decideUnlock(id, action, note)
    setData((d) => ({ ...d, unlockRequests: d.unlockRequests.map((r) => (r.id === id ? res.request : r)) }))
  }, [])

  const saveLikelihoodCriteria = useCallback(async (levels: { freq: string; pct: string }[], reason: string) => {
    const res = await simariApi.saveLikelihoodCriteria(levels, reason)
    setData((d) => ({ ...d, ...res }))
  }, [])

  const saveImpactCriteria = useCallback(async (category: RiskCategory, levels: string[], reason: string) => {
    const res = await simariApi.saveImpactCriteria(category, levels, reason)
    setData((d) => ({ ...d, ...res }))
  }, [])

  const updateSettings = useCallback(async (s: Partial<SystemSettings>) => {
    const res = await simariApi.updateSettings(s)
    setData((d) => ({ ...d, settings: res.settings }))
  }, [])

  const markNotification = useCallback(async (id: string) => {
    await simariApi.markNotification(id)
    setData((d) => ({ ...d, notifications: d.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) }))
  }, [])

  const openNotification = useCallback(
    (n: AppNotification) => {
      markNotification(n.id).catch(() => undefined)
      const [path, query] = n.href.split('?')
      const params = new URLSearchParams(query)
      const target = Number(params.get('tahun'))
      if (target) setYear(target)
      params.delete('tahun')
      return params.size > 0 ? `${path}?${params}` : path
    },
    [markNotification, setYear],
  )

  const myNotifications = useMemo(() => {
    if (!user) return []
    return data.notifications.filter((n) => n.audience.role === user.role && (!n.audience.orgId || scopeOrgIds.includes(n.audience.orgId)))
  }, [data.notifications, user, scopeOrgIds])

  const markAllNotifications = useCallback(async () => {
    await simariApi.markAllNotifications()
    const ids = new Set(myNotifications.map((n) => n.id))
    setData((d) => ({ ...d, notifications: d.notifications.map((n) => (ids.has(n.id) ? { ...n, read: true } : n)) }))
  }, [myNotifications])

  const logExport = useCallback(async (record: string) => {
    try {
      await simariApi.logExport(record)
    } catch {
      // Do not block client-side CSV download if audit call fails.
    }
  }, [])

  const risks = useMemo(() => withRecordedOccurrences(data.risks, data.incidents), [data.risks, data.incidents])

  const value: StoreValue = {
    ...data,
    risks,
    ready,
    user,
    year,
    setYear,
    openNotification,
    login,
    logout,
    updateProfile,
    changePassword,
    refresh,
    scopeOrgIds,
    isLocked,
    isMonitoringLocked,
    reportFor,
    saveRisk,
    archiveRisk,
    deleteRisk,
    duplicateRisk,
    saveAssessment,
    saveControls,
    saveEvaluation,
    saveRca,
    saveRtp,
    deleteRtp,
    addMonitoring,
    updateMonitoring,
    deleteMonitoring,
    markNihil,
    saveIncident,
    deleteIncident,
    uploadAttachment,
    deleteAttachment,
    saveContext,
    submitReport,
    reviewReport,
    updateReportReview,
    deleteReport,
    createConsolidation,
    deleteConsolidation,
    saveOrg,
    deleteOrg,
    saveUser,
    deleteUser,
    savePeriod,
    setYearPeriod,
    requestUnlock,
    decideUnlock,
    saveLikelihoodCriteria,
    saveImpactCriteria,
    updateSettings,
    markAllNotifications,
    logExport,
    myNotifications,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used inside StoreProvider')
  return ctx
}

export function useScopedRisks(includeArchived = false) {
  const { risks, scopeOrgIds, year } = useStore()
  return useMemo(
    () => risks.filter((r) => scopeOrgIds.includes(r.orgId) && r.year === year && (includeArchived || r.status !== 'arsip')),
    [risks, scopeOrgIds, year, includeArchived],
  )
}

export function useOrgName() {
  const { orgs } = useStore()
  return useCallback((id: string) => orgs.find((o) => o.id === id)?.name ?? '-', [orgs])
}
