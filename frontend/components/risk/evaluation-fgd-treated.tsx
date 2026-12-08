'use client'

import Link from 'next/link'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { CheckCircle2, Download, Loader2, Printer, Save, Search, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FraudBadge, RiskLevelBadge } from '@/components/shared/badges'
import { Panel } from '@/components/shared/page-header'
import { downloadCsv } from '@/lib/export'
import { TODAY, formatDateShort, formatRtpMonths } from '@/lib/format'
import { POLICY_VERSION, assess, computeMode, isFraud } from '@/lib/risk-engine'
import { useOrgName, useScopedRisks, useStore } from '@/lib/store'
import type { FgdRespondent, Risk, RiskLevel } from '@/lib/types'
import { cn } from '@/lib/utils'

interface RowFgdDraft {
  impacts: (number | '')[]
  likelihoods: (number | '')[]
  tieImpact: string
  tieLikelihood: string
  tieResolution: string
}

function initRowDraft(risk: Risk, count: number): RowFgdDraft {
  const existing = risk.treated
  if (existing?.fgd?.respondents?.length) {
    return {
      impacts: Array.from({ length: count }, (_, i) => existing.fgd!.respondents[i]?.impact ?? ''),
      likelihoods: Array.from({ length: count }, (_, i) => existing.fgd!.respondents[i]?.likelihood ?? ''),
      tieImpact: String(existing.impact),
      tieLikelihood: String(existing.likelihood),
      tieResolution: existing.fgd.tieResolution ?? '',
    }
  }
  if (existing) {
    return {
      impacts: Array.from({ length: count }, () => existing.impact),
      likelihoods: Array.from({ length: count }, () => existing.likelihood),
      tieImpact: String(existing.impact),
      tieLikelihood: String(existing.likelihood),
      tieResolution: '',
    }
  }
  return {
    impacts: Array.from({ length: count }, () => ''),
    likelihoods: Array.from({ length: count }, () => ''),
    tieImpact: '',
    tieLikelihood: '',
    tieResolution: '',
  }
}

