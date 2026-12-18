'use client'

import { isYearNotOpened } from '@/lib/recap'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Archive, ChevronLeft, ChevronRight, Copy, Download, Eye, FileWarning, Lock, MoreHorizontal, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader, Panel, ReadOnlyNote } from '@/components/shared/page-header'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { SimpleSelect } from '@/components/shared/simple-select'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DivisionSummary, type DivisionSummaryRow } from '@/components/admin/division-summary'
import { RiskProgress, useRiskStages } from '@/components/register/risk-progress'
import { LEVEL_ORDER, RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import { downloadCsv } from '@/lib/export/csv'
import type { Risk } from '@/lib/types'

const PAGE_SIZE = 10

type SortKey = 'nomor' | 'skor' | 'belum-lengkap'

export function treatmentStatusOf(risk: Risk, rtps: { riskId: string; status: string }[]) {
  const list = rtps.filter((t) => t.riskId === risk.id && t.status !== 'Dibatalkan')
  if (list.length === 0) return 'Belum Ada RTP' as const
  if (list.some((t) => t.status === 'Terlambat')) return 'Terlambat' as const
  if (list.every((t) => t.status === 'Selesai')) return 'Selesai' as const
  if (list.some((t) => t.status === 'Berjalan' || t.status === 'Selesai')) return 'Berjalan' as const
  return 'Belum Dimulai' as const
}

export function RiskRegisterList({ mode }: { mode: 'unit' | 'company' }) {
  const { risks, rtps, orgs, year, periods, scopeOrgIds, user, isLocked, monitoring, incidents, attachments, archiveRisk, deleteRisk, duplicateRisk, logExport } = useStore()
  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit && o.active).map((o) => o.id), [orgs])
  const orgName = useOrgName()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [level, setLevel] = useState('all')
  const [status, setStatus] = useState('aktif-draft')
  const [unit, setUnit] = useState('all')
  const [condition, setCondition] = useState<'all' | 'terlambat' | 'belum-lengkap'>('all')
  const [sort, setSort] = useState<SortKey>('nomor')
  const stagesOf = useRiskStages()
  const [confirm, setConfirm] = useState<{ type: 'archive' | 'delete'; risk: Risk } | null>(null)
  const base = mode === 'company' ? '/admin' : '/unit'
  const locked = mode === 'unit' && user ? isLocked(user.orgId, year) : false

  const unitIds = useMemo(() => (unit === 'all' ? null : new Set(descendantIds(orgs, unit))), [unit, orgs])
  const matching = useMemo(
    () =>
      risks.filter((r) => {
        if (!scopeOrgIds.includes(r.orgId) || r.year !== year) return false
        if (unitIds && !unitIds.has(r.orgId)) return false
        if (category !== 'all' && r.category !== category) return false
        const lvl = (r.residual ?? r.inherent)?.level
        if (level !== 'all' && lvl !== level) return false
        if (status === 'aktif-draft' && r.status === 'arsip') return false
        if (status !== 'aktif-draft' && status !== 'all' && r.status !== status) return false
        if (q) {
          const s = q.toLowerCase()
          return [r.number, r.objective, r.businessProcess, r.event, r.cause || r.rca?.rootCause || '', r.impactDesc, r.stakeholders, r.fraudScenario ?? '', r.owner].some((v) =>
            v.toLowerCase().includes(s),
          )
        }
        return true
      }),
    [risks, scopeOrgIds, year, unitIds, category, level, status, q],
  )
  const isLate = (r: Risk) => treatmentStatusOf(r, rtps) === 'Terlambat'
  const isIncomplete = (r: Risk) => r.status !== 'arsip' && stagesOf(r).some((s) => !s.done)
  const filtered =
    condition === 'all' ? matching : matching.filter((r) => (condition === 'terlambat' ? isLate(r) : isIncomplete(r)))

  const divisionRows: DivisionSummaryRow[] =
    mode === 'company'
      ? reportingUnits.map((id) => {
          const ids = new Set(descendantIds(orgs, id))
          const own = risks.filter((r) => ids.has(r.orgId) && r.year === year && r.status !== 'arsip')
          const late = own.filter(isLate).length
          const incomplete = own.filter(isIncomplete).length
          const high = own.filter((r) => ['Sedang', 'Tinggi', 'Sangat Tinggi'].includes((r.residual ?? r.inherent)?.level ?? '')).length
          return {
            orgId: id,
            name: orgName(id),
            empty: own.length === 0 ? 'Belum mengisi' : undefined,
            values: [own.length, high, incomplete, late],
            late,
            incomplete,
          }
        })
      : []

  const scoreOf = (r: Risk) => (r.residual ?? r.inherent)?.score ?? 0
  const doneOf = (r: Risk) => stagesOf(r).filter((s) => s.done).length
  const rows =
    sort === 'skor'
      ? [...filtered].sort((a, b) => scoreOf(b) - scoreOf(a))
      : sort === 'belum-lengkap'
        ? filtered
            .map((r) => ({ r, done: doneOf(r) }))
            .sort((a, b) => a.done - b.done)
            .map(({ r }) => r)
        : [...filtered].sort((a, b) => a.number.localeCompare(b.number, 'id', { numeric: true }))

  // Halaman kembali ke awal setiap kali filter atau urutan berubah.
  const viewKey = [q, category, level, status, unit, condition, sort, year].join('|')
  const [paging, setPaging] = useState({ key: viewKey, page: 0 })
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = paging.key === viewKey ? Math.min(paging.page, pages - 1) : 0
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const goTo = (next: number) => {
    setPaging({ key: viewKey, page: next })
    window.scrollTo({ top: 0 })
  }

  const relatedSummary = (riskId: string) => {
    const rtpIds = new Set(rtps.filter((t) => t.riskId === riskId).map((t) => t.id))
    const parts = [
      [rtpIds.size, 'RTP'],
      [monitoring.filter((m) => rtpIds.has(m.rtpId)).length, 'catatan monitoring'],
      [incidents.filter((i) => i.riskId === riskId).length, 'catatan kejadian'],
      [attachments.filter((a) => a.riskId === riskId).length, 'lampiran'],
    ] as const
    const list = parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`)
    return list.length > 0 ? ` Ikut terhapus: ${list.join(', ')}.` : ''
  }

  const exportCsv = () => {
    downloadCsv(
      `risk-register-${year}.csv`,
      [
        'No',
        'Nomor Risiko',
        'Sasaran/Proses Bisnis',
        'Unit/Bagian',
        'Kategori Risiko',
        'Pernyataan Risiko',
        'Sebab',
        'UC/C',
        'Dampak (Pihak yang Terkena)',
        'Skenario Fraud',
        'Inheren',
        'Residual',
        'Status Perlakuan',
      ],
      rows.map((r, idx) => [
        idx + 1,
        r.number,
        r.businessProcess || r.objective,
        r.owner || orgName(r.orgId),
        r.category,
        r.event,
        r.cause || r.rca?.rootCause || '-',
        r.causeType,
        [r.impactDesc, r.stakeholders ? `Pihak terkena: ${r.stakeholders}` : ''].filter(Boolean).join(' · '),
        r.fraudScenario || '-',
        r.inherent ? `${r.inherent.score} (${r.inherent.level})` : '-',
        r.residual ? `${r.residual.score} (${r.residual.level})` : '-',
        treatmentStatusOf(r, rtps),
      ]),
    )
    logExport(`Risk Register ${year} (${rows.length} risiko)`)
    toast.success('Risk register diekspor ke CSV')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={mode === 'company' ? 'Seluruh Risk Register' : 'Risk Register'}
        description={mode === 'company' ? `Daftar identifikasi risiko seluruh divisi – Periode ${year}` : `Daftar identifikasi risiko divisi Anda – Periode ${year}`}
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}><Download /> Ekspor CSV</Button>
            {mode === 'unit' && (
              locked ? (
                <Button disabled><Lock /> Periode terkunci</Button>
              ) : (
                <Button render={<Link href="/unit/risk-register/baru" />} className="bg-brand-gradient"><Plus /> Tambah Risiko</Button>
              )
            )}
          </>
        }
      />

      {mode === 'company' && <ReadOnlyNote />}

      {locked && !isYearNotOpened(periods, year) && (
        <p className="rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          {`Data periode ${year} hanya dapat dibaca karena laporan sudah diajukan/disetujui atau periode sudah ditutup. Hubungi Super Admin untuk membuka kembali bila perlu perubahan.`}
        </p>
      )}

      {mode === 'company' && (
        <DivisionSummary
          columns={[
            { label: 'Risiko' },
            { label: 'Sedang ke atas' },
            { label: 'Belum lengkap', tone: 'warn' },
            { label: 'RTP terlambat', tone: 'danger' },
          ]}
          rows={divisionRows}
          selected={unit}
          onSelect={setUnit}
          targetId="daftar-risiko"
        />
      )}

      <div id="daftar-risiko" className="scroll-mt-20">
      <Panel bodyClassName="p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nomor, sasaran/proses bisnis, pernyataan risiko, sebab, dampak, atau unit..."
              className="pl-9"
              aria-label="Cari risiko"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            {mode === 'company' && (
              <SimpleSelect
                ariaLabel="Filter divisi"
                className="w-full sm:w-48"
                value={unit}
                onChange={setUnit}
                options={[{ value: 'all', label: 'Semua divisi' }, ...reportingUnits.map((id) => ({ value: id, label: orgName(id) }))]}
              />
            )}
            <SimpleSelect ariaLabel="Filter kategori" className="w-full sm:w-44" value={category} onChange={setCategory} options={[{ value: 'all', label: 'Semua kategori' }, ...RISK_CATEGORIES]} />
            <SimpleSelect ariaLabel="Filter tingkat risiko" className="w-full sm:w-40" value={level} onChange={setLevel} options={[{ value: 'all', label: 'Semua tingkat' }, ...LEVEL_ORDER]} />
            <SimpleSelect
              ariaLabel="Filter kondisi"
              className="w-full sm:w-40"
              value={condition}
              onChange={(v) => setCondition(v as typeof condition)}
              options={[
                { value: 'all', label: 'Semua kondisi' },
                { value: 'belum-lengkap', label: 'Belum lengkap' },
                { value: 'terlambat', label: 'RTP terlambat' },
              ]}
            />
            <SimpleSelect
              ariaLabel="Filter status"
              className="w-full sm:w-36"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'aktif-draft', label: 'Aktif & draft' },
                { value: 'aktif', label: 'Aktif' },
                { value: 'draft', label: 'Draft' },
                { value: 'arsip', label: 'Arsip' },
                { value: 'all', label: 'Semua' },
              ]}
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
          <span><strong className="text-foreground tabular-nums">{rows.length}</strong> risiko</span>
          <div className="flex items-center gap-2">
            <span className="shrink-0">Urutkan</span>
            <SimpleSelect
              ariaLabel="Urutkan risiko"
              size="sm"
              className="w-44"
              value={sort}
              onChange={(v) => setSort(v as SortKey)}
              options={[
                { value: 'nomor', label: 'Nomor risiko' },
                { value: 'skor', label: 'Skor tertinggi' },
                { value: 'belum-lengkap', label: 'Belum lengkap dulu' },
              ]}
            />
          </div>
        </div>
      </Panel>
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
          <FileWarning className="size-8 text-muted-foreground/60" aria-hidden />
          <p className="text-sm font-semibold text-foreground">Belum ada risiko</p>
          <p className="max-w-md text-xs text-muted-foreground">{mode === 'unit' ? 'Ubah filter pencarian atau tambahkan identifikasi risiko baru untuk periode ini.' : 'Belum ada risiko yang cocok dengan filter pada periode ini.'}</p>
          {mode === 'unit' && !locked && (
            <Button render={<Link href="/unit/risk-register/baru" />} className="mt-2 bg-brand-gradient" size="sm">
              <Plus /> Tambah Risiko
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div key={`${sort}-${page}`} className="animate-stagger flex flex-col gap-3">
            {visible.map((r) => {
              const basis = r.residual ?? r.inherent
              return (
                <article
                  key={r.id}
                  onClick={() => router.push(`${base}/risk-register/${r.id}`)}
                  className="card-interactive group flex cursor-pointer flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs hover:border-brand/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {mode === 'company' && <span className="text-[13px] font-semibold text-foreground">{orgName(r.orgId)}</span>}
                        <span className="font-semibold tabular-nums text-brand">{r.number}</span>
                        <span>{r.category}</span>
                        {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
                        {r.status !== 'aktif' && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium capitalize">{r.status}</span>
                        )}
                        {isLate(r) && <RtpStatusBadge status="Terlambat" />}
                      </span>
                      <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground group-hover:text-brand">
                        {r.event || <span className="italic text-muted-foreground">Belum ada pernyataan risiko</span>}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-start gap-1" onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-col items-end gap-1">
                        <RiskLevelBadge level={basis?.level} score={basis?.score} />
                        {basis && <span className="text-[11px] text-muted-foreground">{r.residual ? 'Residual' : 'Inheren'}</span>}
                      </div>
                      {mode === 'unit' && (
                        <DropdownMenu>
                          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Aksi untuk ${r.number}`} />}>
                            <MoreHorizontal />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => router.push(`${base}/risk-register/${r.id}`)}><Eye /> Lihat detail</DropdownMenuItem>
                            {mode === 'unit' && !locked && (
                              <>
                                <DropdownMenuItem
                                  onClick={async () => {
                                    try {
                                      const c = await duplicateRisk(r.id)
                                      if (c) toast.success(`Risiko diduplikasi sebagai ${c.number}`)
                                    } catch (err) {
                                      toast.error(err instanceof Error ? err.message : 'Gagal menduplikasi risiko')
                                    }
                                  }}
                                >
                                  <Copy /> Duplikasi
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {r.status === 'aktif' && (
                                  <DropdownMenuItem onClick={() => setConfirm({ type: 'archive', risk: r })}><Archive /> Arsipkan</DropdownMenuItem>
                                )}
                                <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ type: 'delete', risk: r })}><Trash2 /> Hapus</DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                  <RiskProgress risk={r} stages={stagesOf(r)} className="border-t pt-3" />
                </article>
              )
            })}
          </div>

          {pages > 1 && (
            <nav aria-label="Halaman daftar risiko" className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, rows.length)} dari {rows.length}
              </span>
              <span className="flex items-center gap-2">
                <Button variant="outline" size="icon-sm" disabled={page === 0} aria-label="Halaman sebelumnya" onClick={() => goTo(page - 1)}><ChevronLeft /></Button>
                <span className="tabular-nums">{page + 1} / {pages}</span>
                <Button variant="outline" size="icon-sm" disabled={page >= pages - 1} aria-label="Halaman berikutnya" onClick={() => goTo(page + 1)}><ChevronRight /></Button>
              </span>
            </nav>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.type === 'delete' ? 'Hapus risiko?' : 'Arsipkan risiko?'}
        description={
          confirm?.type === 'delete'
            ? `${confirm.risk.number} – ${confirm.risk.event || 'tanpa pernyataan risiko'} akan dihapus permanen dan tidak dapat dikembalikan.${relatedSummary(confirm.risk.id)}`
            : `Risiko ${confirm?.risk.number} akan diarsipkan dan tidak muncul dalam laporan aktif. Riwayat tetap tersimpan.`
        }
        confirmLabel={confirm?.type === 'delete' ? 'Hapus' : 'Arsipkan'}
        destructive={confirm?.type === 'delete'}
        onConfirm={async () => {
          if (!confirm) return
          try {
            if (confirm.type === 'delete') await deleteRisk(confirm.risk.id)
            else await archiveRisk(confirm.risk.id)
            toast.success(confirm.type === 'delete' ? 'Risiko dihapus' : 'Risiko diarsipkan')
            setConfirm(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal memproses risiko')
          }
        }}
      />
    </div>
  )
}
