'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowLeft, FileSpreadsheet, Loader2, Plus, Save, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { RiskLevelBadge } from '@/components/shared/badges'
import { Field, InfoRow, PageHeader, Panel } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { TODAY, formatDate } from '@/lib/format'
import { parseFgdQuestionnaireFile } from '@/lib/fgd-import'
import { IMPACT_CRITERIA, IMPACT_LABELS, LIKELIHOOD_SCALE, POLICY_VERSION, assess, computeMode } from '@/lib/risk-engine'
import { useStore } from '@/lib/store'
import type { AssessmentStage, FgdRespondent, Risk, RiskLevel } from '@/lib/types'

const VALID_STAGES: AssessmentStage[] = ['inheren', 'residual', 'perlakuan']

function treatedScoreCellClass(level: RiskLevel) {
  if (level === 'Sangat Tinggi') return 'bg-risk-st/20 text-risk-st'
  if (level === 'Tinggi') return 'bg-risk-t/25 text-foreground'
  if (level === 'Sedang') return 'bg-risk-s/45 text-foreground'
  if (level === 'Rendah') return 'bg-risk-r/20 text-risk-r'
  return 'bg-risk-sr/20 text-risk-sr'
}

export function TreatedAssessmentForm({
  risk,
  onSaved,
}: {
  risk: Risk
  onSaved?: () => void
}) {
  const { user, rtps, isLocked, saveAssessment } = useStore()
  const existing = risk.treated
  const primaryRtp = rtps.find((t) => t.riskId === risk.id && t.status !== 'Dibatalkan') ?? rtps.find((t) => t.riskId === risk.id)

  const [likelihood, setLikelihood] = useState<number | null>(existing?.likelihood ?? null)
  const [impact, setImpact] = useState<number | null>(existing?.impact ?? null)
  const [date, setDate] = useState(existing?.date ?? TODAY)
  const [saving, setSaving] = useState(false)

  if (!user) return null

  const locked = user.role !== 'user' || risk.status === 'arsip' || isLocked(risk.orgId, risk.year)
  const preview = likelihood && impact ? assess(likelihood, impact) : null

  const submitTreated = async () => {
    if (locked) return
    if (!likelihood || !impact || !preview) {
      toast.error('Probability dan Dampak wajib dipilih')
      return
    }
    if (!date) {
      toast.error('Tanggal penilaian wajib diisi')
      return
    }

    setSaving(true)
    try {
      await saveAssessment(risk.id, 'perlakuan', {
        stage: 'perlakuan',
        likelihood,
        impact,
        ...preview,
        date,
        method: 'langsung',
        policyVersion: POLICY_VERSION,
      })
      toast.success(`Treated Risk disimpan: P${likelihood} × D${impact} = ${preview.score} (${preview.level})`)
      onSaved?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan Treated Risk')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Acuan Penilaian Treated Risk"
        description="Pertimbangkan skor residual dan rencana tindak pengendalian sebelum menentukan Probability dan Dampak Treated Risk"
        actions={
          <Button variant="outline" size="sm" render={<Link href={`/unit/evaluasi?risk=${risk.id}&tab=keputusan`} />}>
            Buka Form Evaluasi & RTP
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-[240px_200px_1fr]">
          <InfoRow label="Skor Residual Risk">
            {risk.residual ? (
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold">K{risk.residual.likelihood} × D{risk.residual.impact}</span>
                <RiskLevelBadge level={risk.residual.level} score={risk.residual.score} />
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Belum dinilai</span>
            )}
          </InfoRow>
          <InfoRow label="Perlakuan / Strategi RTP">{primaryRtp?.strategy ?? '-'}</InfoRow>
          <InfoRow label="Uraian Rencana Tindak Pengendalian">
            {primaryRtp?.description ? (
              <span>{primaryRtp.description}</span>
            ) : (
              <span className="italic text-muted-foreground">Belum ada RTP pada Form Evaluasi Risiko.</span>
            )}
          </InfoRow>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Penilaian FGD Treated Risk"
          description="Isi Probability dan Dampak (1–5); Tingkat Risiko dan Peringkat Risiko dihitung otomatis"
          className="lg:col-span-2"
          actions={
            !locked ? (
              <Button variant="outline" size="sm" render={<Link href={`/unit/analisis/fgd?risk=${risk.id}&stage=perlakuan&from=evaluasi`} />}>
                <Users /> Penilaian FGD
              </Button>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Probability (1–5)" htmlFor={`tr-l-${risk.id}`} required>
                <SimpleSelect
                  id={`tr-l-${risk.id}`}
                  disabled={locked}
                  value={likelihood ? String(likelihood) : ''}
                  placeholder="Pilih Probability"
                  onChange={(v) => setLikelihood(Number(v))}
                  options={LIKELIHOOD_SCALE.map((s) => ({ value: String(s.score), label: `${s.score} – ${s.label}` }))}
                />
              </Field>
              <Field label="Dampak (1–5)" htmlFor={`tr-i-${risk.id}`} required>
                <SimpleSelect
                  id={`tr-i-${risk.id}`}
                  disabled={locked}
                  value={impact ? String(impact) : ''}
                  placeholder="Pilih Dampak"
                  onChange={(v) => setImpact(Number(v))}
                  options={IMPACT_LABELS.map((lbl, i) => ({ value: String(i + 1), label: `${i + 1} – ${lbl}` }))}
                />
              </Field>
            </div>

            {(likelihood || impact) && (
              <div className="grid gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground sm:grid-cols-2">
                <div>
                  <span className="font-semibold text-foreground">Frekuensi: </span>
                  {likelihood ? LIKELIHOOD_SCALE[likelihood - 1].freq : '-'}
                </div>
                <div>
                  <span className="font-semibold text-foreground">Kriteria dampak ({risk.category}): </span>
                  {impact ? (IMPACT_CRITERIA[risk.category]?.[impact - 1] ?? '-') : '-'}
                </div>
              </div>
            )}

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full border-collapse text-center text-xs">
                <thead>
                  <tr className="border-b bg-risk-r text-primary-foreground">
                    <th colSpan={4} className="px-3 py-1.5 font-semibold">Treated Risk</th>
                  </tr>
                  <tr className="border-b bg-risk-r/15 text-[11px] font-semibold text-foreground">
                    <th className="border-r px-3 py-2">Probability</th>
                    <th className="border-r px-3 py-2">Dampak</th>
                    <th className="border-r px-3 py-2">Tingkat Risiko</th>
                    <th className="px-3 py-2">Peringkat Risiko</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border-r px-3 py-3 text-sm font-semibold tabular-nums">{likelihood ?? '-'}</td>
                    <td className="border-r px-3 py-3 text-sm font-semibold tabular-nums">{impact ?? '-'}</td>
                    <td className={`border-r px-3 py-3 text-sm font-bold tabular-nums ${preview ? treatedScoreCellClass(preview.level) : 'text-muted-foreground'}`}>
                      {preview ? preview.score : '#N/A'}
                    </td>
                    <td className="px-3 py-3 font-semibold uppercase">
                      {preview ? <RiskLevelBadge level={preview.level} /> : <span className="text-muted-foreground">#N/A</span>}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Hasil Treated Risk">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Tingkat & Peringkat Risiko</span>
                {preview ? (
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold tabular-nums">{preview.score}</span>
                    <RiskLevelBadge level={preview.level} />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Pilih Probability dan Dampak.</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Probability: <strong>{likelihood ?? '-'}</strong> · Dampak: <strong>{impact ?? '-'}</strong>
                </p>
                {risk.residual && preview && (
                  <p className="border-t pt-2 text-[11px] text-muted-foreground">
                    Residual ({risk.residual.score} · {risk.residual.level}) → Treated ({preview.score} · {preview.level})
                  </p>
                )}
              </div>

              <Field label="Tanggal Penilaian" htmlFor={`tr-date-${risk.id}`} required>
                <Input id={`tr-date-${risk.id}`} type="date" disabled={locked} value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>

              {existing && (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Tersimpan {formatDate(existing.date)} · metode {existing.method === 'fgd' ? 'FGD (modus)' : 'langsung'} · {existing.policyVersion}
                </p>
              )}

              {!locked && (
                <Button className="bg-brand-gradient" disabled={saving || !preview} onClick={submitTreated}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Treated Risk
                </Button>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

export function FgdAssessmentForm({
  risk,
  stage,
  onSaved,
}: {
  risk: Risk
  stage: AssessmentStage
  onSaved?: () => void
}) {
  return <FgdRespondenForm risk={risk} stage={stage} onSaved={onSaved} />
}

function FgdRespondenForm({
  risk,
  stage,
  onSaved,
}: {
  risk: Risk
  stage: AssessmentStage
  onSaved?: () => void
}) {
  const { user, settings, isLocked, saveAssessment } = useStore()
  const existing = stage === 'inheren' ? risk.inherent : stage === 'residual' ? risk.residual : risk.treated
  const defaultCount = Math.max(1, settings.fgdRespondents || 6)

  const [date, setDate] = useState(existing?.fgd?.date ?? TODAY)
  const [notes, setNotes] = useState(existing?.fgd?.notes ?? '')
  const [respondents, setRespondents] = useState<FgdRespondent[]>(() =>
    existing?.fgd?.respondents?.length
      ? existing.fgd.respondents
      : Array.from({ length: defaultCount }, (_, idx) => ({
          name: `Responden ${idx + 1}`,
          likelihood: existing?.likelihood ?? 3,
          impact: existing?.impact ?? 3,
        })),
  )
  const [tieL, setTieL] = useState<string>(existing ? String(existing.likelihood) : '')
  const [tieI, setTieI] = useState<string>(existing ? String(existing.impact) : '')
  const [tieResolution, setTieResolution] = useState(existing?.fgd?.tieResolution ?? '')
  const [saving, setSaving] = useState(false)
  const [importing, setImporting] = useState(false)

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return
    setImporting(true)
    try {
      const result = await parseFgdQuestionnaireFile(file, risk)
      setRespondents(result.respondents)
      const noteText = result.matchedRisk
        ? `${result.respondents.length} responden cocok untuk ${risk.number} (dari ${result.totalRows} baris)`
        : `${result.respondents.length} responden diimpor dari kuesioner`
      toast.success(noteText)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membaca file kuesioner')
    } finally {
      setImporting(false)
    }
  }

  const lMode = useMemo(() => computeMode(respondents.map((r) => r.likelihood)), [respondents])
  const iMode = useMemo(() => computeMode(respondents.map((r) => r.impact)), [respondents])

  const finalL = lMode.mode ?? (tieL && lMode.candidates.includes(Number(tieL)) ? Number(tieL) : null)
  const finalI = iMode.mode ?? (tieI && iMode.candidates.includes(Number(tieI)) ? Number(tieI) : null)
  const needsTieResolution = lMode.mode === null || iMode.mode === null
  const preview = finalL && finalI ? assess(finalL, finalI) : null

  if (!user) return null

  const locked = user.role !== 'user' || risk.status === 'arsip' || isLocked(risk.orgId, risk.year)
  const residualBlocked = stage === 'residual' && !risk.inherent

  const submit = async () => {
    if (locked || residualBlocked) return
    if (!date) {
      toast.error('Tanggal pelaksanaan FGD wajib diisi')
      return
    }
    if (respondents.length === 0 || respondents.some((r) => !r.name.trim())) {
      toast.error('Nama seluruh responden wajib diisi')
      return
    }
    if (!finalL || !finalI || !preview) {
      toast.error('Pilih nilai akhir ketika terdapat modus ganda pada hasil FGD')
      return
    }
    if (needsTieResolution && !tieResolution.trim()) {
      toast.error('Catatan penetapan skor (tie resolution) wajib diisi karena terdapat lebih dari satu modus')
      return
    }

    setSaving(true)
    try {
      await saveAssessment(risk.id, stage, {
        stage,
        likelihood: finalL,
        impact: finalI,
        ...preview,
        date,
        method: 'fgd',
        policyVersion: POLICY_VERSION,
        fgd: {
          date,
          respondents: respondents.map((r) => ({ ...r, name: r.name.trim() })),
          notes: notes.trim(),
          ...(needsTieResolution ? { tieResolution: tieResolution.trim() } : {}),
        },
      })
      const stageText = stage === 'inheren' ? 'inheren' : stage === 'residual' ? 'residual' : 'treated'
      toast.success(`Penilaian FGD (${stageText}) disimpan: skor ${preview.score} (${preview.level})`)
      onSaved?.()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan hasil FGD')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {residualBlocked && (
        <p className="flex items-center gap-2 rounded-lg border border-risk-t/40 bg-risk-t/10 px-4 py-3 text-xs text-foreground">
          <AlertTriangle className="size-4 shrink-0 text-risk-t" aria-hidden />
          Penilaian residual memerlukan penilaian inheren terlebih dahulu.
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title={`Daftar Responden FGD (${respondents.length})`}
          description="Agregasi menggunakan nilai yang paling sering muncul (MODUS)"
          className="lg:col-span-2"
          actions={
            !locked && !residualBlocked ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-card px-3 text-xs font-medium text-foreground shadow-xs transition-colors hover:bg-accent">
                  {importing ? <Loader2 className="size-3.5 animate-spin" /> : <FileSpreadsheet className="size-3.5 text-brand" />}
                  Upload Excel / CSV
                  <input
                    type="file"
                    className="sr-only"
                    disabled={importing}
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={(e) => {
                      handleImportFile(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setRespondents((prev) => [...prev, { name: `Responden ${prev.length + 1}`, likelihood: 3, impact: 3 }])
                  }
                >
                  <Plus /> Tambah Responden
                </Button>
              </div>
            ) : undefined
          }
        >
          <div className="flex flex-col gap-3">
            {respondents.map((resp, idx) => (
              <div key={idx} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_170px_170px_auto] sm:items-end">
                <Field label={`Responden ${idx + 1}`} htmlFor={`fgd-${risk.id}-n-${idx}`} required>
                  <Input
                    id={`fgd-${risk.id}-n-${idx}`}
                    disabled={locked || residualBlocked}
                    value={resp.name}
                    onChange={(e) =>
                      setRespondents((prev) => prev.map((x, j) => (j === idx ? { ...x, name: e.target.value } : x)))
                    }
                  />
                </Field>
                <Field label="Kemungkinan (1–5)" htmlFor={`fgd-${risk.id}-l-${idx}`}>
                  <SimpleSelect
                    id={`fgd-${risk.id}-l-${idx}`}
                    disabled={locked || residualBlocked}
                    value={String(resp.likelihood)}
                    onChange={(v) =>
                      setRespondents((prev) => prev.map((x, j) => (j === idx ? { ...x, likelihood: Number(v) } : x)))
                    }
                    options={LIKELIHOOD_SCALE.map((s) => ({ value: String(s.score), label: `${s.score} – ${s.label}` }))}
                  />
                </Field>
                <Field label="Dampak (1–5)" htmlFor={`fgd-${risk.id}-i-${idx}`}>
                  <SimpleSelect
                    id={`fgd-${risk.id}-i-${idx}`}
                    disabled={locked || residualBlocked}
                    value={String(resp.impact)}
                    onChange={(v) =>
                      setRespondents((prev) => prev.map((x, j) => (j === idx ? { ...x, impact: Number(v) } : x)))
                    }
                    options={IMPACT_LABELS.map((lbl, i) => ({ value: String(i + 1), label: `${i + 1} – ${lbl}` }))}
                  />
                </Field>
                {!locked && !residualBlocked && respondents.length > 1 && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus responden ${idx + 1}`}
                    onClick={() => setRespondents((prev) => prev.filter((_, j) => j !== idx))}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Hasil Agregasi (Modus)">
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-4">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Skor Akhir FGD</span>
                {preview ? (
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold tabular-nums">{preview.score}</span>
                    <RiskLevelBadge level={preview.level} />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">Konfirmasi nilai modus ganda di bawah.</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Modus Kemungkinan: <strong>{lMode.mode ?? `Seri (${lMode.candidates.join(', ')})`}</strong> · Modus Dampak:{' '}
                  <strong>{iMode.mode ?? `Seri (${iMode.candidates.join(', ')})`}</strong>
                </p>
              </div>

              {lMode.mode === null && (
                <Field label="Pilih Kemungkinan (Modus Ganda)" htmlFor={`tie-l-${risk.id}`} required>
                  <SimpleSelect
                    id={`tie-l-${risk.id}`}
                    disabled={locked || residualBlocked}
                    value={tieL}
                    onChange={setTieL}
                    options={lMode.candidates.map((c) => ({ value: String(c), label: `${c} – ${LIKELIHOOD_SCALE[c - 1].label}` }))}
                  />
                </Field>
              )}

              {iMode.mode === null && (
                <Field label="Pilih Dampak (Modus Ganda)" htmlFor={`tie-i-${risk.id}`} required>
                  <SimpleSelect
                    id={`tie-i-${risk.id}`}
                    disabled={locked || residualBlocked}
                    value={tieI}
                    onChange={setTieI}
                    options={iMode.candidates.map((c) => ({ value: String(c), label: `${c} – ${IMPACT_LABELS[c - 1]}` }))}
                  />
                </Field>
              )}

              {needsTieResolution && (
                <Field label="Catatan Penetapan Skor (Tie Resolution)" htmlFor={`tie-note-${risk.id}`} required>
                  <Textarea
                    id={`tie-note-${risk.id}`}
                    rows={2}
                    disabled={locked || residualBlocked}
                    value={tieResolution}
                    onChange={(e) => setTieResolution(e.target.value)}
                    placeholder="Alasan penetapan skor akhir saat terdapat lebih dari satu modus"
                  />
                </Field>
              )}

              <Field label="Tanggal FGD" htmlFor={`fgd-date-${risk.id}`} required>
                <Input id={`fgd-date-${risk.id}`} type="date" disabled={locked || residualBlocked} value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>

              <Field label="Notulen / Catatan FGD" htmlFor={`fgd-notes-${risk.id}`}>
                <Textarea id={`fgd-notes-${risk.id}`} rows={3} disabled={locked || residualBlocked} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ringkasan pembahasan peserta FGD" />
              </Field>

              {!locked && !residualBlocked && (
                <Button className="bg-brand-gradient" disabled={saving || !preview} onClick={submit}>
                  {saving ? <Loader2 className="animate-spin" /> : <Save />} Simpan Hasil FGD
                </Button>
              )}
            </div>
          </Panel>

          <div className="flex items-start gap-2.5 rounded-xl border bg-card p-4 text-xs text-muted-foreground">
            <Users className="mt-0.5 size-4 shrink-0 text-brand" />
            <span>Jika terdapat lebih dari satu nilai modus, fasilitator wajib memilih kandidat modus dan mencatat alasannya.</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function FgdAssessmentView() {
  const { ready, user, risks } = useStore()
  const params = useSearchParams()
  const router = useRouter()

  const riskId = params.get('risk') ?? ''
  const rawStage = params.get('stage') ?? 'inheren'
  const stage: AssessmentStage = VALID_STAGES.includes(rawStage as AssessmentStage) ? (rawStage as AssessmentStage) : 'inheren'

  const risk = risks.find((r) => r.id === riskId)

  if (!ready || !user) return null

  if (!risk) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <p className="text-sm font-medium">Risiko tidak ditemukan.</p>
        <Button variant="outline" render={<Link href="/unit/analisis" />}><ArrowLeft /> Kembali ke Analisis Risiko</Button>
      </div>
    )
  }

  const stageLabel = stage === 'inheren' ? 'Inheren' : stage === 'residual' ? 'Residual' : 'Treated (Setelah Perlakuan)'
  const from = params.get('from')
  const backHref = from === 'evaluasi' ? `/unit/evaluasi?risk=${risk.id}&tab=fgd` : `/unit/analisis?risk=${risk.id}`

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link href={backHref} className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> {from === 'evaluasi' ? 'Evaluasi Risiko' : 'Analisis Risiko'}
        </Link>
        <PageHeader
          title={`Penilaian FGD – ${stageLabel}`}
          description={`${risk.number} · ${risk.event}`}
        />
      </div>

      <FgdAssessmentForm
        key={`${risk.id}-${stage}`}
        risk={risk}
        stage={stage}
        onSaved={() => router.push(backHref)}
      />
    </div>
  )
}
