import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as S from '../shared';
import * as I from '../incentives';

// Team Management -> Incentives. Rules live in Administration -> Incentive Settings (see incentives.ts).
// Visibility: everyone sees their own; L1 / Super Admin / HR / Accounts see all; L2 + L3 see all except L2 people.
// Numbers are computed from the projects THIS account can see, so L2/L3 viewers see others' incentives only for
// projects they are on themselves.

const STATUS_CLS: Record<string, string> = {
  'Not eligible': 'bg-slate-100 text-slate-500', 'Not counted': 'bg-slate-100 text-slate-500',
  'Awaiting confirmation': 'bg-amber-100 text-amber-700', 'Awaiting PM confirmation': 'bg-amber-100 text-amber-700',
  'Awaiting approval': 'bg-blue-100 text-blue-700', Confirmed: 'bg-emerald-100 text-emerald-700', Approved: 'bg-emerald-100 text-emerald-700',
};
const fmtDate = (iso?: string) => { try { return new Date(iso as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };

export default function Incentives() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { projects } = React.useContext(S.ProjectsDataContext);
  const { tree } = React.useContext(S.PhaseDataContext);
  const { invoices } = React.useContext(S.InvoicesDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const thisMonth = S.TODAY_ISO.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [certDraft, setCertDraft] = useState<Record<string, string>>({});

  const me = I.userByEmail(admin, email);
  const iAmSuper = S.isSuperAdmin(email, admin);
  const st = useMemo(() => I.getSettings(admin), [admin]);
  const see = (u: any) => I.canSeePerson(me, email, u, admin);
  const ratesUnset = !st.pm.ratePerMonth && !st.associate.ratePerProject;
  const canEditSettings = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'View');

  const pm = useMemo(() => I.pmRows(projects, tree, invoices, admin, st).filter((r) => see(r.user)), [projects, tree, invoices, admin, st, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const assoc = useMemo(() => I.associateRows(projects, tree, admin, st, month).filter((r) => see(r.user)), [projects, tree, admin, st, month, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const heads = useMemo(() => I.headRows(projects, invoices, admin, st, month).filter((r: any) => see(r.user)), [projects, invoices, admin, st, month, me]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- who may act ----
  const canRecordCert = (p: any) => iAmSuper || I.onProjectAs(p, me, 'Strategic Lead') || I.onProjectAs(p, me, 'Project Head');
  const canConfirmPm = (p: any, target: any) => me && me.id !== target.id && (iAmSuper || I.onProjectAs(p, me, 'Strategic Lead') || I.onProjectAs(p, me, 'Project Head'));
  const canConfirmAssoc = (p: any) => iAmSuper || I.onProjectAs(p, me, 'Project Manager');
  const canApprove = (p: any) => iAmSuper || I.onProjectAs(p, me, 'Strategic Lead');

  const stamp = () => ({ by: me?.name || email, at: new Date().toISOString() });
  const recordCert = (p: any) => {
    const date = certDraft[p.id] || S.TODAY_ISO;
    patchAdmin(I.closureKey(p.id), { date, ...stamp() });
    logActivity({ module: 'Incentives', action: `Recorded closure certificate for "${p.name}" (${date})`, project: p.name });
  };
  const confirmPm = (r: any) => { patchAdmin(I.pmKey(r.project.id, r.user.id), { confirmedBy: me?.name || email, confirmedAt: new Date().toISOString() }); logActivity({ module: 'Incentives', action: `Confirmed project-closure incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name }); };
  const confirmAssoc = (r: any) => { patchAdmin(I.assocKey(r.project.id, r.user.id, month), { ...(r.rec || {}), confirmedBy: me?.name || email, confirmedAt: new Date().toISOString() }); logActivity({ module: 'Incentives', action: `PM-confirmed ${I.monthLabel(month)} incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name }); };
  const approveAssoc = (r: any) => { patchAdmin(I.assocKey(r.project.id, r.user.id, month), { ...(r.rec || {}), approvedBy: me?.name || email, approvedAt: new Date().toISOString() }); logActivity({ module: 'Incentives', action: `Approved ${I.monthLabel(month)} incentive for ${r.user.name} on "${r.project.name}"`, project: r.project.name }); };

  // ---- summaries ----
  const mine = (uid: string) => me && me.id === uid;
  const myPm = pm.filter((r) => mine(r.user.id) && r.eligible).reduce((a, r) => a + r.amount, 0);
  const myAssoc = assoc.filter((r) => mine(r.user.id)).reduce((a, r) => a + r.amount, 0);
  const myHead = heads.filter((r: any) => mine(r.user.id)).reduce((a: number, r: any) => a + r.amount, 0);
  const isBeneficiary = ['Project Manager', 'Associate', 'Project Head'].includes(me?.designation);
  const totalVisible = pm.filter((r) => r.eligible).reduce((a, r) => a + r.amount, 0) + assoc.reduce((a, r) => a + r.amount, 0) + heads.reduce((a: number, r: any) => a + r.amount, 0);
  const nothing = pm.length + assoc.length + heads.length === 0;

  // associate subtotals per person
  const assocBy = useMemo(() => {
    const m = new Map<string, any>();
    assoc.forEach((r) => { const x = m.get(r.user.id) || { user: r.user, rows: [], total: 0, counted: 0 }; x.rows.push(r); x.total += r.amount; x.counted += r.counted ? 1 : 0; m.set(r.user.id, x); });
    return [...m.values()];
  }, [assoc]);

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
        {isBeneficiary && me?.designation === 'Project Manager' && <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">My closure incentives</div><div className="text-xl font-semibold text-violet-700 mt-0.5">{I.inr(myPm)}</div><div className="text-[11px] text-slate-400 mt-0.5">eligible projects</div></S.Card>}
        <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">In view · {I.monthLabel(month)}</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(assoc.reduce((a, r) => a + r.amount, 0) + heads.reduce((a: number, r: any) => a + r.amount, 0))}</div><div className="text-[11px] text-slate-400 mt-0.5">associates + project heads</div></S.Card>
        <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Closure incentives</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(pm.filter((r) => r.eligible).reduce((a, r) => a + r.amount, 0))}</div><div className="text-[11px] text-slate-400 mt-0.5">{pm.filter((r) => r.eligible).length} eligible project{pm.filter((r) => r.eligible).length === 1 ? '' : 's'}</div></S.Card>
        {(iAmSuper || !isBeneficiary) && <S.Card className="p-3.5"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Total in view</div><div className="text-xl font-semibold text-slate-800 mt-0.5">{I.inr(totalVisible)}</div><div className="text-[11px] text-slate-400 mt-0.5">closure + this month</div></S.Card>}
      </div>

      {nothing && <S.Card className="p-8 text-center text-sm text-slate-400">No incentive applies to you{iAmSuper ? '' : ' in the projects you can see'} for {I.monthLabel(month)}.</S.Card>}

      {/* ---------------- Project Managers ---------------- */}
      {pm.length > 0 && (
        <Section title="Project Managers — project-closure incentive" sub={`${I.inr(st.pm.ratePerMonth)} × months billing received · when the project is closed, every deliverable is delivered and the closure certificate is recorded · due ${st.pm.payoutDays} days after the certificate · confirmed by the Project Head or Strategic Lead`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Project</Th><Th>Project Manager</Th><Th right>Deliverables</Th><Th right>Months billed</Th><Th>Closure certificate</Th><Th>Due</Th><Th right>Incentive</Th><Th>Status</Th><Th> </Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {pm.map((r) => (
                <tr key={r.project.id + r.user.id} className="hover:bg-slate-50/60">
                  <Td className="font-medium text-slate-800">{r.project.name}</Td>
                  <Td>{r.user.name}</Td>
                  <Td right>{r.completion.pct}%</Td>
                  <Td right>{r.months}</Td>
                  <Td>{r.cert?.date ? fmtDate(r.cert.date) : canRecordCert(r.project) && r.project.status === 'Completed' ? (
                    <span className="inline-flex items-center gap-1"><input type="date" value={certDraft[r.project.id] ?? S.TODAY_ISO} onChange={(e) => setCertDraft({ ...certDraft, [r.project.id]: e.target.value })} className="border border-slate-200 rounded-lg px-1.5 py-1 text-xs" /><Btn onClick={() => recordCert(r.project)}>Record</Btn></span>
                  ) : <span className="text-slate-300">—</span>}</Td>
                  <Td>{r.due ? fmtDate(r.due) : <span className="text-slate-300">—</span>}</Td>
                  <Td right className="font-semibold">{r.eligible ? I.inr(r.amount) : <span className="font-normal text-slate-300" title={`Would be ${I.inr(r.projected)} once eligible`}>{I.inr(0)}</span>}</Td>
                  <Td><div><S.Badge cls={STATUS_CLS[r.status]}>{r.status}</S.Badge></div>{!r.eligible && <div className="text-[10px] text-slate-400 mt-1 max-w-[190px] leading-snug">{r.reasons.join(' · ')}</div>}{r.rec?.confirmedBy && <div className="text-[10px] text-slate-400 mt-1">by {r.rec.confirmedBy}</div>}</Td>
                  <Td>{r.eligible && !r.rec?.confirmedBy && canConfirmPm(r.project, r.user) && <Btn onClick={() => confirmPm(r)}>Confirm</Btn>}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {/* ---------------- Associates ---------------- */}
      {assocBy.length > 0 && (
        <Section title={`Associates — monthly incentive · ${I.monthLabel(month)}`} sub={`${I.inr(st.associate.ratePerProject)} × projects handled in the month · a project counts once its deliverables are ${st.associate.minCompletionPct}%+ complete · paid on or before the ${st.associate.payByDay}th of the next month · Project Manager confirms, then Strategic Lead approves`}>
          <table className="w-full">
            <thead className="bg-slate-50"><tr><Th>Associate</Th><Th>Project</Th><Th right>Deliverables</Th><Th right>Incentive</Th><Th>Pay by</Th><Th>Status</Th><Th> </Th></tr></thead>
            <tbody>
              {assocBy.map((g) => (
                <React.Fragment key={g.user.id}>
                  {g.rows.map((r: any, i: number) => (
                    <tr key={r.project.id} className={`hover:bg-slate-50/60 ${i === 0 ? 'border-t border-slate-200' : 'border-t border-slate-100'}`}>
                      <Td className="font-medium text-slate-800">{i === 0 ? g.user.name : ''}</Td>
                      <Td>{r.project.name}</Td>
                      <Td right className={r.counted ? '' : 'text-slate-400'}>{r.completion.pct}%</Td>
                      <Td right className="font-medium">{r.counted ? I.inr(r.amount) : <span className="font-normal text-slate-300">—</span>}</Td>
                      <Td>{r.counted ? fmtDate(r.payBy) : <span className="text-slate-300">—</span>}</Td>
                      <Td><S.Badge cls={STATUS_CLS[r.status]}>{r.status}</S.Badge>{r.rec?.confirmedBy && <div className="text-[10px] text-slate-400 mt-1">PM: {r.rec.confirmedBy}{r.rec.approvedBy ? ` · SL: ${r.rec.approvedBy}` : ''}</div>}</Td>
                      <Td>
                        {r.counted && !r.rec?.confirmedBy && canConfirmAssoc(r.project) && <Btn onClick={() => confirmAssoc(r)}>Confirm</Btn>}
                        {r.counted && r.rec?.confirmedBy && !r.rec?.approvedBy && canApprove(r.project) && <Btn onClick={() => approveAssoc(r)} tone="bg-emerald-600 text-white hover:bg-emerald-700">Approve</Btn>}
                      </Td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50/70"><Td className="text-[11px] text-slate-500">Total</Td><Td className="text-[11px] text-slate-500">{g.counted} of {g.rows.length} project{g.rows.length === 1 ? '' : 's'} counted</Td><Td> </Td><Td right className="font-semibold text-violet-700">{I.inr(g.total)}</Td><Td> </Td><Td> </Td><Td> </Td></tr>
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
    </div>
  );
}
