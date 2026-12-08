'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileDown,
  FileText,
  GitMerge,
  Loader2,
  Paperclip,
  Printer,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { evaluateUnitChecklist } from '@/components/risk/unit-report-view'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { downloadWordDoc, escapeHtml } from '@/lib/export'
import { formatDateTime, formatMonthOnly, formatRtpMonths } from '@/lib/format'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import type { Attachment, ConsolidationBatch, MonitoringEntry, Risk, Rtp } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ConsolidationGroup {
  orgId: string
  orgName: string
  rows: {
    no: number
    risk: Risk
    rtp?: Rtp
    latestMon?: MonitoringEntry
  }[]
  attachments: Attachment[]
}

function buildConsolidationGroups({
  orgIds,
  batchYear,
  orgs,
  orgName,
  risks,
  rtps,
  monitoring,
  attachments,
}: {
  orgIds: string[]
  batchYear: number
  orgs: { id: string }[]
  orgName: (id: string) => string
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  attachments: Attachment[]
}): ConsolidationGroup[] {
  return orgIds.map((unitId) => {
    const scope = new Set(descendantIds(orgs as Parameters<typeof descendantIds>[0], unitId))
    const unitRisks = risks.filter((r) => scope.has(r.orgId) && r.year === batchYear && r.status !== 'arsip')
    const rows: ConsolidationGroup['rows'] = []
    let counter = 1

    unitRisks.forEach((risk) => {
      const unitRtps = rtps.filter((t) => t.riskId === risk.id && t.status !== 'Dibatalkan')
      if (unitRtps.length === 0) {
        rows.push({ no: counter++, risk })
      } else {
        unitRtps.forEach((rtp) => {
          const latestMon = monitoring.find((m) => m.rtpId === rtp.id)
          rows.push({ no: counter++, risk, rtp, latestMon })
        })
      }
    })

    const unitRiskIds = new Set(unitRisks.map((r) => r.id))
    const unitAttachments = attachments.filter((a) => scope.has(a.orgId) || unitRiskIds.has(a.riskId))

    return {
      orgId: unitId,
      orgName: orgName(unitId),
      rows,
      attachments: unitAttachments,
    }
  })
}

function buildWordBodyHtml({
  unitOwnerTitle,
  year,
  triwulan,
  groups,
}: {
  unitOwnerTitle: string
  year: number
  triwulan: string
  groups: ConsolidationGroup[]
}) {
  const tableRowsHtml = groups
    .map((group) => {
      const headerRow = `<tr class="section-row"><td colspan="8">${escapeHtml(group.orgName.toUpperCase())}</td></tr>`
      if (group.rows.length === 0) {
        return `${headerRow}<tr><td colspan="8" style="text-align:center;color:#555;">Belum ada data pengendalian risiko</td></tr>`
      }
      const itemRows = group.rows
        .map(({ no, risk, rtp, latestMon }) => {
          const controlDesc = rtp?.description || '-'
          const pic = rtp?.pic || risk.owner || '-'
          const indicator = rtp?.outputIndicator || 'Laporan'
          const targetTime = rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'
          const actualTime = latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'
          const obstacles = latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'

          return `<tr>
            <td style="text-align:center;">${no}</td>
            <td>${escapeHtml(risk.event)}</td>
            <td>${escapeHtml(controlDesc)}</td>
            <td>${escapeHtml(pic)}</td>
            <td style="text-align:center;">${escapeHtml(indicator)}</td>
            <td style="text-align:center;">${escapeHtml(targetTime)}</td>
            <td style="text-align:center;">${escapeHtml(actualTime)}</td>
            <td>${escapeHtml(obstacles)}</td>
          </tr>`
        })
        .join('')
      return `${headerRow}${itemRows}`
    })
    .join('')

  const docsHtml = groups
    .filter((g) => g.attachments.length > 0)
    .map((group) => {
      const items = group.attachments
        .map((att, idx) => `<li>${idx + 1}. ${escapeHtml(att.description || att.name)} (${escapeHtml(att.name)})</li>`)
        .join('')
      return `<div class="doc-section">
        <div class="doc-title">Dokumentasi ${escapeHtml(group.orgName)}</div>
        <ol style="margin:0;padding-left:16pt;">${items}</ol>
      </div>`
    })
    .join('')

  return `
    <h1>DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN</h1>
    <table class="meta-table">
      <tr><td style="width:170pt;font-weight:bold;">Nama Unit Pemilik Resiko</td><td>: ${escapeHtml(unitOwnerTitle)}</td></tr>
      <tr><td style="font-weight:bold;">Tahun</td><td>: ${escapeHtml(year)}</td></tr>
      <tr><td style="font-weight:bold;">Triwulan</td><td>: ${escapeHtml(triwulan)}</td></tr>
    </table>
    <table class="main-table">
      <thead>
        <tr>
          <th style="width:28pt;">No</th>
          <th>Pernyataan Risiko</th>
          <th>Kegiatan Pengendalian</th>
          <th>Penanggung Jawab</th>
          <th style="width:72pt;">Indikator Keluaran</th>
          <th style="width:80pt;">Target Waktu</th>
          <th style="width:80pt;">Realisasi Waktu</th>
          <th>Hambatan / Kendala</th>
        </tr>
        <tr>
          <th class="col-num">1</th>
          <th class="col-num">2</th>
          <th class="col-num">3</th>
          <th class="col-num">4</th>
          <th class="col-num">5</th>
          <th class="col-num">6</th>
          <th class="col-num">7</th>
          <th class="col-num">8</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml || '<tr><td colspan="8" style="text-align:center;">Tidak ada data konsolidasi.</td></tr>'}
      </tbody>
    </table>
    ${docsHtml}
  `
}