export function FgdTreatedTable({ onSaved }: { onSaved?: () => void }) {
  const { ready, user, year, rtps, settings, isLocked, saveAssessment } = useStore()
  const scopedRisks = useScopedRisks(false)
  const respondentCount = Math.max(1, settings.fgdRespondents || 6)

  const [q, setQ] = useState('')
  const [date, setDate] = useState(TODAY)
  const [drafts, setDrafts] = useState<Record<string, RowFgdDraft>>({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const sortedRisks = useMemo(() => {
    const query = q.trim().toLowerCase()
    return [...scopedRisks]
      .filter((r) => !query || r.number.toLowerCase().includes(query) || r.event.toLowerCase().includes(query))
      .sort((a, b) => ((b.residual ?? b.inherent)?.score ?? 0) - ((a.residual ?? a.inherent)?.score ?? 0))
  }, [scopedRisks, q])

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, RowFgdDraft> = {}
      scopedRisks.forEach((r) => {
        next[r.id] = prev[r.id] ?? initRowDraft(r, respondentCount)
      })
      return next
    })
  }, [scopedRisks, respondentCount])

  if (!ready || !user) return null

  const locked = user.role !== 'user' || isLocked(user.orgId, year)

  const setScore = (riskId: string, kind: 'impacts' | 'likelihoods', idx: number, val: string) => {
    const num = val === '' ? '' : Math.min(5, Math.max(1, Number(val)))
    setDrafts((prev) => {
      const current = prev[riskId] ?? initRowDraft(scopedRisks.find((r) => r.id === riskId)!, respondentCount)
      const list = [...current[kind]]
      list[idx] = num
      return { ...prev, [riskId]: { ...current, [kind]: list } }
    })
  }

  const setField = (riskId: string, patch: Partial<RowFgdDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [riskId]: { ...prev[riskId], ...patch },
    }))
  }

  const computeRow = (riskId: string) => {
    const d = drafts[riskId]
    if (!d) return null
    const validImpacts = d.impacts.filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5)
    const validLikelihoods = d.likelihoods.filter((v): v is number => typeof v === 'number' && v >= 1 && v <= 5)
    const allFilled = validImpacts.length === respondentCount && validLikelihoods.length === respondentCount
    const iMode = computeMode(validImpacts)
    const lMode = computeMode(validLikelihoods)
    const finalI = iMode.mode ?? (d.tieImpact && iMode.candidates.includes(Number(d.tieImpact)) ? Number(d.tieImpact) : null)
    const finalL = lMode.mode ?? (d.tieLikelihood && lMode.candidates.includes(Number(d.tieLikelihood)) ? Number(d.tieLikelihood) : null)
    const hasTie = validImpacts.length > 0 && validLikelihoods.length > 0 && (iMode.mode === null || lMode.mode === null)
    const assessed = finalI && finalL ? assess(finalL, finalI) : null
    return { validImpacts, validLikelihoods, allFilled, iMode, lMode, finalI, finalL, hasTie, assessed }
  }

  const saveRow = async (risk: Risk) => {
    const d = drafts[risk.id]
    const calc = computeRow(risk.id)
    if (!d || !calc) return
    if (!date) return toast.error('Tanggal FGD wajib diisi')
    if (!calc.allFilled) {
      return toast.error(`Lengkapi seluruh skor dampak dan kemungkinan untuk ${respondentCount} responden pada ${risk.number}.`)
    }
    if (!calc.finalI || !calc.finalL || !calc.assessed) {
      return toast.error(`Pilih kandidat modus untuk ${risk.number} karena terdapat modus ganda.`)
    }
    if (calc.hasTie && !d.tieResolution.trim()) {
      return toast.error(`Isi catatan penetapan modus (tie resolution) untuk ${risk.number}.`)
    }

    const respondents: FgdRespondent[] = Array.from({ length: respondentCount }, (_, idx) => ({
      name: `Responden ${idx + 1}`,
      impact: d.impacts[idx] as number,
      likelihood: d.likelihoods[idx] as number,
    }))

    setSavingId(risk.id)
    try {
      await saveAssessment(risk.id, 'perlakuan', {
        stage: 'perlakuan',
        likelihood: calc.finalL,
        impact: calc.finalI,
        ...calc.assessed,
        date,
        method: 'fgd',
        policyVersion: POLICY_VERSION,
        fgd: {
          date,
          respondents,
          notes: 'Penilaian FGD Treated Risk',
          ...(calc.hasTie ? { tieResolution: d.tieResolution.trim() } : {}),
        },
      })
      toast.success(`FGD Treated ${risk.number} disimpan: K${calc.finalL} × D${calc.finalI} = ${calc.assessed.score} (${calc.assessed.level})`)
      onSaved?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penilaian FGD Treated')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <Panel
      title="Formulir FGD Skor Dampak dan Probabilitas Treated Risk"
      description="Isi penilaian 6 responden untuk menentukan proyeksi risiko setelah RTP dilaksanakan (agregasi modus otomatis)"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nomor atau risiko..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Input
            type="date"
            aria-label="Tanggal FGD"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-8 w-40 text-xs"
          />
        </div>
      }
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1280px] border-collapse text-xs">
          <thead>
            <tr className="border-b bg-muted/60 text-center text-[11px] font-semibold">
              <th rowSpan={2} className="w-24 border-r px-3 py-2 text-left">No</th>
              <th rowSpan={2} className="min-w-[220px] border-r px-3 py-2 text-left">Pernyataan Risiko</th>
              <th colSpan={2} className="border-r bg-muted px-2 py-1.5">Skor Residual Risk</th>
              <th colSpan={2} className="border-r bg-muted px-2 py-1.5">RTP</th>
              <th colSpan={respondentCount} className="border-r bg-brand text-primary-foreground px-2 py-1.5">
                Skor Dampak (1–5)
              </th>
              <th colSpan={respondentCount} className="border-r bg-risk-s/85 text-foreground px-2 py-1.5">
                Skor Kemungkinan (1–5)
              </th>
              <th colSpan={2} className="border-r bg-risk-r text-primary-foreground px-2 py-1.5">
                Modus
              </th>
              <th rowSpan={2} className="w-32 border-r px-2 py-2">Treated Risk</th>
              <th rowSpan={2} className="w-28 px-2 py-2">Aksi</th>
            </tr>
            <tr className="border-b bg-muted/40 text-center text-[10px] font-semibold text-muted-foreground">
              <th className="w-16 border-r px-2 py-1.5">Dampak</th>
              <th className="w-20 border-r px-2 py-1.5">Probabilitas</th>
              <th className="w-36 border-r px-2 py-1.5 text-left">Strategi</th>
              <th className="min-w-[200px] border-r px-2 py-1.5 text-left">Uraian</th>
              {Array.from({ length: respondentCount }, (_, i) => (
                <th key={`hd-${i}`} className="w-12 border-r bg-pale/80 px-1 py-1.5 text-navy-2">
                  R{i + 1}
                </th>
              ))}
              {Array.from({ length: respondentCount }, (_, i) => (
                <th key={`hl-${i}`} className="w-12 border-r bg-risk-s/20 px-1 py-1.5 text-foreground">
                  R{i + 1}
                </th>
              ))}
              <th className="w-16 border-r bg-risk-r/15 px-1.5 py-1.5 text-risk-r">Dampak</th>
              <th className="w-20 border-r bg-risk-r/15 px-1.5 py-1.5 text-risk-r">Probabilitas</th>
            </tr>
          </thead>
          <tbody>
            {sortedRisks.length === 0 && (
              <tr>
                <td colSpan={10 + respondentCount * 2} className="px-4 py-12 text-center text-xs text-muted-foreground">
                  <Users className="mx-auto mb-2 size-5 text-subtle" />
                  Belum ada risiko pada periode {year}.
                </td>
              </tr>
            )}
            {sortedRisks.map((risk, idx) => {
              const primaryRtp = rtps.find((t) => t.riskId === risk.id && t.status !== 'Dibatalkan') ?? rtps.find((t) => t.riskId === risk.id)
              const d = drafts[risk.id] ?? initRowDraft(risk, respondentCount)
              const calc = computeRow(risk.id)
              const isSaving = savingId === risk.id

              return (
                <Fragment key={risk.id}>
                  <tr className="border-b align-top hover:bg-pale/30">
                    <td className="border-r px-3 py-2.5">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold tabular-nums">{idx + 1}</span>
                        <span className="font-mono text-[10px] text-brand">{risk.number}</span>
                      </div>
                    </td>
                    <td className="border-r px-3 py-2.5">
                      <div className="flex flex-col gap-1">
                        <span className="leading-snug text-foreground">{risk.event}</span>
                        {isFraud(risk.category, risk.fraudIndicator) && <FraudBadge />}
                      </div>
                    </td>
                    <td className="border-r px-2 py-2.5 text-center font-semibold tabular-nums">
                      {risk.residual?.impact ?? '-'}
                    </td>
                    <td className="border-r px-2 py-2.5 text-center font-semibold tabular-nums">
                      {risk.residual?.likelihood ?? '-'}
                    </td>
                    <td className="border-r px-2 py-2.5 text-[11px] text-muted-foreground">
                      {primaryRtp?.strategy ?? '-'}
                    </td>
                    <td className="border-r px-2 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                      {primaryRtp?.description ?? <span className="italic">Belum ada RTP</span>}
                    </td>

                    {d.impacts.map((val, i) => (
                      <td key={`di-${i}`} className="border-r px-1 py-2 text-center">
                        <select
                          aria-label={`Skor dampak responden ${i + 1} untuk ${risk.number}`}
                          disabled={locked}
                          value={val === '' ? '' : String(val)}
                          onChange={(e) => setScore(risk.id, 'impacts', i, e.target.value)}
                          className="h-7 w-11 rounded border border-input bg-card text-center text-xs tabular-nums focus:border-brand focus:outline-none disabled:bg-muted"
                        >
                          <option value="">-</option>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </td>
                    ))}

                    {d.likelihoods.map((val, i) => (
                      <td key={`dl-${i}`} className="border-r px-1 py-2 text-center">
                        <select
                          aria-label={`Skor kemungkinan responden ${i + 1} untuk ${risk.number}`}
                          disabled={locked}
                          value={val === '' ? '' : String(val)}
                          onChange={(e) => setScore(risk.id, 'likelihoods', i, e.target.value)}
                          className="h-7 w-11 rounded border border-input bg-card text-center text-xs tabular-nums focus:border-brand focus:outline-none disabled:bg-muted"
                        >
                          <option value="">-</option>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>{n}</option>
                          ))}
                        </select>
                      </td>
                    ))}

                    <td className="border-r bg-risk-r/5 px-1.5 py-2 text-center font-bold tabular-nums">
                      {!calc || calc.validImpacts.length === 0 ? (
                        <span className="text-muted-foreground">#N/A</span>
                      ) : calc.iMode.mode !== null ? (
                        calc.iMode.mode
                      ) : (
                        <select
                          aria-label={`Pilih modus dampak ${risk.number}`}
                          disabled={locked}
                          value={d.tieImpact}
                          onChange={(e) => setField(risk.id, { tieImpact: e.target.value })}
                          className="h-7 w-12 rounded border border-risk-t bg-card text-center text-xs font-bold text-risk-t"
                        >
                          <option value="">Seri</option>
                          {calc.iMode.candidates.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className="border-r bg-risk-r/5 px-1.5 py-2 text-center font-bold tabular-nums">
                      {!calc || calc.validLikelihoods.length === 0 ? (
                        <span className="text-muted-foreground">#N/A</span>
                      ) : calc.lMode.mode !== null ? (
                        calc.lMode.mode
                      ) : (
                        <select
                          aria-label={`Pilih modus kemungkinan ${risk.number}`}
                          disabled={locked}
                          value={d.tieLikelihood}
                          onChange={(e) => setField(risk.id, { tieLikelihood: e.target.value })}
                          className="h-7 w-12 rounded border border-risk-t bg-card text-center text-xs font-bold text-risk-t"
                        >
                          <option value="">Seri</option>
                          {calc.lMode.candidates.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className="border-r px-2 py-2 text-center">
                      {calc?.assessed ? (
                        <RiskLevelBadge level={calc.assessed.level} score={calc.assessed.score} />
                      ) : (
                        <span className="text-[11px] text-muted-foreground">#N/A</span>
                      )}
                    </td>

                    <td className="px-2 py-2 text-center">
                      {!locked ? (
                        <Button
                          size="sm"
                          variant={risk.treated ? 'outline' : 'default'}
                          disabled={isSaving || !calc?.allFilled || !calc?.assessed}
                          onClick={() => saveRow(risk)}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {isSaving ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : risk.treated ? (
                            <><CheckCircle2 className="size-3.5 text-risk-r" /> Perbarui</>
                          ) : (
                            <><Save className="size-3.5" /> Simpan</>
                          )}
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Terkunci</span>
                      )}
                    </td>
                  </tr>

                  {calc?.hasTie && (
                    <tr className="border-b bg-risk-t/8">
                      <td colSpan={10 + respondentCount * 2} className="px-4 py-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-risk-t">Modus ganda pada {risk.number}:</span>
                          <Input
                            disabled={locked}
                            value={d.tieResolution}
                            onChange={(e) => setField(risk.id, { tieResolution: e.target.value })}
                            placeholder="Wajib isi alasan penetapan skor akhir (tie resolution)..."
                            className="h-7 max-w-md bg-card text-xs"
                          />
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function levelCellClass(level?: RiskLevel | null) {
  if (level === 'Sangat Tinggi') return 'bg-risk-st/15 text-risk-st font-bold'
  if (level === 'Tinggi') return 'bg-risk-t/20 text-foreground font-bold'
  if (level === 'Sedang') return 'bg-risk-s/30 text-foreground font-bold'
  if (level === 'Rendah') return 'bg-risk-r/15 text-risk-r font-bold'
  if (level === 'Sangat Rendah') return 'bg-risk-sr/15 text-risk-sr font-bold'
  return 'text-muted-foreground'
}

export function EvaluationTableView({ onSelectRisk }: { onSelectRisk?: (riskId: string) => void }) {
  const { ready, year, rtps, logExport } = useStore()
  const orgName = useOrgName()
  const scopedRisks = useScopedRisks(false)
  const [q, setQ] = useState('')

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase()
    return [...scopedRisks]
      .filter((r) => {
        if (!query) return true
        return [r.number, r.event, r.cause, r.objective, r.category, orgName(r.orgId)].some((v) =>
          v.toLowerCase().includes(query),
        )
      })
      .sort((a, b) => (b.residual?.score ?? b.inherent?.score ?? 0) - (a.residual?.score ?? a.inherent?.score ?? 0))
  }, [scopedRisks, q, orgName])

  if (!ready) return null

  const exportCsv = () => {
    downloadCsv(
      `evaluasi-risiko-${year}.csv`,
      [
        'No',
        'No. Risiko',
        'Sasaran/Proses Bisnis',
        'Divisi',
        'Kategori Risiko',
        'Pernyataan Risiko',
        'Penyebab',
        'UC/C',
        'Residual Probabilitas',
        'Residual Dampak',
        'Residual Nilai Risiko',
        'Residual Level Risiko',
        'RTP Perlakuan',
        'RTP Uraian',
        'RTP Indikator Keluaran',
        'RTP Jadwal',
        'RTP Penanggung Jawab',
        'Treated Probabilitas',
        'Treated Dampak',
        'Treated Tingkat Risiko',
        'Treated Peringkat Risiko',
      ],
      rows.map((r, idx) => {
        const primaryRtp = rtps.find((t) => t.riskId === r.id && t.status !== 'Dibatalkan') ?? rtps.find((t) => t.riskId === r.id)
        return [
          idx + 1,
          r.number,
          `${r.objective} / ${r.businessProcess}`,
          orgName(r.orgId),
          r.category,
          r.event,
          r.cause,
          r.causeType,
          r.residual?.likelihood ?? '-',
          r.residual?.impact ?? '-',
          r.residual?.score ?? '-',
          r.residual?.level ?? '-',
          primaryRtp?.strategy ?? '-',
          primaryRtp?.description ?? '-',
          primaryRtp?.outputIndicator ?? '-',
          primaryRtp ? formatRtpMonths(primaryRtp.target, primaryRtp.startDate, primaryRtp.endDate) : '-',
          primaryRtp?.pic ?? '-',
          r.treated?.likelihood ?? '#N/A',
          r.treated?.impact ?? '#N/A',
          r.treated?.score ?? '#N/A',
          r.treated?.level ?? '#N/A',
        ]
      }),
    )
    logExport(`Tabel Evaluasi Risiko ${year} (${rows.length} baris)`)
    toast.success('Tabel evaluasi risiko diekspor ke CSV')
  }

  return (
    <Panel
      title="Tabel Evaluasi Risiko"
      description="Urutan penyajian disesuaikan pada nilai risiko residual tertinggi; data Treated Risk terisi otomatis dari Formulir FGD Treated"
      actions={
        <div className="no-print flex flex-wrap items-center gap-2">
          <div className="relative w-56">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari risiko, sasaran, atau divisi..."
              className="h-8 pl-8 text-xs"
            />
          </div>
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download /> Ekspor CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer /> Cetak
          </Button>
        </div>
      }
      bodyClassName="p-0"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1480px] border-collapse text-xs">
          <thead>
            <tr className="border-b bg-muted/60 text-center text-[11px] font-semibold">
              <th rowSpan={2} className="w-20 border-r px-2.5 py-2">No</th>
              <th rowSpan={2} className="min-w-[190px] border-r px-3 py-2 text-left">Sasaran / Proses Bisnis</th>
              <th rowSpan={2} className="w-40 border-r px-3 py-2 text-left">Divisi</th>
              <th rowSpan={2} className="w-36 border-r px-3 py-2 text-left">Kategori Risiko</th>
              <th rowSpan={2} className="min-w-[200px] border-r px-3 py-2 text-left">Pernyataan Risiko</th>
              <th rowSpan={2} className="min-w-[180px] border-r px-3 py-2 text-left">Penyebab</th>
              <th rowSpan={2} className="w-14 border-r px-2 py-2">UC/C</th>
              <th colSpan={4} className="border-r bg-brand-2/15 px-2 py-1.5 text-navy">
                Residual Risk
              </th>
              <th colSpan={5} className="border-r bg-risk-s/35 px-2 py-1.5 text-foreground">
                Rencana Tindak Pengendalian (Skor Residual &gt; Selera Risiko)
              </th>
              <th colSpan={4} className="bg-risk-r/20 px-2 py-1.5 text-risk-r">
                Treated Risk
              </th>
            </tr>
            <tr className="border-b bg-muted/40 text-center text-[10px] font-semibold text-muted-foreground">
              <th className="w-16 border-r px-1.5 py-1.5">Prob</th>
              <th className="w-16 border-r px-1.5 py-1.5">Dampak</th>
              <th className="w-16 border-r px-1.5 py-1.5">Nilai</th>
              <th className="w-28 border-r px-2 py-1.5">Level Risiko</th>

              <th className="w-32 border-r px-2 py-1.5 text-left">Perlakuan</th>
              <th className="min-w-[200px] border-r px-2 py-1.5 text-left">Uraian</th>
              <th className="w-36 border-r px-2 py-1.5 text-left">Indikator Keluaran</th>
              <th className="w-32 border-r px-2 py-1.5">Jadwal</th>
              <th className="w-36 border-r px-2 py-1.5 text-left">Penanggung Jawab</th>

              <th className="w-16 border-r px-1.5 py-1.5">Prob</th>
              <th className="w-16 border-r px-1.5 py-1.5">Dampak</th>
              <th className="w-16 border-r px-1.5 py-1.5">Tingkat</th>
              <th className="w-28 px-2 py-1.5">Peringkat Risiko</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={20} className="px-4 py-12 text-center text-xs text-muted-foreground">
                  Belum ada data risiko pada periode {year}.
                </td>
              </tr>
            )}
            {rows.map((r, idx) => {
              const riskRtps = rtps.filter((t) => t.riskId === r.id && t.status !== 'Dibatalkan')
              const primaryRtp = riskRtps[0] ?? rtps.find((t) => t.riskId === r.id)
              const extraRtpCount = Math.max(0, riskRtps.length - 1)

              return (
                <tr
                  key={r.id}
                  onClick={onSelectRisk ? () => onSelectRisk(r.id) : undefined}
                  className={cn(
                    'border-b align-top transition-colors last:border-0',
                    onSelectRisk && 'cursor-pointer hover:bg-pale/45',
                  )}
                >
                  <td className="border-r px-2.5 py-2.5 text-center">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold tabular-nums">{idx + 1}</span>
                      <Link
                        href={`/unit/risk-register/${r.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-[10px] text-brand hover:underline"
                      >
                        {r.number}
                      </Link>
                    </div>
                  </td>
                  <td className="border-r px-3 py-2.5">
                    <div className="flex flex-col gap-1">
                      <span className="font-medium text-foreground">{r.objective}</span>
                      <span className="text-[11px] text-muted-foreground">{r.businessProcess}</span>
                    </div>
                  </td>
                  <td className="border-r px-3 py-2.5 text-[11px] text-foreground">{orgName(r.orgId)}</td>
                  <td className="border-r px-3 py-2.5">
                    <div className="flex flex-col gap-1">
                      <span className="text-[11px]">{r.category}</span>
                      {isFraud(r.category, r.fraudIndicator) && <FraudBadge />}
                    </div>
                  </td>
                  <td className="border-r px-3 py-2.5 leading-snug text-foreground">{r.event}</td>
                  <td className="border-r px-3 py-2.5 leading-snug text-muted-foreground">{r.cause}</td>
                  <td className="border-r px-2 py-2.5 text-center font-mono font-semibold">{r.causeType}</td>

                  {/* Residual Risk */}
                  <td className="border-r px-2 py-2.5 text-center tabular-nums">{r.residual?.likelihood ?? '-'}</td>
                  <td className="border-r px-2 py-2.5 text-center tabular-nums">{r.residual?.impact ?? '-'}</td>
                  <td className={cn('border-r px-2 py-2.5 text-center tabular-nums', levelCellClass(r.residual?.level))}>
                    {r.residual?.score ?? '-'}
                  </td>
                  <td className="border-r px-2 py-2.5 text-center">
                    <RiskLevelBadge level={r.residual?.level} />
                  </td>

                  {/* RTP */}
                  <td className="border-r px-2 py-2.5 text-[11px]">{primaryRtp?.strategy ?? '-'}</td>
                  <td className="border-r px-2 py-2.5 text-[11px] leading-relaxed">
                    {primaryRtp ? (
                      <div className="flex flex-col gap-1">
                        <span>{primaryRtp.description}</span>
                        {extraRtpCount > 0 && (
                          <span className="text-[10px] font-medium text-brand">+{extraRtpCount} RTP lainnya</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="border-r px-2 py-2.5 text-[11px] text-muted-foreground">{primaryRtp?.outputIndicator ?? '-'}</td>
                  <td className="border-r px-2 py-2.5 text-center text-[11px] whitespace-nowrap">
                    {primaryRtp ? formatRtpMonths(primaryRtp.target, primaryRtp.startDate, primaryRtp.endDate) : '-'}
                  </td>
                  <td className="border-r px-2 py-2.5 text-[11px]">{primaryRtp?.pic ?? '-'}</td>

                  {/* Treated Risk */}
                  <td className="border-r px-2 py-2.5 text-center tabular-nums">
                    {r.treated?.likelihood ?? <span className="text-muted-foreground">#N/A</span>}
                  </td>
                  <td className="border-r px-2 py-2.5 text-center tabular-nums">
                    {r.treated?.impact ?? <span className="text-muted-foreground">#N/A</span>}
                  </td>
                  <td className={cn('border-r px-2 py-2.5 text-center tabular-nums', levelCellClass(r.treated?.level))}>
                    {r.treated?.score ?? <span className="font-normal text-muted-foreground">#N/A</span>}
                  </td>
                  <td className="px-2 py-2.5 text-center">
                    {r.treated ? (
                      <RiskLevelBadge level={r.treated.level} />
                    ) : (
                      <span className="text-[11px] text-muted-foreground">#N/A</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}
