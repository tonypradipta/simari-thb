'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Archive, Building2, Copy, Download, Eye, FileWarning, Lock, MoreHorizontal, Plus, Search, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader, Panel } from '@/components/shared/page-header'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { SimpleSelect } from '@/components/shared/simple-select'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { LEVEL_ORDER, RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { useOrgName, useStore } from '@/lib/store'
import { downloadCsv } from '@/lib/export'
import type { Risk } from '@/lib/types'
import { cn } from '@/lib/utils'

export function treatmentStatusOf(risk: Risk, rtps: { riskId: string; status: string }[]) {
  const list = rtps.filter((t) => t.riskId === risk.id && t.status !== 'Dibatalkan')
  if (list.length === 0) return 'Belum Ada RTP' as const
  if (list.some((t) => t.status === 'Terlambat')) return 'Terlambat' as const
  if (list.every((t) => t.status === 'Selesai')) return 'Selesai' as const
  if (list.some((t) => t.status === 'Berjalan' || t.status === 'Selesai')) return 'Berjalan' as const
  return 'Belum Dimulai' as const
}

export function RiskRegisterList({ mode }: { mode: 'unit' | 'company' }) {
  const { risks, rtps, orgs, year, scopeOrgIds, user, isLocked, archiveRisk, deleteDraftRisk, duplicateRisk, logExport } = useStore()
  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit).map((o) => o.id), [orgs])
  const orgName = useOrgName()
  const router = useRouter()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [level, setLevel] = useState('all')
  const [status, setStatus] = useState('aktif-draft')
  const [unit, setUnit] = useState('all')
  const [confirm, setConfirm] = useState<{ type: 'archive' | 'delete'; risk: Risk } | null>(null)
  const base = mode === 'company' ? '/admin' : '/unit'
  const locked = mode === 'unit' && user ? isLocked(user.orgId, year) : false

  const rows = useMemo(
    () =>
      risks.filter((r) => {
        if (!scopeOrgIds.includes(r.orgId) || r.year !== year) return false
        if (unit !== 'all' && r.orgId !== unit) return false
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
    [risks, scopeOrgIds, year, unit, category, level, status, q],
  )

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

      {locked && (
        <p className="rounded-lg border border-sky/40 bg-pale px-4 py-3 text-xs leading-relaxed text-navy-2">
          Laporan divisi periode {year} telah disetujui/dikunci. Data hanya dapat dibaca. Hubungi Super Admin untuk membuka kembali bila perlu perubahan.
        </p>
      )}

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
        <div className="mt-3 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
          <span>Menampilkan <strong className="text-foreground tabular-nums">{rows.length}</strong> risiko teridentifikasi</span>
          <span>Urutan vertikal · Klik kartu untuk detail & penilaian</span>
        </div>
      </Panel>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed bg-card px-6 py-16 text-center">
          <FileWarning className="size-8 text-muted-foreground/60" aria-hidden />
          <p className="text-sm font-semibold text-foreground">Belum ada risiko</p>
          <p className="max-w-md text-xs text-muted-foreground">Ubah filter pencarian atau tambahkan identifikasi risiko baru untuk periode ini.</p>
          {mode === 'unit' && !locked && (
            <Button render={<Link href="/unit/risk-register/baru" />} className="mt-2 bg-brand-gradient" size="sm">
              <Plus /> Tambah Risiko
            </Button>
          )}
        </div>
      ) : (
        <div className="animate-stagger flex flex-col gap-4">
          {rows.map((r, idx) => {
            const fraud = isFraud(r.category, r.fraudIndicator)
            const rtpStatus = treatmentStatusOf(r, rtps)

            return (
              <article
                key={r.id}
                onClick={() => router.push(`${base}/risk-register/${r.id}`)}
                className="card-interactive group cursor-pointer rounded-xl border bg-card p-4 shadow-xs hover:border-brand/40 sm:p-5"
              >
                {/* Header bar kartu */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-brand/10 text-xs font-bold tabular-nums text-brand">
                      {idx + 1}
                    </span>
                    <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-brand">
                      {r.number}
                    </span>
                    <span className="rounded-full border bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                      {r.category}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                        r.causeType === 'C' ? 'bg-sky/20 text-navy-2' : 'bg-risk-t/15 text-risk-t',
                      )}
                      title={r.causeType === 'C' ? 'Controllable (Dapat dikendalikan)' : 'Uncontrollable (Tidak dapat dikendalikan)'}
                    >
                      {r.causeType}
                    </span>
                    {fraud && <FraudBadge />}
                    {r.status === 'draft' && (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">Draft</span>
                    )}
                    {r.status === 'arsip' && (
                      <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">Arsip</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1 text-[11px]">
                      <span className="text-muted-foreground">Inheren:</span>
                      <RiskLevelBadge level={r.inherent?.level} score={r.inherent?.score} />
                    </div>
                    <div className="flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1 text-[11px]">
                      <span className="text-muted-foreground">Residual:</span>
                      <RiskLevelBadge level={r.residual?.level} score={r.residual?.score} />
                    </div>
                    <RtpStatusBadge status={rtpStatus} />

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
                            {r.status === 'draft' ? (
                              <DropdownMenuItem variant="destructive" onClick={() => setConfirm({ type: 'delete', risk: r })}><Trash2 /> Hapus draft</DropdownMenuItem>
                            ) : r.status === 'aktif' ? (
                              <DropdownMenuItem onClick={() => setConfirm({ type: 'archive', risk: r })}><Archive /> Arsipkan</DropdownMenuItem>
                            ) : null}
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Pernyataan Risiko */}
                <div className="mt-3.5 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Pernyataan Risiko</span>
                  <h3 className="text-base font-semibold leading-snug text-foreground group-hover:text-brand">
                    {r.event || <span className="italic text-muted-foreground">Belum ada pernyataan risiko</span>}
                  </h3>
                </div>

                {/* Detail tabel identifikasi dalam format kartu modern */}
                <div className="mt-4 grid gap-3 rounded-lg bg-muted/35 p-3.5 text-xs md:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Sasaran / Proses Bisnis</span>
                    <span className="leading-relaxed text-foreground">{r.businessProcess || r.objective || '-'}</span>
                    {r.objective && r.businessProcess && r.objective !== r.businessProcess && (
                      <span className="text-[11px] text-muted-foreground">Sasaran: {r.objective}</span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Unit / Bagian</span>
                    <span className="inline-flex items-start gap-1.5 leading-relaxed text-foreground">
                      <Building2 className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
                      <span>
                        {r.owner || orgName(r.orgId)}
                        {mode === 'company' && r.owner && (
                          <span className="block text-[11px] text-muted-foreground">{orgName(r.orgId)}</span>
                        )}
                      </span>
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Sebab (dari RCA)</span>
                    <span className="leading-relaxed text-foreground">
                      {r.cause || r.rca?.rootCause || <span className="italic text-muted-foreground">Belum diisi (otomatis dari RCA)</span>}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Dampak (Pihak yang Terkena)</span>
                    <span className="leading-relaxed text-foreground">{r.impactDesc || '-'}</span>
                    {r.stakeholders && (
                      <span className="text-[11px] text-muted-foreground">Pihak terkena: {r.stakeholders}</span>
                    )}
                  </div>

                  {(fraud || r.fraudScenario) && (
                    <div className="flex flex-col gap-1 rounded-md border border-lvl-st/25 bg-lvl-st/5 p-2.5 md:col-span-2">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-lvl-st">
                        <ShieldAlert className="size-3.5" aria-hidden /> Skenario Fraud
                      </span>
                      <span className="leading-relaxed text-foreground">
                        {r.fraudScenario || 'Risiko terindikasi fraud (skenario belum dirinci)'}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.type === 'delete' ? 'Hapus draft risiko?' : 'Arsipkan risiko?'}
        description={
          confirm?.type === 'delete'
            ? `Draft ${confirm?.risk.number} akan dihapus permanen beserta RTP terkait.`
            : `Risiko ${confirm?.risk.number} akan diarsipkan dan tidak muncul dalam laporan aktif. Riwayat tetap tersimpan.`
        }
        confirmLabel={confirm?.type === 'delete' ? 'Hapus' : 'Arsipkan'}
        destructive={confirm?.type === 'delete'}
        onConfirm={async () => {
          if (!confirm) return
          try {
            if (confirm.type === 'delete') await deleteDraftRisk(confirm.risk.id)
            else await archiveRisk(confirm.risk.id)
            toast.success(confirm.type === 'delete' ? 'Draft dihapus' : 'Risiko diarsipkan')
            setConfirm(null)
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Gagal memproses risiko')
          }
        }}
      />
    </div>
  )
}
