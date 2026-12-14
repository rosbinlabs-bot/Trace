import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Modal, Btn, ErrChip, Section, Grid, Money, Callout, Facts, Ico, MiniTiles, inputCls, fmtDate, L, FileBox, useStaffStore, useStaffCap, userName } from './StaffKit';

const num = (v: any) => v === '' || v === undefined ? '' : Number(v);
const inr = (n: number) => '₹' + (Math.round(Number(n) || 0)).toLocaleString('en-IN');
const STAGES = [['draft', 'Prepare'], ['incharge', 'In-charge review'], ['l1', 'L1 approval'], ['approved', 'Approved'], ['mailed', 'Mailed']] as const;

export default function StaffPayrolls() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), pay = useStaffStore(T.STAFF_KEYS2.payrolls);
  const cap = useStaffCap('payrolls');
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const l1 = S.isL1(email, admin), inCharge = S.staffIsInCharge(email, admin);
  const [view, setView] = React.useState<'payroll' | 'stat'>('payroll');
  const [month, setMonth] = React.useState(T.monthOf(today));
  const [form, setForm] = React.useState<{ kind: 'payroll' | 'stat'; id: string } | null>(null);
  const [d, setD] = React.useState<any>(null); const [err, setErr] = React.useState(''); const [back, setBack] = React.useState<any>(null);
  const active = clients.list.filter(c => c.status === 'Active').sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rec = (c: any) => pay.list.find(p => p.id === `${c.id}:${month}`);
  const client = clients.list.find(c => c.id === form?.id);
  const dates = T.statutoryDates(month);
  const stageOf = (p: any) => p?.stat?.mailedOn ? 'mailed' : (p?.stat?.stage || 'draft');

  const open = (kind: 'payroll' | 'stat', c: any) => { setForm({ kind, id: c.id }); setD(JSON.parse(JSON.stringify(rec(c) || T.newPayroll(c.id, month)))); setErr(''); };
  const close = () => { setForm(null); setD(null); setErr(''); setBack(null); };
  const fresh = () => rec(client) || T.newPayroll(client.id, month);
  const log = (what: string) => logActivity({ module: 'Staffing', action: `${form?.kind === 'stat' ? 'Statutory filing' : 'Payroll'} ${T.monthLabel(month)} for "${client?.name}": ${what}` });

  // ---- payroll form: saves only the payroll part ----
  const savePayroll = (what = 'saved') => { const f = fresh(); const next = { ...f, headcountPaid: d.headcountPaid, payrollCost: d.payrollCost, otherPayments: d.otherPayments, steps: d.steps }; pay.upsert(next); setD({ ...d, ...next }); log(what); };
  const setStep = (id: string, done: boolean) => {
    if (id === 'salary' && done && T.salaryLocked(d)) { setErr('Salary can be released only after the client payment is received.'); return; }
    if (id === 'paid' && !done && d.steps.salary.done) { setErr('Salary is already released. Untick that first.'); return; }
    setErr(''); setD({ ...d, steps: { ...d.steps, [id]: { ...d.steps[id], done, on: done ? today : '', by: done ? me : '' } } });
  };
  // ---- statutory form: saves only the statutory part ----
  const stat = d?.stat;
  const setItem = (id: string, p: any) => setD({ ...d, stat: { ...d.stat, items: d.stat.items.map((i: any) => i.id === id ? { ...i, ...p } : i) } });
  const saveStat = (patch: any, what: string) => { const f = fresh(); const next = { ...f, stat: { ...f.stat, ...patch, items: d.stat.items } }; pay.upsert(next); setD({ ...d, stat: next.stat }); log(what); };
  const send = () => { const bad = T.statSubmitError(d); if (bad) { setErr(bad); return; } setErr(''); saveStat({ stage: 'incharge', submittedOn: today, submittedBy: me, returnNote: '' }, 'sent to the in-charge'); };
  const doBack = () => { if (!String(back.why).trim()) return; saveStat({ stage: 'draft', returnNote: `${me}: ${back.why.trim()}` }, `sent back (${back.why.trim()})`); setBack(null); };

  const rows = active.map(c => ({ c, p: rec(c) }));
  const salaryDone = rows.filter(r => r.p?.steps?.salary?.done).length;
  const awaitingPay = rows.filter(r => !r.p?.steps?.paid?.done).length;
  const by = (st: string) => rows.filter(r => stageOf(r.p) === st).length;
  const statLate = rows.filter(r => !r.p?.stat?.mailedOn && today > dates.mail).length;
  const sCols = view === 'payroll' ? ['Client', 'Payroll cycle', 'Checklist', 'Client payment', 'Salary', 'Headcount / cost', ''] : ['Client', 'Filing window', 'Documents', 'Stage', 'With', 'Mailed', ''];

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <S.SectionTitle sub="Two separate forms per client: the monthly payroll, and the statutory filing that is submitted later (opens on the 11th, due on the 15th of the next month).">Payrolls</S.SectionTitle>
        {!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-3">
        <div className="inline-flex bg-slate-100 rounded-xl p-0.5">{([['payroll', 'Payroll'], ['stat', 'Statutory filing']] as const).map(([k, t]) => <button key={k} onClick={() => setView(k)} className={`px-4 py-1.5 text-sm rounded-[10px] transition ${view === k ? 'bg-white shadow-sm text-brand-700 font-medium' : 'text-slate-500 hover:text-slate-700'}`}>{t}</button>)}</div>
        <div className="flex items-center gap-2">
          <button onClick={() => setMonth(T.addMonth(month, -1))} className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:border-brand-300 bg-white">‹</button>
          <div className="font-medium text-slate-800 w-28 text-center">{T.monthLabel(month)}</div>
          <button onClick={() => setMonth(T.addMonth(month, 1))} className="w-8 h-8 rounded-lg border border-slate-200 text-slate-500 hover:border-brand-300 bg-white">›</button>
          {month !== T.monthOf(today) && <button onClick={() => setMonth(T.monthOf(today))} className="text-xs text-brand-600 hover:underline">This month</button>}
        </div>
        {view === 'stat' && <span className="text-xs text-slate-500">Payroll month {T.monthLabel(month)}: opens {fmtDate(dates.start)} · due {fmtDate(dates.due)} · mail client by {fmtDate(dates.mail)}</span>}
      </div>
      {view === 'payroll' ? <MiniTiles tiles={[
        { l: 'Active clients', v: String(rows.length), bar: 'bg-blue-400' },
        { l: 'Awaiting client payment', v: String(awaitingPay), bar: 'bg-amber-400' },
        { l: 'Salary released', v: `${salaryDone} / ${rows.length}`, bar: 'bg-emerald-400' },
        { l: 'Checklists complete', v: String(rows.filter(r => T.payDone(r.p) === T.PAY_STEPS.length).length), bar: 'bg-violet-400' },
      ]} /> : <MiniTiles tiles={[
        { l: 'Being prepared', v: String(by('draft')), bar: 'bg-amber-400' },
        { l: 'With in-charge / L1', v: `${by('incharge')} / ${by('l1')}`, bar: 'bg-violet-400' },
        { l: 'Approved, to mail', v: String(by('approved')), bar: 'bg-blue-400' },
        { l: 'Mailed · late', v: `${by('mailed')} · ${statLate}`, bar: statLate ? 'bg-red-300' : 'bg-emerald-400' },
      ]} />}
      <S.Card className="overflow-hidden"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200"><tr>{sCols.map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ c, p }, i) => { const n = T.payDone(p), cy = T.cyclePeriod(c, month), sl = T.statLabel(p), st = stageOf(p); const done = (p?.stat?.items || []).filter((x: any) => x.done).length, tot = (p?.stat?.items || T.STAT_ITEMS).length; return (
              <tr key={c.id} onClick={() => open(view, c)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-middle">
                <S.Td className="font-medium text-slate-800">{c.name}<div className="text-[11px] text-slate-400 font-normal">{userName(admin, c.ownerEmail) || '—'}</div></S.Td>
                {view === 'payroll' ? <>
                  <S.Td className="text-xs text-slate-600">{cy ? `${fmtDate(cy.from)} to ${fmtDate(cy.to)}` : <span className="text-amber-600">Cycle not set</span>}</S.Td>
                  <S.Td><div className="w-36"><div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand-500 transition-all" style={{ width: `${n / T.PAY_STEPS.length * 100}%` }} /></div><div className="text-[11px] text-slate-500 mt-0.5">{n} of {T.PAY_STEPS.length} steps</div></div></S.Td>
                  <S.Td>{p?.steps?.paid?.done ? <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">Received {fmtDate(p.steps.paid.on)}</span> : <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">Awaiting</span>}</S.Td>
                  <S.Td>{p?.steps?.salary?.done ? <span className="text-xs text-emerald-700">Released {fmtDate(p.steps.salary.on)}</span> : <span className="text-xs text-slate-400">Pending</span>}</S.Td>
                  <S.Td className="text-xs text-slate-600 tabular-nums">{p?.payrollCost ? `${p.headcountPaid || '—'} · ${inr(p.payrollCost)}` : '—'}</S.Td>
                </> : <>
                  <S.Td className="text-xs text-slate-600">Due {fmtDate(dates.due)}{T.statOverdue(month, p, today) && <div className="text-[11px] text-red-600">Overdue</div>}</S.Td>
                  <S.Td><span className="text-xs text-slate-600 tabular-nums">{done} of {tot}</span></S.Td>
                  <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${T.STAT_TONE[sl]}`}>{sl}</span></S.Td>
                  <S.Td className="text-xs text-slate-600">{st === 'draft' ? 'Key accounts' : st === 'incharge' ? 'Staffing in-charge' : st === 'l1' ? 'L1' : st === 'approved' ? 'Key accounts (to mail)' : '—'}</S.Td>
                  <S.Td className="text-xs text-slate-600">{p?.stat?.mailedOn ? fmtDate(p.stat.mailedOn) : '—'}</S.Td>
                </>}
                <S.Td><span className="text-xs font-medium text-brand-600 whitespace-nowrap">{view === 'payroll' ? 'Open payroll' : 'Open filing'} ›</span></S.Td>
              </tr>); })}
          </tbody>
        </table>
        {!rows.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No active clients yet.</div>}
      </div></S.Card>

      {d && client && form?.kind === 'payroll' && (() => { const cy = T.cyclePeriod(client, month); const n = T.payDone(d); return (
        <Drawer wide icon="money" title={`Payroll · ${client.name}`} sub={`${T.monthLabel(month)}${cy ? ` · cycle ${fmtDate(cy.from)} to ${fmtDate(cy.to)}` : ' · payroll cycle not set on the client'}`} onClose={close}
          footer={<>{cap.edit && <Btn onClick={() => { savePayroll(); setErr(''); }}>Save payroll</Btn>}<Btn kind="ghost" onClick={close}>Close</Btn><ErrChip>{err}</ErrChip></>}>
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <Facts items={[{ l: 'Steps done', v: `${n} of ${T.PAY_STEPS.length}` }, { l: 'Client payment', v: d.steps.paid.done ? 'Received' : 'Awaiting', tone: d.steps.paid.done ? 'text-emerald-700' : 'text-amber-700' }, { l: 'Salary', v: d.steps.salary.done ? 'Released' : 'Pending', tone: d.steps.salary.done ? 'text-emerald-700' : 'text-slate-800' }, { l: 'Fee works out to', v: inr(T.suggestFee(client, Number(d.payrollCost) || 0, Number(d.otherPayments) || 0, Number(d.headcountPaid) || 0)) }]} />
            <Section title="Figures from your HRMS" icon="chart" hint="Used to suggest the invoice amounts">
              <Grid cols={3}>
                <L t="Headcount paid"><input type="number" min={0} className={inputCls} value={d.headcountPaid} onChange={e => setD({ ...d, headcountPaid: num(e.target.value) })} /></L>
                <L t="Total payroll cost"><Money value={d.payrollCost} onChange={(v: any) => setD({ ...d, payrollCost: v })} /></L>
                <L t="Other payments"><Money value={d.otherPayments} onChange={(v: any) => setD({ ...d, otherPayments: v })} /></L>
              </Grid>
            </Section>
            <Section title="Monthly checklist" icon="clipboard" hint="Tick each step as it is done">
              <div className="space-y-2">
                {T.PAY_STEPS.map((s, i) => { const st = d.steps[s.id] || {}; const lock = s.id === 'salary' && T.salaryLocked(d) && !st.done; return (
                  <div key={s.id} className={`rounded-xl border p-3 transition ${st.done ? 'border-emerald-200 bg-emerald-50/50' : lock ? 'border-slate-200 bg-slate-50 opacity-80' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-center gap-3">
                      <button type="button" disabled={lock || !cap.edit} onClick={() => setStep(s.id, !st.done)} className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition ${st.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-brand-400'}`}><Ico n="check" className="w-4 h-4" /></button>
                      <div className="flex-1 min-w-0"><div className="text-sm font-medium text-slate-800"><span className="text-slate-400 mr-1.5">{i + 1}.</span>{s.title}</div>{st.done && <div className="text-[11px] text-slate-400">{fmtDate(st.on)} · {st.by}</div>}{lock && <div className="text-[11px] text-amber-600">Locked until the client payment is received</div>}</div>
                    </div>
                    <input className={`${inputCls} mt-2`} placeholder="Remarks (optional)" value={st.note || ''} onChange={e => setD({ ...d, steps: { ...d.steps, [s.id]: { ...st, note: e.target.value } } })} />
                  </div>); })}
              </div>
            </Section>
            <Callout>The statutory filing for this month is a separate form. It opens on {fmtDate(dates.start)}. Use the “Statutory filing” tab.</Callout>
          </fieldset>
        </Drawer>); })()}

      {d && client && form?.kind === 'stat' && (() => { const st = stageOf(d); const idx = STAGES.findIndex(x => x[0] === st); const itemsLocked = !cap.edit || stat.stage !== 'draft'; const early = today < dates.start; return (
        <Drawer wide icon="shield" tone="violet" title={`Statutory filing · ${client.name}`} sub={`Payroll month ${T.monthLabel(month)} · opens ${fmtDate(dates.start)} · due ${fmtDate(dates.due)} · mail client by ${fmtDate(dates.mail)}`} onClose={close}
          footer={<>{cap.edit && stat.stage === 'draft' && <Btn kind="ghost" onClick={() => { saveStat({}, 'saved'); setErr(''); }}>Save draft</Btn>}
            {stat.stage === 'draft' && cap.edit && <Btn onClick={send}>Send to in-charge</Btn>}
            {stat.stage === 'incharge' && inCharge && <><Btn onClick={() => saveStat({ stage: 'l1', reviewedOn: today, reviewedBy: me }, 'reviewed by the in-charge, sent to L1')}>Reviewed: send to L1</Btn><Btn kind="ghost" onClick={() => setBack({ why: '' })}>Send back</Btn></>}
            {stat.stage === 'l1' && l1 && <><Btn onClick={() => saveStat({ stage: 'approved', approvedOn: today, approvedBy: me }, 'approved by L1')}>Approve (L1)</Btn><Btn kind="ghost" onClick={() => setBack({ why: '' })}>Send back</Btn></>}
            {stat.stage === 'approved' && !stat.mailedOn && cap.edit && <Btn onClick={() => saveStat({ mailedOn: today, mailedBy: me }, 'mailed to the client')}>Mark mailed to client</Btn>}
            <Btn kind="ghost" onClick={close}>Close</Btn><ErrChip>{err}</ErrChip></>}>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 mb-4">
            <div className="flex items-center">{STAGES.map(([k, t], i) => <React.Fragment key={k}>
              <div className="flex flex-col items-center min-w-0"><span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition ${i < idx || st === 'mailed' ? 'bg-emerald-500 text-white' : i === idx ? 'bg-violet-500 text-white ring-4 ring-violet-100' : 'bg-slate-100 text-slate-400'}`}>{i < idx || st === 'mailed' ? <Ico n="check" className="w-4 h-4" /> : i + 1}</span><span className={`text-[11px] mt-1 text-center ${i === idx ? 'text-violet-700 font-medium' : 'text-slate-400'}`}>{t}</span></div>
              {i < STAGES.length - 1 && <span className={`flex-1 h-0.5 mx-1 mb-4 rounded ${i < idx ? 'bg-emerald-400' : 'bg-slate-200'}`} />}</React.Fragment>)}</div>
            <div className="text-xs text-slate-500 mt-3">
              {stat.stage === 'draft' && 'Key accounts: upload the documents below, then send to the in-charge.'}
              {stat.stage === 'incharge' && (inCharge ? 'Your review: check the documents, then pass to L1 or send back.' : `Waiting for the staffing in-charge (sent by ${stat.submittedBy} on ${fmtDate(stat.submittedOn)}).`)}
              {stat.stage === 'l1' && (l1 ? 'Your approval is needed.' : `Waiting for L1 (reviewed by ${stat.reviewedBy} on ${fmtDate(stat.reviewedOn)}).`)}
              {stat.stage === 'approved' && !stat.mailedOn && `Approved by ${stat.approvedBy} on ${fmtDate(stat.approvedOn)}. Send the challans, reports and statements to the client by ${fmtDate(dates.mail)}.`}
              {stat.mailedOn && `Mailed to the client on ${fmtDate(stat.mailedOn)} by ${stat.mailedBy}. Approved by ${stat.approvedBy}.`}
            </div>
          </div>
          {early && stat.stage === 'draft' && <div className="mb-4"><Callout tone="warn">Filing for this month opens on {fmtDate(dates.start)}. You can prepare early, but the due date is {fmtDate(dates.due)}.</Callout></div>}
          {stat.returnNote && stat.stage === 'draft' && <div className="mb-4"><Callout tone="warn">Sent back: {stat.returnNote}</Callout></div>}
          <fieldset disabled={itemsLocked} className="min-w-0 border-0 p-0 m-0">
            <Section title="Challans, reports and statements" icon="file" hint="Upload each document, then tick it">
              <div className="space-y-2">
                {stat.items.map((it: any) => (
                  <div key={it.id} className={`rounded-xl border p-3 ${it.done ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-white'}`}>
                    <div className="flex items-center gap-3">
                      <button type="button" disabled={itemsLocked} onClick={() => setItem(it.id, { done: !it.done })} className={`w-7 h-7 rounded-full border-2 flex items-center justify-center shrink-0 transition ${it.done ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 text-transparent hover:border-violet-400'}`}><Ico n="check" className="w-4 h-4" /></button>
                      <div className="text-sm font-medium text-slate-800 flex-1">{it.title}</div>
                    </div>
                    <div className="mt-2 pl-10"><FileBox value={it.file} onChange={f => setItem(it.id, { file: f })} disabled={itemsLocked} /></div>
                    <input disabled={itemsLocked} className={`${inputCls} mt-2 ml-10 !w-[calc(100%-2.5rem)]`} placeholder="Remarks (optional)" value={it.note || ''} onChange={e => setItem(it.id, { note: e.target.value })} />
                  </div>))}
              </div>
            </Section>
          </fieldset>
        </Drawer>); })()}
      {back && <Modal icon="swap" tone="amber" title="Send back to the key accounts person" sub="Say what is missing." onClose={() => setBack(null)} footer={<><Btn kind="ghost" onClick={() => setBack(null)}>Cancel</Btn><Btn disabled={!String(back.why).trim()} onClick={doBack}>Send back</Btn></>}><L t="Reason (required)"><textarea rows={3} className={inputCls} value={back.why} onChange={e => setBack({ why: e.target.value })} /></L></Modal>}
    </div>
  );
}
