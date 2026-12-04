'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, ClipboardCheck, ListChecks, ShieldAlert, ShieldCheck } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Panel, PageHeader, StatCard } from '@/components/shared/page-header'
import { FraudBadge, ReportStatusBadge, RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { SimpleSelect } from '@/components/shared/simple-select'
import { RiskMatrix, LevelLegend } from '@/components/risk/risk-matrix'
import { CATEGORY_SHORT, LEVEL_HEX, LEVEL_ORDER, RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import { formatDate, isOverdue, quarterOf, semesterOf } from '@/lib/format'
import type { ReportStatus } from '@/lib/types'

const tooltipStyle = { borderRadius: 8, border: '1px solid #e1eaf2', fontSize: 12 }

export function RiskDashboard({ mode }: { mode: 'unit' | 'company' }) {
  const store = useStore()
  const { user, risks, rtps, reports, orgs, year, scopeOrgIds } = store
  const orgName = useOrgName()
  const [term, setTerm] = useState('all')
  const [category, setCategory] = useState('all')
  const [unit, setUnit] = useState('all')

  const scope = useMemo(() => (unit === 'all' ? scopeOrgIds : descendantIds(orgs, unit)), [unit, scopeOrgIds, orgs])

  const yearRisks = useMemo(
    () => risks.filter((r) => scope.includes(r.orgId) && r.year === year && r.status !== 'arsip' && (category === 'all' || r.category === category)),
    [risks, scope, year, category],
  )

  const termRtps = useMemo(() => {
    const ids = new Set(yearRisks.map((r) => r.id))
    return rtps.filter((t) => {
      if (!ids.has(t.riskId)) return false
      if (term === 'all') return true
      if (term.startsWith('s')) return semesterOf(t.startDate) === Number(term[1]) || semesterOf(t.endDate) === Number(term[1])
      return quarterOf(t.startDate) <= Number(term[1]) && quarterOf(t.endDate) >= Number(term[1])
    })
  }, [rtps, yearRisks, term])

  const current = (r: (typeof yearRisks)[number]) => r.residual ?? r.inherent
  const byLevel = LEVEL_ORDER.map((l) => ({ level: l, count: yearRisks.filter((r) => current(r)?.level === l).length }))
  const byCategory = RISK_CATEGORIES.map((c) => ({ name: CATEGORY_SHORT[c], count: yearRisks.filter((r) => r.category === c).length })).filter((x) => x.count > 0).sort((a, b) => b.count - a.count)
  const comparison = LEVEL_ORDER.map((l) => ({
    level: l,
    Inheren: yearRisks.filter((r) => r.inherent?.level === l).length,
    Residual: yearRisks.filter((r) => r.residual?.level === l).length,
  }))
  const matrixCounts: Record<string, number> = {}
  yearRisks.forEach((r) => {
    const a = current(r)
    if (a) matrixCounts[`${a.likelihood}-${a.impact}`] = (matrixCounts[`${a.likelihood}-${a.impact}`] ?? 0) + 1
  })

  const overdue = termRtps.filter((t) => t.status === 'Terlambat' || isOverdue(t.endDate, t.status))
  const withoutRtp = yearRisks.filter((r) => {
    const lvl = current(r)?.level
    const needs = (lvl && ['Sangat Tinggi', 'Tinggi', 'Sedang'].includes(lvl)) || isFraud(r.category, r.fraudIndicator)
    return needs && !rtps.some((t) => t.riskId === r.id)
  })
  const fraud = yearRisks.filter((r) => isFraud(r.category, r.fraudIndicator))
  const top = [...yearRisks].sort((a, b) => (current(b)?.score ?? 0) - (current(a)?.score ?? 0)).slice(0, 6)

  const trend = [2025, 2026].map((y) => {
    const list = risks.filter((r) => scope.includes(r.orgId) && r.year === y && r.status !== 'arsip')
    return {
      year: String(y),
      Total: list.length,
      'Tinggi+': list.filter((r) => ['Sangat Tinggi', 'Tinggi'].includes(current(r)?.level ?? '')).length,
    }
  })

  const yearReports = reports.filter((r) => r.year === year && (mode === 'company' ? true : r.orgId === user?.orgId))
  const statusCount = (s: ReportStatus[]) => yearReports.filter((r) => s.includes(r.status)).length
  const myReport = yearReports.find((r) => r.orgId === user?.orgId)

  const reportingUnits = useMemo(() => orgs.filter((o) => o.isReportingUnit).map((o) => o.id), [orgs])
  const units = reportingUnits.map((id) => ({ value: id, label: orgName(id) }))
  const base = mode === 'company' ? '/admin' : '/unit'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={mode === 'company' ? 'Dashboard Risiko Perusahaan' : 'Dashboard Risiko Divisi'}
        description={mode === 'company' ? `Ringkasan profil risiko seluruh divisi – Periode ${year}` : `${orgName(user?.orgId ?? '')} – Periode ${year}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'company' && <SimpleSelect size="sm" ariaLabel="Filter divisi" className="w-52" value={unit} onChange={setUnit} options={[{ value: 'all', label: 'Semua divisi' }, ...units]} />}
            <SimpleSelect size="sm" ariaLabel="Filter semester atau triwulan" className="w-40" value={term} onChange={setTerm} options={[{ value: 'all', label: 'Sepanjang tahun' }, { value: 's1', label: 'Semester I' }, { value: 's2', label: 'Semester II' }, { value: 'q1', label: 'Triwulan I' }, { value: 'q2', label: 'Triwulan II' }, { value: 'q3', label: 'Triwulan III' }, { value: 'q4', label: 'Triwulan IV' }]} />
            <SimpleSelect size="sm" ariaLabel="Filter kategori" className="w-44" value={category} onChange={setCategory} options={[{ value: 'all', label: 'Semua kategori' }, ...RISK_CATEGORIES]} />
          </div>
        }
      />

      {mode === 'unit' && myReport && (
        <div className="flex flex-col gap-3 rounded-xl bg-brand-gradient p-5 text-primary-foreground md:flex-row md:items-center md:justify-between">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-sky">Status laporan divisi periode {year}</p>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold">{myReport.status}</span>
            </div>
            <p className="text-xs leading-relaxed text-primary-foreground/75">
              {myReport.status === 'Perlu Revisi' ? myReport.revisionComments : 'Batas pengajuan laporan: 31 Maret 2026. Pastikan seluruh risiko telah dinilai dan memiliki RTP.'}
            </p>
          </div>
          <Button render={<Link href="/unit/laporan" />} variant="secondary" className="shrink-0">
            Buka laporan <ArrowRight />
          </Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard tone="brand" label="Total Risiko" value={yearRisks.length} icon={ListChecks} hint={`${yearRisks.filter((r) => r.status === 'draft').length} draft`} />
        <StatCard tone="st" label="Sangat Tinggi" value={byLevel[0].count} />
        <StatCard tone="t" label="Tinggi" value={byLevel[1].count} />
        <StatCard tone="s" label="Sedang" value={byLevel[2].count} />
        <StatCard tone="r" label="Rendah" value={byLevel[3].count} />
        <StatCard tone="sr" label="Sangat Rendah" value={byLevel[4].count} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total RTP" value={termRtps.length} icon={ShieldCheck} />
        <StatCard label="RTP Berjalan" value={termRtps.filter((t) => t.status === 'Berjalan').length} />
        <StatCard label="RTP Selesai" value={termRtps.filter((t) => t.status === 'Selesai').length} />
        <StatCard label="RTP Terlambat" value={overdue.length} icon={AlertTriangle} />
        <StatCard label="Belum Ada RTP" value={withoutRtp.length} hint="Risiko wajib perlakuan" />
        <StatCard label="Risiko Fraud" value={fraud.length} icon={ShieldAlert} hint="Zero tolerance" />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Panel title="Peta Risiko" description="Posisi risiko berdasarkan nilai terkini (residual, atau inheren bila belum ada)" className="xl:col-span-3" actions={<Button render={<Link href={`${base}/peta-risiko`} />} variant="ghost" size="sm">Detail <ArrowRight /></Button>}>
          <div className="flex flex-col gap-4">
            <RiskMatrix counts={matrixCounts} />
            <LevelLegend />
          </div>
        </Panel>
        <Panel title="Distribusi Tingkat Risiko" className="xl:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byLevel} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1eaf2" />
                <XAxis dataKey="level" tick={{ fontSize: 10, fill: '#60758a' }} interval={0} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#60758a' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#eaf4fc' }} />
                <Bar dataKey="count" name="Jumlah" radius={[6, 6, 0, 0]}>
                  {byLevel.map((d) => <Cell key={d.level} fill={LEVEL_HEX[d.level]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Risiko per Kategori">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byCategory} layout="vertical" margin={{ top: 0, right: 16, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e1eaf2" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#60758a' }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11, fill: '#172b42' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#eaf4fc' }} />
                <Bar dataKey="count" name="Jumlah" fill="#1d5f91" radius={[0, 6, 6, 0]} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Perbandingan Inheren vs Residual">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparison} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1eaf2" />
                <XAxis dataKey="level" tick={{ fontSize: 10, fill: '#60758a' }} interval={0} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#60758a' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#eaf4fc' }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Inheren" fill="#102d50" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Residual" fill="#55a6e8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Risiko Prioritas" description="Skor tertinggi pada periode berjalan" className="xl:col-span-2" bodyClassName="p-0">
          <ul className="divide-y">
            {top.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Belum ada risiko pada filter ini.</li>}
            {top.map((r) => (
              <li key={r.id}>
                <Link href={`${base}/risk-register/${r.id}`} className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-pale/70">
                  <RiskLevelBadge level={current(r)?.level} score={current(r)?.score} className="mt-0.5" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2 text-[13px] font-medium text-foreground">
                      <span className="truncate">{r.event}</span>
                      {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{r.number} · {CATEGORY_SHORT[r.category]}{mode === 'company' ? ` · ${orgName(r.orgId)}` : ''}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="RTP Terlambat" description="Melewati target waktu" bodyClassName="p-0">
          <ul className="divide-y">
            {overdue.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Tidak ada RTP terlambat.</li>}
            {overdue.slice(0, 5).map((t) => {
              const risk = yearRisks.find((r) => r.id === t.riskId)
              return (
                <li key={t.id} className="flex flex-col gap-1 px-5 py-3">
                  <span className="line-clamp-2 text-[13px] font-medium text-foreground">{t.description}</span>
                  <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <RtpStatusBadge status="Terlambat" /> Target {formatDate(t.endDate)} · {risk?.number}
                  </span>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>

      {mode === 'company' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Panel title="Status Laporan Divisi" actions={<Button render={<Link href="/admin/pemeriksaan" />} variant="ghost" size="sm">Periksa <ArrowRight /></Button>}>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ['Belum diajukan', statusCount(['Draft'])],
                ['Menunggu reviu', statusCount(['Diajukan', 'Diajukan Ulang', 'Dalam Pemeriksaan'])],
                ['Perlu revisi', statusCount(['Perlu Revisi'])],
                ['Disetujui / dikunci', statusCount(['Disetujui', 'Dikunci', 'Dikonsolidasikan'])],
              ].map(([k, v]) => (
                <div key={k} className="flex flex-col gap-1 rounded-lg bg-muted/60 p-3">
                  <dt className="text-[11px] text-muted-foreground">{k}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <Panel title="Tren Risiko Tahunan">
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend} margin={{ top: 8, right: 16, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e1eaf2" />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#60758a' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#60758a' }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="Total" stroke="#1d5f91" strokeWidth={2.5} dot={{ r: 4 }} />
                  <Line type="monotone" dataKey="Tinggi+" stroke="#ef6c00" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Kepatuhan Pelaporan Divisi" bodyClassName="p-0">
            <ul className="max-h-56 divide-y overflow-y-auto">
              {reportingUnits.map((id) => {
                const rep = reports.find((r) => r.orgId === id && r.year === year)
                return (
                  <li key={id} className="flex items-center justify-between gap-2 px-5 py-2">
                    <span className="truncate text-xs text-foreground">{orgName(id)}</span>
                    {rep ? <ReportStatusBadge status={rep.status} /> : <span className="text-[11px] text-muted-foreground">-</span>}
                  </li>
                )
              })}
            </ul>
          </Panel>
        </div>
      )}

      {mode === 'unit' && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { href: '/unit/risk-register/baru', label: 'Tambah risiko baru', icon: ListChecks },
            { href: '/unit/monitoring', label: 'Perbarui monitoring RTP', icon: ShieldCheck },
            { href: '/unit/laporan', label: 'Ajukan laporan divisi', icon: ClipboardCheck },
          ].map((q) => (
            <Link key={q.href} href={q.href} className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm font-medium transition-all hover:border-sky hover:shadow-sm">
              <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-brand"><q.icon className="size-4" aria-hidden /></span>
              {q.label}
              <ArrowRight className="ml-auto size-4 text-muted-foreground" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
