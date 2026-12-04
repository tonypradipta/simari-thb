'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  ClipboardCheck,
  Download,
  FileText,
  History,
  Loader2,
  Printer,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ReportStatusBadge, RiskLevelBadge } from '@/components/shared/badges'
import { InfoRow, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { downloadCsv } from '@/lib/export'
import { formatDate, formatDateTime } from '@/lib/format'
import { LEVEL_ORDER, isFraud } from '@/lib/risk-engine'
import { useOrgName, useScopedRisks, useStore } from '@/lib/store'
import type { ReportStatus } from '@/lib/types'

const SUBMITTABLE: ReportStatus[] = ['Draft', 'Perlu Revisi']

export function UnitReportView() {
  const {
    ready,
    user,
    year,
    periods,
    rtps,
    attachments,
    contexts,
    reportFor,
    submitReport,
    logExport,
  } = useStore()
  const orgName = useOrgName()
  const unitRisks = useScopedRisks(false)

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const report = user ? reportFor(user.orgId, year) : undefined
  const status: ReportStatus = report?.status ?? 'Draft'
  const context = user ? contexts.find((c) => c.orgId === user.orgId && c.year === year) : undefined
  const annualPeriod = periods.find((p) => p.type === 'tahunan' && p.year === year)

  const unitRiskIds = useMemo(() => new Set(unitRisks.map((r) => r.id)), [unitRisks])
  const unitRtps = useMemo(() => rtps.filter((t) => unitRiskIds.has(t.riskId)), [rtps, unitRiskIds])
  const unitAttachments = useMemo(
    () => attachments.filter((a) => unitRiskIds.has(a.riskId)),
    [attachments, unitRiskIds],
  )

  const fraudRisks = useMemo(
    () => unitRisks.filter((r) => isFraud(r.category, r.fraudIndicator)),
    [unitRisks],
  )
  const fraudWithoutRtp = useMemo(
    () => fraudRisks.filter((r) => !unitRtps.some((t) => t.riskId === r.id)),
    [fraudRisks, unitRtps],
  )

  const needsTreatmentRisks = useMemo(
    () =>
      unitRisks.filter((r) => {
        const lvl = (r.residual ?? r.inherent)?.level
        return (lvl && ['Sangat Tinggi', 'Tinggi', 'Sedang'].includes(lvl)) || isFraud(r.category, r.fraudIndicator)
      }),
    [unitRisks],
  )

  const checklistEvaluation = useMemo(
    () => [
      {
        label: 'Konteks manajemen risiko lengkap',
        ok: !!context && !!context.strategicObjective.trim() && !!context.businessProcess.trim(),
        href: '/unit/konteks',
      },
      {
        label: 'Pernyataan risiko terstruktur (peristiwa, penyebab, dampak)',
        ok: unitRisks.length > 0 && unitRisks.every((r) => r.event.trim() && r.cause.trim() && r.impactDesc.trim()),
        href: '/unit/risk-register',
      },
      {
        label: 'Penilaian inheren & residual menggunakan matriks resmi',
        ok: unitRisks.length > 0 && unitRisks.every((r) => !!r.inherent && !!r.residual),
        href: '/unit/analisis',
      },
      {
        label: 'Evaluasi dan keputusan perlakuan terisi',
        ok: unitRisks.length > 0 && unitRisks.every((r) => !!r.evaluation),
        href: '/unit/evaluasi',
      },
      {
        label: 'RTP tersedia untuk risiko yang memerlukan perlakuan',
        ok:
          needsTreatmentRisks.length === 0 ||
          needsTreatmentRisks.every((r) => unitRtps.some((t) => t.riskId === r.id)),
        href: '/unit/rtp',
      },
      {
        label: 'Risiko fraud memiliki mitigasi (zero tolerance)',
        ok: fraudWithoutRtp.length === 0,
        href: '/unit/rtp',
      },
      {
        label: 'Bukti pendukung monitoring dilampirkan',
        ok: unitAttachments.length > 0,
        href: '/unit/monitoring',
      },
    ],
    [context, unitRisks, needsTreatmentRisks, unitRtps, fraudWithoutRtp, unitAttachments],
  )

  if (!ready || !user) return null

  const canSubmit = SUBMITTABLE.includes(status) && unitRisks.length > 0 && fraudWithoutRtp.length === 0
  const byLevel = LEVEL_ORDER.map((lvl) => ({
    level: lvl,
    count: unitRisks.filter((r) => (r.residual ?? r.inherent)?.level === lvl).length,
  }))

  const handleSubmit = async () => {
    setSubmitting(true)
    const res = await submitReport(user.orgId, year)
    setSubmitting(false)
    setConfirmOpen(false)
    if (!res.ok) {
      toast.error(res.message ?? 'Laporan belum dapat diajukan')
      return
    }
    toast.success(
      status === 'Perlu Revisi'
        ? 'Laporan divisi berhasil diajukan ulang ke Bagian Litbang'
        : 'Laporan divisi berhasil diajukan ke Bagian Litbang',
    )
  }

  const exportSummary = () => {
    downloadCsv(
      `laporan-divisi-${year}.csv`,
      ['No. Risiko', 'Kategori', 'Peristiwa', 'Skor Inheren', 'Skor Residual', 'Jumlah RTP', 'Pemilik'],
      unitRisks.map((r) => [
        r.number,
        r.category,
        r.event,
        r.inherent ? `${r.inherent.score} (${r.inherent.level})` : '-',
        r.residual ? `${r.residual.score} (${r.residual.level})` : '-',
        unitRtps.filter((t) => t.riskId === r.id).length,
        r.owner,
      ]),
    )
    logExport(`Laporan Divisi ${orgName(user.orgId)} ${year} (${unitRisks.length} risiko)`)
    toast.success('Ringkasan laporan divisi diekspor ke CSV')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Laporan Divisi"
        description={`Pengajuan dan status pemeriksaan laporan manajemen risiko ${orgName(user.orgId)} – Periode ${year}`}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={exportSummary}>
              <Download /> Ekspor CSV
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer /> Cetak
            </Button>
            {SUBMITTABLE.includes(status) && (
              <Button
                className="bg-brand-gradient"
                disabled={!canSubmit || submitting}
                onClick={() => setConfirmOpen(true)}
              >
                {submitting ? <Loader2 className="animate-spin" /> : <Send />}
                {status === 'Perlu Revisi' ? 'Ajukan Ulang Laporan' : 'Ajukan Laporan'}
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-3 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-sky">Status Pelaporan Periode {year}</span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xl font-semibold">{status}</span>
            <ReportStatusBadge status={status} />
          </div>
          <p className="text-xs leading-relaxed text-primary-foreground/80">
            {report?.submittedAt
              ? `Terakhir diajukan pada ${formatDateTime(report.submittedAt)}`
              : 'Laporan belum diajukan. Lengkapi seluruh komponen risiko sebelum mengajukan.'}
            {annualPeriod?.deadline ? ` · Batas pengajuan: ${formatDate(annualPeriod.deadline)}` : ''}
          </p>
        </div>
      </div>

      {status === 'Perlu Revisi' && report?.revisionComments && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-risk-t/40 bg-risk-t/10 p-4 text-xs leading-relaxed text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-t" aria-hidden />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-risk-t">Catatan Permintaan Revisi dari Pemeriksa</span>
            <span>{report.revisionComments}</span>
          </div>
        </div>
      )}

      {SUBMITTABLE.includes(status) && unitRisks.length === 0 && (
        <div role="note" className="flex items-start gap-3 rounded-xl border border-sky/40 bg-pale p-4 text-xs leading-relaxed text-navy-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Minimal terdapat satu risiko pada periode {year} sebelum Anda dapat mengajukan laporan divisi.{' '}
            <Link href="/unit/risk-register/baru" className="font-semibold text-brand underline">Tambah risiko sekarang</Link>.
          </span>
        </div>
      )}

      {fraudWithoutRtp.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-risk-st/35 bg-risk-st/8 p-4 text-xs leading-relaxed text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risk-st" aria-hidden />
          <div className="flex flex-col gap-1">
            <span className="font-semibold text-risk-st">Pengajuan diblokir (Zero Tolerance Fraud)</span>
            <span>
              Risiko fraud {fraudWithoutRtp.map((r) => r.number).join(', ')} belum memiliki RTP mitigasi.{' '}
              <Link href="/unit/rtp" className="font-semibold text-brand underline">Lengkapi RTP</Link>.
            </span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard tone="brand" label="Total Risiko" value={unitRisks.length} icon={FileText} />
        <StatCard tone="st" label="Sangat Tinggi" value={byLevel[0].count} />
        <StatCard tone="t" label="Tinggi" value={byLevel[1].count} />
        <StatCard tone="s" label="Sedang" value={byLevel[2].count} />
        <StatCard label="Total RTP" value={unitRtps.length} icon={ClipboardCheck} />
        <StatCard label="Lampiran Bukti" value={unitAttachments.length} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Checklist Kesiapan Pelaporan"
          description="Evaluasi otomatis kelengkapan data divisi sebelum dan saat pemeriksaan"
          bodyClassName="p-0"
        >
          <ul className="divide-y">
            {checklistEvaluation.map((item) => {
              const reviewerChecked = report?.checklist?.[item.label]
              return (
                <li key={item.label} className="flex items-center justify-between gap-3 px-5 py-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    {item.ok ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-risk-r" aria-hidden />
                    ) : (
                      <CircleDashed className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium text-foreground">{item.label}</span>
                      {reviewerChecked !== undefined && (
                        <span className="text-[11px] text-muted-foreground">
                          Verifikasi pemeriksa: {reviewerChecked ? 'Sesuai' : 'Perlu dilengkapi'}
                        </span>
                      )}
                    </div>
                  </div>
                  <Link href={item.href} className="shrink-0 text-[11px] font-medium text-brand hover:underline">
                    Buka
                  </Link>
                </li>
              )
            })}
          </ul>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Ringkasan Pemeriksaan" description="Catatan dari koordinator manajemen risiko (Litbang)">
            <div className="grid gap-4">
              <InfoRow label="Konteks Manajemen Risiko">
                {context ? (context.status === 'diajukan' ? 'Sudah diajukan' : 'Masih draft') : 'Belum diisi'}
              </InfoRow>
              <InfoRow label="Catatan Pemeriksa">
                {report?.reviewerNotes || 'Belum ada catatan pemeriksaan.'}
              </InfoRow>
              <InfoRow label="Komentar Revisi">
                {report?.revisionComments || '-'}
              </InfoRow>
            </div>
          </Panel>

          <Panel title="Riwayat Status Laporan" description="Jejak pengajuan dan pemeriksaan" bodyClassName="p-0">
            <ul className="divide-y">
              {(!report?.history || report.history.length === 0) && (
                <li className="px-5 py-8 text-center text-xs text-muted-foreground">
                  Belum ada riwayat pengajuan atau pemeriksaan untuk periode ini.
                </li>
              )}
              {report?.history.map((h) => (
                <li key={h.id} className="flex items-start gap-3 px-5 py-3 text-xs">
                  <History className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
                  <div className="flex flex-1 flex-col gap-0.5">
                    <span className="font-semibold text-foreground">{h.action}</span>
                    <span className="text-muted-foreground">{h.by} · {formatDateTime(h.ts)}</span>
                    {h.note && <span className="text-foreground/90">{h.note}</span>}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <Panel title={`Daftar Risiko Tercakup (${unitRisks.length})`} bodyClassName="p-0">
        <ul className="divide-y">
          {unitRisks.length === 0 && (
            <li className="px-5 py-8 text-center text-xs text-muted-foreground">
              Belum ada risiko tercatat untuk periode {year}.
            </li>
          )}
          {unitRisks.map((r) => {
            const current = r.residual ?? r.inherent
            return (
              <li key={r.id}>
                <Link
                  href={`/unit/risk-register/${r.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-pale/70"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="font-mono text-xs font-semibold text-brand">{r.number}</span>
                    <span className="truncate text-[13px] font-medium text-foreground">{r.event}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {unitRtps.filter((t) => t.riskId === r.id).length} RTP
                    </span>
                    <RiskLevelBadge level={current?.level} score={current?.score} />
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </Panel>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={status === 'Perlu Revisi' ? 'Ajukan ulang laporan divisi?' : 'Ajukan laporan divisi?'}
        description={`Setelah diajukan, data Risk Register, Analisis, Evaluasi, dan RTP periode ${year} untuk ${orgName(user.orgId)} akan terkunci selama proses pemeriksaan.`}
        confirmLabel={submitting ? 'Mengajukan...' : 'Ya, Ajukan Laporan'}
        onConfirm={handleSubmit}
      />
    </div>
  )
}
