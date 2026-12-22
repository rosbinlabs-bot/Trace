import React, { useEffect } from 'react';
import * as S from '../shared';
import * as I from '../incentives';
import DeliverableDrill from './DeliverableDrill';

// Side panel: the full working-out behind one teammate's incentive — every check, every input, every step of the sum.
const fmtDate = (iso?: string) => { try { return new Date(iso as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
const Check = ({ ok, label, detail }: { ok: boolean; label: string; detail: string }) => (
  <div className="flex items-start gap-2.5 py-1.5">
    <span className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>{ok ? '✓' : '✕'}</span>
    <div className="min-w-0"><div className="text-xs font-medium text-slate-700">{label}</div><div className="text-[11px] text-slate-400 leading-snug">{detail}</div></div>
  </div>
);
const Line = ({ label, value, strong, muted }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; muted?: boolean }) => (
  <div className={`flex items-baseline justify-between gap-3 py-1 text-xs ${strong ? 'border-t border-slate-200 mt-1 pt-2 text-sm font-semibold text-slate-800' : muted ? 'text-slate-400' : 'text-slate-600'}`}><span>{label}</span><span className="tabular-nums text-right">{value}</span></div>
);
const Box = ({ title, right, children }: any) => (
  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50 border-b border-slate-100"><div className="text-xs font-semibold text-slate-700">{title}</div>{right}</div>
    <div className="px-3.5 py-2.5">{children}</div>
  </div>
);
const Chain = ({ steps }: { steps: { label: string; who?: string; at?: string }[] }) => (
  <div className="flex flex-wrap items-center gap-1.5 mt-2">
    {steps.map((s, i) => (
      <React.Fragment key={i}>
        <span className={`text-[10px] rounded-full px-2 py-0.5 border ${s.who ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>{s.label}{s.who ? ` · ${s.who}` : ''}{s.at ? ` · ${fmtDate(s.at)}` : ''}</span>
        {i < steps.length - 1 && <span className="text-slate-300 text-xs">→</span>}
      </React.Fragment>
    ))}
  </div>
);

export default function IncentiveBreakdown({ user, pm, assoc, head, invoices, st, month, onClose }: any) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const desig = user.designation;
  const closureTotal = pm.reduce((a: number, r: any) => a + r.accrued, 0);
  const assocTotal = assoc.reduce((a: number, r: any) => a + r.amount, 0);
  const headTotal = head ? head.amount : 0;
  const monthLabel = I.monthLabel(month);

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 w-[min(580px,100vw)] bg-slate-50 shadow-2xl flex flex-col" style={{ animation: 'ping-panel-in .22s ease-out both' }}>
        <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center font-semibold shrink-0">{(user.name || '?').split(' ').map((x: string) => x[0]).slice(0, 2).join('')}</div>
          <div className="min-w-0 flex-1">
            <div className="text-base font-semibold text-slate-800 truncate">{user.name}</div>
            <div className="text-xs text-slate-400">{desig}{user.dept ? ` · ${user.dept}` : ''} · {monthLabel}</div>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700 text-xl leading-none px-1">×</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          <div className="grid grid-cols-3 gap-2">
            {[['PM accrued · as on date', pm.reduce((a: number, r: any) => a + r.accrued, 0), `${I.inr(pm.reduce((a: number, r: any) => a + r.released, 0))} released`], [`${monthLabel.split(' ')[0]} incentive`, assocTotal + headTotal, 'monthly'], ['Total', closureTotal + assocTotal + headTotal, 'accrued + this month']].map(([l, v, s]: any) => (
              <div key={l} className="rounded-xl bg-white border border-slate-200 p-3"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">{l}</div><div className="text-lg font-semibold text-violet-700 mt-0.5">{I.inr(v)}</div><div className="text-[10px] text-slate-400">{s}</div></div>
            ))}
          </div>

          {/* ---------- Project Manager ---------- */}
          {pm.map((r: any) => {
            return (
              <Box key={r.project.id} title={<>Project Manager incentive · {r.project.name}</>} right={<S.Badge cls={r.eligible ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{r.status}</S.Badge>}>
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mb-0.5">1 · Eligibility</div>
                <Check ok={r.project.status === 'Completed'} label="Project closed" detail={`Status is “${r.project.status}” — must be Completed.`} />
                <Check ok={r.completion.total > 0 && r.completion.done === r.completion.total} label="All deliverables delivered" detail={`${r.completion.done} of ${r.completion.total} milestones & sub tasks approved (${r.completion.pct}%).`} />
                <Check ok={!!r.cert?.date} label="Closure certificate recorded" detail={r.cert?.date ? `Certificate dated ${fmtDate(r.cert.date)}${r.cert.by ? `, recorded by ${r.cert.by}` : ''}.` : 'Not recorded yet — a Project Head / Strategic Lead records it on the Incentives tab.'} />
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mt-3 mb-0.5">2 · Calculation</div>
                <Line label={`Rate per month billed (indicative) · Category ${r.project.category || '—'}`} value={I.inr(r.rate)} />
                <Line label="Months of billing received" value={`${r.months}`} />
                {r.monthsDetail.length > 0 && (
                  <div className="my-1.5 rounded-lg border border-slate-100 overflow-hidden">
                    <table className="w-full text-[11px]"><thead className="bg-slate-50 text-slate-400"><tr><th className="text-left font-medium px-2 py-1">Month received</th><th className="text-right font-medium px-2">On time</th><th className="text-right font-medium px-2">Late</th><th className="text-right font-medium px-2">Credit</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">{r.monthsDetail.map((d: any) => (
                        <tr key={d.ym}><td className="px-2 py-1 text-slate-600">{I.monthLabel(d.ym)}</td><td className="px-2 text-right tabular-nums">{I.inr(d.within)}</td><td className="px-2 text-right tabular-nums text-amber-600">{I.inr(d.late)}</td><td className="px-2 text-right tabular-nums font-medium">{(+d.credit.toFixed(2))}</td></tr>
                      ))}</tbody></table>
                    <div className="text-[10px] text-slate-400 px-2 py-1 bg-slate-50/60">Due dates are read from Project Master → Payment Receipts. Collected within {st.pm.windowDays} days of the due date = 1 month; later = {st.pm.lateFactor} month (amount-weighted when a month is part on time, part late).</div>
                  </div>
                )}
                <Line label="Months credited" value={`× ${(+r.credit.toFixed(2))}`} />
                <Line label={`${I.inr(r.rate)} × ${(+r.credit.toFixed(2))}`} value={I.inr(r.projected)} />
                <Line strong label="Accrued as on date" value={I.inr(r.accrued)} />
                <Line label="Released so far" value={`− ${I.inr(r.released)}`} />
                {r.releases.map((x: any) => <div key={x.id} className="flex justify-between text-[11px] text-slate-400 pl-3"><span>{fmtDate(x.date)} · {x.kind === 'closure' ? 'released on closure' : `part release${x.note ? ` (${x.note})` : ''}`} · {x.by}</span><span className="tabular-nums">{I.inr(x.amount)}</span></div>)}
                <Line strong label="Balance" value={I.inr(r.balance)} />
                <div className={`text-[11px] rounded-lg px-2.5 py-1.5 mt-2 ${r.eligible ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 bg-slate-50'}`}>
                  {r.eligible ? 'Project closed — the balance is payable and can be released in full.' : 'Not released in full until the project is closed: Completed, every deliverable delivered and the closure certificate recorded. A part can be released earlier.'}
                </div>
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mt-3">3 · Timeline</div>
                <Line label={`Balance due ${st.pm.payoutDays} days after the certificate`} value={r.due ? fmtDate(r.due) : '—'} />
                <Chain steps={[{ label: 'Certificate', who: r.cert?.date ? fmtDate(r.cert.date) : undefined }, { label: 'Confirmed by Project Head / Strategic Lead', who: r.rec?.confirmedBy, at: r.rec?.confirmedAt }]} />
              </Box>
            );
          })}

          {/* ---------- Associate ---------- */}
          {assoc.length > 0 && (
            <Box title={<>Monthly incentive · {monthLabel}</>} right={<S.Badge cls="bg-sky-100 text-sky-700">{assoc.filter((r: any) => r.counted).length} of {assoc.length} counted</S.Badge>}>
              <div className="space-y-3">
                {assoc.map((r: any) => (
                  <div key={r.project.id} className="rounded-lg border border-slate-100 p-2.5">
                    <div className="flex items-center justify-between gap-2"><div className="text-xs font-semibold text-slate-700">{r.project.name}</div><S.Badge cls={r.counted ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{r.status}</S.Badge></div>
                    <Line label="Deliverables planned / completed / pending" value={`${r.completion.total} / ${r.completion.done} / ${r.completion.total - r.completion.done}`} />
                    <Check ok={r.counted} label={`${monthLabel} deliverables ≥ ${st.associate.minCompletionPct}% complete`} detail={r.completion.total ? `${r.completion.done} of ${r.completion.total} planned for the month completed or implemented = ${r.completion.pct}%${r.counted ? '' : ` — needs ${st.associate.minCompletionPct}%`}.` : 'No deliverable is planned for this month.'} />
                    <details className="my-1.5 group"><summary className="text-[11px] font-medium text-violet-700 cursor-pointer hover:underline">Show deliverables ({r.items.length})</summary><div className="mt-1"><DeliverableDrill items={r.items} /></div></details>
                    <Line label="Counts toward this month" value={r.counted ? '1 project' : '0'} muted={!r.counted} />
                    <Line label={`Rate per project (indicative)`} value={I.inr(st.associate.ratePerProject)} muted={!r.counted} />
                    <Line strong label="Incentive for this project" value={I.inr(r.amount)} />
                    {r.counted && <Chain steps={[{ label: 'PM confirms', who: r.rec?.confirmedBy, at: r.rec?.confirmedAt }, { label: 'Strategic Lead approves', who: r.rec?.approvedBy, at: r.rec?.approvedAt }, { label: `Pay by ${fmtDate(r.payBy)}` }]} />}
                  </div>
                ))}
              </div>
              <Line strong label={`${assoc.filter((r: any) => r.counted).length} project(s) × ${I.inr(st.associate.ratePerProject)}`} value={I.inr(assocTotal)} />
            </Box>
          )}

          {/* ---------- Project Head ---------- */}
          {head && (() => {
            const pct = st.head.pct, lateRate = pct * st.head.lateFactor;
            const lines: any[] = head.projects.flatMap((hp: any) => hp.lines);
            lines.sort((a, b) => String(a.due).localeCompare(String(b.due)));
            return (
              <Box title={<>Collections incentive · {monthLabel}</>} right={<S.Badge cls={head.ratio === null ? 'bg-slate-100 text-slate-500' : head.eligible ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}>{head.ratio === null ? 'Nothing due' : head.eligible ? 'Eligible' : `Below ${st.head.minCollectionPct}%`}</S.Badge>}>
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mb-0.5">1 · Eligibility</div>
                <Check ok={head.ratio !== null && head.eligible} label={`At least ${st.head.minCollectionPct}% of this month's dues collected this month`} detail={head.ratio === null ? 'No invoices fell due this month.' : `${I.inr(head.sameMonth)} collected of ${I.inr(head.dueTotal)} due = ${head.ratio}%.`} />
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mt-3 mb-0.5">2 · Collections this month</div>
                <Line label={`Received within ${st.head.windowDays} days of due date`} value={I.inr(head.within)} />
                <Line label="Received later" value={I.inr(head.late)} />
                <Line label="Total collected" value={I.inr(head.collected)} />
                <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mt-3 mb-0.5">3 · Calculation</div>
                <Line label={`${I.inr(head.within)} × ${pct}%`} value={I.inr(head.eligible ? (pct / 100) * head.within : 0)} muted={!head.eligible} />
                <Line label={`${I.inr(head.late)} × ${(+lateRate.toFixed(3))}%  (${pct}% × ${st.head.lateFactor})`} value={I.inr(head.eligible ? (lateRate / 100) * head.late : 0)} muted={!head.eligible} />
                <Line strong label={head.eligible ? 'Incentive payable' : 'Incentive payable (not eligible)'} value={I.inr(head.amount)} />
                {lines.length > 0 && (
                  <div className="mt-3 overflow-x-auto">
                    <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mb-1">Collection-by-collection <span className="normal-case font-normal">(due dates from Project Master)</span></div>
                    <table className="w-full text-[11px]"><thead><tr className="text-slate-400 text-left"><th className="py-1 pr-2 font-medium">Project</th><th className="pr-2 font-medium">Due</th><th className="pr-2 font-medium">Received</th><th className="pr-2 font-medium text-right">Amount</th><th className="font-medium text-right">Earns</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {lines.map((l, i) => (
                          <tr key={i}><td className="py-1.5 pr-2 text-slate-700">{l.project}</td><td className="pr-2 text-slate-500">{fmtDate(l.due)}{l.effDue && l.effDue !== l.due && <div className="text-[9px] text-amber-600">paid early → counted as late for the {fmtDate(l.effDue)} bill</div>}</td>
                            <td className="pr-2 text-slate-500">{l.kind === 'open' ? <span className="text-red-500">Not received</span> : fmtDate(l.received)}</td>
                            <td className="pr-2 text-right tabular-nums">{I.inr(l.amount)}</td>
                            <td className="text-right tabular-nums">{l.kind === 'open' ? <span className="text-slate-300">—</span> : head.eligible ? I.inr((l.kind === 'within' ? pct : lateRate) / 100 * l.amount) : <span className="text-slate-300">₹0</span>}<div className="text-[9px] text-slate-400">{l.kind === 'within' ? `on time · ${pct}%` : l.kind === 'late' ? `late · ${+lateRate.toFixed(3)}%` : 'open'}</div></td></tr>
                        ))}
                      </tbody></table>
                  </div>
                )}
              </Box>
            );
          })()}

          {!pm.length && !assoc.length && !head && (
            <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-400">No incentive-bearing project for {user.name} in {monthLabel}. On Hold and Terminated projects are not counted.</div>
          )}
        </div>
      </aside>
    </div>
  );
}
