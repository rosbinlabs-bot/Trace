import React, { useMemo, useState } from 'react';
import * as S from '../shared';

// Views -> Onsites. A month calendar of who is onsite where.
//  * From the Monthly Plan: every activity marked "Onsite" on a project's plan puts that project's tagged teammates
//    (Project Team, excluding the L1 Strategic Lead who sits on every project) on site that day.
//  * Manual: any teammate can add an onsite day here. Each one is stored as its own admin_data row 'onsite:<id>'
//    (one row per entry, so two people adding on the same day never overwrite each other).
// Entries from both sources for the same person + project + day are shown once.

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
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

  const [year, setYear] = useState(Number(S.TODAY_ISO.slice(0, 4)));
  const [month, setMonth] = useState(Number(S.TODAY_ISO.slice(5, 7)) - 1);
  const [sel, setSel] = useState(S.TODAY_ISO);
  const [fProject, setFProject] = useState('');
  const [fPerson, setFPerson] = useState('');
  const monthKey = `${year}-${pad(month + 1)}`;
  const shift = (d: number) => { const n = new Date(year, month + d, 1); setYear(n.getFullYear()); setMonth(n.getMonth()); };

  // One colour per person, stable by sorted position.
  const colorOf = (name: string) => { const i = people.indexOf(name); return S.CLIENT_COLOR_PALETTE[(i < 0 ? 0 : i) % S.CLIENT_COLOR_PALETTE.length]; };

  const manual: any[] = useMemo(() => Object.entries(admin || {})
    .filter(([k, v]: any) => k.startsWith('onsite:') && !k.startsWith('onsite:C:') && v && !v.removed && v.date && String(v.date).slice(0, 7) === monthKey)
    .map(([k, v]: any) => ({ ...v, key: k })), [admin, monthKey]);

  // A confirmation settles a double booking: "this person is going to THIS project on this day".
  const confirms: Record<string, any> = useMemo(() => {
    const c: Record<string, any> = {};
    Object.entries(admin || {}).forEach(([k, v]: any) => { if (k.startsWith('onsite:C:') && v && !v.removed && v.date && String(v.date).slice(0, 7) === monthKey) c[`${v.date}|${v.person}`] = v; });
    return c;
  }, [admin, monthKey]);

  // date -> entries (with a person on two projects the same day resolved by their confirmation, or flagged as a conflict)
  const { byDate, conflicts } = useMemo(() => {
    const out: Record<string, any[]> = {};
    const seen = new Set<string>();
    const add = (e: any) => {
      const id = `${e.date}|${e.person}|${e.project || ''}`;
      if (seen.has(id)) return; seen.add(id);
      (out[e.date] = out[e.date] || []).push(e);
    };
    projects.forEach((p: any) => {
      const acts = (plan?.[p.id]?.[monthKey]?.activities || []).filter((a: any) => a.onsite === 'Onsite' && a.date);
      if (!acts.length) return;
      const tagged = (p.team || []).filter((t: any) => t.level !== 'L1');
      const members = (tagged.length ? tagged : (p.team || [])).map((t: any) => t.name).filter(Boolean);
      acts.forEach((a: any) => members.forEach((name: string) => add({ date: a.date, person: name, project: p.name, source: 'Monthly Plan', note: a.activity })));
    });
    manual.forEach((m) => add({ date: m.date, person: m.person, project: m.project || '', source: 'Added manually', note: m.note || '', key: m.key, by: m.by }));
    // One teammate, one project per day.
    const found: any[] = [];
    Object.entries(out).forEach(([d, arr]) => {
      const byPerson: Record<string, any[]> = {};
      arr.forEach((e) => { if (e.project) (byPerson[e.person] = byPerson[e.person] || []).push(e); });
      Object.entries(byPerson).forEach(([person, list]) => {
        const projs = Array.from(new Set(list.map((e) => e.project)));
        if (projs.length < 2) return;
        const conf = confirms[`${d}|${person}`];
        if (conf && projs.includes(conf.project)) {
          out[d] = out[d].filter((e) => !(e.person === person && e.project && e.project !== conf.project));
        } else {
          found.push({ date: d, person, projects: projs });
          out[d].forEach((e) => { if (e.person === person && e.project) e.conflict = true; });
        }
      });
    });
    Object.values(out).forEach((arr) => arr.sort((a, b) => a.person.localeCompare(b.person)));
    found.sort((a, b) => a.date.localeCompare(b.date) || a.person.localeCompare(b.person));
    return { byDate: out, conflicts: found };
  }, [projects, plan, monthKey, manual, confirms]);

  const visible = (e: any) => (!fProject || e.project === fProject) && (!fPerson || e.person === fPerson);

  // Calendar cells (Monday first)
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const daysIn = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => `${monthKey}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);

  // Onsite days per person this month
  const perPerson = useMemo(() => {
    const c: Record<string, Set<string>> = {};
    Object.entries(byDate).forEach(([d, arr]) => arr.filter(visible).forEach((e) => { (c[e.person] = c[e.person] || new Set()).add(d); }));
    return Object.entries(c).map(([n, s]) => [n, s.size] as [string, number]).sort((a, b) => b[1] - a[1]);
  }, [byDate, fProject, fPerson]); // eslint-disable-line react-hooks/exhaustive-deps

  // Add form
  const [fp, setFp] = useState(myName);
  const [fpr, setFpr] = useState('');
  const [fn, setFn] = useState('');
  React.useEffect(() => { if (!fp && myName) setFp(myName); }, [myName]); // eslint-disable-line react-hooks/exhaustive-deps
  const canAdd = role !== 'client';
  const [pendingAdd, setPendingAdd] = useState<any>(null);
  const confirmProject = (date: string, person: string, project: string) => {
    patchAdmin(`onsite:C:${date}:${person}`, { date, person, project, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `Confirmed ${person} onsite for ${project} on ${date} (double booking resolved)`, project });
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
    // One teammate can be onsite for one project a day: ask before double booking.
    const others = Array.from(new Set((byDate[sel] || []).filter((e) => e.person === person && e.project && e.project !== fpr).map((e) => e.project)));
    if (fpr && others.length) { setPendingAdd({ person, project: fpr, note: fn.trim(), others }); return; }
    saveEntry(person, fpr, fn.trim(), false);
  };
  const removeOnsite = (e: any) => {
    patchAdmin(e.key, (v: any) => ({ ...(v || {}), removed: true, removedBy: myName, removedAt: new Date().toISOString() }));
    logActivity({ module: 'Onsites', action: `Removed onsite for ${e.person} on ${e.date}`, project: e.project || undefined });
  };

  const dayEntries = (byDate[sel] || []).filter(visible);
  const isToday = (d: string) => d === S.TODAY_ISO;

  return (
    <div>
      <S.SectionTitle sub="Who is onsite, by day — taken from each project's Monthly Plan (Onsite days → the project's tagged teammates), plus onsite days teammates add here.">Onsites</S.SectionTitle>

      <div className="flex items-center gap-2 flex-wrap mb-3">
        <button onClick={() => shift(-1)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Previous month">‹</button>
        <div className="font-semibold text-slate-800 min-w-[9rem] text-center">{monthLabel(year, month)}</div>
        <button onClick={() => shift(1)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50" aria-label="Next month">›</button>
        <button onClick={() => { setYear(Number(S.TODAY_ISO.slice(0, 4))); setMonth(Number(S.TODAY_ISO.slice(5, 7)) - 1); setSel(S.TODAY_ISO); }} className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Today</button>
        <div className="flex-1"></div>
        <select value={fProject} onChange={(e) => setFProject(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="">All projects</option>{projects.map((p: any) => <option key={p.id} value={p.name}>{p.name}</option>)}
        </select>
        <select value={fPerson} onChange={(e) => setFPerson(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white">
          <option value="">Everyone</option>{people.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_20rem] gap-3">
        <S.Card className="p-2 overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-7 text-[11px] uppercase tracking-wide text-slate-400 px-1 pb-1">
              {DOW.map((d) => <div key={d} className="px-1.5">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-px bg-slate-100 border border-slate-100 rounded-lg overflow-hidden">
              {cells.map((d, i) => {
                if (!d) return <div key={i} className="bg-slate-50/60 min-h-[5.5rem]"></div>;
                const list = (byDate[d] || []).filter(visible);
                const wk = (i % 7) >= 5;
                return (
                  <button key={d} onClick={() => setSel(d)} className={`text-left min-h-[5.5rem] p-1.5 align-top transition-colors ${sel === d ? 'bg-brand-50 ring-2 ring-inset ring-brand-400' : wk ? 'bg-slate-50 hover:bg-slate-100' : 'bg-white hover:bg-slate-50'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs ${isToday(d) ? 'inline-flex items-center justify-center w-5 h-5 rounded-full bg-brand-500 text-white font-semibold' : 'text-slate-500'}`}>{Number(d.slice(8))}</span>
                      {list.some((e) => e.conflict) && <span title="Onsite conflict" className="w-2 h-2 rounded-full bg-red-500"></span>}
                    </div>
                    <div className="flex flex-col gap-0.5">
                      {list.slice(0, 3).map((e, k) => (
                        <span key={k} title={`${e.person}${e.project ? ' · ' + e.project : ''}`} className={`text-[10px] leading-4 rounded px-1 truncate ${colorOf(e.person).chip} ${e.conflict ? 'ring-1 ring-red-400' : ''}`}>{e.person.split(' ')[0]}{e.project ? ` · ${e.project}` : ''}</span>
                      ))}
                      {list.length > 3 && <span className="text-[10px] text-slate-400 px-1">+{list.length - 3} more</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </S.Card>

        <div className="space-y-3">
          {conflicts.length > 0 && (
            <S.Card className="p-4 border-red-200 bg-red-50/40">
              <div className="font-semibold text-red-700">Onsite Conflict <span className="text-xs font-normal">· {conflicts.length}</span></div>
              <div className="text-[11px] text-red-600/80 mb-2">A teammate can be onsite for one project a day. Confirm which one.</div>
              <div className="space-y-2">
                {conflicts.map((c) => (
                  <div key={`${c.date}|${c.person}`} className="bg-white border border-red-100 rounded-lg px-2.5 py-2">
                    <button onClick={() => setSel(c.date)} className="text-sm text-slate-700 text-left hover:underline"><b>{c.person}</b> · {dayLabel(c.date).replace(/^\w+day /, '')} — marked for {c.projects.join(' and ')}</button>
                    {role !== 'client' && (
                      <div className="flex gap-1.5 flex-wrap mt-1.5">
                        {c.projects.map((pn: string) => <button key={pn} onClick={() => confirmProject(c.date, c.person, pn)} className="text-xs px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white">Confirm {pn}</button>)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </S.Card>
          )}
          <S.Card className="p-4">
            <div className="font-semibold text-slate-800">{dayLabel(sel)}</div>
            <div className="text-xs text-slate-400 mb-2">{dayEntries.length ? `${dayEntries.length} onsite` : 'Nobody onsite'}</div>
            <div className="space-y-1.5">
              {dayEntries.map((e, k) => (
                <div key={k} className="flex items-start gap-2 bg-slate-50 rounded-lg px-2.5 py-2">
                  <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${colorOf(e.person).dot}`}></span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-slate-700">{e.person}{e.project && <span className="text-slate-400"> · {e.project}</span>}</div>
                    <div className="text-[11px] text-slate-400 truncate">{e.source}{e.note ? ` — ${e.note}` : ''}{e.by && e.by !== e.person ? ` · added by ${e.by}` : ''}</div>
                  </div>
                  {e.key && (e.by === myName || role === 'admin') && <button onClick={() => removeOnsite(e)} title="Remove" className="text-xs text-red-500 hover:text-red-700">Remove</button>}
                </div>
              ))}
            </div>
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
          </S.Card>

          <S.Card className="p-4">
            <div className="font-semibold text-slate-800 mb-2">Onsite days · {monthLabel(year, month)}</div>
            {perPerson.length === 0 ? <div className="text-sm text-slate-400">No onsite days this month.</div> : (
              <div className="space-y-1">
                {perPerson.map(([n, c]) => (
                  <div key={n} className="flex items-center gap-2 text-sm"><span className={`w-2 h-2 rounded-full ${colorOf(n).dot}`}></span><span className="flex-1 text-slate-700 truncate">{n}</span><span className="text-slate-500 tabular-nums">{c}</span></div>
                ))}
              </div>
            )}
          </S.Card>
        </div>
      </div>
    </div>
  );
}
