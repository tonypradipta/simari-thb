'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InfoRow, Panel } from '@/components/shared/page-header'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { AssessmentEditor, ControlsEditor, EvaluationEditor, RcaEditor, RtpManager, useRiskEditable } from '@/components/risk/editors'
import { RiskForm } from '@/components/risk/risk-form'
import { treatmentStatusOf } from '@/components/risk/risk-register-list'
import { isFraud } from '@/lib/risk-engine'
import { useOrgName, useStore } from '@/lib/store'
import { formatDate, formatDateTime } from '@/lib/format'

export function RiskDetail({ id, mode }: { id: string; mode: 'unit' | 'company' }) {
  const { risks, rtps, monitoring, ready } = useStore()
  const orgName = useOrgName()
  const risk = risks.find((r) => r.id === id)
  const [editing, setEditing] = useState(false)
  const editable = useRiskEditableSafe(risk)
  const base = mode === 'company' ? '/admin' : '/unit'

  if (!ready) return null
  if (!risk) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p className="text-sm font-medium">Risiko tidak ditemukan atau di luar cakupan akses Anda.</p>
        <Button variant="outline" render={<Link href={`${base}/risk-register`} />}><ArrowLeft /> Kembali ke Risk Register</Button>
      </div>
    )
  }

  const riskMonitoring = monitoring.filter((m) => rtps.some((t) => t.riskId === risk.id && t.id === m.rtpId))

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <Link href={`${base}/risk-register`} className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden /> Risk Register
        </Link>
        <div className="flex flex-col gap-4 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded bg-primary-foreground/15 px-2 py-0.5 font-mono font-semibold">{risk.number}</span>
              <span className="text-primary-foreground/80">{risk.category}</span>
              <span className="text-primary-foreground/60">·</span>
              <span className="text-primary-foreground/80">{orgName(risk.orgId)}</span>
              {risk.status !== 'aktif' && <span className="rounded bg-primary-foreground/15 px-2 py-0.5 font-semibold capitalize">{risk.status}</span>}
              {isFraud(risk.category, risk.fraudIndicator) && <FraudBadge />}
            </div>
            <h1 className="text-balance text-xl font-semibold leading-snug md:text-2xl">{risk.event}</h1>
            <p className="text-xs text-primary-foreground/70">Pemilik: {risk.owner} · Diperbarui {formatDateTime(risk.updatedAt)}</p>
          </div>
          <div className="flex shrink-0 gap-3">
            {[['Inheren', risk.inherent], ['Residual', risk.residual]].map(([l, a]) => {
              const as = a as typeof risk.inherent
              return (
                <div key={l as string} className="flex min-w-24 flex-col gap-1 rounded-lg bg-card/95 p-3 text-foreground">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{l as string}</span>
                  <span className="text-2xl font-bold tabular-nums">{as?.score ?? '–'}</span>
                  <RiskLevelBadge level={as?.level} />
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <Tabs defaultValue="identitas" className="gap-4">
        <div className="overflow-x-auto">
          <TabsList>
            <TabsTrigger value="identitas">Identifikasi</TabsTrigger>
            <TabsTrigger value="penilaian">Penilaian</TabsTrigger>
            <TabsTrigger value="evaluasi">Evaluasi</TabsTrigger>
            <TabsTrigger value="rca">RCA</TabsTrigger>
            <TabsTrigger value="rtp">RTP & Monitoring</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="identitas" className="flex flex-col gap-4">
          {editing ? (
            <RiskForm existing={risk} />
          ) : (
            <Panel title="Data identifikasi" actions={editable ? <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Ubah</Button> : undefined}>
              <div className="grid gap-5 md:grid-cols-2">
                <InfoRow label="Sasaran">{risk.objective}</InfoRow>
                <InfoRow label="Proses bisnis">{risk.businessProcess}</InfoRow>
                <InfoRow label="Penyebab (dari RCA)">{risk.cause || risk.rca?.rootCause || '-'} <span className="text-muted-foreground">({risk.causeType})</span></InfoRow>
                <InfoRow label="Dampak">{risk.impactDesc}</InfoRow>
                <InfoRow label="Pihak yang terkena">{risk.stakeholders || '-'}</InfoRow>
                <InfoRow label="Skenario fraud">{risk.fraudScenario || '-'}</InfoRow>
                <InfoRow label="Status perlakuan"><RtpStatusBadge status={treatmentStatusOf(risk, rtps)} /></InfoRow>
                <InfoRow label="Kejadian Semester I">{risk.occurrence.semester1} kali</InfoRow>
                <InfoRow label="Kejadian Semester II">{risk.occurrence.semester2} kali</InfoRow>
              </div>
            </Panel>
          )}
          <ControlsEditor risk={risk} />
        </TabsContent>

        <TabsContent value="penilaian" className="flex flex-col gap-4">
          <AssessmentEditor risk={risk} stage="inheren" />
          <AssessmentEditor risk={risk} stage="residual" />
          {!!risk.residual && ['Sedang', 'Tinggi', 'Sangat Tinggi'].includes(risk.residual.level) && (
            <AssessmentEditor risk={risk} stage="perlakuan" />
          )}
        </TabsContent>

        <TabsContent value="evaluasi"><EvaluationEditor risk={risk} /></TabsContent>
        <TabsContent value="rca"><RcaEditor risk={risk} /></TabsContent>

        <TabsContent value="rtp" className="flex flex-col gap-4">
          <RtpManager risk={risk} />
          <Panel title="Riwayat Monitoring" bodyClassName="p-0">
            <ul className="divide-y">
              {riskMonitoring.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Belum ada catatan monitoring.</li>}
              {riskMonitoring.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 px-5 py-3">
                  <span className="flex items-center gap-2 text-[11px] text-muted-foreground"><RtpStatusBadge status={m.status} /> {formatDate(m.reportDate)} · {m.by} · {m.effectiveness}</span>
                  <span className="text-[13px] leading-relaxed">{m.actualResult}</span>
                  {m.obstacles && <span className="text-xs text-muted-foreground">Kendala: {m.obstacles}</span>}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function useRiskEditableSafe(risk: Parameters<typeof useRiskEditable>[0] | undefined) {
  const { user, isLocked } = useStore()
  if (!risk || !user || user.role !== 'user' || risk.status === 'arsip') return false
  return !isLocked(risk.orgId, risk.year)
}
