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
import { APPETITE_RULES, IMPACT_CRITERIA, IMPACT_LABELS, LEVEL_ORDER, LIKELIHOOD_SCALE, POLICY_VERSION, TREATMENT_STRATEGIES, assess, isFraud } from '@/lib/risk-engine'
import { uid, useStore } from '@/lib/store'
import { TODAY, formatDate, formatDateTime, formatSize, isOverdue } from '@/lib/format'
import type { AssessmentStage, Evaluation, ExistingControl, RcaRecord, Risk, RiskLevel, Rtp, TreatmentStrategy } from '@/lib/types'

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

const CONTROL_TYPES: ExistingControl['type'][] = ['SOP', 'Pengawasan Internal', 'Reviu Berkala', 'Kontrol Regulasi', 'Monitoring Operasional', 'Preventif', 'Korektif']
const EFFECTIVENESS: ExistingControl['effectiveness'][] = ['Efektif', 'Cukup Efektif', 'Kurang Efektif', 'Belum Dinilai']

export function ControlsEditor({ risk }: { risk: Risk }) {
  const { saveControls } = useStore()
  const editable = useRiskEditable(risk)
  const [list, setList] = useState<ExistingControl[]>(risk.controls)
  const update = (id: string, patch: Partial<ExistingControl>) => setList((l) => l.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  return (
    <Panel
      title="Pengendalian yang Ada"
      description="Kontrol yang sudah berjalan dan dipertimbangkan dalam penilaian residual"
      actions={editable ? <Button size="sm" variant="outline" onClick={() => setList((l) => [...l, { id: uid('c'), type: 'SOP', description: '', effectiveness: 'Belum Dinilai' }])}><Plus /> Tambah</Button> : undefined}
    >
      <div className="flex flex-col gap-3">
        {list.length === 0 && <p className="text-xs text-muted-foreground">Belum ada pengendalian tercatat.</p>}
        {list.map((c, idx) => (
          <div key={c.id} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[180px_1fr_170px_auto] md:items-start">
            {editable ? (
              <>
                <SimpleSelect ariaLabel={`Jenis kontrol ${idx + 1}`} value={c.type} onChange={(v) => update(c.id, { type: v as ExistingControl['type'] })} options={CONTROL_TYPES} />
                <Textarea aria-label={`Uraian kontrol ${idx + 1}`} rows={1} value={c.description} onChange={(e) => update(c.id, { description: e.target.value })} placeholder="Uraian pengendalian" />
                <SimpleSelect ariaLabel={`Efektivitas kontrol ${idx + 1}`} value={c.effectiveness} onChange={(v) => update(c.id, { effectiveness: v as ExistingControl['effectiveness'] })} options={EFFECTIVENESS} />
                <Button variant="ghost" size="icon" aria-label="Hapus kontrol" onClick={() => setList((l) => l.filter((x) => x.id !== c.id))}><Trash2 /></Button>
              </>
            ) : (
              <>
                <span className="text-xs font-semibold text-brand">{c.type}</span>
                <span className="text-[13px] leading-relaxed">{c.description}</span>
                <span className="text-xs text-muted-foreground">{c.effectiveness}</span>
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
                try {
                  await saveControls(risk.id, list)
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

export function EvaluationEditor({ risk }: { risk: Risk }) {
  const { saveEvaluation } = useStore()
  const editable = useRiskEditable(risk)
  const basis = risk.residual ?? risk.inherent
  const rule = basis ? APPETITE_RULES[basis.level] : null
  const fraud = isFraud(risk.category, risk.fraudIndicator)
  const mustTreat = !!rule?.requiresTreatment || fraud
  const [e, setE] = useState<Evaluation>(
    risk.evaluation ?? {
      appetite: rule?.appetite ?? '',
      tolerance: '',
      priority: 1,
      decision: mustTreat ? 'Perlu Perlakuan' : 'Diterima (Dipantau)',
      escalation: rule?.requiresEscalation ? 'Eskalasi ke Manajemen Atas' : 'Dikelola Pemilik Risiko',
      reason: '',
      responsible: risk.owner,
      notes: '',
      date: TODAY,
    },
  )
  const set = <K extends keyof Evaluation>(k: K, v: Evaluation[K]) => setE((p) => ({ ...p, [k]: v }))

  if (!basis) return <Panel title="Evaluasi Risiko"><p className="text-xs text-muted-foreground">Lakukan penilaian risiko terlebih dahulu sebelum evaluasi.</p></Panel>

  return (
    <Panel title="Evaluasi Risiko" description="Perbandingan tingkat risiko terhadap selera risiko dan keputusan perlakuan">
      <div className="flex flex-col gap-4">
        <div className="grid gap-3 rounded-lg bg-muted/60 p-4 md:grid-cols-3">
          <InfoRow label="Dasar evaluasi">{risk.residual ? 'Residual' : 'Inheren'} <RiskLevelBadge level={basis.level} score={basis.score} className="ml-1" /></InfoRow>
          <InfoRow label="Selera risiko (kebijakan)">{rule?.appetite}</InfoRow>
          <InfoRow label="Rekomendasi sistem">{mustTreat ? 'Perlu perlakuan' : 'Diterima & dipantau'}{rule?.requiresEscalation ? ' + eskalasi' : ''}</InfoRow>
        </div>
        {fraud && (
          <p className="flex gap-2 rounded-lg border border-lvl-st/30 bg-lvl-st/5 p-3 text-xs text-foreground"><AlertTriangle className="size-4 shrink-0 text-lvl-st" aria-hidden /> Risiko fraud: keputusan wajib &quot;Perlu Perlakuan&quot; (zero tolerance).</p>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Keputusan" htmlFor="dec">
            <SimpleSelect id="dec" disabled={!editable || mustTreat} value={e.decision} onChange={(v) => set('decision', v as Evaluation['decision'])} options={['Perlu Perlakuan', 'Diterima (Dipantau)']} />
          </Field>
          <Field label="Tingkat keputusan / eskalasi" htmlFor="esc">
            <SimpleSelect id="esc" disabled={!editable} value={e.escalation} onChange={(v) => set('escalation', v as Evaluation['escalation'])} options={ESCALATIONS} />
          </Field>
          <Field label="Toleransi risiko" htmlFor="tol">
            <Input id="tol" disabled={!editable} value={e.tolerance} onChange={(ev) => set('tolerance', ev.target.value)} placeholder="Batas penyimpangan yang dapat diterima" />
          </Field>
          <Field label="Prioritas" htmlFor="prio">
            <Input id="prio" type="number" min={1} disabled={!editable} value={e.priority} onChange={(ev) => set('priority', Math.max(1, Number(ev.target.value)))} />
          </Field>
          <Field label="Penanggung jawab" htmlFor="resp" required>
            <Input id="resp" disabled={!editable} value={e.responsible} onChange={(ev) => set('responsible', ev.target.value)} />
          </Field>
          <Field label="Tanggal evaluasi" htmlFor="edate" required>
            <Input id="edate" type="date" disabled={!editable} value={e.date} onChange={(ev) => set('date', ev.target.value)} />
          </Field>
          <Field label="Alasan keputusan" htmlFor="reason" required className="md:col-span-2">
            <Textarea id="reason" disabled={!editable} value={e.reason} onChange={(ev) => set('reason', ev.target.value)} rows={2} />
          </Field>
        </div>
        {editable && (
          <div className="flex justify-end">
            <Button
              onClick={async () => {
                if (!e.responsible.trim()) return toast.error('Penanggung jawab wajib diisi')
                if (!e.date) return toast.error('Tanggal evaluasi wajib diisi')
                if (!e.reason.trim()) return toast.error('Alasan keputusan wajib diisi')
                try {
                  await saveEvaluation(risk.id, { ...e, appetite: rule?.appetite ?? e.appetite, decision: mustTreat ? 'Perlu Perlakuan' : e.decision })
                  toast.success('Evaluasi risiko disimpan')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Gagal menyimpan evaluasi')
                }
              }}
            >
              <Save /> Simpan evaluasi
            </Button>
          </div>
        )}
      </div>
    </Panel>
  )
}

/* ---------------- RCA ---------------- */

const FISHBONE = ['Manusia', 'Metode', 'Mesin/Peralatan', 'Material', 'Lingkungan', 'Pengukuran']

export function RcaEditor({ risk }: { risk: Risk }) {
  const { saveRca } = useStore()
  const editable = useRiskEditable(risk)
  const [r, setR] = useState<RcaRecord>(risk.rca ?? { whys: ['', '', '', '', ''], rootCause: '', fishbone: {}, status: 'draft', updatedAt: '' })
  return (
    <div className="flex flex-col gap-4">
      <Panel title="Analisis 5 Why" description={`Peristiwa: ${risk.event}`}>
        <ol className="flex flex-col gap-3">
          {r.whys.map((w, i) => (
            <li key={i} className="flex items-start gap-3">
              <span className="mt-2 flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-bold text-brand">{i + 1}</span>
              <Textarea
                aria-label={`Mengapa ke-${i + 1}`}
                rows={1}
                disabled={!editable}
                value={w}
                placeholder={i === 0 ? `Mengapa ${risk.event.toLowerCase()}?` : 'Mengapa hal di atas terjadi?'}
                onChange={(e) => setR((p) => ({ ...p, whys: p.whys.map((x, j) => (j === i ? e.target.value : x)) }))}
              />
            </li>
          ))}
        </ol>
      </Panel>
      <Panel title="Diagram Tulang Ikan (Fishbone)" description="Pisahkan faktor dengan baris baru">
        <div className="grid gap-3 md:grid-cols-3">
          {FISHBONE.map((f) => (
            <Field key={f} label={f} htmlFor={`fb-${f}`}>
              <Textarea
                id={`fb-${f}`}
                rows={3}
                disabled={!editable}
                value={(r.fishbone[f] ?? []).join('\n')}
                onChange={(e) => setR((p) => ({ ...p, fishbone: { ...p.fishbone, [f]: e.target.value.split('\n') } }))}
              />
            </Field>
          ))}
        </div>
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
  endDate: '2026-06-30',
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
    if (!form.description.trim() || !form.pic.trim() || !form.outputIndicator.trim() || !form.startDate || !form.endDate) {
      return setError('Uraian, indikator output, PIC, tanggal mulai, dan target selesai wajib diisi.')
    }
    if (form.endDate < form.startDate) return setError('Target selesai tidak boleh sebelum tanggal mulai.')
    const res = await saveRtp({ ...form, id: form.id || uid('rtp') })
    if (!res.ok) return setError(res.message ?? 'Gagal menyimpan')
    toast.success('RTP disimpan')
    setForm(null)
  }

  return (
    <Panel
      title="Rencana Perlakuan Risiko (RTP)"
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
                  {t.strategy} · PIC {t.pic} · {formatDate(t.startDate)} – {formatDate(t.endDate)} · Target {t.expectedLevel}
                </span>
                <span className="text-[11px] text-muted-foreground">Indikator: {t.outputIndicator}</span>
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
            <DialogTitle>{form?.id ? 'Ubah RTP' : 'Tambah RTP'}</DialogTitle>
            <DialogDescription>{risk.number} · {risk.event}</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Strategi perlakuan" htmlFor="st" required>
                <SimpleSelect id="st" value={form.strategy} onChange={(v) => setForm({ ...form, strategy: v as TreatmentStrategy })} options={TREATMENT_STRATEGIES.map((s) => ({ value: s, label: fraud && s === 'Menerima Risiko' ? `${s} (tidak diizinkan)` : s }))} />
              </Field>
              <Field label="Target tingkat risiko" htmlFor="el">
                <SimpleSelect id="el" value={form.expectedLevel} onChange={(v) => setForm({ ...form, expectedLevel: v as RiskLevel })} options={LEVEL_ORDER} />
              </Field>
              <Field label="Uraian rencana perlakuan" htmlFor="desc" required className="md:col-span-2">
                <Textarea id="desc" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </Field>
              <Field label="Indikator output" htmlFor="oi" required>
                <Input id="oi" value={form.outputIndicator} onChange={(e) => setForm({ ...form, outputIndicator: e.target.value })} />
              </Field>
              <Field label="Target" htmlFor="tg">
                <Input id="tg" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
              </Field>
              <Field label="PIC" htmlFor="pic" required>
                <Input id="pic" value={form.pic} onChange={(e) => setForm({ ...form, pic: e.target.value })} />
              </Field>
              <Field label="Anggaran" htmlFor="bud">
                <Input id="bud" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder="Rp / Non-anggaran" />
              </Field>
              <Field label="Tanggal mulai" htmlFor="sd" required>
                <Input id="sd" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </Field>
              <Field label="Target selesai" htmlFor="ed" required>
                <Input id="ed" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
              </Field>
              <Field label="Referensi persetujuan" htmlFor="ar" className="md:col-span-2">
                <Input id="ar" value={form.approvalRef} onChange={(e) => setForm({ ...form, approvalRef: e.target.value })} placeholder="No. nota dinas / memo" />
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
            <Input id="att-desc" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="mis. Notulen rapat koordinasi" />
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
