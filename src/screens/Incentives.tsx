import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as S from '../shared';
import * as I from '../incentives';
import IncentiveBreakdown from './IncentiveBreakdown';
import DeliverableDrill from './DeliverableDrill';

// Team Management -> Incentives. Rules live in Administration -> Incentive Settings (see incentives.ts).
// Visibility: everyone sees their own; L1, L2, Super Admin, HR and Accounts see all; an L3 Project Manager sees their own
// plus the teammates on projects they share. Numbers are computed from the projects THIS account can see (project scoping).

const STATUS_CLS: Record<string, string> = {
  'Not eligible': 'bg-slate-100 text-slate-500', Accruing: 'bg-violet-100 text-violet-700', Released: 'bg-emerald-100 text-emerald-700', 'Not counted': 'bg-slate-100 text-slate-500',
  'Awaiting confirmation': 'bg-amber-100 text-amber-700', 'Awaiting PM confirmation': 'bg-amber-100 text-amber-700',
  'Awaiting approval': 'bg-blue-100 text-blue-700', Confirmed: 'bg-emerald-100 text-emerald-700', Approved: 'bg-emerald-100 text-emerald-700',
};
const fmtDate = (iso?: string) => { try { return new Date(iso as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };

export default function Incentives() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  // Whatever the database lets this account read (all projects for L1/L2/admin, own projects for others); who each person
  // may SEE is decided by I.canSeePerson below, not by which projects the screens happen to show.
  const { projects } = React.useContext(S.AllProjectsDataContext);
  const { tree } = React.useContext(S.PhaseDataContext);
  const { invoices } = React.useContext(S.AllInvoicesDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const thisMonth = S.TODAY_ISO.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [sel, setSel] = useState<string | null>(null);
  const [fDesig, setFDesig] = useState('');
  const [drill, setDrill] = useState<string | null>(null);
  const [certDraft, setCertDraft] = useState<Record<string, string>>({});

  const me = I.userByEmail(admin, email);
  const iAmSuper = S.isSuperAdmin(email, admin);
  const st = useMemo(() => I.getSettings(admin), [admin]);
  const see = (u: any) => I.canSeePerson(me, email, u, admin, projects);
  const ratesUnset = !st.pm.ratePerMonth && !Object.values(st.pm.rateByCategory || {}).some(Boolean) && !st.associate.ratePerProject;
  const canEditSettings = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'View');

  const pm = useMemo(() => I.pmRows(projects, tree, invoices, admin, st).filter((r) => see(r.user)), [projects, tree, invoices, admin, st, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const assoc = useMemo(() => I.associateRows(projects, tree, admin, st, month).filter((r) => see(r.user)), [projects, tree, admin, st, month, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const heads = useMemo(() => I.headRows(projects, invoices, admin, st, month).filter((r: any) => see(r.user)), [projects, invoices, admin, st, month, me]); // eslint-disable-line react-hooks/exhaustive-deps


  // ---- teammate-wise summary (click a row for the full working-out) ----
  const people = useMemo(() => {
    const roles = ['Project Head', 'Project Manager', 'Associate'];
    return (admin.users || []).filter((u: any) => roles.includes(u.designation) && I.isActiveUser(u) && see(u)).map((u: any) => {
      const p = pm.filter((r) => r.user.id === u.id), a = assoc.filter((r) => r.user.id === u.id), h = heads.find((r: any) => r.user.id === u.id) as any;
      const closure = p.reduce((x, r) => x + r.accrued, 0);
      const monthly = a.reduce((x, r) => x + r.amount, 0) + (h ? h.amount : 0);
      const projs = new Set<string>([...p.map((r) => r.project.id), ...a.map((r) => r.project.id), ...(h ? h.projects.map((x: any) => x.project.id) : [])]);
      let elig = 'No project in scope', tone = 'bg-slate-100 text-slate-500';
      if (u.designation === 'Project Manager' && p.length) { const n = p.filter((r) => r.eligible).length; elig = `${n} of ${p.length} eligible`; tone = n ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'; }
      if (u.designation === 'Associate' && a.length) { const n = a.filter((r) => r.counted).length; elig = `${n} of ${a.length} counted`; tone = n ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'; }
      if (u.designation === 'Project Head' && h) { elig = h.ratio === null ? 'Nothing due' : h.eligible ? `Eligible · ${h.ratio}% collected` : `Below ${st.head.minCollectionPct}% (${h.ratio}%)`; tone = h.ratio === null ? 'bg-slate-100 text-slate-500' : h.eligible ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'; }
      const pending = p.filter((r) => r.eligible && !r.rec?.confirmedBy).length + a.filter((r) => r.counted && !r.rec?.approvedBy).length;
      return { u, p, a, h, closure, monthly, total: closure + monthly, projects: [...projs].map((id) => (projects.find((x: any) => x.id === id) || {}).name).filter(Boolean), elig, tone, pending };
    }).sort((x: any, y: any) => y.total - x.total || x.u.name.localeCompare(y.u.name));
  }, [admin.users, pm, assoc, heads, projects, st]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = people.filter((x: any) => !fDesig || x.u.designation === fDesig);
  const selected: any = sel ? people.find((x: any) => x.u.id === sel) : null;

  // ---- who may act ----
  const canEditInc = iAmSuper || S.capAtLeast(S.capabilityFor('Incentives', email, admin), 'Edit');
  const canRecordCert = (p: any) => canEditInc && (iAmSuper || I.onProjectAs(p, me, 'Strategic Lead') || I.onProjectAs(p, me, 'Project Head'));
  const canConfirmPm = (p: any, target: any) => canEditInc && me && me.id !== target.id && (iAmSuper || I.onProjectAs(p, me, 'Strategic Lead') || I.onProjectAs(p, me, 'Project Head'));
  const canConfirmAssoc = (p: any) => canEditInc && (iAmSuper || I.onProjectAs(p, me, 'Project Manager'));
  const canApprove = (p: any) => canEditInc && (iAmSuper || I.onProjectAs(p, me, 'Strategic Lead'));

  const stamp = () => ({ by: me?.name || email, at: new Date().toISOString() });
  const recordCert = (p: any) => {
    const date = certDraft[p.id] || S.TODAY_ISO;
    patchAdmin(I.closureKey(p.id), { date, ...stamp() });
    logActivity({ module: 'Incentives', action: `Recorded closure certificate for "${p.name}" (${date})`, project: p.name });
  };
  const addRelease = (r: any, amount: number, note: string, kind: string) => {
    const entry = { id: S.uid('REL'), amount: Math.round(amount * 100) / 100, date: S.TODAY_ISO, note, kind, by: me?.name || email, at: new Date().toISOString() };
    patchAdmin(I.relKey(r.project.id, r.user.id), { releases: [...(r.releases || []), entry] });
    logActivity({ module: 'Incentives', action: `Released ${I.inr(entry.amount)} (${kind}) of ${r.user.name}'s incentive on "${r.project.name}"`, project: r.project.name });
  };
  // Confirming a closed project's incentive releases whatever balance is left.
  const confirmPm = (r: any) => {
    patchAdmin(I.pmKey(r.project.id, r.user.id), { confirmedBy: me?.name || email, confirmedAt: new Date().toISOString() });
    if (r.balance > 0.005) addRelease(r, r.balance, 'Released on project closure', 'closure');
    logActivity({ module: 'Incentives', action: `Confirmed project-closure incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name });
  };
  const [relOpen, setRelOpen] = useState<string | null>(null);
  const [relAmt, setRelAmt] = useState('');
  const [relNote, setRelNote] = useState('');
  const openRelease = (r: any) => { setRelOpen(r.project.id + r.user.id); setRelAmt(String(Math.floor(r.balance))); setRelNote(''); };
  const submitRelease = (r: any) => { const a = Number(relAmt); if (!(a > 0) || a > r.balance + 0.005) return; addRelease(r, a, relNote.trim() || 'Partial release', 'partial'); setRelOpen(null); };
  const confirmAssoc = (r: any) => { patchAdmin(I.assocKey(r.project.id, r.user.id, month), { ...(r.rec || {}), confirmedBy: me?.name || email, confirmedAt: new Date().toISOString() }); logActivity({ module: 'Incentives', action: `PM-confirmed ${I.monthLabel(month)} incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name }); };
  const approveAssoc = (r: any) => { patchAdmin(I.assocKey(r.project.id, r.user.id, month), { ...(r.rec || {}), approvedBy: me?.name || email, approvedAt: new Date().toISOString() }); logActivity({ module: 'Incentives', action: `Approved ${I.monthLabel(month)} incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name }); };

  // ---- summaries ----
  const mine = (uid: string) => me && me.id === uid;
  const myPm = pm.filter((r) => mine(r.user.id)).reduce((a, r) => a + r.balance, 0);
  const myAssoc = assoc.filter((r) => mine(r.user.id)).reduce((a, r) => a + r.amount, 0);
  const myHead = heads.filter((r: any) => mine(r.user.id)).reduce((a: number, r: any) => a + r.amount, 0);
  const isBeneficiary = ['Project Manager', 'Associate', 'Project Head'].includes(me?.designation);
  const totalVisible = pm.reduce((a, r) => a + r.accrued, 0) + assoc.reduce((a, r) => a + r.amount, 0) + heads.reduce((a: number, r: any) => a + r.amount, 0);
  const nothing = pm.length + assoc.length + heads.length === 0;

  // associate subtotals per person
  const assocBy = useMemo(() => {
    const m = new Map<string, any>();
    assoc.forEach((r) => { const x = m.get(r.user.id) || { user: r.user, rows: [], total: 0, counted: 0 }; x.rows.push(r); x.total += r.amount; x.counted += r.counted ? 1 : 0; m.set(r.user.id, x); });
    return [...m.values()];
  }, [assoc]);

  const drillKey = (r: any) => `${r.user.id}:${r.project.id}:${month}`;
  const drillBtn = (r: any, n: number) => <button type="button" title="Show the deliverables" aria-expanded={drill === drillKey(r)} onClick={() => setDrill(drill === drillKey(r) ? null : drillKey(r))} className="underline decoration-dotted underline-offset-2 hover:text-violet-700 px-1">{n}</button>;
  const Btn = ({ onClick, children, tone = 'bg-violet-600 text-white hover:bg-violet-700' }: any) => <button type="button" onClick={onClick} className={`text-[11px] font-medium rounded-lg px-2.5 py-1 transition-colors ${tone}`}>{children}</button>;
  const Th = ({ children, right }: any) => <th className={`px-3 py-2 text-[10px] uppercase tracking-wide text-slate-400 font-semibold ${right ? 'text-right' : 'text-left'} whitespace-nowrap`}>{children}</th>;
  const Td = ({ children, right, className = '' }: any) => <td className={`px-3 py-2.5 text-sm text-slate-700 align-middle ${right ? 'text-right tabular-nums' : ''} ${className}`}>{children}</td>;
  const Section = ({ title, sub, children }: any) => (
    <S.Card className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-3 border-b border-slate-100"><div className="text-sm font-semibold text-slate-800">{title}</div><div className="text-[11px] text-slate-400 mt-0.5">{sub}</div></div>
      <div className="overflow-x-auto">{children}</div>
    </S.Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <div>
          <div className="text-sm font-semibold text-slate-800">Incentives</div>
          <div className="text-[11px] text-slate-400">{iAmSuper || I.levelNum(I.levelOf(me, admin)) <= 3 || I.isHrOrAccounts(me) ? 'Everyone you are allowed to see' : 'Your own incentives'} · rates are indicative and set in Administration → Incentive Settings</div>
        </div>
        <div className="ml-auto flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
          <button onClick={() => setMonth(I.shiftMonth(month, -1))} aria-label="Previous month" className="px-2 py-1 rounded-md text-slate-500 hover:bg-white">‹</button>
          <span className="px-2 text-xs font-medium text-slate-700 min-w-[110px] text-center">{I.monthLabel(month)}</span>
          <button onClick={() => setMonth(I.shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Next month" className="px-2 py-1 rounded-md text-slate-500 hover:bg-white disabled:opacity-30">›</button>
        </div>
      </div>

      {ratesUnset && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Incentive rates haven't been set yet, so amounts show as ₹0. {canEditSettings ? <>Set them in <Link to="/admin" className="underline font-medium">Administration → Incentive Settings</Link>.</> : 'Ask an administrator to set them in Administration → Incentive Settings.'}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {isBeneficiary && <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">My incentive · {I.monthLabel(month)}</div><div className="text-xl font-semibold text-violet-700 mt-0.5">{I.inr(myAssoc + myHead)}</div><div className="text-[11px] text-slate-400 mt-0.5">monthly</div></S.Card>}
        {isBeneficiary && me?.designation === 'Project Manager' && <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">My PM incentive balance</div><div className="text-xl font-semibold text-violet-700 mt-0.5">{I.inr(myPm)}</div><div className="text-[11px] text-slate-400 mt-0.5">accrued, not yet released</div></S.Card>}
        <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">In view · {I.monthLabel(month)}</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(assoc.reduce((a, r) => a + r.amount, 0) + heads.reduce((a: number, r: any) => a + r.amount, 0))}</div><div className="text-[11px] text-slate-400 mt-0.5">associates + project heads</div></S.Card>
        <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">PM incentives · as on date</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(pm.reduce((a, r) => a + r.accrued, 0))}</div><div className="text-[11px] text-slate-400 mt-0.5">{I.inr(pm.reduce((a, r) => a + r.released, 0))} released · {I.inr(pm.reduce((a, r) => a + r.balance, 0))} balance</div></S.Card>
        {(iAmSuper || !isBeneficiary) && <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Total in view</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(totalVisible)}</div><div className="text-[11px] text-slate-400 mt-0.5">closure + this month</div></S.Card>}
      </div>

      {nothing && people.length === 0 && <S.Card className="p-8 text-center text-sm text-slate-400">No incentive applies to you{iAmSuper ? '' : ' in the projects you can see'} for {I.monthLabel(month)}.</S.Card>}


      {people.length > 0 && (
        <Section title="Teammates" sub="Click a teammate to see exactly how their incentive is worked out — eligibility checks, inputs and the sum. On Hold and Terminated projects are not counted.">
          <div className="px-4 py-2 border-b border-slate-100 flex items-center gap-1.5 flex-wrap">
            {['', 'Project Head', 'Project Manager', 'Associate'].map((d) => <button key={d} onClick={() => setFDesig(d)} className={`text-[11px] rounded-full px-2.5 py-1 border transition-colors ${fDesig === d ? 'bg-violet-600 border-violet-600 text-white' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{d || 'All'}</button>)}
            <span className="ml-auto text-[11px] text-slate-400">{shown.length} teammate{shown.length === 1 ? '' : 's'}</span>
          </div>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Teammate</Th><Th>Designation</Th><Th>Projects</Th><Th>Eligibility</Th><Th right>PM accrued</Th><Th right>{I.monthLabel(month).split(' ')[0]}</Th><Th right>Total</Th><Th> </Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((x: any) => (
                <tr key={x.u.id} onClick={() => setSel(x.u.id)} className="cursor-pointer hover:bg-violet-50/50 transition-colors group">
                  <Td className="font-medium text-slate-800">{x.u.name}</Td>
                  <Td className="text-xs text-slate-500">{x.u.designation}</Td>
                  <Td><div className="max-w-[220px] text-xs text-slate-500 leading-snug">{x.projects.length ? x.projects.join(', ') : <span className="text-slate-300">—</span>}</div></Td>
                  <Td><S.Badge cls={x.tone}>{x.elig}</S.Badge>{x.pending > 0 && <div className="text-[10px] text-amber-600 mt-1">{x.pending} awaiting action</div>}</Td>
                  <Td right>{x.u.designation === 'Project Manager' ? I.inr(x.closure) : <span className="text-slate-300">—</span>}</Td>
                  <Td right>{x.u.designation !== 'Project Manager' ? I.inr(x.monthly) : <span className="text-slate-300">—</span>}</Td>
                  <Td right className="font-semibold text-violet-700">{I.inr(x.total)}</Td>
                  <Td className="text-xs text-violet-600 opacity-60 group-hover:opacity-100 whitespace-nowrap">Calculation ›</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* ---------------- Project Managers ---------------- */}
      {pm.length > 0 && (
        <Section title="Project Managers — incentive accrued as on date" sub={`rate by project category × months billing received (due dates from Project Master; late collections earn ${st.pm.lateFactor} of a month) · builds up as billing is collected · released in full once the project is closed, every deliverable delivered and the closure certificate recorded, or in parts earlier · balance due ${st.pm.payoutDays} days after the certificate · confirmed by the Project Head or Strategic Lead`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Project</Th><Th>Project Manager</Th><Th>Category</Th><Th right>Deliverables</Th><Th right>Months billed</Th><Th right>Rate / month</Th><Th right>Accrued</Th><Th right>Released</Th><Th right>Balance</Th><Th>Closure certificate</Th><Th>Balance due</Th><Th>Status</Th><Th> </Th></tr></thead>
            <tbody>
              {pm.map((r) => (
                <React.Fragment key={r.project.id + r.user.id}>
                <tr className="hover:bg-slate-50/60 border-t border-slate-100">
                  <Td className="font-medium text-slate-800">{r.project.name}</Td>
                  <Td>{r.user.name}</Td>
                  <Td>{r.project.category ? <S.Badge cls="bg-violet-50 text-violet-700">{r.project.category}</S.Badge> : <span className="text-slate-300">—</span>}</Td>
                  <Td right>{r.completion.pct}%</Td>
                  <Td right>{r.months}{Math.abs(r.credit - r.months) > 0.005 && <div className="text-[10px] text-amber-600">{(+r.credit.toFixed(2))} credited</div>}</Td>
                  <Td right>{I.inr(r.rate)}</Td>
                  <Td right className="font-semibold">{I.inr(r.accrued)}</Td>
                  <Td right className="text-emerald-600">{I.inr(r.released)}</Td>
                  <Td right className="font-semibold text-violet-700">{I.inr(r.balance)}</Td>
                  <Td>{r.cert?.date ? fmtDate(r.cert.date) : canRecordCert(r.project) && r.project.status === 'Completed' ? (
                    <span className="inline-flex items-center gap-1"><input type="date" value={certDraft[r.project.id] ?? S.TODAY_ISO} onChange={(e) => setCertDraft({ ...certDraft, [r.project.id]: e.target.value })} className="border border-slate-200 rounded-lg px-1.5 py-1 text-xs" /><Btn onClick={() => recordCert(r.project)}>Record</Btn></span>
                  ) : <span className="text-slate-300">—</span>}</Td>
                  <Td>{r.due ? fmtDate(r.due) : <span className="text-slate-300">—</span>}</Td>
                  <Td><div><S.Badge cls={STATUS_CLS[r.status]}>{r.status}</S.Badge></div>{!r.eligible && <div className="text-[10px] text-slate-400 mt-1 max-w-[190px] leading-snug">{r.reasons.join(' · ')}</div>}{r.rec?.confirmedBy && <div className="text-[10px] text-slate-400 mt-1">by {r.rec.confirmedBy}</div>}</Td>
                  <Td><div className="flex flex-col items-start gap-1">
                    {r.eligible && !r.rec?.confirmedBy && r.balance > 0.005 && canConfirmPm(r.project, r.user) && <Btn onClick={() => confirmPm(r)}>Release balance</Btn>}
                    {r.eligible && !r.rec?.confirmedBy && r.balance <= 0.005 && canConfirmPm(r.project, r.user) && <Btn onClick={() => confirmPm(r)}>Confirm</Btn>}
                    {!r.eligible && r.balance > 0.005 && canConfirmPm(r.project, r.user) && <Btn tone="bg-white border border-violet-300 text-violet-700 hover:bg-violet-50" onClick={() => openRelease(r)}>Release part</Btn>}
                    {r.eligible && !r.rec?.confirmedBy && r.balance > 0.005 && canConfirmPm(r.project, r.user) && <button type="button" onClick={() => openRelease(r)} className="text-[11px] text-violet-600 hover:underline">or part only</button>}
                  </div></Td>
                </tr>
                {relOpen === r.project.id + r.user.id && (
                  <tr className="bg-violet-50/40"><td colSpan={14} className="px-4 py-3">
                    <div className="flex flex-wrap items-end gap-2 text-xs">
                      <div><div className="text-[10px] text-slate-400 mb-0.5">Amount to release (max {I.inr(r.balance)})</div><input type="number" min="1" max={Math.floor(r.balance)} value={relAmt} onChange={(e) => setRelAmt(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 w-32 bg-white" /></div>
                      <div className="flex-1 min-w-[180px]"><div className="text-[10px] text-slate-400 mb-0.5">Note (optional)</div><input value={relNote} onChange={(e) => setRelNote(e.target.value)} placeholder="e.g. Advance against months billed" className="border border-slate-200 rounded-lg px-2 py-1.5 w-full bg-white" /></div>
                      <Btn onClick={() => submitRelease(r)}>Release</Btn><Btn tone="bg-slate-100 text-slate-600 hover:bg-slate-200" onClick={() => setRelOpen(null)}>Cancel</Btn>
                    </div>
                  </td></tr>
                )}
                {r.releases.length > 0 && (
                  <tr><td colSpan={14} className="px-4 pb-2 pt-0"><div className="text-[10px] text-slate-400 flex flex-wrap gap-x-4 gap-y-0.5">{r.releases.map((x: any) => <span key={x.id}>{fmtDate(x.date)} · <span className="text-emerald-600 font-medium">{I.inr(x.amount)}</span> {x.kind === 'closure' ? 'released on closure' : 'part released'}{x.note && x.kind !== 'closure' ? ` (${x.note})` : ''} · {x.by}</span>)}</div></td></tr>
                )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* ---------------- Associates ---------------- */}
      {assocBy.length > 0 && (
        <Section title={`Associates — monthly incentive · ${I.monthLabel(month)}`} sub={`${I.inr(st.associate.ratePerProject)} × projects handled in the month · a project counts when ${st.associate.minCompletionPct}%+ of the deliverables planned for that month are Completed or Implemented · click a count to see the list · paid on or before the ${st.associate.payByDay}th of the next month · Project Manager confirms, then Strategic Lead approves`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Associate</Th><Th>Project</Th><Th right>Planned</Th><Th right>Completed</Th><Th right>Pending</Th><Th right>% done</Th><Th right>Incentive</Th><Th>Pay by</Th><Th>Status</Th><Th> </Th></tr></thead>
            <tbody>
              {assocBy.map((g) => (
                <React.Fragment key={g.user.id}>
                  {g.rows.map((r: any, i: number) => (
                    <React.Fragment key={r.project.id}>
                    <tr className={`hover:bg-slate-50/60 ${i === 0 ? 'border-t border-slate-200' : 'border-t border-slate-100'}`}>
                      <Td className="font-medium text-slate-800">{i === 0 ? g.user.name : ''}</Td>
                      <Td>{r.project.name}</Td>
                      <Td right>{drillBtn(r, r.completion.total)}</Td>
                      <Td right className="text-emerald-600">{drillBtn(r, r.completion.done)}</Td>
                      <Td right className={r.completion.total - r.completion.done > 0 ? 'text-amber-600' : 'text-slate-400'}>{drillBtn(r, r.completion.total - r.completion.done)}</Td>
                      <Td right className={r.counted ? 'font-medium' : 'text-slate-400'}>{r.completion.pct}%</Td>
                      <Td right className="font-medium">{r.counted ? I.inr(r.amount) : <span className="font-normal text-slate-300">—</span>}</Td>
                      <Td>{r.counted ? fmtDate(r.payBy) : <span className="text-slate-300">—</span>}</Td>
                      <Td><S.Badge cls={STATUS_CLS[r.status]}>{r.status}</S.Badge>{r.rec?.confirmedBy && <div className="text-[10px] text-slate-400 mt-1">PM: {r.rec.confirmedBy}{r.rec.approvedBy ? ` · SL: ${r.rec.approvedBy}` : ''}</div>}</Td>
                      <Td>
                        {r.counted && !r.rec?.confirmedBy && canConfirmAssoc(r.project) && <Btn onClick={() => confirmAssoc(r)}>Confirm</Btn>}
                        {r.counted && r.rec?.confirmedBy && !r.rec?.approvedBy && canApprove(r.project) && <Btn onClick={() => approveAssoc(r)} tone="bg-emerald-600 text-white hover:bg-emerald-700">Approve</Btn>}
                      </Td>
                    </tr>
                    {drill === drillKey(r) && <tr><td colSpan={10} className="px-4 py-2 bg-violet-50/40"><DeliverableDrill items={r.items} /></td></tr>}
                    </React.Fragment>
                  ))}
                  <tr className="bg-slate-50/70"><Td className="text-[11px] text-slate-500">Total</Td><Td className="text-[11px] text-slate-500">{g.counted} of {g.rows.length} project{g.rows.length === 1 ? '' : 's'} counted</Td><Td right className="text-[11px] text-slate-500">{g.rows.reduce((a: number, r: any) => a + r.completion.total, 0)}</Td><Td right className="text-[11px] text-emerald-600">{g.rows.reduce((a: number, r: any) => a + r.completion.done, 0)}</Td><Td right className="text-[11px] text-amber-600">{g.rows.reduce((a: number, r: any) => a + r.completion.total - r.completion.done, 0)}</Td><Td> </Td><Td right className="font-semibold text-violet-700">{I.inr(g.total)}</Td><Td> </Td><Td> </Td><Td> </Td></tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* ---------------- Project Heads ---------------- */}
      {heads.length > 0 && (
        <Section title={`Project Heads — collections incentive · ${I.monthLabel(month)}`} sub={`${st.head.pct}% of collections received within ${st.head.windowDays} days of their due date, ${(st.head.pct * st.head.lateFactor).toFixed(2).replace(/\.?0+$/, '')}% on later collections · only if ${st.head.minCollectionPct}%+ of what fell due this month was collected this month`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Project Head</Th><Th>Projects</Th><Th right>Due this month</Th><Th right>Collected on time</Th><Th right>Collected late</Th><Th right>Collection %</Th><Th right>Incentive</Th><Th>Status</Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {heads.map((r: any) => (
                <tr key={r.user.id} className="hover:bg-slate-50/60">
                  <Td className="font-medium text-slate-800">{r.user.name}</Td>
                  <Td><div className="max-w-[200px] text-xs text-slate-500 leading-snug">{r.projects.map((x: any) => x.project.name).join(', ')}</div></Td>
                  <Td right>{I.inr(r.dueTotal)}</Td>
                  <Td right>{I.inr(r.within)}</Td>
                  <Td right>{I.inr(r.late)}</Td>
                  <Td right className={r.ratio === null ? 'text-slate-300' : r.eligible ? 'text-emerald-600 font-medium' : 'text-red-600 font-medium'}>{r.ratio === null ? '—' : `${r.ratio}%`}</Td>
                  <Td right className="font-semibold">{I.inr(r.amount)}</Td>
                  <Td><S.Badge cls={r.ratio === null ? 'bg-slate-100 text-slate-500' : r.eligible ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}>{r.ratio === null ? 'Nothing due' : r.eligible ? 'Eligible' : `Below ${st.head.minCollectionPct}%`}</S.Badge></Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
      {selected && <IncentiveBreakdown user={selected.u} pm={selected.p} assoc={selected.a} head={selected.h} invoices={invoices} st={st} month={month} onClose={() => setSel(null)} />}
    </div>
  );
}
