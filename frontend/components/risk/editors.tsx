'use client'

import Link from 'next/link'
import { useState } from 'react'
import { AlertTriangle, FileUp, Paperclip, Pencil, Plus, Save, Trash2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, InfoRow, Panel } from '@/components/shared/page-header'
import { RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { SimpleSelect } from '@/components/shared/simple-select'
import { RiskMatrix } from '@/components/risk/risk-matrix'
import { APPETITE_RULES, IMPACT_CRITERIA, IMPACT_LABELS, LIKELIHOOD_SCALE, POLICY_VERSION, TREATMENT_STRATEGIES, assess, isFraud } from '@/lib/risk-engine'
import { uid, useOrgName, useStore } from '@/lib/store'
import { MONTH_OPTIONS, TODAY, datesForMonthRange, formatDate, formatDateTime, formatRtpMonths, formatSize, isOverdue, monthOfDate } from '@/lib/format'
import type { AssessmentStage, ControlTarget, Evaluation, ExistingControl, RcaRecord, Risk, Rtp, TreatmentStrategy } from '@/lib/types'

export function useRiskEditable(risk: Risk) {
  const { user, isLocked } = useStore()
  if (!user || user.role !== 'user') return false
  if (risk.status === 'arsip') return false
  return !isLocked(risk.orgId, risk.year)
}

/* ---------------- Assessment ---------------- */

export function AssessmentEditor({ risk, stage }: { risk: Risk; stage: AssessmentStage }) {
  const { saveAssessment, user } = useStore()
  const editable = useRiskEditable(risk)
  const current = stage === 'inheren' ? risk.inherent : stage === 'residual' ? risk.residual : risk.treated
  const [pick, setPick] = useState<{ likelihood: number; impact: number } | null>(current ? { likelihood: current.likelihood, impact: current.impact } : null)
  const [date, setDate] = useState(current?.date ?? TODAY)
  const preview = pick ? assess(pick.likelihood, pick.impact) : null
  const residualBlocked = stage === 'residual' && !risk.inherent
  const label = stage === 'inheren' ? 'Penilaian Inheren' : stage === 'residual' ? 'Penilaian Residual' : 'Penilaian Setelah Perlakuan'
  const desc =
    stage === 'inheren'
      ? 'Tingkat risiko sebelum mempertimbangkan pengendalian yang ada'
      : stage === 'residual'
        ? 'Tingkat risiko setelah mempertimbangkan pengendalian yang ada'
        : 'Proyeksi tingkat risiko setelah RTP dilaksanakan'

  const save = async () => {
    if (!pick || !preview) return
    if (!date) return toast.error('Tanggal penilaian wajib diisi')
    try {
      await saveAssessment(risk.id, stage, { stage, ...pick, ...preview, date, method: 'langsung', policyVersion: POLICY_VERSION })
      toast.success(`${label} disimpan: skor ${preview.score} (${preview.level})`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan penilaian')
    }
  }

  return (
    <Panel
      title={label}
      description={desc}
      actions={
        editable && !residualBlocked ? (
          <Button variant="outline" size="sm" render={<Link href={`/unit/analisis/fgd?risk=${risk.id}&stage=${stage}`} />}>
            <Users /> Penilaian FGD
          </Button>
        ) : undefined
      }
    >
      {residualBlocked ? (
        <p className="text-xs text-muted-foreground">Lakukan penilaian inheren terlebih dahulu.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">{editable ? 'Klik sel matriks untuk memilih kombinasi kemungkinan dan dampak.' : 'Posisi penilaian saat ini.'}</p>
            <RiskMatrix
              highlight={pick}
              onSelect={
                editable
                  ? (key) => {
                      if (!key) return
                      const [l, i] = key.split('-').map(Number)
                      setPick({ likelihood: l, impact: i })
                    }
                  : undefined
              }
              selected={pick ? `${pick.likelihood}-${pick.impact}` : null}
            />
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-4">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Hasil perhitungan sistem</span>
              {preview && pick ? (
                <>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold tabular-nums text-foreground">{preview.score}</span>
                    <RiskLevelBadge level={preview.level} />
                  </div>
                  <dl className="flex flex-col gap-1.5 text-xs">
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Kemungkinan</dt><dd className="text-right font-medium">{pick.likelihood} – {LIKELIHOOD_SCALE[pick.likelihood - 1].label}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Dampak</dt><dd className="text-right font-medium">{pick.impact} – {IMPACT_LABELS[pick.impact - 1]}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Frekuensi</dt><dd className="text-right">{LIKELIHOOD_SCALE[pick.likelihood - 1].freq}</dd></div>
                  </dl>
                  <p className="border-t pt-2 text-[11px] leading-relaxed text-muted-foreground">
                    Kriteria dampak ({risk.category}): {IMPACT_CRITERIA[risk.category]?.[pick.impact - 1] ?? '-'}
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Belum dinilai.</p>
              )}
            </div>
            {current && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Tersimpan {formatDate(current.date)} · metode {current.method === 'fgd' ? 'FGD (modus)' : 'langsung'} · {current.policyVersion}
              </p>
            )}
            {editable && (
              <>
                <Field label="Tanggal penilaian" htmlFor={`d-${stage}`} required>
                  <Input id={`d-${stage}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </Field>
                <Button onClick={save} disabled={!pick} className="bg-brand-gradient"><Save /> Simpan penilaian</Button>
                <p className="text-[11px] text-muted-foreground">Penilai: {user?.name}. Skor dihitung otomatis dari matriks resmi dan tidak dapat diubah manual.</p>
              </>
            )}
          </div>
        </div>
      )}
    </Panel>
  )
}

/* ---------------- Existing controls ---------------- */

const CONTROL_TARGETS: ControlTarget[] = ['Kemungkinan', 'Dampak']
const EFFECTIVENESS: ExistingControl['effectiveness'][] = ['Efektif', 'Kurang Efektif']

export function ControlsEditor({ risk }: { risk: Risk }) {
  const { saveControls } = useStore()
  const editable = useRiskEditable(risk)
  const [list, setList] = useState<ExistingControl[]>(risk.controls)
  const update = (id: string, patch: Partial<ExistingControl>) => setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  return (
    <Panel
      title="Pengendalian yang Ada"
      description="Kontrol yang sudah berjalan (untuk kemungkinan atau dampak) dan dipertimbangkan dalam penilaian residual"
      actions={
        editable ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setList((l) => [
                ...l,
                { id: uid('c'), type: 'SOP', target: 'Kemungkinan', description: '', effectiveness: '' as ExistingControl['effectiveness'] },
              ])
            }
          >
            <Plus /> Tambah
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {list.length === 0 && <p className="text-xs text-muted-foreground">Belum ada pengendalian tercatat.</p>}
        {list.map((c, idx) => (
          <div
            key={c.id}
            className={
              editable
                ? 'grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_165px_170px_auto] md:items-start'
                : 'grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_auto_auto] md:items-start'
            }
          >
            {editable ? (
              <>
                <Textarea aria-label={`Uraian kontrol ${idx + 1}`} rows={1} value={c.description} onChange={(e) => update(c.id, { description: e.target.value })} placeholder="Uraian pengendalian" />
                <SimpleSelect
                  ariaLabel={`Target pengendalian ${idx + 1}`}
                  value={c.target ?? 'Kemungkinan'}
                  onChange={(v) => update(c.id, { target: v as ControlTarget })}
                  options={CONTROL_TARGETS.map((t) => ({ value: t, label: `Untuk ${t}` }))}
                />
                <SimpleSelect
                  ariaLabel={`Efektivitas kontrol ${idx + 1}`}
                  placeholder="Pilih efektivitas"
                  value={EFFECTIVENESS.includes(c.effectiveness) ? c.effectiveness : ''}
                  onChange={(v) => update(c.id, { effectiveness: v as ExistingControl['effectiveness'] })}
                  options={EFFECTIVENESS}
                />
                <Button variant="ghost" size="icon" aria-label="Hapus kontrol" onClick={() => setList((l) => l.filter((x) => x.id !== c.id))}><Trash2 /></Button>
              </>
            ) : (
              <>
                <span className="text-[13px] leading-relaxed">{c.description}</span>
                <span className="inline-flex w-fit items-center rounded-full bg-pale px-2.5 py-0.5 text-[11px] font-medium text-brand">
                  Untuk {c.target ?? 'Kemungkinan'}
                </span>
                <span className="text-xs text-muted-foreground md:text-right">{c.effectiveness}</span>
              </>
            )}
          </div>
        ))}
        {editable && (
          <div className="flex justify-end">
            <Button
              size="sm"
              onClick={async () => {
                if (list.some((c) => !c.description.trim())) return toast.error('Uraian pengendalian wajib diisi')
                if (list.some((c) => !EFFECTIVENESS.includes(c.effectiveness))) return toast.error('Efektivitas pengendalian wajib dipilih')
                try {
                  await saveControls(
                    risk.id,
                    list.map((c) => ({ ...c, target: c.target ?? 'Kemungkinan' })),
                  )
                  toast.success('Pengendalian disimpan')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Gagal menyimpan pengendalian')
                }
              }}
            >
              <Save /> Simpan pengendalian
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}

/* ---------------- Evaluation ---------------- */

const ESCALATIONS: Evaluation['escalation'][] = ['Dikelola Pemilik Risiko', 'Eskalasi ke Manajemen Atas', 'Keputusan Tingkat Direksi', 'Keputusan Dewan Pengawas / Tata Kelola Lain']

const EVALUATION_STRATEGIES: TreatmentStrategy[] = ['Mengurangi Dampak', 'Mengurangi Kemungkinan']
const TRIWULAN_OPTIONS = [
  { value: 'I', label: 'Triwulan I', dropdownLabel: 'Triwulan I (Januari – Maret)', startMonth: 1, endMonth: 3 },
  { value: 'II', label: 'Triwulan II', dropdownLabel: 'Triwulan II (April – Juni)', startMonth: 4, endMonth: 6 },
  { value: 'III', label: 'Triwulan III', dropdownLabel: 'Triwulan III (Juli – September)', startMonth: 7, endMonth: 9 },
  { value: 'IV', label: 'Triwulan IV', dropdownLabel: 'Triwulan IV (Oktober – Desember)', startMonth: 10, endMonth: 12 },
] as const

type TriwulanKey = (typeof TRIWULAN_OPTIONS)[number]['value']

function inferTriwulan(target?: string, startDate?: string): TriwulanKey {
  const t = (target ?? '').trim().toLowerCase()
  if (t.includes('triwulan iv')) return 'IV'
  if (t.includes('triwulan iii')) return 'III'
  if (t.includes('triwulan ii')) return 'II'
  if (t.includes('triwulan i')) return 'I'
  const m = monthOfDate(startDate, 1)
  if (m <= 3) return 'I'
  if (m <= 6) return 'II'
  if (m <= 9) return 'III'
  return 'IV'
}

export function EvaluationEditor({ risk }: { risk: Risk }) {
  const { rtps, saveEvaluation, saveRtp } = useStore()
  const orgName = useOrgName()
  const editable = useRiskEditable(risk)
  const basis = risk.residual ?? risk.inherent
  const rule = basis ? APPETITE_RULES[basis.level] : null
  const fraud = isFraud(risk.category, risk.fraudIndicator)
  const mustTreat = !!rule?.requiresTreatment || fraud

  const primaryRtp = rtps.find((t) => t.riskId === risk.id && t.status !== 'Dibatalkan') ?? rtps.find((t) => t.riskId === risk.id)

  const [strategy, setStrategy] = useState<TreatmentStrategy>(
    primaryRtp?.strategy && EVALUATION_STRATEGIES.includes(primaryRtp.strategy) ? primaryRtp.strategy : 'Mengurangi Dampak',
  )
  const [description, setDescription] = useState(primaryRtp?.description ?? '')
  const [outputIndicator, setOutputIndicator] = useState(primaryRtp?.outputIndicator ?? '')
  const [triwulan, setTriwulan] = useState<TriwulanKey>(() => inferTriwulan(primaryRtp?.target, primaryRtp?.startDate))
  const [pic, setPic] = useState(primaryRtp?.pic ?? risk.evaluation?.responsible ?? risk.owner)
  const [saving, setSaving] = useState(false)

  if (!basis) return <Panel title="Evaluasi Risiko"><p className="text-xs text-muted-foreground">Lakukan penilaian risiko terlebih dahulu sebelum evaluasi.</p></Panel>

  const needsRtpFields = strategy !== 'Menerima Risiko'

  const handleSave = async () => {
    if (fraud && strategy === 'Menerima Risiko') {
      return toast.error('Risiko fraud/korupsi berlaku prinsip zero tolerance: strategi "Menerima Risiko" tidak diperbolehkan.')
    }
    if (needsRtpFields && (!description.trim() || !outputIndicator.trim() || !pic.trim())) {
      return toast.error('Perlakuan, uraian, indikator keluaran, jadwal, dan penanggung jawab wajib diisi.')
    }
    if (!pic.trim()) {
      return toast.error('Penanggung jawab wajib diisi.')
    }

    const pickedTw = TRIWULAN_OPTIONS.find((o) => o.value === triwulan) ?? TRIWULAN_OPTIONS[0]
    const { startDate, endDate } = datesForMonthRange(risk.year, pickedTw.startMonth, pickedTw.endMonth)
    const label = pickedTw.label

    setSaving(true)
    try {
      if (needsRtpFields) {
        const rtpRes = await saveRtp({
          id: primaryRtp?.id || uid('rtp'),
          riskId: risk.id,
          strategy,
          description: description.trim(),
          outputIndicator: outputIndicator.trim(),
          target: label,
          pic: pic.trim(),
          startDate,
          endDate,
          budget: primaryRtp?.budget || '',
          expectedLevel: primaryRtp?.expectedLevel || 'Rendah',
          approvalRef: primaryRtp?.approvalRef || '',
          status: primaryRtp?.status || 'Belum Dimulai',
        })
        if (!rtpRes.ok) {
          toast.error(rtpRes.message ?? 'Gagal menyimpan rencana tindak pengendalian')
          setSaving(false)
          return
        }
      }

      const decision: Evaluation['decision'] = mustTreat || needsRtpFields ? 'Perlu Perlakuan' : 'Diterima (Dipantau)'
      await saveEvaluation(risk.id, {
        appetite: rule?.appetite ?? '',
        tolerance: risk.evaluation?.tolerance ?? '',
        priority: risk.evaluation?.priority ?? 1,
        decision,
        escalation: rule?.requiresEscalation ? 'Eskalasi ke Manajemen Atas' : (risk.evaluation?.escalation ?? 'Dikelola Pemilik Risiko'),
        reason: needsRtpFields ? `${strategy}: ${description.trim()}` : 'Risiko diterima dan dipantau sesuai selera risiko',
        responsible: pic.trim(),
        notes: risk.evaluation?.notes ?? '',
        date: TODAY,
      })
      toast.success('Evaluasi risiko dan rencana tindak pengendalian disimpan')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan evaluasi')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel title="Evaluasi Risiko" description="Kolom 1–12 & Treated Risk terisi otomatis dari Analisis & FGD; lengkapi Rencana Tindak Pengendalian (Kolom 15–19)">
      <div className="flex flex-col gap-5">
        {/* Bagian 1: Otomatis dari Identifikasi & Residual Risk (Kolom 1–12) */}
        <div className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-brand">Data Otomatis Analisis & Residual Risk</span>
            <span className="text-[11px] text-muted-foreground">Selera risiko: {rule?.appetite}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <InfoRow label="Sasaran / Proses Bisnis">{risk.objective} — {risk.businessProcess}</InfoRow>
            <InfoRow label="Divisi">{orgName(risk.orgId)}</InfoRow>
            <InfoRow label="Kategori Risiko">{risk.category}</InfoRow>
            <InfoRow label="Pernyataan Risiko">{risk.event}</InfoRow>
            <InfoRow label="Penyebab (UC/C)">{risk.cause || risk.rca?.rootCause || '-'} ({risk.causeType})</InfoRow>
            <InfoRow label={risk.residual ? 'Residual Risk (Prob × Dampak = Nilai)' : 'Inheren (Belum ada Residual)'}>
              <span className="inline-flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold">K{basis.likelihood} × D{basis.impact}</span>
                <RiskLevelBadge level={basis.level} score={basis.score} />
              </span>
            </InfoRow>
          </div>
        </div>

        {fraud && (
          <p className="flex gap-2 rounded-lg border border-lvl-st/30 bg-lvl-st/5 p-3 text-xs text-foreground">
            <AlertTriangle className="size-4 shrink-0 text-lvl-st" aria-hidden />
            Risiko fraud: berlaku prinsip zero tolerance, wajib memiliki rencana perlakuan dan tidak diperbolehkan memilih &quot;Menerima Risiko&quot;.
          </p>
        )}

        {/* Bagian 2: Form Rencana Tindak Pengendalian (Kolom 15–19) */}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Perlakuan" htmlFor="ev-strat" required className="md:col-span-2">
            <SimpleSelect
              id="ev-strat"
              disabled={!editable}
              value={strategy}
              onChange={(v) => setStrategy(v as TreatmentStrategy)}
              options={EVALUATION_STRATEGIES}
            />
          </Field>
          <Field label="Uraian" htmlFor="ev-desc" required={needsRtpFields} className="md:col-span-2">
            <Textarea
              id="ev-desc"
              rows={2}
              disabled={!editable || !needsRtpFields}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Uraian rencana tindak pengendalian"
            />
          </Field>
          <Field label="Indikator Keluaran" htmlFor="ev-ind" required={needsRtpFields}>
            <Input
              id="ev-ind"
              disabled={!editable || !needsRtpFields}
              value={outputIndicator}
              onChange={(e) => setOutputIndicator(e.target.value)}
              placeholder="Masukkan indikator keluaran"
            />
          </Field>
          <Field label="Jadwal (Triwulan Pelaksanaan)" htmlFor="ev-tw" required={needsRtpFields}>
            <SimpleSelect
              id="ev-tw"
              ariaLabel="Jadwal triwulan"
              disabled={!editable || !needsRtpFields}
              value={triwulan}
              onChange={(v) => setTriwulan(v as TriwulanKey)}
              options={TRIWULAN_OPTIONS.map((o) => ({ value: o.value, label: o.dropdownLabel }))}
            />
          </Field>
          <Field label="Penanggung Jawab" htmlFor="ev-pic" required className="md:col-span-2">
            <Input
              id="ev-pic"
              disabled={!editable}
              value={pic}
              onChange={(e) => setPic(e.target.value)}
              placeholder="Masukkan penanggung jawab"
            />
          </Field>
        </div>

        {/* Bagian 3: Treated Risk Otomatis dari FGD Treated (Kolom 20–23) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-risk-r/5 px-4 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-risk-r">Treated Risk (Otomatis dari FGD Treated)</span>
            {risk.treated ? (
              <span className="inline-flex flex-wrap items-center gap-2 text-xs">
                <span>Probabilitas: <strong>{risk.treated.likelihood}</strong> · Dampak: <strong>{risk.treated.impact}</strong></span>
                <RiskLevelBadge level={risk.treated.level} score={risk.treated.score} />
              </span>
            ) : (
              <span className="text-xs text-muted-foreground">Belum dinilai (#N/A). Isi pada tab Formulir FGD Treated Risk.</span>
            )}
          </div>
          <Button variant="outline" size="sm" render={<Link href={`/unit/evaluasi?risk=${risk.id}&tab=fgd`} />}>
            <Users /> Buka FGD Treated
          </Button>
        </div>

        {editable && (
          <div className="flex justify-end">
            <Button disabled={saving} onClick={handleSave} className="bg-brand-gradient">
              <Save /> {saving ? 'Menyimpan...' : 'Simpan Evaluasi'}
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}

/* ---------------- RCA ---------------- */

export function RcaEditor({ risk }: { risk: Risk }) {
  const { saveRca } = useStore()
  const editable = useRiskEditable(risk)
  const [r, setR] = useState<RcaRecord>(() => ({
    whys: Array.from({ length: 5 }, (_, idx) => risk.rca?.whys?.[idx] ?? ''),
    rootCause: risk.rca?.rootCause ?? '',
    fishbone: risk.rca?.fishbone ?? {},
    status: risk.rca?.status ?? 'draft',
    updatedAt: risk.rca?.updatedAt ?? '',
  }))
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Analisis 5 Why" description={`Peristiwa: ${risk.event}`}>
        <ol className="flex flex-col gap-3">
          {r.whys.map((w, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-brand">{i + 1}</span>
              <Textarea
                aria-label={`Analisis ${i + 1}`}
                rows={1}
                disabled={!editable}
                value={w}
                placeholder={`Analisis ${i + 1}`}
                onChange={(e) => setR((p) => ({ ...p, whys: p.whys.map((x, j) => (j === i ? e.target.value : x)) }))}
              />
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Kesimpulan Akar Penyebab">
        <div className="flex flex-col gap-4">
          <Textarea aria-label="Akar penyebab" disabled={!editable} rows={3} value={r.rootCause} onChange={(e) => setR((p) => ({ ...p, rootCause: e.target.value }))} placeholder="Akar penyebab utama berdasarkan analisis di atas" />
          {editable && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <SimpleSelect ariaLabel="Status RCA" className="w-40" value={r.status} onChange={(v) => setR((p) => ({ ...p, status: v as RcaRecord['status'] }))} options={[{ value: 'draft', label: 'Draft' }, { value: 'direviu', label: 'Direviu' }, { value: 'final', label: 'Final' }]} />
              <Button
                onClick={async () => {
                  if (r.status === 'final' && !r.rootCause.trim()) return toast.error('Kesimpulan akar penyebab wajib diisi untuk status final')
                  try {
                    await saveRca(risk.id, { ...r, fishbone: Object.fromEntries(Object.entries(r.fishbone).map(([k, v]) => [k, v.filter((x) => x.trim())])), updatedAt: new Date().toISOString() })
                    toast.success('RCA disimpan')
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Gagal menyimpan RCA')
                  }
                }}
              >
                <Save /> Simpan RCA
              </Button>
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}

/* ---------------- RTP ---------------- */

const emptyRtp = (riskId: string): Rtp => ({
  id: '',
  riskId,
  strategy: 'Mengurangi Kemungkinan',
  description: '',
  outputIndicator: '',
  target: '',
  pic: '',
  startDate: TODAY,
  endDate: '2026-12-31',
  budget: '',
  expectedLevel: 'Rendah',
  approvalRef: '',
  status: 'Belum Dimulai',
})

export function RtpManager({ risk }: { risk: Risk }) {
  const { rtps, saveRtp, deleteRtp } = useStore()
  const editable = useRiskEditable(risk)
  const list = rtps.filter((t) => t.riskId === risk.id)
  const [form, setForm] = useState<Rtp | null>(null)
  const [error, setError] = useState('')
  const fraud = isFraud(risk.category, risk.fraudIndicator)

  const submit = async () => {
    if (!form) return
    if (fraud && form.strategy === 'Menerima Risiko') {
      return setError('Risiko fraud/korupsi berlaku prinsip zero tolerance: strategi "Menerima Risiko" tidak diperbolehkan.')
    }
    const sm = monthOfDate(form.startDate, 1)
    const em = Math.max(sm, monthOfDate(form.endDate, 12))
    const { startDate, endDate, label } = datesForMonthRange(risk.year, sm, em)
    const target = form.target.trim() || label
    if (!form.description.trim() || !form.outputIndicator.trim() || !picTrim(form.pic)) {
      return setError('Perlakuan, uraian, indikator keluaran, jadwal bulan, dan penanggung jawab wajib diisi.')
    }
    if (endDate < startDate) return setError('Bulan selesai tidak boleh sebelum bulan mulai.')
    const res = await saveRtp({ ...form, target, startDate, endDate, id: form.id || uid('rtp') })
    if (!res.ok) return setError(res.message ?? 'Gagal menyimpan')
    toast.success('RTP disimpan')
    setForm(null)
  }

  function picTrim(v: string) {
    return v.trim()
  }

  return (
    <Panel
      title="Rencana Tindak Pengendalian (RTP)"
      description={fraud ? 'Risiko fraud: minimal satu mitigasi wajib, strategi "Menerima Risiko" tidak diizinkan' : 'Tindakan untuk menurunkan tingkat risiko'}
      actions={editable ? <Button size="sm" onClick={() => { setError(''); setForm(emptyRtp(risk.id)) }}><Plus /> Tambah RTP</Button> : undefined}
      bodyClassName="p-0"
    >
      <ul className="divide-y">
        {list.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Belum ada RTP untuk risiko ini.</li>}
        {list.map((t) => {
          const late = isOverdue(t.endDate, t.status)
          return (
            <li key={t.id} className="flex flex-col gap-2 px-5 py-4 md:flex-row md:items-start md:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-[13px] font-medium leading-snug">{t.description}</span>
                <span className="text-[11px] text-muted-foreground">
                  Perlakuan: {t.strategy} · Jadwal: {formatRtpMonths(t.target, t.startDate, t.endDate)} · Penanggung Jawab: {t.pic}
                </span>
                <span className="text-[11px] text-muted-foreground">Indikator Keluaran: {t.outputIndicator}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <RtpStatusBadge status={late ? 'Terlambat' : t.status} />
                {editable && (
                  <>
                    <Button variant="ghost" size="icon-sm" aria-label="Ubah RTP" onClick={() => { setError(''); setForm(t) }}><Pencil /></Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Hapus RTP"
                      onClick={async () => {
                        const res = await deleteRtp(t.id)
                        if (res.ok) toast.success('RTP dihapus')
                        else toast.error(res.message ?? 'RTP tidak dapat dihapus')
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? 'Ubah Rencana Tindak Pengendalian (RTP)' : 'Tambah Rencana Tindak Pengendalian (RTP)'}</DialogTitle>
            <DialogDescription>{risk.number} · {risk.event}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Perlakuan" htmlFor="st" required className="md:col-span-2">
                <SimpleSelect id="st" value={form.strategy} onChange={(v) => setForm({ ...form, strategy: v as TreatmentStrategy })} options={TREATMENT_STRATEGIES.map((s) => ({ value: s, label: fraud && s === 'Menerima Risiko' ? `${s} (tidak diizinkan)` : s }))} />
              </Field>
              <Field label="Uraian" htmlFor="desc" required className="md:col-span-2">
                <Textarea id="desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Uraian rencana tindak pengendalian" />
              </Field>
              <Field label="Indikator Keluaran" htmlFor="oi" required>
                <Input id="oi" value={form.outputIndicator} onChange={(e) => setForm({ ...form, outputIndicator: e.target.value })} placeholder="Masukkan indikator keluaran" />
              </Field>
              <Field label="Bulan Mulai Rencana" htmlFor="sd" required>
                <SimpleSelect
                  id="sd"
                  value={String(monthOfDate(form.startDate, 1))}
                  onChange={(v) => {
                    const sm = Number(v)
                    const em = Math.max(sm, monthOfDate(form.endDate, sm))
                    const range = datesForMonthRange(risk.year, sm, em)
                    setForm({ ...form, startDate: range.startDate, endDate: range.endDate, target: range.label })
                  }}
                  options={MONTH_OPTIONS}
                />
              </Field>
              <Field label="Bulan Selesai Rencana" htmlFor="ed" required>
                <SimpleSelect
                  id="ed"
                  value={String(Math.max(monthOfDate(form.startDate, 1), monthOfDate(form.endDate, 12)))}
                  onChange={(v) => {
                    const sm = monthOfDate(form.startDate, 1)
                    const em = Math.max(sm, Number(v))
                    const range = datesForMonthRange(risk.year, sm, em)
                    setForm({ ...form, startDate: range.startDate, endDate: range.endDate, target: range.label })
                  }}
                  options={MONTH_OPTIONS}
                />
              </Field>
              <Field label="Jadwal (Ringkasan Bulan)" htmlFor="tg" required>
                <Input id="tg" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="Masukkan jadwal pelaksanaan" />
              </Field>
              <Field label="Penanggung Jawab" htmlFor="pic" required>
                <Input id="pic" value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} placeholder="Masukkan penanggung jawab" />
              </Field>
              {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">{error}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button onClick={submit}><Save /> Simpan RTP</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}

/* ---------------- Attachments ---------------- */

const ALLOWED = ['application/pdf', 'image/png', 'image/jpeg', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']

export function AttachmentsPanel({ risk }: { risk: Risk }) {
  const { attachments, rtps, uploadAttachment, deleteAttachment, user, settings } = useStore()
  const editable = useRiskEditable(risk)
  const list = attachments.filter((a) => a.riskId === risk.id)
  const riskRtps = rtps.filter((t) => t.riskId === risk.id)
  const [rtpId, setRtpId] = useState(riskRtps[0]?.id ?? '')
  const [desc, setDesc] = useState('')

  const onFile = async (file: File | undefined) => {
    if (!file || !user) return
    if (!ALLOWED.includes(file.type)) return toast.error('Format tidak didukung. Gunakan PDF, PNG, JPG, XLSX, atau DOCX.')
    if (file.size > settings.maxUploadMb * 1024 * 1024) return toast.error(`Ukuran maksimum ${settings.maxUploadMb} MB`)
    try {
      await uploadAttachment(file, risk.id, rtpId, desc || 'Bukti pendukung')
      setDesc('')
      toast.success(`${file.name} diunggah`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengunggah lampiran')
    }
  }

  return (
    <Panel title="Lampiran & Bukti" description={`PDF, PNG, JPG, XLSX, DOCX · maks ${settings.maxUploadMb} MB`} bodyClassName="p-0">
      {editable && (
        <div className="grid gap-3 border-b p-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <Field label="Terkait RTP" htmlFor="att-rtp">
            <SimpleSelect id="att-rtp" value={rtpId} onChange={setRtpId} options={[{ value: '', label: 'Tidak terkait RTP' }, ...riskRtps.map((t) => ({ value: t.id, label: t.description.slice(0, 50) }))]} />
          </Field>
          <Field label="Keterangan" htmlFor="att-desc">
            <Input id="att-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Masukkan keterangan lampiran" />
          </Field>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-within:ring-2 focus-within:ring-ring">
            <FileUp className="size-4" aria-hidden /> Unggah
            <input type="file" className="sr-only" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          </label>
        </div>
      )}
      <ul className="divide-y">
        {list.length === 0 && <li className="px-5 py-8 text-center text-xs text-muted-foreground">Belum ada lampiran.</li>}
        {list.map((a) => (
          <li key={a.id} className="flex items-center gap-3 px-5 py-3">
            <Paperclip className="size-4 shrink-0 text-brand" aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              {a.url ? (
                <a href={a.url} target="_blank" rel="noreferrer" className="truncate text-[13px] font-medium text-brand hover:underline">{a.name}</a>
              ) : (
                <span className="truncate text-[13px] font-medium">{a.name}</span>
              )}
              <span className="text-[11px] text-muted-foreground">{a.description} · {formatSize(a.size)} · {a.uploadedBy} · {formatDateTime(a.uploadedAt)}</span>
            </div>
            {editable && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Hapus ${a.name}`}
                onClick={async () => {
                  try {
                    await deleteAttachment(a.id)
                    toast.success('Lampiran dihapus')
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : 'Gagal menghapus lampiran')
                  }
                }}
              >
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  )
}
