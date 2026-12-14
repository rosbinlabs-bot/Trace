import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { MonthNav, Drawer, Btn, ErrChip, Section, Callout, Facts, Ico, MiniTiles, inputCls, fmtDate, L, useStaffStore, useStaffCap, userName } from './StaffKit';

const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const FLAG: any = { bad: 'bg-red-50 border-red-100 text-red-700', warn: 'bg-amber-50 border-amber-100 text-amber-800', ok: 'bg-emerald-50 border-emerald-100 text-emerald-800' };
const DOT: any = { bad: 'bg-red-500', warn: 'bg-amber-400', ok: 'bg-emerald-500' };
const STATE_TONE: any = { none: 'bg-slate-100 text-slate-500', partial: 'bg-amber-100 text-amber-700', complete: 'bg-blue-100 text-blue-700', acknowledged: 'bg-emerald-100 text-emerald-700' };
const STATE_TEXT: any = { none: 'No remarks', partial: 'In progress', complete: 'Ready for L1', acknowledged: 'Reviewed by L1' };

export default function StaffReport() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), openings = useStaffStore(T.STAFF_KEYS2.openings), moves = useStaffStore(T.STAFF_KEYS2.moves), visits = useStaffStore(T.STAFF_KEYS2.visits);
  const payrolls = useStaffStore(T.STAFF_KEYS2.payrolls), invoices = useStaffStore(T.STAFF_KEYS2.invoices), receipts = useStaffStore(T.STAFF_KEYS2.receipts), reports = useStaffStore(T.STAFF_KEYS2.reports);
  const cap = useStaffCap('report');
  const showMoney = S.staffCan(email, admin, 'billing', 'View'), showMargin = S.canSeeStaffMargin(email, admin);
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const l1 = S.isL1(email, admin), superA = S.isSuperAdmin(email, admin), myRoles = S.staffRoleIds(email, admin);
  const [month, setMonth] = React.useState(T.monthOf(today));
  const [openId, setOpenId] = React.useState(''); const [draft, setDraft] = React.useState<any>({}); const [l1note, setL1note] = React.useState(''); const [err, setErr] = React.useState(''); const [copied, setCopied] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const rows = clients.list.filter(c => c.status === 'Active' || c.status === 'On hold').sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .filter(c => !search.trim() || String(c.name).toLowerCase().includes(search.trim().toLowerCase()));
  const build = (c: any) => T.buildClientReport({ client: c, month, today, openings: openings.list, moves: moves.list, visits: visits.list, payrolls: payrolls.list, invoices: invoices.list, receipts: receipts.list });
  const recOf = (id: string) => reports.list.find(r => r.id === `${id}:${month}`);
  const data = rows.map(c => ({ c, r: build(c), rec: recOf(c.id) }));
  const count = (st: string) => data.filter(x => T.reportState(x.rec) === st).length;
  const client = clients.list.find(c => c.id === openId); const cur = client ? data.find(x => x.c.id === client.id) || { c: client, r: build(client), rec: recOf(client.id) } : null;
  const canWrite = (role: string) => cap.edit && !cur?.rec?.l1?.ackOn && (superA || l1 || myRoles.includes(role));

  const open = (c: any) => { setOpenId(c.id); const rec = recOf(c.id); setDraft(JSON.parse(JSON.stringify(rec?.remarks || {}))); setL1note(rec?.l1?.note || ''); setErr(''); setCopied(false); };
  const close = () => { setOpenId(''); setErr(''); };
  const fresh = () => recOf(client.id) || { id: `${client.id}:${month}`, clientId: client.id, month, remarks: {}, l1: null };
  const saveRemarks = () => {
    const f = fresh(); const remarks = { ...(f.remarks || {}) }; let changed = 0;
    T.REPORT_ROLES.forEach(r => { if (!canWrite(r.id)) return; const d = draft[r.id]; if (!d) return; const old = remarks[r.id]; if (!old || old.text !== d.text || old.followUp !== d.followUp) { remarks[r.id] = { text: d.text || '', followUp: d.followUp || '', by: me, on: today }; changed++; } });
    if (!changed) { setErr('Nothing to save.'); return; }
    reports.upsert({ ...f, remarks }); setErr(''); logActivity({ module: 'Staffing', action: `Client report ${T.monthLabel(month)} for "${client.name}": remarks saved` });
  };
  const ack = () => { const f = fresh(); if (T.reportState(f) !== 'complete') { setErr('All three sets of remarks (L4, L3, L2) are needed before L1 can review.'); return; } reports.upsert({ ...f, l1: { ackOn: today, ackBy: me, note: l1note } }); setErr(''); logActivity({ module: 'Staffing', action: `Client report ${T.monthLabel(month)} for "${client.name}": reviewed by L1` }); };
  const reopen = () => { const f = fresh(); reports.upsert({ ...f, l1: null }); logActivity({ module: 'Staffing', action: `Client report ${T.monthLabel(month)} for "${client.name}": reopened by L1` }); };
  const copy = async () => { try { await navigator.clipboard.writeText(T.reportText(client, month, cur!.r, showMoney, recOf(client.id))); setCopied(true); } catch { setErr('Could not copy. Select the text manually.'); } };

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <S.SectionTitle sub="A monthly summary of every client, built automatically from the other Staffing pages. The Key Accounts Officer, In-charge and Operations Manager add remarks; L1 reviews.">Client Report</S.SectionTitle>
        <div className="flex items-center gap-2"><MonthNav month={month} setMonth={setMonth} />{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Clients in report', v: String(data.length), bar: 'bg-blue-400' },
        { l: 'Waiting for remarks', v: String(count('none') + count('partial')), bar: 'bg-amber-400' },
        { l: 'Ready for L1 review', v: String(count('complete')), bar: 'bg-violet-400' },
        { l: 'Reviewed by L1', v: String(count('acknowledged')), bar: 'bg-emerald-400' },
      ]} />
      <div className="mb-3"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search client…" className={inputCls + ' max-w-xs'} /></div>
      <S.Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Client', 'Health', 'Headcount', 'Openings', 'Visits', 'Payroll', ...(showMoney ? ['Outstanding'] : []), 'Highlights', 'Remarks', 'Status'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {data.map(({ c, r, rec }, i) => (
            <tr key={c.id} onClick={() => open(c)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-middle">
              <S.Td className="font-medium text-slate-800">{c.name}</S.Td>
              <S.Td>{r.visits.health ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.SAT_TONE[r.visits.health]}`}>{r.visits.health}</span> : <span className="text-slate-300">—</span>}</S.Td>
              <S.Td className="tabular-nums text-xs">{r.headcount.closing ?? '—'} / {r.headcount.required}{r.headcount.shortfall ? <span className="text-red-500 ml-1">−{r.headcount.shortfall}</span> : null}</S.Td>
              <S.Td className="tabular-nums text-xs">{r.openings.positionsLeft} open</S.Td>
              <S.Td className="tabular-nums text-xs">{r.visits.completed} done / {r.visits.planned} due</S.Td>
              <S.Td className="text-xs">{r.payroll.salary ? 'Salary released' : r.payroll.exists ? `${r.payroll.steps}/${r.payroll.of} steps` : '—'}</S.Td>
              {showMoney && <S.Td className="tabular-nums text-xs">{r.billing.outstanding ? <span className={r.billing.overdue ? 'text-red-600' : ''}>{inr(r.billing.outstanding)}</span> : '—'}</S.Td>}
              <S.Td>{(() => { const bad = r.flags.filter(f => f.tone !== 'ok'); return bad.length ? <span className={`text-xs px-2 py-0.5 rounded-full ${bad.some(f => f.tone === 'bad') ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>{bad.length} to look at</span> : <span className="text-xs text-emerald-600">Clear</span>; })()}</S.Td>
              <S.Td><div className="flex gap-1">{T.REPORT_ROLES.map(x => <span key={x.id} title={`${x.label}: ${T.reportRemarkDone(rec, x.id) ? 'done' : 'pending'}`} className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${T.reportRemarkDone(rec, x.id) ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>{x.id}</span>)}</div></S.Td>
              <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATE_TONE[T.reportState(rec)]}`}>{STATE_TEXT[T.reportState(rec)]}</span></S.Td>
            </tr>))}
        </tbody></table>
        {!data.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No active clients to report on.</div>}
      </div></S.Card>

      {client && cur && (() => { const r = cur.r; const st = T.reportState(recOf(client.id)); const rec = recOf(client.id); return (
        <Drawer wide icon="doc" tone={st === 'acknowledged' ? 'emerald' : 'brand'} title={`Client report · ${client.name}`} sub={`${T.monthLabel(month)} · built automatically from Staffing data`} onClose={close}
          footer={<>{cap.edit && st !== 'acknowledged' && <Btn onClick={saveRemarks}>Save my remarks</Btn>}
            {st === 'complete' && l1 && <Btn kind="ghost" onClick={ack}>Mark reviewed (L1)</Btn>}{st === 'acknowledged' && l1 && <Btn kind="ghost" onClick={reopen}>Reopen (L1)</Btn>}
            <Btn kind="ghost" onClick={copy}>{copied ? 'Copied' : 'Copy summary'}</Btn><Btn kind="ghost" onClick={close}>Close</Btn><ErrChip>{err}</ErrChip></>}>
          <div className="flex items-center gap-2 mb-3"><span className={`px-2.5 py-1 rounded-full text-xs font-medium ${STATE_TONE[st]}`}>{STATE_TEXT[st]}</span>{rec?.l1?.ackOn && <span className="text-xs text-slate-500">by {rec.l1.ackBy} on {fmtDate(rec.l1.ackOn)}</span>}</div>
          <Section title="Highlights" icon="flag">
            <div className="space-y-1.5">{r.flags.map((f, i) => <div key={i} className={`flex items-start gap-2 rounded-lg border px-3 py-1.5 text-xs ${FLAG[f.tone]}`}><span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${DOT[f.tone]}`} />{f.text}</div>)}</div>
          </Section>
          <Section title="Headcount and deployment" icon="users">
            <Facts items={[{ l: 'Deployed (month end)', v: r.headcount.closing ?? '—' }, { l: 'Required', v: r.headcount.required }, { l: 'Joined / left / replaced', v: `${r.headcount.joined} / ${r.headcount.left} / ${r.headcount.replaced}` }, { l: 'Shortfall', v: r.headcount.shortfall ?? '—', tone: r.headcount.shortfall ? 'text-red-600' : 'text-emerald-700' }]} />
            {r.headcount.depts.length > 0 && <table className="w-full text-xs"><thead><tr className="text-slate-400 text-left"><th className="py-1 font-normal">Department</th><th className="font-normal text-right">Required</th><th className="font-normal text-right">Opening</th><th className="font-normal text-right">Joined</th><th className="font-normal text-right">Left</th><th className="font-normal text-right">Closing</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{r.headcount.depts.map((d: any) => <tr key={d.id}><td className="py-1.5 text-slate-700">{d.name}</td><td className="text-right tabular-nums">{d.required}</td><td className="text-right tabular-nums">{d.opening ?? '—'}</td><td className="text-right tabular-nums text-emerald-700">{d.joined || '·'}</td><td className="text-right tabular-nums text-red-600">{d.left || '·'}</td><td className={`text-right tabular-nums font-medium ${d.closing !== null && d.closing < d.required ? 'text-red-600' : ''}`}>{d.closing ?? '—'}</td></tr>)}</tbody></table>}
          </Section>
          <Section title="Openings and hiring" icon="clipboard">
            <Facts items={[{ l: 'Raised in the month', v: r.openings.raised }, { l: 'Filled in the month', v: r.openings.filled, tone: 'text-emerald-700' }, { l: 'Positions still open', v: r.openings.positionsLeft }, { l: 'Overdue', v: r.openings.overdue, tone: r.openings.overdue ? 'text-red-600' : 'text-slate-800' }]} />
            {r.openings.list.map((o: any) => <div key={o.id} className="text-xs text-slate-600 py-0.5">{o.dept} · {o.position} · {o.filled}/{o.needed} filled{o.dateNeeded ? ` · needed by ${fmtDate(o.dateNeeded)}` : ''}</div>)}
          </Section>
          <Section title="Site visits and client health" icon="calendar" right={r.visits.health ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.SAT_TONE[r.visits.health]}`}>{r.visits.health}</span> : null}>
            <Facts items={[{ l: 'Visits done', v: r.visits.completed }, { l: 'Still planned', v: r.visits.planned }, { l: 'Cancelled', v: r.visits.cancelled }, { l: 'Latest health', v: r.visits.health || '—' }]} />
            {r.visits.reports.map((v: any, i: number) => <div key={i} className="rounded-xl border border-slate-200 p-3 mb-2 text-xs text-slate-700"><div className="flex items-center gap-2 mb-1"><span className={`px-2 py-0.5 rounded-full font-medium ${T.SAT_TONE[v.satisfaction]}`}>{v.satisfaction}</span><span className="text-slate-400">{fmtDate(v.date)} · {v.by}{v.contactMet ? ` · met ${v.contactMet}` : ''}</span></div><div><b>Issues:</b> {v.issues}</div><div><b>Actions taken:</b> {v.actions}</div>{v.nextAction && <div><b>Next:</b> {v.nextAction}</div>}</div>)}
            {!r.visits.reports.length && <div className="text-xs text-slate-400">No visit reports this month.</div>}
          </Section>
          <Section title="Payroll and statutory" icon="money">
            <Facts items={[{ l: 'Payroll steps', v: `${r.payroll.steps} of ${r.payroll.of}` }, { l: 'Client payment', v: r.payroll.paid ? fmtDate(r.payroll.paid) : 'Awaiting', tone: r.payroll.paid ? 'text-emerald-700' : 'text-amber-700' }, { l: 'Salary released', v: r.payroll.salary ? fmtDate(r.payroll.salary) : 'Pending' }, { l: 'Statutory', v: r.payroll.statLabel }]} />
            <div className="text-xs text-slate-500">{r.payroll.headcountPaid ? `${r.payroll.headcountPaid} paid` : ''}{r.payroll.cost ? ` · payroll cost ${inr(r.payroll.cost)}` : ''}{r.payroll.other ? ` · other payments ${inr(r.payroll.other)}` : ''}. Statutory due {fmtDate(r.payroll.statDue)}{r.payroll.statMailed ? `, mailed ${fmtDate(r.payroll.statMailed)}` : ''}.</div>
          </Section>
          {showMoney && <Section title="Billing and receipts" icon="receipt">
            <Facts items={[{ l: 'Billed for the month', v: inr(r.billing.billed) }, { l: 'Received in the month', v: inr(r.billing.received), tone: 'text-emerald-700' }, { l: 'Outstanding', v: inr(r.billing.outstanding), tone: r.billing.outstanding ? 'text-amber-700' : 'text-slate-800' }, { l: 'Overdue', v: inr(r.billing.overdue), tone: r.billing.overdue ? 'text-red-600' : 'text-slate-800' }]} />
            {showMargin && <div className="text-xs text-slate-500">Our fee on this month's invoices: <b>{inr(r.billing.fee)}</b>{r.billing.billed ? ` (${(r.billing.fee / r.billing.billed * 100).toFixed(1)}% of billing)` : ''}.</div>}
          </Section>}
          <Section title="Who is on this client" icon="swap" hint="From the process flow">
            <div className="grid grid-cols-2 gap-2">{T.normalizeFlow(client.flow).filter(f => f.people.length).map(f => <div key={f.role} className="text-xs"><span className="text-slate-400">{S.STAFF_ROLES.find(x => x.id === f.role)?.label}:</span> <span className="text-slate-700">{f.people.map(p => userName(admin, p)).join(', ')}</span></div>)}{!T.normalizeFlow(client.flow).some(f => f.people.length) && <div className="text-xs text-slate-400 col-span-2">No people named yet. Set the process flow on the Clients or Onboarding page.</div>}</div>
          </Section>

          <Section title="Remarks and comments" icon="note" tone="amber" hint="Each role writes their own part">
            <div className="space-y-4">
              {T.REPORT_ROLES.map(x => { const m = draft[x.id] || { text: '', followUp: '' }; const saved = rec?.remarks?.[x.id]; const w = canWrite(x.id); return (
                <div key={x.id}>
                  <div className="flex items-center gap-2 mb-1"><span className="text-xs font-semibold text-slate-700">{x.label}</span>{saved?.text ? <span className="text-[11px] text-emerald-600">saved by {saved.by} on {fmtDate(saved.on)}</span> : <span className="text-[11px] text-slate-400">pending</span>}{!w && !rec?.l1?.ackOn && cap.edit && <span className="text-[11px] text-slate-400 ml-auto">Only {x.id} can write this</span>}</div>
                  <L t="Remarks and comments"><textarea rows={3} disabled={!w} className={inputCls} value={m.text} onChange={e => setDraft({ ...draft, [x.id]: { ...m, text: e.target.value } })} placeholder={w ? 'What went well, what went wrong, what you observed this month' : ''} /></L>
                  <div className="mt-2"><L t="Follow-up / action planned"><input disabled={!w} className={inputCls} value={m.followUp || ''} onChange={e => setDraft({ ...draft, [x.id]: { ...m, followUp: e.target.value } })} /></L></div>
                </div>); })}
            </div>
          </Section>
          <Section title="COO review (L1)" icon="check" tone="emerald">
            {rec?.l1?.ackOn ? <Callout tone="ok">Reviewed by {rec.l1.ackBy} on {fmtDate(rec.l1.ackOn)}.{rec.l1.note ? ` ${rec.l1.note}` : ''} Remarks are locked. L1 can reopen.</Callout>
              : l1 || superA ? <><L t="Note (optional)"><textarea rows={2} className={inputCls} value={l1note} onChange={e => setL1note(e.target.value)} /></L><div className="text-[11px] text-slate-400 mt-1">Available once L4, L3 and L2 have all added their remarks.</div></>
              : <div className="text-xs text-slate-500">Waiting for the COO to review once all three sets of remarks are in.</div>}
          </Section>
        </Drawer>); })()}
    </div>
  );
}
