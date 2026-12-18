'use client'

import type { Dispatch, SetStateAction } from 'react'
import { ClipboardCheck, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/shared/page-header'
import { SimpleSelect } from '@/components/shared/simple-select'
import { IMPACT_LABELS, LIKELIHOOD_SCALE } from '@/lib/risk-engine'
import type { Risk, Triwulan } from '@/lib/types'
import { TRIWULAN_LIST, PROBABILITY_LABELS, IMPACT_SCORE_LABELS, inferTriwulanFromDate, triwulanLabel, type IncidentFormState } from './monitoring-shared'

export function IncidentDialog({
  incDialog,
  setIncDialog,
  handleSelectIncidentRisk,
  unitRisks,
  incError,
  savingInc,
  submitIncident,
  isTriwulanClosed,
}: {
  incDialog: IncidentFormState | null
  setIncDialog: Dispatch<SetStateAction<IncidentFormState | null>>
  handleSelectIncidentRisk: (riskId: string) => void
  unitRisks: Risk[]
  incError: string
  savingInc: boolean
  submitIncident: () => Promise<void>
  /** Triwulan yang sudah berakhir atau ditutup admin tidak dapat dipilih. */
  isTriwulanClosed: (tw: Triwulan) => boolean
}) {
  const twClosed = !!incDialog && (!!incDialog.incidentDate || incDialog.isNihil) && isTriwulanClosed(incDialog.triwulan)
  return (
    <Dialog open={!!incDialog} onOpenChange={(o) => !o && setIncDialog(null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{incDialog?.id ? 'Ubah Catatan Keterjadian Risiko' : 'Catat Keterjadian Risiko'}</DialogTitle>
          <DialogDescription>
            Pilih risikonya, lalu isi kapan dan bagaimana kejadiannya.
          </DialogDescription>
        </DialogHeader>

        {incDialog && (
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Risiko (Pernyataan Risiko)" htmlFor="inc-risk" required className="md:col-span-2">
              <SimpleSelect
                id="inc-risk"
                placeholder="Pilih risiko..."
                value={incDialog.riskId}
                onChange={handleSelectIncidentRisk}
                options={unitRisks.map((r) => ({ value: r.id, label: `${r.number} · ${r.event}` }))}
              />
            </Field>

            <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3.5 py-2.5 md:col-span-2">
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-foreground">Belum ada kejadian (NIHIL)</span>
                <span className="text-[11px] text-muted-foreground">
                  Aktifkan apabila tidak terdapat kejadian risiko pada triwulan ini.
                </span>
              </div>
              <Switch
                checked={incDialog.isNihil}
                onCheckedChange={(v) => setIncDialog({ ...incDialog, isNihil: v })}
              />
            </div>

            {incDialog.isNihil ? (
              <Field label="Triwulan" htmlFor="inc-tw" required className="md:col-span-2">
                <SimpleSelect
                  id="inc-tw"
                  value={incDialog.triwulan}
                  onChange={(v) => setIncDialog({ ...incDialog, triwulan: v as Triwulan })}
                  options={TRIWULAN_LIST.filter((t) => !isTriwulanClosed(t) || t === incDialog.triwulan).map((t) => ({
                    value: t,
                    label: isTriwulanClosed(t) ? `${triwulanLabel(t)} – ditutup` : triwulanLabel(t),
                  }))}
                />
              </Field>
            ) : (
              <Field
                label="Tanggal Kejadian"
                htmlFor="inc-date"
                required
                hint={
                  incDialog.incidentDate
                    ? twClosed
                      ? `${triwulanLabel(incDialog.triwulan)} sudah ditutup; kejadian pada triwulan ini tidak dapat dicatat lagi.`
                      : `Masuk ke ${triwulanLabel(incDialog.triwulan)}`
                    : undefined
                }
                className="md:col-span-2"
              >
                <Input
                  id="inc-date"
                  type="date"
                  value={incDialog.incidentDate}
                  onChange={(e) => {
                    const nextDate = e.target.value
                    setIncDialog({
                      ...incDialog,
                      incidentDate: nextDate,
                      triwulan: nextDate ? inferTriwulanFromDate(nextDate) : incDialog.triwulan,
                    })
                  }}
                />
              </Field>
            )}

            {!incDialog.isNihil && (
              <>
                <Field label="Nama Kejadian" htmlFor="inc-name" required className="md:col-span-2">
                  <Textarea
                    id="inc-name"
                    rows={2}
                    value={incDialog.incidentName}
                    onChange={(e) => setIncDialog({ ...incDialog, incidentName: e.target.value })}
                    placeholder="Uraikan nama kejadian yang terjadi"
                  />
                </Field>

                <Field label="Tempat Kejadian" htmlFor="inc-loc" className="md:col-span-2">
                  <Input
                    id="inc-loc"
                    value={incDialog.location}
                    onChange={(e) => setIncDialog({ ...incDialog, location: e.target.value })}
                    placeholder="Masukkan tempat kejadian"
                  />
                </Field>
              </>
            )}

            {!incDialog.isNihil && (
              <>
                <Field label="Skor Kemungkinan (1–5)" htmlFor="inc-prob" required>
                  <SimpleSelect
                    id="inc-prob"
                    value={String(incDialog.probabilityScore)}
                    onChange={(v) => setIncDialog({ ...incDialog, probabilityScore: Number(v) })}
                    options={LIKELIHOOD_SCALE.map((s) => ({
                      value: String(s.score),
                      label: `${s.score} – ${PROBABILITY_LABELS[s.score]}`,
                    }))}
                  />
                </Field>

                <Field label="Skor Dampak (1–5)" htmlFor="inc-imp" required>
                  <SimpleSelect
                    id="inc-imp"
                    value={String(incDialog.impactScore)}
                    onChange={(v) => setIncDialog({ ...incDialog, impactScore: Number(v) })}
                    options={IMPACT_LABELS.map((_, i) => ({
                      value: String(i + 1),
                      label: `${i + 1} – ${IMPACT_SCORE_LABELS[i + 1]}`,
                    }))}
                  />
                </Field>
              </>
            )}

            {!incDialog.isNihil && (
              <Field label="Pemicu Kejadian" htmlFor="inc-trig" className="md:col-span-2">
                <Textarea
                  id="inc-trig"
                  rows={2}
                  value={incDialog.trigger}
                  onChange={(e) => setIncDialog({ ...incDialog, trigger: e.target.value })}
                  placeholder="Penyebab atau pemicu terjadinya kejadian"
                />
              </Field>
            )}

            {incError && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive md:col-span-2">
                {incError}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => setIncDialog(null)}>
            Batal
          </Button>
          <Button className="bg-brand-gradient" disabled={savingInc} onClick={submitIncident}>
            {savingInc ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}
            {savingInc ? 'Menyimpan...' : 'Simpan Kejadian'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
