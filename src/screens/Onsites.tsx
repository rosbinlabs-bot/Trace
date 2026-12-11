import React, { useMemo, useState } from 'react';
import * as S from '../shared';
import * as O from '../onsites';

// Views -> Onsites. A month calendar of who is onsite where (rules and storage: see src/onsites.ts).
//  * Planned from each project's Monthly Plan (Onsite activities -> the project's tagged teammates), plus onsite days added here.
//  * Once a day is over, the teammate confirms "Have you made onsite to <project>?" (here, or in the daily pop-up).
//  * Moving a date or handing a day to someone else needs a remark; the summary table counts them and shows the remarks.
//  * Once a month is over, each teammate confirms their month.

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthLabel = (y: number, m: number) => new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const dayLabel = (iso: string) => { try { return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return iso; } };

export default function Onsites() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const { plan } = React.useContext(S.MonthlyPlanDataContext);
  const { team } = React.useContext(S.TeamDataContext);
  const { profile: myProfile } = React.useContext(S.CurrentUserContext);
  const { role } = React.useContext(S.RoleContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const projects = useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const people: string[] = useMemo(() => (team || []).filter((m: any) => !m.status || m.status === 'Active').map((m: any) => m.name).filter(Boolean).sort(), [team]);
  const myName = myProfile?.name || '';
  const isAdmin = role === 'admin';
  const today = S.TODAY_ISO;
  const curYm = today.slice(0, 7);

  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)) - 1);
  const [sel, setSel] = useState(today);
  const [fProject, setFProject] = useState('');
  const [fPerson, setFPerson] = useState('');
  const ym = `${year}-${O.pad(month + 1)}`;
  const shift = (d: number) => { const n = new Date(year, month + d, 1); setYear(n.getFullYear()); setMonth(n.getMonth()); };
  const colorOf = (name: string) => { const i = people.indexOf(name); return S.CLIENT_COLOR_PALETTE[(i < 0 ? 0 : i) % S.CLIENT_COLOR_PALETTE.length]; };

  // viewed month plus its neighbours, so a date moved across a month boundary is still tracked
  const res = useMemo(() => O.computeOnsites(projects, plan, admin, [O.shiftYm(ym, -1), ym, O.shiftYm(ym, 1)]), [projects, plan, admin, ym]);
  const monthEntries = useMemo(() => res.entries.filter((e) => O.ymOf(e.date) === ym), [res, ym]);
  const byDate = useMemo(() => { const o: Record<string, any[]> = {}; monthEntries.forEach((e) => { (o[e.date] = o[e.date] || []).push(e); }); return o; }, [monthEntries]);
  const conflicts = useMemo(() => res.conflicts.filter((c) => O.ymOf(c.date) === ym), [res, ym]);
  const visible = (e: any) => (!fProject || e.project === fProject) && (!fPerson || e.person === fPerson);

  const locked = (person: string, date: string) => !!res.monthConfirms[`${O.ymOf(date)}|${person}`] && !isAdmin;

  // calendar cells, Monday first
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysIn = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${ym}-${O.pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);

  // ---- add by hand (one project per teammate per day) ----
  const [fp, setFp] = useState(myName);
  const [fpr, setFpr] = useState('');
  const [fn, setFn] = useState('');
  const [pendingAdd, setPendingAdd] = useState<any>(null);
  React.useEffect(() => { if (!fp && myName) setFp(myName); }, [myName]); // eslint-disable-line react-hooks/exhaustive-deps
  const canAdd = role !== 'client';
  const confirmProject = (date: string, person: string, project: string) => {
    patchAdmin(O.confirmKey(date, person), { date, person, project, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `Confirmed ${person} onsite for ${project} on ${date} (double booking resolved)`, project });
  };
  const confirmNeither = (date: string, person: string) => {
    patchAdmin(O.confirmKey(date, person), { date, person, project: '', none: true, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `${person} is not going onsite on ${date} (neither project)` });
  };
  const saveEntry = (person: string, project: string, note: string, alsoConfirm: boolean) => {
    const id = S.uid('ONS');
    patchAdmin(`onsite:${id}`, { id, date: sel, person, project, note, by: myName, at: new Date().toISOString() });
    if (alsoConfirm && project) confirmProject(sel, person, project);
    logActivity({ module: 'Onsites', action: `Added onsite for ${person} on ${sel}${project ? ` (${project})` : ''}`, project: project || undefined });
    setFn(''); setPendingAdd(null);
  };
  const addOnsite = () => {
    const person = fp || myName; if (!person || !sel) return;
    const others = Array.from(new Set((byDate[sel] || []).filter((e) => e.person === person && e.project && e.project !== fpr).map((e) => e.project)));
    if (fpr && others.length) { setPendingAdd({ person, project: fpr, note: fn.trim(), others }); return; }
    saveEntry(person, fpr, fn.trim(), false);
  };
  const removeOnsite = (e: any) => {
    patchAdmin(e.key, (v: any) => ({ ...(v || {}), removed: true, removedBy: myName, removedAt: new Date().toISOString() }));
    logActivity({ module: 'Onsites', action: `Removed onsite for ${e.person} on ${e.date}`, project: e.project || undefined });
  };

  // ---- "Have you made onsite?" ----
  // "No" needs a reason -- it cannot be saved without one.
  const [noAsk, setNoAsk] = useState<{ id: string; reason: string } | null>(null);
  const [editReason, setEditReason] = useState<{ id: string; text: string } | null>(null);
  const saveReason = (e: any, text: string) => {
    const t = text.trim(); if (!t) return;
    patchAdmin(O.visitKey(e.date, e.person, e.project), (v: any) => ({ ...(v || {}), reason: t, reasonBy: myName, reasonAt: new Date().toISOString(), reasonEdited: !!(v && v.reason) }));
    logActivity({ module: 'Onsites', action: `${myName} ${e.visit?.reason ? 'updated' : 'added'} the reason for ${e.person}'s missed onsite${e.project ? ` to ${e.project}` : ''} on ${e.date} (${t})`, project: e.project || undefined });
    setEditReason(null);
  };
  const idOf = (e: any) => `${e.date}|${e.person}|${e.project || ''}`;
  const answerVisit = (e: any, visited: boolean, reason = '') => {
    if (!visited && !reason.trim()) { setNoAsk({ id: idOf(e), reason: '' }); return; }
    patchAdmin(O.visitKey(e.date, e.person, e.project), { date: e.date, person: e.person, project: e.project || '', visited, reason: visited ? '' : reason.trim(), by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `${e.person} ${visited ? 'made' : `did not make (${reason.trim()})`} the onsite${e.project ? ` to ${e.project}` : ''} on ${e.date}`, project: e.project || undefined });
    setNoAsk(null);
  };
  const noBox = (e: any) => noAsk && noAsk.id === idOf(e) ? (
    <div className="basis-full mt-1.5 space-y-1.5">
      <textarea autoFocus value={noAsk.reason} onChange={(ev) => setNoAsk({ id: noAsk.id, reason: ev.target.value })} rows={2} placeholder="Reason for not making this onsite (required)" className="w-full border border-red-200 rounded px-2 py-1 text-xs bg-white"/>
      <div className="flex gap-1.5">
        <button onClick={() => answerVisit(e, false, noAsk.reason)} disabled={!noAsk.reason.trim()} className="text-xs px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white disabled:opacity-40">Save as not made</button>
        <button onClick={() => setNoAsk(null)} className="text-xs px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Cancel</button>
      </div>
    </div>
  ) : null;

  // ---- change a date / hand a day to a teammate -- remark is mandatory ----
  const [chg, setChg] = useState<any>(null); // { e, type, to, toPerson, remark }
  const submitChange = () => {
    if (!chg) return; const { e } = chg; const remark = (chg.remark || '').trim();
    if (!remark) return;
    if (chg.type === 'date' && (!chg.to || chg.to === e.date)) return;
    if (chg.type === 'swap' && (!chg.toPerson || chg.toPerson === e.person)) return;
    const id = S.uid('CHG');
    patchAdmin(O.changeKey(id), { id, type: chg.type, person: e.person, project: e.project || '', from: e.date, to: chg.type === 'date' ? chg.to : e.date, toPerson: chg.type === 'swap' ? chg.toPerson : '', remark, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: chg.type === 'date' ? `Moved ${e.person}'s onsite${e.project ? ` (${e.project})` : ''} from ${e.date} to ${chg.to} — ${remark}` : `Handed ${e.person}'s onsite${e.project ? ` (${e.project})` : ''} on ${e.date} to ${chg.toPerson} — ${remark}`, project: e.project || undefined });
    if (chg.type === 'date') setSel(chg.to);
    setChg(null);
  };

  // ---- month sign-off ----
  const confirmMonth = (person: string, st: any) => {
    patchAdmin(O.monthConfirmKey(ym, person), { ym, person, planned: st.plannedDays, actual: st.actual, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `${person}'s onsite visits for ${O.monthName(ym)} confirmed (${st.actual} of ${st.plannedDays} planned days)` });
  };

  // ---- summary table ----
  const summaryPeople = useMemo(() => {
    const s = new Set<string>();
    res.planned.filter((e) => O.ymOf(e.date) === ym).forEach((e) => s.add(e.person));
    monthEntries.forEach((e) => s.add(e.person));
    res.changes.filter((c) => O.ymOf(c.from) === ym).forEach((c) => s.add(c.person));
    return Array.from(s).filter((n) => !fPerson || n === fPerson).sort();
  }, [res, monthEntries, ym, fPerson]);
  const summary = summaryPeople.map((n) => ({ n, st: O.monthStats(res, ym, n, today) }));
  const [showChanges, setShowChanges] = useState<string | null>(null);
  const [showPending, setShowPending] = useState<string | null>(null);
  const [showNotMade, setShowNotMade] = useState<string | null>(null);
  const notMadeFor = (n: string) => monthEntries.filter((e) => e.person === n && e.visit && e.visit.visited === false).sort((a, b) => a.date.localeCompare(b.date));
  const pendingFor = (n: string) => monthEntries.filter((e) => e.person === n && e.date < today && !e.visit && !e.conflict).sort((a, b) => a.date.localeCompare(b.date));
  const monthOver = ym < curYm;

  const dayEntries = (byDate[sel] || []).filter(visible);
  const dayPast = sel < today;
  const isToday = (d: string) => d === today;

  return (
    <div>
      <S.SectionTitle sub="Who is onsite, by day — planned from each project's Monthly Plan and the days teammates add here; confirmed once the day is over.">Onsites</S.SectionTitle>

      <div className="flex items-center gap-2 flex-wrap mb-3">
        <button onClick={() => shift(-1)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Previous month">‹</button>
        <div key={ym} className="feed-swap font-semibold text-slate-800 min-w-[9rem] text-center">{monthLabel(year, month)}</div>
        <button onClick={() => shift(1)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Next month">›</button>
        <button onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7)) - 1); setSel(today); }} className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Today</button>
        <div className="flex-1"></div>
        <select value={fProject} onChange={(e) => setFProject(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="">All projects</option>{projects.map((p: any) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
        <select value={fPerson} onChange={(e) => setFPerson(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="">Everyone</option>{people.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem] gap-3">
        <div className="space-y-3 min-w-0">
          <S.Card className="dash-rise p-2 overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-7 text-[11px] uppercase tracking-wide text-slate-400 px-1 pb-1">{DOW.map((d) => <div key={d} className="px-1.5">{d}</div>)}</div>
              <div key={ym} className="grid grid-cols-7 gap-px bg-slate-100 border border-slate-100 rounded-lg overflow-hidden">
                {cells.map((d, i) => {
                  if (!d) return <div key={i} className="bg-slate-50/60 min-h-[5.5rem]"></div>;
                  const list = (byDate[d] || []).filter(visible);
                  const wk = (i % 7) >= 5;
                  return (
                    <button key={d} onClick={() => setSel(d)} style={{ ['--i' as any]: i }} className={`cell-in lift text-left min-h-[5.5rem] p-1.5 align-top transition-colors ${sel === d ? 'bg-brand-50 ring-2 ring-inset ring-brand-400' : wk ? 'bg-slate-50 hover:bg-slate-100' : 'bg-white hover:bg-slate-50'}`}>
                      <div className="flex items-center justify-between mb-1">
                        <span className={`text-xs ${isToday(d) ? 'inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-500 text-white font-semibold' : 'text-slate-500'}`}>{Number(d.slice(8))}</span>
                        {list.some((e) => e.conflict) && <span title="Onsite conflict" className="w-2 h-2 rounded-full bg-red-500"></span>}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {list.slice(0, 3).map((e, k) => (
                          <span key={k} style={{ ['--i' as any]: i + k }} title={`${e.person}${e.project ? ' · ' + e.project : ''}${e.visit ? (e.visit.visited ? ' — visited' : ' — not made') : ''}`}
                            className={`chip-in text-[10px] leading-4 rounded px-1 truncate ${colorOf(e.person).chip} ${e.conflict ? 'ring-1 ring-red-400' : ''} ${e.visit?.visited === false ? 'line-through opacity-60' : ''}`}>
                            {e.visit?.visited === true ? '✓ ' : e.visit?.visited === false ? '✗ ' : e.changed ? '↻ ' : ''}{e.person.split(' ')[0]}{e.project ? ` · ${e.project}` : ''}
                          </span>
                        ))}
                        {list.length > 3 && <span className="text-[10px] text-slate-400 px-1">+{list.length - 3} more</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </S.Card>

          {/* Summary: planned vs actual, and how many onsites were changed or handed over */}
          <S.Card style={{ ['--i' as any]: 1 }} className="dash-rise p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="font-semibold text-slate-800">Onsite summary · {O.monthName(ym)}</div>
              <div className="text-[11px] text-slate-400">Planned = days in the plan · Actual = visits confirmed “Yes”</div>
            </div>
            {summary.length === 0 ? <div className="text-sm text-slate-400">No onsite days planned this month.</div> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-[11px] uppercase tracking-wide text-slate-400 text-left">
                    <th className="py-1.5 pr-2 font-medium">Teammate</th><th className="px-2 font-medium text-right">Planned days</th><th className="px-2 font-medium text-right">Actual days</th>
                    <th className="px-2 font-medium text-right">Not made</th><th className="px-2 font-medium text-right">To confirm</th><th className="px-2 font-medium text-right">Changed / swapped</th><th className="pl-2 font-medium text-right">Month</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {summary.map(({ n, st }, ri) => (
                      <tr key={`${ym}-${n}`} style={{ ['--i' as any]: ri }} className="row-slide">
                        <td className="py-1.5 pr-2"><span className="inline-flex items-center gap-1.5"><span className={`w-2 h-2 rounded-full ${colorOf(n).dot}`}></span>{n}</span></td>
                        <td className="px-2 text-right tabular-nums">{st.plannedDays}</td>
                        <td className="px-2 text-right tabular-nums text-emerald-600">{st.actual}</td>
                        <td className="px-2 text-right">
                          {st.notMade ? <button onClick={() => { setShowNotMade(showNotMade === n ? null : n); setShowPending(null); setShowChanges(null); }} className="tabular-nums text-red-600 hover:text-red-700 underline decoration-dotted" title="Show the not-made visits and reasons">{st.notMade}</button> : <span className="text-slate-400">0</span>}
                        </td>
                        <td className="px-2 text-right">
                          {st.pending ? <button onClick={() => { setShowPending(showPending === n ? null : n); setShowChanges(null); setShowNotMade(null); }} className="tabular-nums text-amber-600 hover:text-amber-700 underline decoration-dotted" title="Confirm these visits">{st.pending}</button> : <span className="text-slate-400">0</span>}
                        </td>
                        <td className="px-2 text-right">
                          {st.changed.length ? <button onClick={() => { setShowChanges(showChanges === n ? null : n); setShowPending(null); setShowNotMade(null); }} className="tabular-nums text-brand-600 hover:text-brand-700 underline decoration-dotted" title="Show the remarks">{st.changed.length}</button> : <span className="text-slate-400">0</span>}
                        </td>
                        <td className="pl-2 text-right text-xs">
                          {st.confirmed ? <span className="text-emerald-600" title={`Confirmed by ${st.confirmed.by}`}>✓ Confirmed</span>
                            : monthOver ? ((n === myName || isAdmin)
                              ? <button disabled={st.pending > 0} onClick={() => confirmMonth(n, st)} title={st.pending > 0 ? 'Answer the pending visits first' : 'Confirm this month’s onsite visits'} className="px-2 py-0.5 rounded bg-brand-500 hover:bg-brand-600 text-white disabled:opacity-40">Confirm month</button>
                              : <span className="text-amber-600">Awaiting {n.split(' ')[0]}</span>)
                            : <span className="text-slate-400">Open</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {showNotMade && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-600 mb-1.5">Onsites not made · {showNotMade}</div>
                <div className="space-y-1.5">
                  {notMadeFor(showNotMade).map((e) => {
                    const id = idOf(e); const editing = editReason && editReason.id === id;
                    const can = (e.person === myName || isAdmin) && !locked(e.person, e.date);
                    const stamp = (iso?: string) => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
                    return (
                      <div key={id} className="bg-slate-50 rounded-lg px-2.5 py-2 text-sm">
                        <button onClick={() => setSel(e.date)} className="text-left text-slate-700 hover:underline"><b>{O.dayShort(e.date)}</b>{e.project ? ` · ${e.project}` : ''}</button>
                        {editing ? (
                          <div className="mt-1 space-y-1.5">
                            <textarea autoFocus value={editReason!.text} onChange={(ev) => setEditReason({ id, text: ev.target.value })} rows={2} placeholder="Reason (required)" className="w-full border border-red-200 rounded px-2 py-1 text-sm bg-white"/>
                            <div className="flex gap-1.5">
                              <button onClick={() => saveReason(e, editReason!.text)} disabled={!editReason!.text.trim()} className="text-xs px-2 py-0.5 rounded bg-brand-500 hover:bg-brand-600 text-white disabled:opacity-40">Save reason</button>
                              <button onClick={() => setEditReason(null)} className="text-xs px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-slate-600">Reason: {e.visit.reason ? `“${e.visit.reason}”` : <span className="text-amber-600">not recorded</span>}
                            {can && <button onClick={() => setEditReason({ id, text: e.visit.reason || '' })} className="ml-2 text-xs text-brand-600 hover:text-brand-700 underline decoration-dotted">{e.visit.reason ? 'Edit' : 'Add reason'}</button>}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-400">Marked not made by {e.visit.by}{e.visit.at ? ` · ${stamp(e.visit.at)}` : ''}{e.visit.reasonAt ? ` · Reason ${e.visit.reasonEdited ? 'updated' : 'added'} by ${e.visit.reasonBy} · ${stamp(e.visit.reasonAt)}` : ''}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {showPending && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-600 mb-1.5">Visits to confirm · {showPending}</div>
                {pendingFor(showPending).length === 0 ? <div className="text-sm text-slate-400">All visits confirmed.</div> : (
                  <div className="space-y-1.5">
                    {pendingFor(showPending).map((e) => {
                      const can = (e.person === myName || isAdmin) && !locked(e.person, e.date);
                      return (
                        <div key={`${e.date}|${e.project}`} className="bg-slate-50 rounded-lg px-2.5 py-2 flex items-center gap-2 flex-wrap">
                          <div className="text-sm text-slate-700 flex-1 min-w-[12rem]">Have {e.person === myName ? 'you' : e.person} made onsite{e.project ? <> to <b>{e.project}</b></> : ''} on <b>{O.dayShort(e.date)}</b>?</div>
                          {can ? (<>
                            <button onClick={() => answerVisit(e, true)} className="text-xs px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white">Yes</button>
                            <button onClick={() => answerVisit(e, false)} className="text-xs px-2.5 py-1 rounded border border-red-300 text-red-600 hover:bg-red-50">No</button>
                          </>) : <span className="text-[11px] text-slate-400">Awaiting {e.person.split(' ')[0]}</span>}
                          {noBox(e)}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            {showChanges && (
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="text-xs font-medium text-slate-600 mb-1.5">Changes by {showChanges}</div>
                <div className="space-y-1.5">
                  {res.changes.filter((c) => c.person === showChanges && O.ymOf(c.from) === ym).map((c) => (
                    <div key={c.id} className="bg-slate-50 rounded-lg px-2.5 py-2 text-sm">
                      <div className="text-slate-700">{c.type === 'date' ? <>Moved {c.project ? `(${c.project}) ` : ''}from <b>{O.dayShort(c.from)}</b> to <b>{O.dayShort(c.to)}</b></> : <>Handed {c.project ? `(${c.project}) ` : ''}{O.dayShort(c.from)} to <b>{c.toPerson}</b></>}</div>
                      <div className="text-slate-600">“{c.remark}”</div>
                      <div className="text-[11px] text-slate-400">{c.by} · {new Date(c.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </S.Card>
        </div>

        <div className="space-y-3">
          {conflicts.length > 0 && (
            <S.Card style={{ ['--i' as any]: 1 }} className="dash-rise p-4 border-red-200 bg-red-50/40">
              <div className="font-semibold text-red-700">Onsite Conflict <span className="text-xs font-normal">· {conflicts.length}</span></div>
              <div className="text-[11px] text-red-600/80 mb-2">A teammate can be onsite for one project a day. Confirm which one, or choose Neither.</div>
              <div className="space-y-2">
                {conflicts.map((c) => (
                  <div key={`${c.date}|${c.person}`} className="row-slide bg-white border border-red-100 rounded-lg px-2.5 py-2">
                    <button onClick={() => setSel(c.date)} className="text-sm text-slate-700 text-left hover:underline"><b>{c.person}</b> · {O.dayShort(c.date)} — marked for {c.projects.join(' and ')}</button>
                    {role !== 'client' && <div className="flex gap-1.5 flex-wrap mt-1.5">{c.projects.map((pn: string) => <button key={pn} onClick={() => confirmProject(c.date, c.person, pn)} className="text-xs px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white">Confirm {pn}</button>)}<button onClick={() => confirmNeither(c.date, c.person)} className="text-xs px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-600 hover:bg-slate-50" title="Not going onsite on this day">Neither</button></div>}
                  </div>
                ))}
              </div>
            </S.Card>
          )}

          <S.Card style={{ ['--i' as any]: 2 }} className="dash-rise p-4">
            <div key={sel} className="feed-swap">
            <div className="font-semibold text-slate-800">{dayLabel(sel)}</div>
            <div className="text-xs text-slate-400 mb-2">{dayEntries.length ? `${dayEntries.length} onsite` : 'Nobody onsite'}</div>
            <div className="space-y-1.5">
              {dayEntries.map((e, k) => {
                const mine = e.person === myName || isAdmin;
                const lock = locked(e.person, e.date);
                return (
                  <div key={k} className="bg-slate-50 rounded-lg px-2.5 py-2">
                    <div className="flex items-start gap-2">
                      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${colorOf(e.person).dot}`}></span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm text-slate-700">{e.person}{e.project && <span className="text-slate-400"> · {e.project}</span>}</div>
                        <div className="text-[11px] text-slate-400 truncate">{e.source}{e.note ? ` — ${e.note}` : ''}{e.by && e.by !== e.person ? ` · added by ${e.by}` : ''}</div>
                      </div>
                      {e.key && !e.changed && (e.by === myName || isAdmin) && !lock && <button onClick={() => removeOnsite(e)} title="Remove" className="text-xs text-red-500 hover:text-red-700">Remove</button>}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-1.5 pl-4">
                      {e.visit ? (
                        <span className={`text-[11px] px-1.5 py-0.5 rounded ${e.visit.visited ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{e.visit.visited ? '✓ Visited' : '✗ Not made'}</span>
                      ) : dayPast ? <span className="text-[11px] text-amber-600">Visit not confirmed yet</span> : null}
                      {dayPast && mine && !lock && (
                        <>
                          <button onClick={() => answerVisit(e, true)} className="text-[11px] px-1.5 py-0.5 rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50">{e.visit ? 'Mark visited' : 'Yes, visited'}</button>
                          <button onClick={() => answerVisit(e, false)} className="text-[11px] px-1.5 py-0.5 rounded border border-red-300 text-red-600 hover:bg-red-50">{e.visit ? 'Mark not made' : 'No'}</button>
                        </>
                      )}
                      {role !== 'client' && !lock && <button onClick={() => setChg({ e, type: 'date', to: '', toPerson: '', remark: '' })} className="text-[11px] px-1.5 py-0.5 rounded border border-slate-200 text-slate-600 hover:bg-white">Change…</button>}
                      {lock && <span className="text-[11px] text-slate-400">Month confirmed</span>}
                      {e.visit && e.visit.visited === false && e.visit.reason && <span className="basis-full text-[11px] text-red-600/80">Reason: {e.visit.reason}</span>}
                      {noBox(e)}
                    </div>
                  </div>
                );
              })}
            </div>

            {chg && (
              <div className="mt-2 text-xs bg-sky-50 border border-sky-200 rounded-lg p-2 space-y-1.5">
                <div className="text-sky-800 font-medium">Change {chg.e.person}’s onsite{chg.e.project ? ` (${chg.e.project})` : ''} on {O.dayShort(chg.e.date)}</div>
                <select value={chg.type} onChange={(ev) => setChg({ ...chg, type: ev.target.value })} className="w-full border border-slate-200 rounded px-2 py-1 bg-white">
                  <option value="date">Move to another date</option><option value="swap">Hand over to another teammate</option>
                </select>
                {chg.type === 'date'
                  ? <input type="date" value={chg.to} onChange={(ev) => setChg({ ...chg, to: ev.target.value })} className="w-full border border-slate-200 rounded px-2 py-1 bg-white"/>
                  : <select value={chg.toPerson} onChange={(ev) => setChg({ ...chg, toPerson: ev.target.value })} className="w-full border border-slate-200 rounded px-2 py-1 bg-white"><option value="">Choose teammate…</option>{people.filter((n) => n !== chg.e.person).map((n) => <option key={n} value={n}>{n}</option>)}</select>}
                <textarea value={chg.remark} onChange={(ev) => setChg({ ...chg, remark: ev.target.value })} rows={2} placeholder="Remark (required) — why is this changing?" className="w-full border border-slate-200 rounded px-2 py-1 bg-white"/>
                <div className="flex gap-1.5">
                  <button onClick={submitChange} disabled={!chg.remark.trim() || (chg.type === 'date' ? !chg.to || chg.to === chg.e.date : !chg.toPerson)} className="px-2 py-0.5 rounded bg-brand-500 hover:bg-brand-600 text-white disabled:opacity-40">Save change</button>
                  <button onClick={() => setChg(null)} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Cancel</button>
                </div>
              </div>
            )}

            {canAdd && (
              <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                <div className="text-xs font-medium text-slate-600">Add onsite on this day</div>
                <select value={fp} onChange={(e) => setFp(e.target.value)} className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
                  {people.map((n) => <option key={n} value={n}>{n}{n === myName ? ' (me)' : ''}</option>)}
                </select>
                <select value={fpr} onChange={(e) => setFpr(e.target.value)} className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
                  <option value="">Project (optional)</option>{projects.map((p: any) => <option key={p.id} value={p.name}>{p.name}</option>)}
                </select>
                <input value={fn} onChange={(e) => setFn(e.target.value)} placeholder="Note (optional)" className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm"/>
                {pendingAdd && (
                  <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-2 space-y-1.5">
                    <div className="text-amber-800"><b>{pendingAdd.person}</b> is already onsite for {pendingAdd.others.join(' and ')} on this day. A teammate can be onsite for one project a day — go to <b>{pendingAdd.project}</b> instead?</div>
                    <div className="flex gap-1.5">
                      <button onClick={() => saveEntry(pendingAdd.person, pendingAdd.project, pendingAdd.note, true)} className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white">Yes, move to {pendingAdd.project}</button>
                      <button onClick={() => setPendingAdd(null)} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">No, cancel</button>
                    </div>
                  </div>
                )}
                <button onClick={addOnsite} className="w-full text-sm px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white">Add onsite</button>
              </div>
            )}
            </div>
          </S.Card>
        </div>
      </div>
    </div>
  );
}
