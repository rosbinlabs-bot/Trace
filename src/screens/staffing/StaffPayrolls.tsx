import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Modal, Btn, MiniTiles, inputCls, fmtDate, L, H, FileBox, useStaffStore, useStaffCap, userName } from './StaffKit';

const num = (v: any) => v === '' || v === undefined ? '' : Number(v);

export default function StaffPayrolls() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), pay = useStaffStore(T.STAFF_KEYS2.payrolls);
  const cap = useStaffCap('payrolls');
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const l1 = S.isL1(email, admin), inCharge = S.staffIsInCharge(email, admin);
  const [month, setMonth] = React.useState(T.monthOf(today));
  const [openId, setOpenId] = React.useState(''); const [d, setD] = React.useState<any>(null); const [err, setErr] = React.useState('');
  const [back, setBack] = React.useState<any>(null);
  const active = clients.list.filter(c => c.status === 'Active').sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const rec = (c: any) => pay.list.find(p => p.id === `${c.id}:${month}`);
  const client = clients.list.find(c => c.id === openId);
  const dates = T.statutoryDates(month);

  const open = (c: any) => { setOpenId(c.id); setD(JSON.parse(JSON.stringify(rec(c) || T.newPayroll(c.id, month)))); setErr(''); };
  const close = () => { setOpenId(''); setD(null); setErr(''); setBack(null); };
  const persist = (next: any, what: string) => { pay.upsert(next); setD(next); logActivity({ module: 'Staffing', action: `Payroll ${T.monthLabel(month)} for "${client?.name}": ${what}` }); };
  const setStep = (id: string, done: boolean) => {
    if (id === 'salary' && done && T.salaryLocked(d)) { setErr('Salary can be released only after the client payment is received.'); return; }
    if (id === 'paid' && !done && d.steps.salary.done) { setErr('Salary is already released. Untick that first.'); return; }
    setErr(''); setD({ ...d, steps: { ...d.steps, [id]: { ...d.steps[id], done, on: done ? today : '', by: done ? me : '' } } });
  };
  const setItem = (id: string, p: any) => setD({ ...d, stat: { ...d.stat, items: d.stat.items.map((i: any) => i.id === id ? { ...i, ...p } : i) } });
  const stat = d?.stat; const stage = stat?.mailedOn ? 'mailed' : stat?.stage;
  const editable = cap.edit && stage !== 'approved' && stage !== 'mailed';
  const itemsLocked = !cap.edit || stat?.stage !== 'draft';
  const act = (patch: any, what: string) => persist({ ...d, stat: { ...d.stat, ...patch } }, what);
  const send = () => { const bad = T.statSubmitError(d); if (bad) { setErr(bad); return; } setErr(''); act({ stage: 'incharge', submittedOn: today, submittedBy: me, returnNote: '' }, 'sent to the in-charge'); };
  const doBack = () => { if (!String(back.why).trim()) return; act({ stage: 'draft', returnNote: `${me}: ${back.why.trim()}` }, `sent back (${back.why.trim()})`); setBack(null); };

  const rows = active.map(c => ({ c, p: rec(c) }));
  const salaryDone = rows.filter(r => r.p?.steps?.salary?.done).length;
  const statPending = rows.filter(r => !r.p?.stat?.approvedOn && r.p?.stat?.stage !== 'approved').length;
  const statLate = rows.filter(r => !r.p?.stat?.mailedOn && today > dates.mail).length;

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Each client's monthly payroll checklist, then the statutory filings (due on the 15th of the next month). Payroll itself runs in your HRMS.">Payrolls</S.SectionTitle>
        {!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}
      </div>
      <MiniTiles tiles={[
        { l: 'Active clients', v: String(rows.length), bar: 'bg-blue-400' },
        { l: 'Salary released', v: `${salaryDone} / ${rows.length}`, bar: 'bg-emerald-400' },
        { l: 'Statutory not approved', v: String(statPending), bar: 'bg-amber-400', sub: `Due ${fmtDate(dates.due)}` },
        { l: 'Statutory not mailed (late)', v: String(statLate), bar: 'bg-red-300', sub: `Mail by ${fmtDate(dates.mail)}` },
      ]} />
      <div className="flex items-center gap-2 mb-3">
        <button onClick={() => setMonth(T.addMonth(month, -1))} className="w-7 h-7 rounded-lg border border-slate-200 text-slate-500 hover:border-brand-300">‹</button>
        <div className="font-medium text-slate-800 w-28 text-center">{T.monthLabel(month)}</div>
        <button onClick={() => setMonth(T.addMonth(month, 1))} className="w-7 h-7 rounded-lg border border-slate-200 text-slate-500 hover:border-brand-300">›</button>
        {month !== T.monthOf(today) && <button onClick={() => setMonth(T.monthOf(today))} className="text-xs text-brand-600 hover:underline">This month</button>}
        <span className="text-xs text-slate-400 ml-2">Payroll month. Statutory filing opens {fmtDate(dates.start)}, due {fmtDate(dates.due)}, client mailed by {fmtDate(dates.mail)}.</span>
      </div>
      <S.Card className="overflow-hidden"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Client', 'Payroll cycle', 'Checklist', 'Salary', 'Statutory filing', 'Key accounts'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ c, p }, i) => { const n = T.payDone(p), cy = T.cyclePeriod(c, month), sl = T.statLabel(p); return (
              <tr key={c.id} onClick={() => open(c)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-top">
                <S.Td className="font-medium text-slate-800">{c.name}</S.Td>
                <S.Td className="text-xs text-slate-600">{cy ? `${fmtDate(cy.from)} to ${fmtDate(cy.to)}` : <span className="text-amber-600">Cycle not set</span>}</S.Td>
                <S.Td><div className="w-32"><div className="h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand-500" style={{ width: `${n / T.PAY_STEPS.length * 100}%` }} /></div><div className="text-[11px] text-slate-500 mt-0.5">{n} of {T.PAY_STEPS.length} done</div></div></S.Td>
                <S.Td>{p?.steps?.salary?.done ? <span className="text-xs text-emerald-700">Released {fmtDate(p.steps.salary.on)}</span> : <span className="text-xs text-slate-400">Pending</span>}</S.Td>
                <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${T.STAT_TONE[sl]}`}>{sl}</span>{T.statOverdue(month, p, today) && <div className="text-[11px] text-red-600">Overdue</div>}</S.Td>
                <S.Td>{userName(admin, c.ownerEmail) || '—'}</S.Td>
              </tr>); })}
          </tbody>
        </table>
        {!rows.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No active clients yet.</div>}
      </div></S.Card>

      {d && client && (
        <Drawer wide title={`${client.name} · ${T.monthLabel(month)}`} sub={(() => { const cy = T.cyclePeriod(client, month); return cy ? `Payroll cycle ${fmtDate(cy.from)} to ${fmtDate(cy.to)}` : 'Payroll cycle not set on the client'; })()} onClose={close}
          footer={<>{cap.edit && <Btn onClick={() => { persist(d, 'saved'); setErr(''); }}>Save</Btn>}<Btn kind="ghost" onClick={close}>Close</Btn>{err && <span className="text-xs text-red-600 ml-2">{err}</span>}</>}>
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <div className="grid grid-cols-3 gap-3">
              <L t="Headcount paid"><input type="number" min={0} className={inputCls} value={d.headcountPaid} onChange={e => setD({ ...d, headcountPaid: num(e.target.value) })} /></L>
              <L t="Total payroll cost (₹)"><input type="number" min={0} className={inputCls} value={d.payrollCost} onChange={e => setD({ ...d, payrollCost: num(e.target.value) })} /></L>
              <L t="Other payments (₹)"><input type="number" min={0} className={inputCls} value={d.otherPayments} onChange={e => setD({ ...d, otherPayments: num(e.target.value) })} /></L>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">From your HRMS reports. Billing & Receipts uses these to suggest the invoice amounts.</div>
            <H>Monthly checklist</H>
            <div className="space-y-2">
              {T.PAY_STEPS.map((s, i) => { const st = d.steps[s.id] || {}; const lock = s.id === 'salary' && T.salaryLocked(d) && !st.done; return (
                <div key={s.id} className={`rounded-xl border p-3 ${st.done ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}`}>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!st.done} disabled={lock} onChange={e => setStep(s.id, e.target.checked)} /><span className="text-xs text-slate-400 w-4">{i + 1}.</span><span className="flex-1 font-medium text-slate-800">{s.title}</span>{lock && <span className="text-[11px] text-amber-600">Locked until client payment is received</span>}{st.done && <span className="text-[11px] text-slate-400">{fmtDate(st.on)} · {st.by}</span>}</label>
                  <input className={`${inputCls} mt-2`} placeholder="Remarks" value={st.note || ''} onChange={e => setD({ ...d, steps: { ...d.steps, [s.id]: { ...st, note: e.target.value } } })} />
                </div>); })}
            </div>
            <H>Statutory filing</H>
            <div className="text-xs text-slate-500 mb-2">Opens {fmtDate(dates.start)} · due {fmtDate(dates.due)} · mail the client by {fmtDate(dates.mail)}. Status: <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.STAT_TONE[T.statLabel(d)]}`}>{T.statLabel(d)}</span></div>
            {stat.returnNote && stat.stage === 'draft' && <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-2">Sent back: {stat.returnNote}</div>}
            <div className="space-y-2">
              {stat.items.map((it: any) => (
                <div key={it.id} className="rounded-xl border border-slate-200 p-3">
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={itemsLocked} checked={!!it.done} onChange={e => setItem(it.id, { done: e.target.checked })} /><span className="font-medium text-slate-800">{it.title}</span></label>
                  <div className="mt-2"><FileBox value={it.file} onChange={f => setItem(it.id, { file: f })} disabled={itemsLocked} /></div>
                  <input disabled={itemsLocked} className={`${inputCls} mt-2`} placeholder="Remarks" value={it.note || ''} onChange={e => setItem(it.id, { note: e.target.value })} />
                </div>))}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {stat.stage === 'draft' && cap.edit && <Btn onClick={send}>Send to in-charge</Btn>}
              {stat.stage === 'incharge' && <>{inCharge ? <><Btn onClick={() => act({ stage: 'l1', reviewedOn: today, reviewedBy: me }, 'reviewed by the in-charge, sent to L1')}>Reviewed: send to L1</Btn><Btn kind="ghost" onClick={() => setBack({ why: '' })}>Send back</Btn></> : <span className="text-xs text-slate-500">Waiting for the staffing in-charge ({stat.submittedBy}, {fmtDate(stat.submittedOn)}).</span>}</>}
              {stat.stage === 'l1' && <>{l1 ? <><Btn onClick={() => act({ stage: 'approved', approvedOn: today, approvedBy: me }, 'approved by L1')}>Approve (L1)</Btn><Btn kind="ghost" onClick={() => setBack({ why: '' })}>Send back</Btn></> : <span className="text-xs text-slate-500">Waiting for L1 (reviewed by {stat.reviewedBy}, {fmtDate(stat.reviewedOn)}).</span>}</>}
              {stat.stage === 'approved' && !stat.mailedOn && cap.edit && <Btn onClick={() => act({ mailedOn: today, mailedBy: me }, 'mailed to the client')}>Mark mailed to client</Btn>}
              {stat.mailedOn && <span className="text-xs text-emerald-700">Mailed to the client on {fmtDate(stat.mailedOn)} by {stat.mailedBy}. Approved by {stat.approvedBy}.</span>}
              {stat.stage === 'approved' && !stat.mailedOn && <span className="text-xs text-slate-500">Approved by {stat.approvedBy} on {fmtDate(stat.approvedOn)}. Send the challans, reports and statements to the client.</span>}
            </div>
          </fieldset>
        </Drawer>
      )}
      {back && <Modal title="Send back to the key accounts person" sub="Say what is missing." onClose={() => setBack(null)} footer={<><Btn kind="ghost" onClick={() => setBack(null)}>Cancel</Btn><Btn disabled={!String(back.why).trim()} onClick={doBack}>Send back</Btn></>}><L t="Reason (required)"><textarea rows={3} className={inputCls} value={back.why} onChange={e => setBack({ why: e.target.value })} /></L></Modal>}
    </div>
  );
}
