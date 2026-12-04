'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Copy, Download, Lock, MoreHorizontal, Plus, Search, Trash2, Archive, Eye } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader, Panel } from '@/components/shared/page-header'
import { FraudBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { SimpleSelect } from '@/components/shared/simple-select'
import { DataTable, type Column } from '@/components/shared/data-table'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { CATEGORY_SHORT, LEVEL_ORDER, RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { useOrgName, useStore } from '@/lib/store'
import { downloadCsv } from '@/lib/export'
import type { Risk } from '@/lib/types'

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
          return [r.number, r.event, r.cause, r.owner].some((v) => v.toLowerCase().includes(s))
        }
        return true
      }),
    [risks, scopeOrgIds, year, unit, category, level, status, q],
  )

  const columns: Column<Risk>[] = [
    { key: 'no', header: 'No. Risiko', cell: (r) => <span className="font-mono text-xs font-medium text-brand">{r.number}</span>, sortValue: (r) => r.number, className: 'whitespace-nowrap' },
    {
      key: 'event',
      header: 'Peristiwa Risiko',
      cell: (r) => (
        <div className="flex max-w-md flex-col gap-1">
          <span className="font-medium leading-snug">{r.event}</span>
          <span className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            {CATEGORY_SHORT[r.category]}
            {mode === 'company' && <> · {orgName(r.orgId)}</>}
            {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
            {r.status === 'draft' && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">Draft</span>}
            {r.status === 'arsip' && <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">Arsip</span>}
          </span>
        </div>
      ),
      sortValue: (r) => r.event,
    },
    { key: 'inh', header: 'Inheren', cell: (r) => <RiskLevelBadge level={r.inherent?.level} score={r.inherent?.score} />, sortValue: (r) => r.inherent?.score ?? 0 },
    { key: 'res', header: 'Residual', cell: (r) => <RiskLevelBadge level={r.residual?.level} score={r.residual?.score} />, sortValue: (r) => r.residual?.score ?? 0 },
    { key: 'rtp', header: 'Perlakuan', cell: (r) => <RtpStatusBadge status={treatmentStatusOf(r, rtps)} /> },
    { key: 'owner', header: 'Pemilik Risiko', cell: (r) => <span className="text-xs text-muted-foreground">{r.owner}</span>, sortValue: (r) => r.owner },
    {
      key: 'act',
      header: '',
      headClassName: 'w-10',
      cell: (r) => (
        <div onClick={(e) => e.stopPropagation()}>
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
      ),
    },
  ]

  const exportCsv = () => {
    downloadCsv(
      `risk-register-${year}.csv`,
      ['No', 'Divisi', 'Kategori', 'Peristiwa', 'Penyebab', 'Dampak', 'Inheren', 'Residual', 'Status Perlakuan', 'Pemilik'],
      rows.map((r) => [r.number, orgName(r.orgId), r.category, r.event, r.cause, r.impactDesc, r.inherent ? `${r.inherent.score} ${r.inherent.level}` : '', r.residual ? `${r.residual.score} ${r.residual.level}` : '', treatmentStatusOf(r, rtps), r.owner]),
    )
    logExport(`Risk Register ${year} (${rows.length} baris)`)
    toast.success('Risk register diekspor ke CSV')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={mode === 'company' ? 'Seluruh Risk Register' : 'Risk Register'}
        description={mode === 'company' ? `Daftar risiko dari seluruh divisi – Periode ${year}` : `Daftar risiko divisi Anda – Periode ${year}`}
        actions={
          <>
            <Button variant="outline" onClick={exportCsv}><Download /> Ekspor</Button>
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
      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor, peristiwa, penyebab, atau pemilik..." className="pl-9" aria-label="Cari risiko" />
          </div>
          <div className="flex flex-wrap gap-2">
            {mode === 'company' && <SimpleSelect ariaLabel="Filter divisi" className="w-48" value={unit} onChange={setUnit} options={[{ value: 'all', label: 'Semua divisi' }, ...reportingUnits.map((id) => ({ value: id, label: orgName(id) }))]} />}
            <SimpleSelect ariaLabel="Filter kategori" className="w-44" value={category} onChange={setCategory} options={[{ value: 'all', label: 'Semua kategori' }, ...RISK_CATEGORIES]} />
            <SimpleSelect ariaLabel="Filter tingkat risiko" className="w-40" value={level} onChange={setLevel} options={[{ value: 'all', label: 'Semua tingkat' }, ...LEVEL_ORDER]} />
            <SimpleSelect ariaLabel="Filter status" className="w-36" value={status} onChange={setStatus} options={[{ value: 'aktif-draft', label: 'Aktif & draft' }, { value: 'aktif', label: 'Aktif' }, { value: 'draft', label: 'Draft' }, { value: 'arsip', label: 'Arsip' }, { value: 'all', label: 'Semua' }]} />
          </div>
        </div>
        <DataTable columns={columns} rows={rows} onRowClick={(r) => router.push(`${base}/risk-register/${r.id}`)} emptyTitle="Tidak ada risiko" emptyDescription="Ubah filter atau tambahkan risiko baru untuk periode ini." />
      </Panel>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.type === 'delete' ? 'Hapus draft risiko?' : 'Arsipkan risiko?'}
        description={confirm?.type === 'delete' ? `Draft ${confirm?.risk.number} akan dihapus permanen beserta RTP terkait.` : `Risiko ${confirm?.risk.number} akan diarsipkan dan tidak muncul dalam laporan aktif. Riwayat tetap tersimpan.`}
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
