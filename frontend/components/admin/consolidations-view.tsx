'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, GitMerge, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { ReportStatusBadge } from '@/components/shared/badges'
import { DataTable, type Column } from '@/components/shared/data-table'
import { PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { downloadCsv } from '@/lib/export'
import { formatDateTime } from '@/lib/format'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import type { ConsolidationBatch } from '@/lib/types'

export function ConsolidationsView() {
  const { ready, year, orgs, risks, reports, consolidations, createConsolidation, logExport } = useStore()
  const orgName = useOrgName()

  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([])
  const [creating, setCreating] = useState(false)

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit), [orgs])

  const eligibleUnits = useMemo(() => {
    return reportingUnits.map((org) => {
      const rep = reports.find((r) => r.orgId === org.id && r.year === year)
      const scope = descendantIds(orgs, org.id)
      const unitRisks = risks.filter((r) => scope.includes(r.orgId) && r.year === year && r.status !== 'arsip')
      const eligible = !!rep && ['Disetujui', 'Dikunci'].includes(rep.status)
      return {
        org,
        report: rep,
        riskCount: unitRisks.length,
        eligible,
      }
    })
  }, [reportingUnits, reports, orgs, risks, year])

  if (!ready) return null

  const readyCount = eligibleUnits.filter((u) => u.eligible).length
  const consolidatedCount = eligibleUnits.filter((u) => u.report?.status === 'Dikonsolidasikan').length
  const flaggedCount = consolidations.filter((c) => c.flagged).length

  const selectedRiskCount = eligibleUnits
    .filter((u) => selectedOrgIds.includes(u.org.id))
    .reduce((sum, u) => sum + u.riskCount, 0)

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
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat konsolidasi')
    } finally {
      setCreating(false)
    }
  }

  const exportBatch = (batch: ConsolidationBatch) => {
    const scope = new Set(batch.orgIds.flatMap((id) => descendantIds(orgs, id)))
    const batchRisks = risks.filter((r) => scope.has(r.orgId) && r.year === batch.year && r.status !== 'arsip')
    downloadCsv(
      `${batch.id}.csv`,
      ['Batch', 'Tahun', 'No. Risiko', 'Divisi', 'Kategori', 'Peristiwa', 'Inheren', 'Residual', 'Pemilik'],
      batchRisks.map((r) => [
        batch.id,
        batch.year,
        r.number,
        orgName(r.orgId),
        r.category,
        r.event,
        r.inherent ? `${r.inherent.score} (${r.inherent.level})` : '-',
        r.residual ? `${r.residual.score} (${r.residual.level})` : '-',
        r.owner,
      ]),
    )
    logExport(`Ekspor Konsolidasi ${batch.id} (${batchRisks.length} risiko)`)
    toast.success(`Data konsolidasi ${batch.id} diekspor`)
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
      headClassName: 'w-28 text-right',
      className: 'text-right',
      cell: (c) => (
        <Button size="sm" variant="outline" onClick={() => exportBatch(c)}>
          <Download /> Ekspor
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Konsolidasi Laporan"
        description={`Gabungkan laporan divisi yang telah disetujui/dikunci menjadi profil risiko perusahaan – Periode ${year}`}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard tone="brand" label="Siap Konsolidasi" value={readyCount} icon={ShieldCheck} hint="Status Disetujui / Dikunci" />
        <StatCard label="Sudah Dikonsolidasi" value={consolidatedCount} icon={GitMerge} />
        <StatCard label="Total Batch" value={consolidations.length} />
        <StatCard label="Batch Ditandai" value={flaggedCount} icon={AlertTriangle} hint="Berubah setelah dibuka" />
      </div>

      <Panel
        title={`Pilih Divisi untuk Dikonsolidasikan (${selectedOrgIds.length} dipilih · ${selectedRiskCount} risiko)`}
        description="Hanya divisi berstatus Disetujui atau Dikunci yang dapat dimasukkan ke batch baru"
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
        bodyClassName="p-0"
      >
        <ul className="divide-y">
          {eligibleUnits.map((u) => (
            <li key={u.org.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
              <label className="flex flex-1 cursor-pointer items-center gap-3">
                <Checkbox
                  disabled={!u.eligible}
                  checked={selectedOrgIds.includes(u.org.id)}
                  onCheckedChange={(v) => toggleUnit(u.org.id, !!v)}
                />
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">{u.org.name}</span>
                  <span className="text-[11px] text-muted-foreground">{u.riskCount} risiko aktif pada {year}</span>
                </div>
              </label>
              <ReportStatusBadge status={u.report?.status ?? 'Draft'} />
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Riwayat Batch Konsolidasi" bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={consolidations}
          emptyTitle="Belum ada batch konsolidasi"
          emptyDescription="Pilih divisi yang sudah disetujui/dikunci di atas untuk menghasilkan batch konsolidasi perusahaan."
        />
      </Panel>
    </div>
  )
}
