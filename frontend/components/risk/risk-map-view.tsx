'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowRight, Download, Grid3x3, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FraudBadge, RiskLevelBadge } from '@/components/shared/badges'
import { PageHeader, Panel, StatCard } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { LevelLegend, RiskMatrix } from '@/components/risk/risk-matrix'
import { downloadCsv } from '@/lib/export'
import { CATEGORY_SHORT, LEVEL_ORDER, RISK_CATEGORIES, isFraud } from '@/lib/risk-engine'
import { descendantIds, useOrgName, useStore } from '@/lib/store'
import type { Assessment, Risk } from '@/lib/types'

type MatrixStage = 'terkini' | 'inheren' | 'residual' | 'perlakuan'

function pickAssessment(r: Risk, stage: MatrixStage): Assessment | null {
  if (stage === 'inheren') return r.inherent
  if (stage === 'residual') return r.residual
  if (stage === 'perlakuan') return r.treated
  return r.residual ?? r.inherent
}

export function RiskMapView({ mode }: { mode: 'unit' | 'company' }) {
  const { ready, user, year, orgs, risks, settings, scopeOrgIds, logExport } = useStore()
  const orgName = useOrgName()

  const [stage, setStage] = useState<MatrixStage>('terkini')
  const [unit, setUnit] = useState('all')
  const [category, setCategory] = useState('all')
  const [selectedCell, setSelectedCell] = useState<string | null>(null)

  const reportingUnits = useMemo(
    () => orgs.filter((o) => o.isReportingUnit).map((o) => ({ value: o.id, label: o.name })),
    [orgs],
  )

  const scope = useMemo(
    () => (mode === 'company' && unit !== 'all' ? descendantIds(orgs, unit) : scopeOrgIds),
    [mode, unit, orgs, scopeOrgIds],
  )

  const filteredRisks = useMemo(
    () =>
      risks.filter(
        (r) =>
          scope.includes(r.orgId) &&
          r.year === year &&
          r.status !== 'arsip' &&
          (category === 'all' || r.category === category),
      ),
    [risks, scope, year, category],
  )

  const counts = useMemo(() => {
    const map: Record<string, number> = {}
    filteredRisks.forEach((r) => {
      const a = pickAssessment(r, stage)
      if (a) {
        const key = `${a.likelihood}-${a.impact}`
        map[key] = (map[key] ?? 0) + 1
      }
    })
    return map
  }, [filteredRisks, stage])

  const byLevel = useMemo(
    () =>
      LEVEL_ORDER.map((lvl) => ({
        level: lvl,
        count: filteredRisks.filter((r) => pickAssessment(r, stage)?.level === lvl).length,
      })),
    [filteredRisks, stage],
  )

  const unassessedCount = useMemo(
    () => filteredRisks.filter((r) => !pickAssessment(r, stage)).length,
    [filteredRisks, stage],
  )

  const cellRisks = useMemo(() => {
    const list = filteredRisks.filter((r) => {
      const a = pickAssessment(r, stage)
      if (!selectedCell) return !!a
      if (!a) return false
      return `${a.likelihood}-${a.impact}` === selectedCell
    })
    return [...list].sort(
      (a, b) => (pickAssessment(b, stage)?.score ?? 0) - (pickAssessment(a, stage)?.score ?? 0),
    )
  }, [filteredRisks, stage, selectedCell])

  if (!ready || !user) return null

  const base = mode === 'company' ? '/admin' : '/unit'
  const stageOptions = [
    { value: 'terkini', label: 'Nilai Terkini (Residual / Inheren)' },
    { value: 'inheren', label: 'Risiko Inheren' },
    { value: 'residual', label: 'Risiko Residual' },
    ...(settings.treatedAssessmentEnabled || filteredRisks.some((r) => !!r.treated)
      ? [{ value: 'perlakuan', label: 'Setelah Perlakuan' }]
      : []),
  ]

  const selectedLabel = selectedCell
    ? (() => {
        const [l, i] = selectedCell.split('-')
        return `Sel Kemungkinan ${l} × Dampak ${i}`
      })()
    : 'Seluruh posisi pada peta risiko'

  const exportCsv = () => {
    downloadCsv(
      `peta-risiko-${year}.csv`,
      ['No. Risiko', 'Divisi', 'Kategori', 'Peristiwa', 'Tahap', 'Kemungkinan', 'Dampak', 'Skor', 'Tingkat'],
      cellRisks.map((r) => {
        const a = pickAssessment(r, stage)
        return [
          r.number,
          orgName(r.orgId),
          r.category,
          r.event,
          stage,
          a?.likelihood ?? '-',
          a?.impact ?? '-',
          a?.score ?? '-',
          a?.level ?? 'Belum dinilai',
        ]
      }),
    )
    logExport(`Peta Risiko ${year} (${cellRisks.length} risiko)`)
    toast.success('Peta risiko diekspor ke CSV')
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={mode === 'company' ? 'Peta Risiko Perusahaan' : 'Peta Risiko'}
        description={
          mode === 'company'
            ? `Distribusi posisi risiko seluruh divisi pada matriks 5×5 – Periode ${year}`
            : `Distribusi posisi risiko ${orgName(user.orgId)} pada matriks 5×5 – Periode ${year}`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={exportCsv}>
              <Download /> Ekspor CSV
            </Button>
          </div>
        }
      />

      <div className="animate-stagger grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard tone="st" label="Sangat Tinggi" value={byLevel[0].count} />
        <StatCard tone="t" label="Tinggi" value={byLevel[1].count} />
        <StatCard tone="s" label="Sedang" value={byLevel[2].count} />
        <StatCard tone="r" label="Rendah" value={byLevel[3].count} />
        <StatCard tone="sr" label="Sangat Rendah" value={byLevel[4].count} />
        <StatCard label="Belum Dinilai" value={unassessedCount} icon={Grid3x3} hint={`Dari ${filteredRisks.length} risiko`} />
      </div>

      <div className="grid grid-cols-1 gap-2 rounded-xl border bg-card p-3.5 sm:flex sm:flex-wrap sm:items-center">
        <SimpleSelect
          size="sm"
          ariaLabel="Pilih tahap penilaian"
          className="w-full sm:w-64"
          value={stage}
          onChange={(v) => {
            setStage(v as MatrixStage)
            setSelectedCell(null)
          }}
          options={stageOptions}
        />
        {mode === 'company' && (
          <SimpleSelect
            size="sm"
            ariaLabel="Filter divisi"
            className="w-full sm:w-52"
            value={unit}
            onChange={(v) => {
              setUnit(v)
              setSelectedCell(null)
            }}
            options={[{ value: 'all', label: 'Semua divisi' }, ...reportingUnits]}
          />
        )}
        <SimpleSelect
          size="sm"
          ariaLabel="Filter kategori"
          className="w-full sm:w-48"
          value={category}
          onChange={(v) => {
            setCategory(v)
            setSelectedCell(null)
          }}
          options={[{ value: 'all', label: 'Semua kategori' }, ...RISK_CATEGORIES]}
        />
        {selectedCell && (
          <Button variant="ghost" size="sm" onClick={() => setSelectedCell(null)} className="sm:ml-auto">
            <X /> Reset pilihan sel
          </Button>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Panel
          title="Matriks Risiko 5×5"
          description="Klik sel pada matriks untuk menyaring daftar risiko di sebelah kanan"
          className="xl:col-span-3"
        >
          <div className="flex flex-col gap-4">
            <RiskMatrix
              counts={counts}
              selected={selectedCell}
              onSelect={(key) => setSelectedCell(key)}
            />
            <LevelLegend />
          </div>
        </Panel>

        <Panel
          title={`Daftar Risiko (${cellRisks.length})`}
          description={selectedLabel}
          className="xl:col-span-2"
          bodyClassName="p-0"
        >
          <ul className="max-h-[460px] divide-y overflow-y-auto">
            {cellRisks.length === 0 && (
              <li className="px-5 py-12 text-center text-xs text-muted-foreground">
                {selectedCell
                  ? 'Tidak ada risiko pada sel matriks yang dipilih.'
                  : 'Belum ada risiko yang dinilai pada tahap dan filter ini.'}
              </li>
            )}
            {cellRisks.map((r) => {
              const a = pickAssessment(r, stage)
              return (
                <li key={r.id}>
                  <Link
                    href={`${base}/risk-register/${r.id}`}
                    className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-pale/70"
                  >
                    <RiskLevelBadge level={a?.level} score={a?.score} className="mt-0.5 shrink-0" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium leading-snug text-foreground">
                        <span>{r.event}</span>
                        {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {r.number} · {CATEGORY_SHORT[r.category]}
                        {a ? ` · K${a.likelihood} × D${a.impact}` : ''}
                        {mode === 'company' ? ` · ${orgName(r.orgId)}` : ''}
                      </span>
                    </div>
                    <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Panel>
      </div>
    </div>
  )
}