type ConsolidationDisplayStatus = 'Belum Diperiksa' | 'Disetujui' | 'Perlu Revisi'

function toConsolidationDisplayStatus(status: string): ConsolidationDisplayStatus {
  if (status === 'Perlu Revisi') return 'Perlu Revisi'
  if (['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)) return 'Disetujui'
  return 'Belum Diperiksa'
}

export function ConsolidationsView() {
  const { ready, year, orgs, risks, rtps, monitoring, attachments, contexts, reports, consolidations, createConsolidation, deleteConsolidation, deleteReport, logExport } = useStore()
  const orgName = useOrgName()

  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([])
  const [unitOwnerTitle, setUnitOwnerTitle] = useState('PERUMDA AIR MINUM TIRTA HITA BULELENG')
  const [triwulan, setTriwulan] = useState<'I' | 'II' | 'III' | 'IV'>('II')
  const [previewBatchId, setPreviewBatchId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [confirmDeleteBatch, setConfirmDeleteBatch] = useState<ConsolidationBatch | null>(null)
  const [confirmDeleteUnitReport, setConfirmDeleteUnitReport] = useState<{ id: string; orgName: string; displayStatus: ConsolidationDisplayStatus } | null>(null)

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit), [orgs])

  const eligibleUnits = useMemo(() => {
    return reportingUnits
      .map((org) => {
        const rep = reports.find((r) => r.orgId === org.id && r.year === year)
        const scope = new Set(descendantIds(orgs, org.id))
        const unitRisks = risks.filter((r) => scope.has(r.orgId) && r.year === year && r.status !== 'arsip')
        const unitRiskIds = new Set(unitRisks.map((r) => r.id))
        const unitRtps = rtps.filter((t) => unitRiskIds.has(t.riskId) && t.status !== 'Dibatalkan')
        const unitRtpIds = new Set(unitRtps.map((t) => t.id))
        const unitMonitoring = monitoring.filter((m) => unitRtpIds.has(m.rtpId))
        const monCount = unitMonitoring.length
        const docCount = attachments.filter((a) => scope.has(a.orgId) || unitRiskIds.has(a.riskId)).length
        const unitContext = contexts.find((c) => c.orgId === org.id && c.year === year)

        const autoChecks = evaluateUnitChecklist({
          context: unitContext,
          unitRisks,
          unitRtps,
          unitMonitoring,
          unitAttachmentsCount: docCount,
        })
        const isComplete = autoChecks.every((c) => c.ok)
        if (!rep || rep.status === 'Draft' || !isComplete) {
          return null
        }

        const displayStatus = toConsolidationDisplayStatus(rep.status)
        const eligible = ['Disetujui', 'Dikunci'].includes(rep.status)
        return {
          org,
          report: rep,
          displayStatus,
          riskCount: unitRisks.length,
          rtpCount: unitRtps.length,
          monCount,
          docCount,
          eligible,
        }
      })
      .filter((u): u is NonNullable<typeof u> => u !== null)
  }, [reportingUnits, reports, orgs, risks, rtps, monitoring, attachments, contexts, year])

  const activePreviewBatch = useMemo(
    () => consolidations.find((c) => c.id === previewBatchId) ?? consolidations[0] ?? null,
    [consolidations, previewBatchId],
  )

  const previewGroups = useMemo(() => {
    if (!activePreviewBatch) return []
    return buildConsolidationGroups({
      orgIds: activePreviewBatch.orgIds,
      batchYear: activePreviewBatch.year,
      orgs,
      orgName,
      risks,
      rtps,
      monitoring,
      attachments,
    })
  }, [activePreviewBatch, orgs, orgName, risks, rtps, monitoring, attachments])

  if (!ready) return null

  const readyCount = eligibleUnits.filter((u) => u.eligible).length
  const consolidatedCount = eligibleUnits.filter((u) => u.report?.status === 'Dikonsolidasikan').length
  const flaggedCount = consolidations.filter((c) => c.flagged).length

  const selectedRiskCount = eligibleUnits
    .filter((u) => selectedOrgIds.includes(u.org.id))
    .reduce((sum, u) => sum + u.riskCount, 0)

  const selectedRtpCount = eligibleUnits
    .filter((u) => selectedOrgIds.includes(u.org.id))
    .reduce((sum, u) => sum + u.rtpCount, 0)

  const toggleUnit = (orgId: string, checked: boolean) => {
    setSelectedOrgIds((prev) => (checked ? [...new Set([...prev, orgId])] : prev.filter((id) => id !== orgId)))
  }

  const selectAllEligible = () => {
    const ids = eligibleUnits.filter((u) => u.eligible).map((u) => u.org.id)
    setSelectedOrgIds(ids)
  }

  const runConsolidation = async () => {
    if (selectedOrgIds.length === 0) {
      toast.error('Pilih minimal satu divisi yang sudah disetujui/dikunci.')
      return
    }
    setCreating(true)
    try {
      const batch = await createConsolidation(year, selectedOrgIds, selectedRiskCount)
      toast.success(`Batch konsolidasi ${batch.id} berhasil dibuat`)
      setSelectedOrgIds([])
      setPreviewBatchId(batch.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat konsolidasi')
    } finally {
      setCreating(false)
    }
  }

  const exportWordBatch = (batch: ConsolidationBatch) => {
    const groups = buildConsolidationGroups({
      orgIds: batch.orgIds,
      batchYear: batch.year,
      orgs,
      orgName,
      risks,
      rtps,
      monitoring,
      attachments,
    })
    const html = buildWordBodyHtml({
      unitOwnerTitle: unitOwnerTitle.trim() || 'PERUMDA AIR MINUM TIRTA HITA BULELENG',
      year: batch.year,
      triwulan,
      groups,
    })
    const filename = `DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN Triwulan ${triwulan} ${batch.year}.doc`
    downloadWordDoc(filename, html)
    const rowCount = groups.reduce((acc, g) => acc + g.rows.length, 0)
    logExport(`Ekspor Word Konsolidasi ${batch.id} (${rowCount} baris kegiatan)`)
    toast.success(`Dokumen Word "${filename}" berhasil diunduh`)
  }

  const columns: Column<ConsolidationBatch>[] = [
    {
      key: 'id',
      header: 'ID Batch',
      sortValue: (c) => c.id,
      cell: (c) => <span className="font-mono text-xs font-semibold text-brand">{c.id}</span>,
    },
    {
      key: 'year',
      header: 'Tahun',
      sortValue: (c) => c.year,
      className: 'tabular-nums',
      cell: (c) => c.year,
    },
    {
      key: 'scope',
      header: 'Cakupan',
      cell: (c) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="font-medium">{c.orgIds.length} divisi · {c.riskCount} risiko</span>
          <span className="line-clamp-1 text-[11px] text-muted-foreground">{c.orgIds.map(orgName).join(', ')}</span>
        </div>
      ),
    },
    {
      key: 'meta',
      header: 'Dibuat Oleh',
      sortValue: (c) => c.generatedAt,
      cell: (c) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span>{c.by}</span>
          <span className="text-[11px] text-muted-foreground">{formatDateTime(c.generatedAt)}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Integritas',
      cell: (c) =>
        c.flagged ? (
          <div className="flex flex-col gap-0.5">
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-risk-st/12 px-2.5 py-0.5 text-[11px] font-medium text-risk-st">
              <AlertTriangle className="size-3" /> Perlu Rekonsolidasi
            </span>
            {c.flagReason && <span className="text-[11px] text-muted-foreground">{c.flagReason}</span>}
          </div>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-risk-r/15 px-2.5 py-0.5 text-[11px] font-medium text-risk-r">
            <CheckCircle2 className="size-3" /> Sinkron
          </span>
        ),
    },
    {
      key: 'act',
      header: '',
      headClassName: 'w-72 text-right',
      className: 'text-right whitespace-nowrap',
      cell: (c) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            size="sm"
            variant={activePreviewBatch?.id === c.id ? 'default' : 'outline'}
            onClick={() => setPreviewBatchId(c.id)}
          >
            <Eye /> Pratinjau
          </Button>
          <Button size="sm" variant="outline" onClick={() => exportWordBatch(c)}>
            <FileDown /> Unduh Word
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            aria-label={`Hapus batch ${c.id}`}
            onClick={() => setConfirmDeleteBatch(c)}
          >
            <Trash2 /> Hapus
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-col gap-6">
        <PageHeader
          title="Konsolidasi Laporan"
          description={`Gabungkan laporan divisi yang telah disetujui/dikunci dan hasilkan Daftar Pemantauan Kegiatan Pengendalian (Word) – Periode ${year}`}
        />

        <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard tone="brand" label="Siap Konsolidasi" value={readyCount} icon={ShieldCheck} hint="Status Disetujui / Dikunci" />
          <StatCard label="Sudah Dikonsolidasikan" value={consolidatedCount} icon={GitMerge} />
          <StatCard label="Total Batch" value={consolidations.length} icon={FileText} />
          <StatCard label="Batch Ditandai" value={flaggedCount} icon={AlertTriangle} hint="Berubah setelah dibuka" />
        </div>

        <Panel
          title={`Persiapan & Pilih Divisi Konsolidasi (${selectedOrgIds.length} dipilih · ${selectedRiskCount} risiko · ${selectedRtpCount} kegiatan)`}
          description="Atur identitas periode dokumen Word dan pilih divisi berstatus Disetujui atau Dikunci untuk dikonsolidasikan"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={readyCount === 0} onClick={selectAllEligible}>
                Pilih Semua Siap
              </Button>
              <Button size="sm" className="bg-brand-gradient" disabled={selectedOrgIds.length === 0 || creating} onClick={runConsolidation}>
                {creating ? <Loader2 className="animate-spin" /> : <GitMerge />} Buat Batch Konsolidasi
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-5">
            <div className="grid gap-4 rounded-xl border bg-muted/35 p-4 md:grid-cols-[1fr_180px]">
              <Field label="Nama Unit Pemilik Resiko (Header Word)" htmlFor="con-unit-title">
                <Input
                  id="con-unit-title"
                  value={unitOwnerTitle}
                  onChange={(e) => setUnitOwnerTitle(e.target.value)}
                  placeholder="PERUMDA AIR MINUM TIRTA HITA BULELENG"
                />
              </Field>
              <Field label="Triwulan" htmlFor="con-tw">
                <SimpleSelect
                  id="con-tw"
                  value={triwulan}
                  onChange={(v) => setTriwulan(v as 'I' | 'II' | 'III' | 'IV')}
                  options={[
                    { value: 'I', label: 'Triwulan I' },
                    { value: 'II', label: 'Triwulan II' },
                    { value: 'III', label: 'Triwulan III' },
                    { value: 'IV', label: 'Triwulan IV' },
                  ]}
                />
              </Field>
            </div>

            <div className="grid gap-2.5 md:grid-cols-2">
              {eligibleUnits.map((u) => {
                const checked = selectedOrgIds.includes(u.org.id)
                const reportId = u.report?.id ?? `rep-${u.org.id}-${year}`
                return (
                  <div
                    key={u.org.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-xs transition-colors ${
                      checked ? 'border-brand bg-pale/60' : 'bg-card'
                    }`}
                  >
                    <label className={`flex flex-1 items-start gap-3 ${u.eligible ? 'cursor-pointer' : 'opacity-75'}`}>
                      <Checkbox
                        className="mt-0.5"
                        disabled={!u.eligible}
                        checked={checked}
                        onCheckedChange={(v) => toggleUnit(u.org.id, !!v)}
                      />
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-foreground">{u.org.name}</span>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                          <span className="tabular-nums">{u.riskCount} Risiko</span>
                          <span>·</span>
                          <span className="tabular-nums">{u.rtpCount} Kegiatan</span>
                          <span>·</span>
                          <span className="tabular-nums">{u.monCount} Realisasi</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5 tabular-nums">
                            <Paperclip className="size-3" /> {u.docCount} Lampiran
                          </span>
                        </div>
                      </div>
                    </label>
                    <div className="flex flex-col items-end gap-1.5">
                      <span
                        className={cn(
                          'inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                          u.displayStatus === 'Disetujui'
                            ? 'bg-risk-r/15 text-risk-r'
                            : u.displayStatus === 'Perlu Revisi'
                              ? 'bg-risk-t/15 text-risk-t'
                              : 'bg-accent text-accent-foreground',
                        )}
                      >
                        {u.displayStatus}
                      </span>
                      <div className="flex items-center gap-2">
                        <Link href={`/admin/pemeriksaan/${reportId}`} className="text-[11px] font-medium text-brand hover:underline">
                          {u.displayStatus === 'Belum Diperiksa' ? 'Periksa' : 'Tinjau'}
                        </Link>
                        {u.displayStatus !== 'Disetujui' && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteUnitReport({ id: reportId, orgName: u.org.name, displayStatus: u.displayStatus })}
                            className="text-[11px] font-medium text-destructive hover:underline"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </Panel>

        <Panel title="Riwayat Batch Konsolidasi" bodyClassName="p-0">
          <DataTable
            columns={columns}
            rows={consolidations}
            emptyTitle="Belum ada batch konsolidasi"
            emptyDescription="Pilih divisi yang sudah disetujui/dikunci di atas untuk menghasilkan batch konsolidasi format Word."
          />
        </Panel>
      </div>

      {activePreviewBatch && (
        <Panel
          title={`Pratinjau Dokumen Hasil Konsolidasi – ${activePreviewBatch.id}`}
          description="Format dokumen Word Daftar Pemantauan Kegiatan Pengendalian yang siap diunduh (.doc) atau dicetak"
          className="print:border-0 print:shadow-none"
          actions={
            <div className="no-print flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer /> Cetak
              </Button>
              <Button size="sm" className="bg-brand-gradient" onClick={() => exportWordBatch(activePreviewBatch)}>
                <FileDown /> Unduh Word (.doc)
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmDeleteBatch(activePreviewBatch)}
              >
                <Trash2 /> Hapus
              </Button>
            </div>
          }
        >
          <div className="rounded-lg border bg-white p-6 text-black print:border-0 print:p-0">
            <h2 className="mb-4 text-center text-sm font-bold uppercase tracking-wide">
              DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN
            </h2>

            <table className="mb-4 w-full max-w-2xl border-collapse text-xs">
              <tbody>
                <tr>
                  <td className="w-48 py-0.5 font-semibold">Nama Unit Pemilik Resiko</td>
                  <td className="py-0.5">: {unitOwnerTitle || 'PERUMDA AIR MINUM TIRTA HITA BULELENG'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Tahun</td>
                  <td className="py-0.5">: {activePreviewBatch.year}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Triwulan</td>
                  <td className="py-0.5">: {triwulan}</td>
                </tr>
              </tbody>
            </table>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-black text-[11px]">
                <thead>
                  <tr className="bg-[#d9e1f2] text-center font-bold">
                    <th className="w-10 border border-black px-2 py-1.5">No</th>
                    <th className="min-w-[160px] border border-black px-2 py-1.5">Pernyataan Risiko</th>
                    <th className="min-w-[180px] border border-black px-2 py-1.5">Kegiatan Pengendalian</th>
                    <th className="w-36 border border-black px-2 py-1.5">Penanggung Jawab</th>
                    <th className="w-24 border border-black px-2 py-1.5">Indikator Keluaran</th>
                    <th className="w-28 border border-black px-2 py-1.5">Target Waktu</th>
                    <th className="w-28 border border-black px-2 py-1.5">Realisasi Waktu</th>
                    <th className="min-w-[150px] border border-black px-2 py-1.5">Hambatan / Kendala</th>
                  </tr>
                  <tr className="bg-[#edf2f8] text-center text-[10px] font-bold">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <th key={n} className="border border-black px-1 py-1">{n}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewGroups.map((group) => (
                    <GroupRows key={group.orgId} group={group} />
                  ))}
                </tbody>
              </table>
            </div>

            {previewGroups.some((g) => g.attachments.length > 0) && (
              <div className="mt-6 flex flex-col gap-4 border-t border-black pt-4 text-xs">
                {previewGroups
                  .filter((g) => g.attachments.length > 0)
                  .map((group) => (
                    <div key={group.orgId} className="flex flex-col gap-1.5">
                      <span className="font-bold">Dokumentasi {group.orgName}</span>
                      <ol className="list-inside list-decimal space-y-1 pl-1">
                        {group.attachments.map((att) => (
                          <li key={att.id}>
                            {att.description || att.name}{' '}
                            {att.url ? (
                              <a href={att.url} target="_blank" rel="noreferrer" className="text-brand underline">
                                ({att.name})
                              </a>
                            ) : (
                              <span className="text-neutral-600">({att.name})</span>
                            )}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </Panel>
      )}

      <ConfirmDialog
        open={!!confirmDeleteBatch}
        onOpenChange={(o) => !o && setConfirmDeleteBatch(null)}
        title="Hapus batch konsolidasi?"
        description={
          confirmDeleteBatch
            ? `Batch ${confirmDeleteBatch.id} (${confirmDeleteBatch.orgIds.map(orgName).join(', ')}) akan dihapus dan status divisi terkait dikembalikan menjadi "Disetujui" agar dapat dikonsolidasikan ulang.`
            : ''
        }
        confirmLabel="Ya, Hapus Batch"
        destructive
        onConfirm={async () => {
          if (!confirmDeleteBatch) return
          const deleting = confirmDeleteBatch
          try {
            await deleteConsolidation(deleting.id)
            if (previewBatchId === deleting.id) {
              setPreviewBatchId(null)
            }
            toast.success(`Batch ${deleting.id} dihapus. Divisi terkait kini dapat dikonsolidasikan ulang.`)
            setConfirmDeleteBatch(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus batch konsolidasi')
          }
        }}
      />

      <ConfirmDialog
        open={!!confirmDeleteUnitReport}
        onOpenChange={(o) => !o && setConfirmDeleteUnitReport(null)}
        title="Hapus laporan divisi?"
        description={
          confirmDeleteUnitReport
            ? `Laporan ${confirmDeleteUnitReport.orgName} periode ${year} (${confirmDeleteUnitReport.displayStatus}) akan dihapus sehingga divisi dapat mengajukan ulang.`
            : ''
        }
        confirmLabel="Ya, Hapus Laporan"
        destructive
        onConfirm={async () => {
          if (!confirmDeleteUnitReport) return
          try {
            await deleteReport(confirmDeleteUnitReport.id)
            toast.success(`Laporan ${confirmDeleteUnitReport.orgName} berhasil dihapus`)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal menghapus laporan')
          } finally {
            setConfirmDeleteUnitReport(null)
          }
        }}
      />
    </div>
  )
}

function GroupRows({ group }: { group: ConsolidationGroup }) {
  return (
    <>
      <tr className="bg-[#f2f4f8] font-bold uppercase">
        <td colSpan={8} className="border border-black px-2.5 py-1.5">
          {group.orgName}
        </td>
      </tr>
      {group.rows.length === 0 ? (
        <tr>
          <td colSpan={8} className="border border-black px-3 py-2 text-center italic text-neutral-500">
            Belum ada data kegiatan pengendalian
          </td>
        </tr>
      ) : (
        group.rows.map(({ no, risk, rtp, latestMon }) => (
          <tr key={`${risk.id}-${rtp?.id ?? 'no-rtp'}`} className="align-top">
            <td className="border border-black px-2 py-1.5 text-center tabular-nums">{no}</td>
            <td className="border border-black px-2 py-1.5">{risk.event}</td>
            <td className="border border-black px-2 py-1.5">{rtp?.description ?? '-'}</td>
            <td className="border border-black px-2 py-1.5">{rtp?.pic || risk.owner || '-'}</td>
            <td className="border border-black px-2 py-1.5 text-center">{rtp?.outputIndicator || 'Laporan'}</td>
            <td className="border border-black px-2 py-1.5 text-center">
              {rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'}
            </td>
            <td className="border border-black px-2 py-1.5 text-center">
              {latestMon?.actualDate ? formatMonthOnly(latestMon.actualDate) : '-'}
            </td>
            <td className="border border-black px-2 py-1.5">
              {latestMon?.obstacles && latestMon.obstacles !== '-' ? latestMon.obstacles : '-'}
            </td>
          </tr>
        ))
      )}
    </>
  )
}
