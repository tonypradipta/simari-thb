'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, History, RotateCcw, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { DataTable, type Column } from '@/components/shared/data-table'
import { PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { simariApi } from '@/lib/api'
import { downloadCsv } from '@/lib/export/csv'
import { formatDateTime } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { AuditLog } from '@/lib/types'
import { cn } from '@/lib/utils'

export function AuditTrailView() {
  const { ready, user, logExport } = useStore()
  const [audit, setAudit] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const isAdmin = user?.role === 'superadmin'

  // Catatan audit hanya dimuat di halaman ini, tidak ikut data awal aplikasi.
  useEffect(() => {
    if (!isAdmin) return
    let active = true
    simariApi
      .auditLogs()
      .then((res) => {
        if (active) setAudit(res.data)
      })
      .catch((err) => {
        if (active) toast.error(err instanceof Error ? err.message : 'Gagal memuat audit trail')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isAdmin])

  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [actionFilter, setActionFilter] = useState('all')
  const [confirmReset, setConfirmReset] = useState(false)
  const [resetting, setResetting] = useState(false)

  const actionOptions = useMemo(() => [...new Set(audit.map((a) => a.action))].sort(), [audit])
  const hasActiveFilters = q.trim() !== '' || roleFilter !== 'all' || actionFilter !== 'all'

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return audit.filter((a) => {
      if (roleFilter !== 'all' && a.role !== roleFilter) return false
      if (actionFilter !== 'all' && a.action !== actionFilter) return false
      if (query) {
        const hay = [a.userName, a.action, a.record, a.prev, a.next, a.reason]
        if (!hay.some((v) => v.toLowerCase().includes(query))) return false
      }
      return true
    })
  }, [audit, roleFilter, actionFilter, q])

  if (!ready) return null

  const resetFilters = () => {
    setQ('')
    setRoleFilter('all')
    setActionFilter('all')
  }

  const handleResetLogs = async () => {
    setResetting(true)
    try {
      await simariApi.resetAuditLogs()
      setAudit([])
      resetFilters()
      toast.success('Seluruh catatan audit trail berhasil direset')
      setConfirmReset(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mereset audit trail')
    } finally {
      setResetting(false)
    }
  }

  const exportCsv = () => {
    downloadCsv(
      'audit-trail-simari.csv',
      ['Waktu', 'Pengguna', 'Peran', 'Aksi', 'Objek', 'Sebelum', 'Sesudah', 'Alasan'],
      rows.map((a) => [a.ts, a.userName, a.role, a.action, a.record, a.prev, a.next, a.reason]),
    )
    logExport(`Audit Trail (${rows.length} baris)`)
    toast.success('Log audit diekspor ke CSV')
  }

  const columns: Column<AuditLog>[] = [
    {
      key: 'ts',
      header: 'Waktu',
      sortValue: (a) => a.ts,
      className: 'whitespace-nowrap text-xs text-muted-foreground',
      cell: (a) => formatDateTime(a.ts),
    },
    {
      key: 'user',
      header: 'Pengguna',
      sortValue: (a) => a.userName,
      cell: (a) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-medium text-foreground">{a.userName}</span>
          <span className={cn('text-[11px] font-semibold uppercase tracking-wide', a.role === 'superadmin' ? 'text-brand' : 'text-muted-foreground')}>
            {a.role === 'superadmin' ? 'Super Admin' : 'User Divisi'}
          </span>
        </div>
      ),
    },
    {
      key: 'action',
      header: 'Aksi & Objek',
      sortValue: (a) => a.action,
      cell: (a) => (
        <div className="flex flex-col gap-0.5 text-xs">
          <span className="font-semibold text-foreground">{a.action}</span>
          <span className="text-muted-foreground">{a.record}</span>
        </div>
      ),
    },
    {
      key: 'diff',
      header: 'Perubahan',
      cell: (a) => (
        <div className="flex max-w-sm flex-col gap-0.5 text-xs">
          <span>
            <span className="text-muted-foreground">{a.prev}</span>
            {(a.prev !== '-' || a.next !== '-') && ' → '}
            <span className="font-medium text-foreground">{a.next}</span>
          </span>
          {a.reason && <span className="text-[11px] text-muted-foreground">Catatan: {a.reason}</span>}
        </div>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Audit Trail"
        description="Rekam jejak perubahan data risiko, pemeriksaan laporan, konsolidasi, dan pengaturan sistem"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={rows.length === 0} onClick={exportCsv}>
              <Download /> Ekspor CSV
            </Button>
            <Button variant="destructive" disabled={audit.length === 0} onClick={() => setConfirmReset(true)}>
              <Trash2 /> Reset
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard tone="brand" label="Total Log Tercatat" value={audit.length} icon={History} />
        <StatCard label="Aktivitas Super Admin" value={audit.filter((a) => a.role === 'superadmin').length} />
        <StatCard label="Aktivitas User Divisi" value={audit.filter((a) => a.role === 'user').length} />
      </div>

      <Panel bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari pengguna, aksi, objek, atau catatan..."
              className="pl-9"
              aria-label="Cari audit log"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SimpleSelect
              ariaLabel="Filter peran"
              className="w-40"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { value: 'all', label: 'Semua peran' },
                { value: 'superadmin', label: 'Super Admin' },
                { value: 'user', label: 'User Divisi' },
              ]}
            />
            <SimpleSelect
              ariaLabel="Filter aksi"
              className="w-52"
              value={actionFilter}
              onChange={setActionFilter}
              options={[{ value: 'all', label: 'Semua aksi' }, ...actionOptions]}
            />
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw /> Reset Filter
              </Button>
            )}
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          pageSize={15}
          emptyTitle={loading ? 'Memuat catatan audit...' : 'Belum ada catatan audit'}
          emptyDescription={loading ? undefined : 'Perubahan data penting dan keputusan laporan akan terekam otomatis.'}
        />
      </Panel>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset seluruh Audit Trail?"
        description={`Sebanyak ${audit.length} catatan log aktivitas akan dihapus permanen dari database. Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel={resetting ? 'Mereset...' : 'Ya, Reset Log'}
        destructive
        onConfirm={handleResetLogs}
      />
    </div>
  )
}
