import { activeRtps } from '@/components/report/division-report-data'
import { isPhoto } from '@/lib/export/doc-photo'
import { isRtpStarted } from '@/lib/recap'
import { isFraud, isLowRisk } from '@/lib/risk-engine'
import type { Attachment, MonitoringEntry, Risk, RiskContext, Rtp } from '@/lib/types'

export interface ChecklistEvaluationItem {
  label: string
  ok: boolean
  href: string
  /** Alasan bila belum terpenuhi. */
  reason?: string
  /** Keterangan bila terpenuhi karena tidak ada yang perlu dilengkapi. */
  note?: string
}

function summarizeRiskNumbers(risks: Risk[]): string {
  if (risks.length === 0) return ''
  const shown = risks.slice(0, 3).map((r) => r.number).join(', ')
  return risks.length > 3 ? `${shown}, dan ${risks.length - 3} risiko lainnya` : shown
}

/** Aturannya harus sama dengan backend/app/Services/ReportReadiness.php. */
export function evaluateUnitChecklist({
  context,
  unitRisks,
  unitRtps,
  unitMonitoring,
  unitAttachments,
  treatedEnabled,
}: {
  context?: RiskContext
  unitRisks: Risk[]
  unitRtps: Rtp[]
  unitMonitoring: MonitoringEntry[]
  unitAttachments: Attachment[]
  treatedEnabled: boolean
}): ChecklistEvaluationItem[] {
  const rtps = activeRtps(unitRtps)
  const hasRtp = (r: Risk) => rtps.some((t) => t.riskId === r.id)
  const fraudRisks = unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator))
  const fraudWithoutRtp = fraudRisks.filter((r) => !hasRtp(r))
  const needsTreatmentRisks = unitRisks.filter((r) => {
    const lvl = (r.residual ?? r.inherent)?.level
    return (lvl && ['Sangat Tinggi', 'Tinggi', 'Sedang'].includes(lvl)) || isFraud(r.category, r.fraudIndicator)
  })

  const missingContextParts: string[] = []
  if (!context) {
    missingContextParts.push('Data konteks periode ini belum dibuat')
  } else {
    if (!context.owner.trim()) missingContextParts.push('Pemilik Risiko')
    if (!((context.strategicItems ?? []).some((i) => i.name.trim()) || !!context.strategicObjective.trim())) {
      missingContextParts.push('Sasaran Strategis')
    }
    if (!((context.businessProcessItems ?? []).some((i) => i.name.trim()) || !!context.businessProcess.trim())) {
      missingContextParts.push('Proses Bisnis')
    }
    if (!((context.stakeholderItems ?? []).some((i) => i.name.trim()) || !!context.stakeholders.trim())) {
      missingContextParts.push('Pemangku Kepentingan')
    }
    if (!(context.riskAppetite ?? '10').trim()) missingContextParts.push('Selera Risiko')
  }
  const contextHasData = missingContextParts.length === 0

  const missingEvent = unitRisks.filter((r) => !r.event.trim())
  const missingCause = unitRisks.filter((r) => !(r.cause.trim() || r.rca?.rootCause?.trim()))
  const missingImpact = unitRisks.filter((r) => !r.impactDesc.trim())
  const missingCauseType = unitRisks.filter((r) => !['UC', 'C'].includes(r.causeType))
  const registerOk =
    unitRisks.length > 0 && [missingEvent, missingCause, missingImpact, missingCauseType].every((list) => list.length === 0)
  const registerReasonParts: string[] = []
  if (unitRisks.length === 0) registerReasonParts.push('Belum ada data risiko pada Risk Register')
  if (missingEvent.length > 0) registerReasonParts.push(`Pernyataan risiko kosong pada ${summarizeRiskNumbers(missingEvent)}`)
  if (missingCause.length > 0) registerReasonParts.push(`Sebab / akar penyebab RCA belum diisi pada ${summarizeRiskNumbers(missingCause)}`)
  if (missingImpact.length > 0) registerReasonParts.push(`Dampak belum diisi pada ${summarizeRiskNumbers(missingImpact)}`)

  if (missingCauseType.length > 0) registerReasonParts.push(`UC/C belum dipilih pada ${summarizeRiskNumbers(missingCauseType)}`)

  const missingInherent = unitRisks.filter((r) => !r.inherent)
  const missingResidual = unitRisks.filter((r) => !r.residual)
  const analysisOk = unitRisks.length > 0 && missingInherent.length === 0 && missingResidual.length === 0
  const analysisReasonParts: string[] = []
  if (unitRisks.length === 0) analysisReasonParts.push('Belum ada data risiko untuk dinilai')
  if (missingInherent.length > 0) analysisReasonParts.push(`Penilaian Inheren belum diisi pada ${summarizeRiskNumbers(missingInherent)}`)
  if (missingResidual.length > 0) analysisReasonParts.push(`Penilaian Residual belum diisi pada ${summarizeRiskNumbers(missingResidual)}`)

  // Risiko yang sudah Rendah / Sangat Rendah tidak tampil di Evaluasi Risiko, jadi tidak wajib dievaluasi.
  const missingEvaluation = unitRisks.filter((r) => !r.evaluation && !isLowRisk(r))
  const missingRtp = needsTreatmentRisks.filter((r) => !hasRtp(r))
  const evaluationOk = unitRisks.length > 0 && missingEvaluation.length === 0 && missingRtp.length === 0
  const evaluationReasonParts: string[] = []
  if (unitRisks.length === 0) evaluationReasonParts.push('Belum ada data risiko untuk dievaluasi')
  if (missingEvaluation.length > 0) evaluationReasonParts.push(`Evaluasi Risiko belum diisi pada ${summarizeRiskNumbers(missingEvaluation)}`)
  if (missingRtp.length > 0) evaluationReasonParts.push(`RTP belum dibuat untuk risiko perlu perlakuan: ${summarizeRiskNumbers(missingRtp)}`)

  const missingTreated = needsTreatmentRisks.filter((r) => !r.treated)
  const treatedOk = unitRisks.length > 0 && missingTreated.length === 0
  const treatedReason =
    unitRisks.length === 0
      ? 'Belum ada data risiko'
      : missingTreated.length > 0
        ? `Penilaian Treated Risk (FGD Treated) belum diisi pada ${summarizeRiskNumbers(missingTreated)}`
        : undefined

  // Setiap RTP aktif yang jadwalnya sudah mulai: minimal satu catatan monitoring dan satu foto bukti.
  const photos = unitAttachments.filter(isPhoto)
  const photoIds = new Set(photos.map((a) => a.id))
  const entriesOf = (t: Rtp) => unitMonitoring.filter((m) => m.rtpId === t.id)
  const risksOf = (list: Rtp[]) => summarizeRiskNumbers(unitRisks.filter((r) => list.some((t) => t.riskId === r.id)))
  const dueRtps = rtps.filter((t) => isRtpStarted(t))
  const notStarted = rtps.length - dueRtps.length
  const unmonitored = dueRtps.filter((t) => entriesOf(t).length === 0)
  const unproven = dueRtps.filter(
    (t) =>
      !photos.some((a) => a.rtpId === t.id) &&
      !entriesOf(t).some((m) => m.attachmentIds.some((id) => photoIds.has(id))),
  )
  const monitoringOk = unitRisks.length > 0 && unmonitored.length === 0 && unproven.length === 0
  const monitoringReasonParts: string[] = []
  if (unitRisks.length === 0) monitoringReasonParts.push('Belum ada data risiko')
  if (unmonitored.length > 0) monitoringReasonParts.push(`${unmonitored.length} RTP belum memiliki catatan monitoring pada ${risksOf(unmonitored)}`)
  if (unproven.length > 0) monitoringReasonParts.push(`${unproven.length} RTP belum memiliki foto bukti pada ${risksOf(unproven)}`)

  return [
    {
      label: 'Konteks Manajemen Risiko terisi (Identitas, Sasaran, Proses Bisnis, Pemangku Kepentingan, Selera Risiko)',
      ok: contextHasData,
      href: '/unit/konteks',
      reason: contextHasData
        ? undefined
        : context
          ? `Belum dilengkapi: ${missingContextParts.join(', ')}`
          : missingContextParts[0],
    },
    {
      label: 'Identifikasi Risk Register lengkap (Pernyataan, Sebab/RCA, Dampak, UC/C)',
      ok: registerOk,
      href: '/unit/risk-register',
      reason: registerOk ? undefined : registerReasonParts.join('; '),
    },
    {
      label: 'Penilaian risiko Inheren & Residual selesai',
      ok: analysisOk,
      href: '/unit/analisis',
      reason: analysisOk ? undefined : analysisReasonParts.join('; '),
    },
    {
      label: 'Evaluasi Risiko & Rencana Tindak Pengendalian (RTP) terisi',
      ok: evaluationOk,
      href: '/unit/evaluasi',
      reason: evaluationOk ? undefined : evaluationReasonParts.join('; '),
    },
    // Hanya wajib bila tahap Treated Risk diaktifkan di Pengaturan Sistem.
    ...(treatedEnabled
      ? [
          {
            label: 'Penilaian Treated Risk (FGD Treated) terisi',
            ok: treatedOk,
            href: '/unit/evaluasi?tab=fgd',
            reason: treatedOk ? undefined : treatedReason,
          },
        ]
      : []),
    {
      label: 'Risiko fraud memiliki mitigasi RTP (zero tolerance)',
      ok: unitRisks.length > 0 && fraudWithoutRtp.length === 0,
      href: '/unit/evaluasi',
      reason:
        unitRisks.length === 0
          ? 'Belum ada data risiko'
          : fraudWithoutRtp.length === 0
            ? undefined
            : `Risiko terindikasi fraud belum memiliki RTP mitigasi: ${summarizeRiskNumbers(fraudWithoutRtp)}`,
      note: fraudRisks.length === 0 ? 'Tidak ada risiko fraud' : undefined,
    },
    {
      label: 'Pemantauan pengendalian & bukti pendukung diperbarui',
      ok: monitoringOk,
      href: '/unit/monitoring',
      reason: monitoringOk ? undefined : monitoringReasonParts.join('; '),
      note:
        rtps.length === 0
          ? 'Tidak ada RTP aktif yang perlu dipantau'
          : notStarted > 0
            ? `${notStarted} RTP jadwalnya belum mulai, jadi catatan dan fotonya belum wajib`
            : undefined,
    },
  ]
}
