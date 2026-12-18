'use client'

import { formatDate } from '@/lib/format'
import type { AppUser, Risk, RiskIncident, Triwulan } from '@/lib/types'
import { PROBABILITY_LABELS, IMPACT_SCORE_LABELS, entryTriwulan, triwulanLabel, type RtpRow } from './monitoring-shared'

export function MonitoringPrint({
  section,
  printTriwulans,
  allScopedIncidents,
  allScopedRtps,
  mode,
  orgName,
  user,
  year,
  risks,
}: {
  section: 'pengendalian' | 'keterjadian'
  printTriwulans: Triwulan[]
  allScopedIncidents: RiskIncident[]
  allScopedRtps: RtpRow[]
  mode: 'unit' | 'company'
  orgName: (id: string) => string
  user: AppUser
  year: number
  risks: Risk[]
}) {
  return (
    <div className="hidden print:block text-[11px] text-black">
      {printTriwulans.map((tw) => {
        const twIncidents = allScopedIncidents
          .filter((i) => i.triwulan === tw)
          .sort((a, b) => (a.incidentDate || '').localeCompare(b.incidentDate || ''))
        // Semua RTP tahun ini tampil di setiap triwulan; progresnya diambil dari catatan triwulan tersebut.
        const twRtps = allScopedRtps
        const unitLabel =
          mode === 'company' ? 'PERUMDA AIR MINUM TIRTA HITA BULELENG' : orgName(user.orgId).toUpperCase()

        return (
          <div key={tw} className="mb-8 break-after-page">
            <h2 className="font-sans mb-2 text-center text-sm font-bold uppercase">
              {section === 'keterjadian' ? 'PEMANTAUAN TERHADAP KETERJADIAN RISIKO' : 'PEMANTAUAN PENGENDALIAN RISIKO'} — TRIWULAN {tw}
            </h2>
            <div className="mb-3 grid grid-cols-[180px_1fr] gap-y-0.5 text-[11px]">
              <span>Nama Unit Pemilik Risiko</span>
              <span>: {unitLabel}</span>
              <span>Tahun</span>
              <span>: {year}</span>
              <span>Periode</span>
              <span>: {triwulanLabel(tw)}</span>
            </div>

            {section === 'keterjadian' && (
            <table className="mb-6 w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-200 font-bold">
                  <th className="border border-black px-2 py-1">No</th>
                  <th className="border border-black px-2 py-1">Bagian / Unit</th>
                  <th className="border border-black px-2 py-1">Nama Kejadian</th>
                  <th className="border border-black px-2 py-1">Pernyataan Risiko</th>
                  <th className="border border-black px-2 py-1">Waktu Kejadian</th>
                  <th className="border border-black px-2 py-1">Tempat Kejadian</th>
                  <th className="border border-black px-2 py-1">Skor Probability</th>
                  <th className="border border-black px-2 py-1">Skor Dampak</th>
                  <th className="border border-black px-2 py-1">Pemicu Kejadian</th>
                </tr>
              </thead>
              <tbody>
                {twIncidents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="border border-black px-2 py-2 text-center">
                      NIHIL — Belum ada keterjadian tercatat pada Triwulan {tw}.
                    </td>
                  </tr>
                ) : (
                  twIncidents.map((inc, idx) => {
                    const risk = risks.find((r) => r.id === inc.riskId)
                    return (
                      <tr key={inc.id}>
                        <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                        <td className="border border-black px-2 py-1">{orgName(inc.orgId)}</td>
                        <td className="border border-black px-2 py-1">
                          {inc.isNihil ? 'NIHIL' : inc.incidentName}
                        </td>
                        <td className="border border-black px-2 py-1">{risk?.event ?? '-'}</td>
                        <td className="border border-black px-2 py-1">
                          {inc.isNihil ? `Belum ada kejadian TW ${tw}` : formatDate(inc.incidentDate)}
                        </td>
                        <td className="border border-black px-2 py-1">{inc.location || '-'}</td>
                        <td className="border border-black px-2 py-1">
                          {inc.isNihil ? '-' : `${inc.probabilityNote ? `${inc.probabilityNote} ` : ''}${inc.probabilityScore} (${PROBABILITY_LABELS[inc.probabilityScore] ?? ''})`}
                        </td>
                        <td className="border border-black px-2 py-1">
                          {inc.isNihil ? '-' : `${inc.impactScore} (${IMPACT_SCORE_LABELS[inc.impactScore] ?? ''})`}
                        </td>
                        <td className="border border-black px-2 py-1">{inc.trigger || '-'}</td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            )}

            {section === 'pengendalian' && (
            <table className="w-full border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-200 font-bold">
                  <th className="w-8 border border-black px-2 py-1">NO</th>
                  <th className="border border-black px-2 py-1">PERNYATAAN RISIKO</th>
                  <th className="border border-black px-2 py-1">MITIGASI</th>
                  <th className="w-40 border border-black px-2 py-1">BAGIAN</th>
                </tr>
              </thead>
              <tbody>
                {twRtps.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="border border-black px-2 py-2 text-center">
                      Belum ada rencana mitigasi pada periode {year}.
                    </td>
                  </tr>
                ) : (
                  twRtps.map((row, idx) => {
                    const progress = row.entries.find((e) => entryTriwulan(e) === tw)
                    return (
                    <tr key={row.id}>
                      <td className="border border-black px-2 py-1 text-center">{idx + 1}</td>
                      <td className="border border-black px-2 py-1">{row.risk.event}</td>
                      <td className="border border-black px-2 py-1">
                        {row.rtp.description}
                        {progress?.actualResult ? ` — Progres: ${progress.actualResult}` : ' — Belum ada progres'}
                      </td>
                      <td className="border border-black px-2 py-1">{orgName(row.risk.orgId)}</td>
                    </tr>
                    )
                  })
                )}
              </tbody>
            </table>
            )}
          </div>
        )
      })}
    </div>
  )
}
