'use client'

import { RiskLevelBadge, RtpStatusBadge } from '@/components/shared/badges'
import { today, formatDate, formatMonthOnly, formatRtpMonths } from '@/lib/format'
import { isFraud } from '@/lib/risk-engine'
import type { Assessment, Attachment, MonitoringEntry, ReportStatus, Risk, RiskContext, Rtp } from '@/lib/types'
import { TRIWULAN_LABELS, buildDivisionReport, formatEffectiveness, isDraftReport } from './division-report-data'
import { ReportRiskMap } from './report-risk-map'

const WHYS = [0, 1, 2, 3, 4]

const filled = (value?: string | null) => (value && value.trim() && value.trim() !== '-' ? value : '-')

/** Nomor halaman pada margin kertas; hanya aktif selama template laporan ini ada di halaman. */
function pageFooterCss(divisionName: string, year: number, draft: boolean) {
  const label = `Laporan Manajemen Risiko ${divisionName} - Periode ${year}${draft ? ' - DRAF' : ''}`.replace(/["\\<\n\r]/g, ' ')
  const font = 'font-family: sans-serif; font-size: 8pt; color: #64748b;'
  return `@media print { @page { size: A4 landscape; margin: 12mm 12mm 15mm; @bottom-left { content: "${label}"; ${font} } @bottom-right { content: "Halaman " counter(page) " dari " counter(pages); ${font} } } }`
}

function AssessmentCell({ value }: { value: Assessment | null }) {
  if (!value) return <span className="text-slate-400">-</span>
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="font-mono text-[10px]">P{value.likelihood}×D{value.impact}</span>
      <RiskLevelBadge level={value.level} score={value.score} />
    </div>
  )
}

export function DivisionReportDocument({
  divisionName,
  year,
  status,
  context,
  risks,
  rtps,
  monitoring,
  attachments,
  fallbackSignerName = '-',
  fallbackSignerPosition = '',
}: {
  divisionName: string
  year: number
  status: ReportStatus
  context?: RiskContext
  risks: Risk[]
  rtps: Rtp[]
  monitoring: MonitoringEntry[]
  attachments: Attachment[]
  fallbackSignerName?: string
  fallbackSignerPosition?: string
}) {
  const { rows, monitoredRows, rtpCount, effectiveness, totalOccurrences, byLevel, strategicRows, businessRows, stakeholderRows } =
    buildDivisionReport({ divisionName, context, risks, rtps, monitoring, attachments })
  const draft = isDraftReport(status)

  return (
        <article className="report-print mx-auto flex flex-col gap-7 rounded-2xl border bg-white p-8 text-slate-900 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <style>{pageFooterCss(divisionName, year, draft)}</style>
          {draft && (
            <div aria-hidden className="pointer-events-none fixed inset-0 z-10 hidden items-center justify-center print:flex">
              <span className="-rotate-[28deg] text-[150px] font-black tracking-[0.2em] text-slate-500 opacity-10">DRAF</span>
            </div>
          )}

          {/* Kop Laporan Resmi */}
          <header className="relative overflow-hidden rounded-xl border border-slate-200 bg-gradient-to-r from-[#102d50] via-[#163f69] to-[#1d5f91] p-6 text-white print:rounded-none">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8cc8f4]">
                  Perumda Air Minum Tirta Hita Buleleng · SIMARI THB
                </span>
                <h1 className="text-xl font-bold tracking-tight md:text-2xl">
                  LAPORAN MANAJEMEN RISIKO DIVISI
                </h1>
                <p className="text-sm text-white/90">
                  {divisionName} · Periode Penerapan {year}
                </p>
              </div>
              <div className="flex flex-col items-start gap-1 rounded-lg bg-white/10 px-4 py-2.5 text-xs backdrop-blur md:items-end">
                <span className="text-white/75">Status Laporan</span>
                <span className="text-sm font-bold uppercase tracking-wide text-white">{status}</span>
                {draft && (
                  <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#102d50]">
                    DRAF · BELUM DISETUJUI
                  </span>
                )}
                <span className="text-[11px] text-white/75">Dicetak: {formatDate(today())}</span>
              </div>
            </div>
          </header>

          {/* Ringkasan Eksekutif */}
          <section className="flex flex-col gap-3 break-inside-avoid">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">★</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Ringkasan Eksekutif Profil Risiko &amp; Pengendalian
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Total Risiko</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{risks.length}</div>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-red-700">Sangat Tinggi</div>
                <div className="text-xl font-bold tabular-nums text-red-700">{byLevel[0].count}</div>
              </div>
              <div className="rounded-lg border border-orange-200 bg-orange-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-orange-700">Tinggi</div>
                <div className="text-xl font-bold tabular-nums text-orange-700">{byLevel[1].count}</div>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-amber-700">Sedang</div>
                <div className="text-xl font-bold tabular-nums text-amber-700">{byLevel[2].count}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Total RTP</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{rtpCount}</div>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-emerald-700">Efektivitas RTP</div>
                <div className="text-xl font-bold tabular-nums text-emerald-700">{formatEffectiveness(effectiveness)}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Kejadian Risiko</div>
                <div className="text-xl font-bold tabular-nums text-[#102d50]">{totalOccurrences}</div>
              </div>
            </div>
          </section>

          {/* Bab I: Konteks Manajemen Risiko */}
          <section className="flex flex-col gap-4">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">I</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Penetapan Konteks Manajemen Risiko
              </h2>
            </div>

            <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs sm:grid-cols-2">
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Nama Pemilik Risiko</span>
                <p className="font-semibold text-slate-900">{context?.owner || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Jabatan Pemilik Risiko</span>
                <p className="font-semibold text-slate-900">{context?.ownerPosition || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Nama Koordinator Pengelola Risiko</span>
                <p className="font-semibold text-slate-900">{context?.coordinator || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Jabatan Koordinator Pengelola Risiko</span>
                <p className="font-semibold text-slate-900">{context?.coordinatorPosition || '-'}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Periode Penerapan</span>
                <p className="font-semibold text-slate-900">{year}</p>
              </div>
              <div>
                <span className="text-[11px] font-semibold text-slate-500">Selera Risiko</span>
                <p className="font-semibold text-slate-900">{context?.riskAppetite || '10'}</p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <div className="no-scrollbar overflow-x-auto">
                <p className="mb-1.5 text-xs font-bold text-[#102d50]">1. Sasaran Strategis / Program Pemilik Risiko / Unit</p>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                      <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Nama Konteks (Sasaran / Program)</th>
                      <th className="w-[40%] border border-slate-300 px-2.5 py-1.5">Unit / Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strategicRows.length === 0 ? (
                      <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                    ) : (
                      strategicRows.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line text-slate-700">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="no-scrollbar overflow-x-auto">
                <p className="mb-1.5 text-xs font-bold text-[#102d50]">2. Proses Bisnis Pemilik Risiko / Unit</p>
                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                      <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                      <th className="border border-slate-300 px-2.5 py-1.5">Nama Konteks (Proses Bisnis)</th>
                      <th className="w-[40%] border border-slate-300 px-2.5 py-1.5">Unit / Bagian</th>
                    </tr>
                  </thead>
                  <tbody>
                    {businessRows.length === 0 ? (
                      <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                    ) : (
                      businessRows.map((item, idx) => (
                        <tr key={item.id} className="align-top">
                          <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                          <td className="border border-slate-300 px-2.5 py-1.5 whitespace-pre-line text-slate-700">{item.unit || '-'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <p className="mb-1.5 text-xs font-bold text-[#102d50]">3. Daftar Pemangku Kepentingan</p>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-1.5 text-center">No.</th>
                    <th className="border border-slate-300 px-2.5 py-1.5">Daftar Pemangku Kepentingan (Internal &amp; Eksternal)</th>
                    <th className="w-48 border border-slate-300 px-2.5 py-1.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {stakeholderRows.length === 0 ? (
                    <tr><td colSpan={3} className="border border-slate-300 px-3 py-2 text-center text-slate-500">-</td></tr>
                  ) : (
                    stakeholderRows.map((item, idx) => (
                      <tr key={item.id} className="align-top">
                        <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{idx + 1}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{item.name}</td>
                        <td className="border border-slate-300 px-2.5 py-1.5">{item.category}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bab II: Identifikasi Risiko & Root Cause Analysis */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">II</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Identifikasi Risiko &amp; Root Cause Analysis (Risk Register)
              </h2>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Sasaran / Proses Bisnis &amp; Unit</th>
                    <th className="w-32 border border-slate-300 px-2.5 py-2">Kategori Risiko</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pernyataan Risiko</th>
                    <th className="border border-slate-300 px-2.5 py-2">Sebab &amp; Akar Penyebab (RCA)</th>
                    <th className="w-12 border border-slate-300 px-1.5 py-2 text-center">UC/C</th>
                    <th className="border border-slate-300 px-2.5 py-2">Dampak (Pihak Terkena)</th>
                    <th className="w-36 border border-slate-300 px-2.5 py-2">Skenario Fraud</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={8} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada risiko tercatat.</td></tr>
                  ) : (
                    rows.map(({ no, risk: r }) => (
                      <tr key={r.id} className="align-top">
                        <td className="border border-slate-300 px-2 py-2 text-center">
                          <div className="font-bold tabular-nums">{no}</div>
                          <div className="font-mono text-[10px] text-[#1d5f91]">{r.number}</div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div className="font-medium text-slate-900">{r.businessProcess || r.objective}</div>
                          <div className="mt-0.5 text-[10px] text-slate-600">Unit: {r.owner || divisionName}</div>
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2">{r.category}</td>
                        <td className="border border-slate-300 px-2.5 py-2 font-medium text-slate-900">{r.event}</td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div>{r.cause}</div>
                          {r.rca?.rootCause && (
                            <div className="mt-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-700">
                              RCA: {r.rca.rootCause}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-2 text-center font-bold">{r.causeType}</td>
                        <td className="border border-slate-300 px-2.5 py-2">
                          <div>{r.impactDesc}</div>
                          {r.stakeholders && (
                            <div className="mt-0.5 text-[10px] text-slate-600">Pihak: {r.stakeholders}</div>
                          )}
                        </td>
                        <td className="border border-slate-300 px-2.5 py-2 text-slate-700">
                          {r.fraudScenario || (isFraud(r.category, r.fraudIndicator) ? 'Terindikasi fraud' : '-')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <p className="mb-1.5 text-xs font-bold text-[#102d50]">Analisis Akar Masalah (5 Why)</p>
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pernyataan Risiko</th>
                    {WHYS.map((w) => (
                      <th key={w} className="w-[12%] border border-slate-300 px-2 py-2">Why {w + 1}</th>
                    ))}
                    <th className="w-[16%] border border-slate-300 px-2.5 py-2">Akar Penyebab</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={8} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada analisis akar masalah.</td></tr>
                  ) : (
                    rows.map(({ no, risk: r }) => (
                      <tr key={r.id} className="align-top">
                        <td className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">{no}</td>
                        <td className="border border-slate-300 px-2.5 py-2 font-medium text-slate-900">{r.event}</td>
                        {WHYS.map((w) => (
                          <td key={w} className="border border-slate-300 px-2 py-2">{filled(r.rca?.whys?.[w])}</td>
                        ))}
                        <td className="border border-slate-300 px-2.5 py-2 font-medium text-slate-900">{filled(r.rca?.rootCause)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Bab III: Analisis, Evaluasi, RTP & Treated Risk */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">III</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                Analisis Risiko, Evaluasi, Rencana Tindak Pengendalian &amp; Treated Risk
              </h2>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="w-10 border border-slate-300 px-2 py-2 text-center">No</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pernyataan Risiko</th>
                    <th className="w-24 border border-slate-300 px-2 py-2 text-center">Inheren Risk</th>
                    <th className="border border-slate-300 px-2.5 py-2">Pengendalian yang Ada &amp; Efektivitas</th>
                    <th className="w-24 border border-slate-300 px-2 py-2 text-center">Residual Risk</th>
                    <th className="border border-slate-300 px-2.5 py-2">Rencana Tindak Pengendalian (RTP)</th>
                    <th className="w-24 border border-slate-300 px-2 py-2 text-center">Jadwal (Bulan)</th>
                    <th className="w-32 border border-slate-300 px-2.5 py-2">Penanggung Jawab</th>
                    <th className="w-24 border border-slate-300 px-2 py-2 text-center">Treated Risk</th>
                  </tr>
                </thead>
                {rows.length === 0 ? (
                  <tbody>
                    <tr><td colSpan={9} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada data analisis dan evaluasi.</td></tr>
                  </tbody>
                ) : (
                  rows.map(({ no, risk: r, rtps: riskRtps }) => {
                    const span = Math.max(1, riskRtps.length)
                    return (
                      <tbody key={r.id} className="break-inside-avoid">
                        {Array.from({ length: span }, (_, i) => {
                          const rtp = riskRtps[i]?.rtp
                          return (
                            <tr key={rtp?.id ?? 'kosong'} className="align-top">
                              {i === 0 && (
                                <>
                                  <td rowSpan={span} className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">{no}</td>
                                  <td rowSpan={span} className="border border-slate-300 px-2.5 py-2">
                                    <div className="font-mono text-[10px] text-[#1d5f91]">{r.number}</div>
                                    <div className="font-medium text-slate-900">{r.event}</div>
                                  </td>
                                  <td rowSpan={span} className="border border-slate-300 px-2 py-2 text-center"><AssessmentCell value={r.inherent} /></td>
                                  <td rowSpan={span} className="border border-slate-300 px-2.5 py-2">
                                    {r.controls.length === 0 ? (
                                      <span className="text-slate-500">-</span>
                                    ) : (
                                      <ol className="flex flex-col gap-1.5">
                                        {r.controls.map((c, ci) => (
                                          <li key={c.id}>
                                            <div>{r.controls.length > 1 ? `${ci + 1}. ` : ''}{c.description}</div>
                                            <div className={c.effectiveness === 'Efektif' ? 'text-[10px] font-semibold text-emerald-700' : 'text-[10px] font-semibold text-orange-700'}>
                                              {c.effectiveness}
                                            </div>
                                          </li>
                                        ))}
                                      </ol>
                                    )}
                                  </td>
                                  <td rowSpan={span} className="border border-slate-300 px-2 py-2 text-center"><AssessmentCell value={r.residual} /></td>
                                </>
                              )}
                              <td className="border border-slate-300 px-2.5 py-2">
                                {rtp ? (
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-semibold text-[#102d50]">{rtp.strategy}</span>
                                    <span>{rtp.description}</span>
                                    <span className="text-[10px] text-slate-600">Output: {filled(rtp.outputIndicator)}</span>
                                  </div>
                                ) : (
                                  <span className="text-slate-500">-</span>
                                )}
                              </td>
                              <td className="border border-slate-300 px-2 py-2 text-center">
                                {rtp ? formatRtpMonths(rtp.target, rtp.startDate, rtp.endDate) : '-'}
                              </td>
                              <td className="border border-slate-300 px-2.5 py-2">{filled(rtp?.pic)}</td>
                              {i === 0 && (
                                <td rowSpan={span} className="border border-slate-300 px-2 py-2 text-center"><AssessmentCell value={r.treated} /></td>
                              )}
                            </tr>
                          )
                        })}
                      </tbody>
                    )
                  })
                )}
              </table>
            </div>
          </section>

          {/* Bab IV: Pemantauan Pengendalian & Keterjadian Risiko */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between border-b-2 border-[#1d5f91] pb-1.5">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">IV</span>
                <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">
                  Pemantauan Pengendalian &amp; Keterjadian Risiko
                </h2>
              </div>
              <span className="text-xs font-semibold text-emerald-700">
                Efektivitas Penanganan Risiko: {formatEffectiveness(effectiveness)}
              </span>
            </div>

            <div className="no-scrollbar overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th rowSpan={2} className="w-10 text-center border border-slate-300 px-2 py-1.5">No</th>
                    <th rowSpan={2} className="border border-slate-300 px-2 py-1.5">Risiko Prioritas</th>
                    <th colSpan={2} className="text-center border border-slate-300 px-2 py-1.5">Uraian Tindak Pengendalian</th>
                    <th colSpan={2} className="text-center border border-slate-300 px-2 py-1.5">Waktu Tindak Pengendalian</th>
                    <th rowSpan={2} className="w-28 border border-slate-300 px-2 py-1.5">Penanggung Jawab</th>
                    <th rowSpan={2} className="w-28 border border-slate-300 px-2 py-1.5">Dokumen Pendukung</th>
                    <th rowSpan={2} className="w-28 border border-slate-300 px-2 py-1.5">Kendala</th>
                    <th colSpan={5} className="text-center border border-slate-300 px-2 py-1.5">Risiko yang Terjadi</th>
                  </tr>
                  <tr className="bg-[#eaf4fc] text-left font-semibold text-[#102d50]">
                    <th className="border border-slate-300 px-2 py-1.5">Rencana</th>
                    <th className="border border-slate-300 px-2 py-1.5">Realisasi</th>
                    <th className="w-20 border border-slate-300 px-2 py-1.5">Rencana</th>
                    <th className="w-20 border border-slate-300 px-2 py-1.5">Realisasi</th>
                    {TRIWULAN_LABELS.map((label) => (
                      <th key={label} className="w-10 whitespace-nowrap border border-slate-300 px-1 py-1.5 text-center">{label}</th>
                    ))}
                    <th className="w-10 whitespace-nowrap text-center border border-slate-300 px-1 py-1.5">Total</th>
                  </tr>
                </thead>
                {monitoredRows.length === 0 ? (
                  <tbody>
                    <tr><td colSpan={14} className="border border-slate-300 px-3 py-4 text-center text-slate-500">Belum ada RTP dalam pemantauan.</td></tr>
                  </tbody>
                ) : (
                  monitoredRows.map(({ no, risk: r, rtps: riskRtps, quarters, occurrenceTotal: total }) => {
                    const span = Math.max(1, riskRtps.length)
                    return (
                      <tbody key={r.id} className="break-inside-avoid">
                        {Array.from({ length: span }, (_, i) => {
                          const item = riskRtps[i]
                          return (
                            <tr key={item?.rtp.id ?? 'kosong'} className="align-top">
                              {i === 0 && (
                                <>
                                  <td rowSpan={span} className="border border-slate-300 px-2 py-2 text-center font-bold tabular-nums">{no}</td>
                                  <td rowSpan={span} className="border border-slate-300 px-2 py-2">
                                    <div className="font-mono text-[10px] text-[#1d5f91]">{r.number}</div>
                                    <div className="font-medium text-slate-900">{r.event}</div>
                                  </td>
                                </>
                              )}
                              <td className="border border-slate-300 px-2 py-2">
                                <div>{item?.rtp.description ?? 'Belum ada RTP'}</div>
                                {item && <div className="mt-1"><RtpStatusBadge status={item.status} /></div>}
                              </td>
                              <td className="border border-slate-300 px-2 py-2">{item ? item.latest?.actualResult || 'Belum ada realisasi' : '-'}</td>
                              <td className="border border-slate-300 px-2 py-2">
                                {item ? formatRtpMonths(item.rtp.target, item.rtp.startDate, item.rtp.endDate) : '-'}
                              </td>
                              <td className="border border-slate-300 px-2 py-2">{formatMonthOnly(item?.latest?.actualDate)}</td>
                              <td className="border border-slate-300 px-2 py-2">{filled(item?.rtp.pic)}</td>
                              <td className="border border-slate-300 px-2 py-2 wrap-anywhere">
                                {item ? (item.documents.length > 0 ? item.documents.join('; ') : 'Belum ada bukti') : '-'}
                              </td>
                              <td className="border border-slate-300 px-2 py-2">{filled(item?.latest?.obstacles)}</td>
                              {i === 0 && (
                                <>
                                  {quarters.map((count, q) => (
                                    <td key={q} rowSpan={span} className="border border-slate-300 px-1 py-2 text-center tabular-nums">{count}</td>
                                  ))}
                                  <td rowSpan={span} className={`border border-slate-300 px-1 py-2 text-center font-bold tabular-nums ${total > 0 ? 'text-red-700' : 'text-emerald-700'}`}>{total}</td>
                                </>
                              )}
                            </tr>
                          )
                        })}
                      </tbody>
                    )
                  })
                )}
              </table>
            </div>
          </section>

          {/* Bab V: Peta Risiko */}
          <section className="flex flex-col gap-3 break-inside-avoid">
            <div className="flex items-center gap-2 border-b-2 border-[#1d5f91] pb-1.5">
              <span className="flex size-6 items-center justify-center rounded bg-[#1d5f91] text-xs font-bold text-white">V</span>
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#102d50]">Peta Risiko</h2>
            </div>
            <ReportRiskMap rows={rows} />
          </section>

          {/* Lembar Pengesahan / Tanda Tangan */}
          <footer className="mt-2 grid gap-8 border-t border-slate-300 pt-6 text-xs sm:grid-cols-2 break-inside-avoid">
            <div className="flex flex-col items-center text-center">
              <span className="text-slate-600">Disusun oleh,</span>
              <span className="font-bold text-slate-900">Koordinator Pengelola Risiko</span>
              <div className="h-16" />
              <span className="font-bold underline">{context?.coordinator || fallbackSignerName}</span>
              <span className="text-[11px] text-slate-600">{context?.coordinatorPosition || fallbackSignerPosition}</span>
            </div>
            <div className="flex flex-col items-center text-center">
              <span className="text-slate-600">Buleleng, {formatDate(today())}</span>
              <span className="font-bold text-slate-900">Mengetahui, Pemilik Risiko</span>
              <div className="h-16" />
              <span className="font-bold underline">{context?.owner || fallbackSignerName}</span>
              <span className="text-[11px] text-slate-600">{context?.ownerPosition || divisionName}</span>
            </div>
          </footer>
        </article>
  )
}
