'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileDown, FileText, GitMerge, Loader2, Paperclip, Printer, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { Field, PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { isPhoto, loadDocPhotos } from '@/lib/export/doc-photo'
import { downloadWordDoc } from '@/lib/export/word'
import { formatDateTime, formatMonthOnly, formatRtpMonths } from '@/lib/format'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import { simariApi } from '@/lib/api'
import type { ConsolidationBatch, ConsolidationDocument, ConsolidationGroup, Triwulan } from '@/lib/types'
import { cn } from '@/lib/utils'
import { buildWordBodyHtml, documentNote, UNKNOWN_QUARTER } from '@/components/admin/consolidation-document'

type ConsolidationDisplayStatus = 'Belum Diperiksa' | 'Disetujui' | 'Perlu Revisi'

function toConsolidationDisplayStatus(status: string): ConsolidationDisplayStatus {
  if (status === 'Perlu Revisi') return 'Perlu Revisi'
  if (['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(status)) return 'Disetujui'
  return 'Belum Diperiksa'
}

export function ConsolidationsView() {
  const { ready, year, orgs, risks, rtps, monitoring, attachments, reports, consolidations, createConsolidation, deleteConsolidation, deleteReport, logExport } = useStore()
  const orgName = useOrgName()

  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([])
  const [unitOwnerTitle, setUnitOwnerTitle] = useState('PERUMDA AIR MINUM TIRTA HITA BULELENG')
  const [triwulan, setTriwulan] = useState<Triwulan>('II')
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
        const docCount = attachments.filter((a) => unitRiskIds.has(a.riskId) && isPhoto(a)).length

        if (!rep || rep.status === 'Draft') {
          return null
        }

        const displayStatus = toConsolidationDisplayStatus(rep.status)
        const eligible = ['Disetujui', 'Dikunci', 'Dikonsolidasikan'].includes(rep.status)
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
  }, [reportingUnits, reports, orgs, risks, rtps, monitoring, attachments, year])

  const activePreviewBatch = useMemo(
    () => consolidations.find((c) => c.id === previewBatchId) ?? consolidations[0] ?? null,
    [consolidations, previewBatchId],
  )

  const [preview, setPreview] = useState<ConsolidationDocument | null>(null)
  const [photos, setPhotos] = useState<Record<string, string | null>>({})
  const previewId = activePreviewBatch?.id
  // Batch tanpa arsip mengikuti data terkini, jadi dimuat ulang saat batch berubah.
  useEffect(() => {
    let active = true
    setPreview(null)
    setPhotos({})
    if (previewId) {
      simariApi
        .consolidationDocument(previewId)
        .then(async ({ document }) => {
          if (!active) return
          setPreview(document)
          const loaded = await loadDocPhotos(document)
          if (active) setPhotos(loaded)
        })
        .catch((err) => active && toast.error(err instanceof Error ? err.message : 'Gagal memuat dokumen konsolidasi'))
    }
    return () => {
      active = false
    }
  }, [previewId])
  const previewGroups = preview?.groups ?? []
  const photosLoading = !preview || previewGroups.some((g) => g.docs.some((d) => photos[d.attachmentId] === undefined))

  if (!ready) return null

  const readyCount = eligibleUnits.filter((u) => u.eligible).length
  const consolidatedCount = eligibleUnits.filter((u) => consolidations.some((c) => c.year === year && c.orgIds.includes(u.org.id))).length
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
      const batch = await createConsolidation(year, triwulan, selectedOrgIds, unitOwnerTitle.trim())
      toast.success(`Batch konsolidasi ${batch.id} berhasil dibuat`)
      setSelectedOrgIds([])
      setPreviewBatchId(batch.id)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membuat konsolidasi')
    } finally {
      setCreating(false)
    }
  }

  const exportWordBatch = async (batch: ConsolidationBatch) => {
    let doc: ConsolidationDocument
    try {
      doc = (await simariApi.consolidationDocument(batch.id)).document
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat dokumen konsolidasi')
      return
    }
    const { groups } = doc
    const html = buildWordBodyHtml({ doc, photos: await loadDocPhotos(doc) })
    const period = doc.triwulan ? `Triwulan ${doc.triwulan}` : UNKNOWN_QUARTER
    const filename = `DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN ${period} ${batch.year}${doc.archived ? '' : ' (Rekonstruksi)'}.doc`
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
      cell: (c) => <span className="tabular-nums text-xs font-semibold text-brand">{c.id}</span>,
    },
    {
      key: 'year',
      header: 'Tahun',
      sortValue: (c) => c.year,
      className: 'tabular-nums',
      cell: (c) => c.year,
    },
    {
      key: 'triwulan',
      header: 'Triwulan',
      sortValue: (c) => c.triwulan ?? '',
      cell: (c) => c.triwulan ?? <span className="text-xs text-muted-foreground">{UNKNOWN_QUARTER}</span>,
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
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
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
          <StatCard label="Batch Ditandai" value={flaggedCount} icon={AlertTriangle} hint="Data sumber berubah" />
        </div>

        <Panel
          title={`Persiapan & Pilih Divisi Konsolidasi (${selectedOrgIds.length} dipilih · ${selectedRiskCount} risiko · ${selectedRtpCount} kegiatan)`}
          description="Atur identitas periode dokumen Word dan pilih divisi berstatus Disetujui atau Dikunci untuk dikonsolidasikan"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={readyCount === 0} onClick={selectAllEligible}>
                Pilih Semua Siap
              </Button>
              <Button size="sm" variant="action" disabled={selectedOrgIds.length === 0 || creating} onClick={runConsolidation}>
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
                  onChange={(v) => setTriwulan(v as Triwulan)}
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
                            <Paperclip className="size-3" /> {u.docCount} Foto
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

        <Panel
          title="Riwayat Batch Konsolidasi"
          description={consolidations.length > 1 ? 'Klik baris untuk menampilkan batch tersebut pada pratinjau di bawah' : undefined}
          bodyClassName="p-0">
          <DataTable
            columns={columns}
            rows={consolidations}
            onRowClick={(c) => setPreviewBatchId(c.id)}
            rowClassName={(c) => (consolidations.length > 1 && c.id === activePreviewBatch?.id ? 'bg-pale' : '')}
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
              <Button variant="outline" size="sm" disabled={photosLoading} onClick={() => window.print()}>
                {photosLoading ? <Loader2 className="animate-spin" /> : <Printer />} {photosLoading ? 'Memuat foto...' : 'Cetak / PDF'}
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
          {!!preview?.review.length && (
            <div className="no-print mb-4 rounded-lg border bg-muted/40 p-4 text-xs">
              <p className="font-semibold">Perlu ditinjau ({preview.review.length}), tidak dimasukkan ke dokumen</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {preview.review.map((r, i) => (
                  <li key={i}>{r.orgName}, {r.riskNumber}, {r.type} {r.name}: {r.reason}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="rounded-lg border bg-white p-6 text-black print:border-0 print:p-0">
            <h2 className="font-sans mb-4 text-center text-sm font-bold uppercase tracking-wide">
              DAFTAR PEMANTAUAN KEGIATAN PENGENDALIAN
            </h2>

            <table className="mb-4 w-full max-w-2xl border-collapse text-xs">
              <tbody>
                <tr>
                  <td className="w-48 py-0.5 font-semibold">Nama Unit Pemilik Resiko</td>
                  <td className="py-0.5">: {preview?.unitTitle ?? '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Tahun</td>
                  <td className="py-0.5">: {activePreviewBatch.year}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Triwulan</td>
                  <td className="py-0.5">: {activePreviewBatch.triwulan ?? UNKNOWN_QUARTER}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Keterangan</td>
                  <td className="py-0.5">: {preview ? documentNote(preview) : 'Memuat dokumen...'}</td>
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

            {previewGroups.some((g) => g.docs.length > 0) && (
              <div className="mt-6 flex flex-col gap-6 border-t border-black pt-4 text-xs print:block print:space-y-6">
                {previewGroups
                  .filter((g) => g.docs.length > 0)
                  .map((group) => (
                    <GroupDocs key={group.orgId} group={group} photos={photos} />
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
            ? `Batch ${confirmDeleteBatch.id} (${confirmDeleteBatch.orgIds.map(orgName).join(', ')}) akan dihapus dan status divisi terkait dikembalikan ke status sebelum konsolidasi bila tidak tercakup batch lain.`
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
        group.rows.map(({ no, riskId, event, owner, rtp, realization }) => (
          <tr key={`${riskId}-${rtp?.id ?? 'no-rtp'}`} className="align-top">
            <td className="border border-black px-2 py-1.5 text-center tabular-nums">{no}</td>
            <td className="border border-black px-2 py-1.5">{event}</td>
            <td className="border border-black px-2 py-1.5">{rtp?.description ?? '-'}</td>
            <td className="border border-black px-2 py-1.5">{rtp?.pic || owner || '-'}</td>
            <td className="border border-black px-2 py-1.5 text-center">{rtp?.outputIndicator || 'Laporan'}</td>
            <td className="border border-black px-2 py-1.5 text-center">
              {rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'}
            </td>
            <td className="border border-black px-2 py-1.5 text-center">
              {realization?.actualDate ? formatMonthOnly(realization.actualDate) : '-'}
            </td>
            <td className="border border-black px-2 py-1.5">
              {realization?.obstacles || '-'}
            </td>
          </tr>
        ))
      )}
    </>
  )
}

/** Foto seragam 4:3 (8 x 6 cm di kertas), tiga per baris. */
function GroupDocs({ group, photos }: { group: ConsolidationGroup; photos: Record<string, string | null> }) {
  return (
    <div className="flex flex-col gap-3 print:block print:space-y-3">
      <p className="break-after-avoid font-bold">Dokumentasi {group.orgName}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-[repeat(3,8cm)]">
        {group.docs.map(({ number, caption, attachmentId }) => {
          const src = photos[attachmentId]
          return (
            <figure key={number} className="flex break-inside-avoid flex-col gap-1.5">
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt={caption} className="aspect-[4/3] w-full border border-neutral-300 object-cover" />
              ) : (
                <div
                  className={cn(
                    'flex aspect-[4/3] w-full items-center justify-center border border-neutral-300 text-neutral-600',
                    src === undefined && 'animate-pulse bg-neutral-100',
                  )}
                >
                  {src === null && 'Berkas foto tidak tersedia'}
                </div>
              )}
              <figcaption className="leading-snug">
                <strong className="tabular-nums">{number}</strong> {caption}
              </figcaption>
            </figure>
          )
        })}
      </div>
    </div>
  )
}
