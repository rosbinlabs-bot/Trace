import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Modal, Btn, ErrChip, Section, Grid, Money, Seg, Callout, Facts, MiniTiles, inputCls, fmtDate, L, useStaffStore, useStaffCap, userName } from './StaffKit';

const inr = (n: number) => '₹' + (Math.round(Number(n) || 0)).toLocaleString('en-IN');
const num = (v: any) => v === '' ? '' : Number(v);
const STATE_TONE: any = { Paid: 'bg-emerald-100 text-emerald-700', 'Part paid': 'bg-blue-100 text-blue-700', Overdue: 'bg-red-100 text-red-700', Unpaid: 'bg-amber-100 text-amber-700' };

export default function StaffBilling() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), inv = useStaffStore(T.STAFF_KEYS2.invoices), rcp = useStaffStore(T.STAFF_KEYS2.receipts), pay = useStaffStore(T.STAFF_KEYS2.payrolls);
  const cap = useStaffCap('billing');
  const showMargin = S.canSeeStaffMargin(email, admin);
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const [tab, setTab] = React.useState<'Invoices' | 'Receipts' | 'Ageing' | 'Margin'>('Invoices');
  const [client, setClient] = React.useState(''); const [fy, setFy] = React.useState(T.fyStartOf(today));
  const [rec, setRec] = React.useState<any>(null); const [isNew, setIsNew] = React.useState(false); const [err, setErr] = React.useState('');
  const [rc, setRc] = React.useState<any>(null);
  const cl = (id: string) => clients.list.find(c => c.id === id);
  const cn = (id: string) => cl(id)?.name || '—';
  const usable = clients.list.filter(c => c.status !== 'Onboarding').sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const months = T.fyMonths(fy);
  const invs = inv.list.filter(i => months.includes(i.month) && (!client || i.clientId === client)).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const stateOf = (i: any) => T.invoiceState(i, rcp.list, cl(i.clientId), today);
  const allOpen = inv.list.filter(i => T.invoiceOutstanding(i, rcp.list) > 0);
  const overdue = allOpen.filter(i => stateOf(i) === 'Overdue');
  const fyList = Array.from(new Set([T.fyStartOf(today), fy, ...inv.list.map(i => T.fyStartOf(i.date))])).sort((a, b) => b - a);
  const tabs = ['Invoices', 'Receipts', 'Ageing', ...(showMargin ? ['Margin'] : [])] as string[];

  const openNew = () => { setRec({ id: S.uid('INV'), clientId: client || '', no: '', date: today, month: T.addMonth(T.monthOf(today), -1), headcount: '', payrollCost: '', otherPayments: '', fee: '', gst: '', total: 0, termsDays: '', note: '', createdAt: today, by: me }); setIsNew(true); setErr(''); };
  const openInv = (i: any) => { setRec(JSON.parse(JSON.stringify(i))); setIsNew(false); setErr(''); };
  const close = () => { setRec(null); setErr(''); };
  const patch = (p: any) => setRec((r: any) => ({ ...r, ...p }));
  const fillFromPayroll = () => {
    const p = pay.list.find(x => x.id === `${rec.clientId}:${rec.month}`); const c = cl(rec.clientId);
    if (!p) { setErr('No payroll figures are saved for this client and month yet.'); return; }
    const fee = T.suggestFee(c, p.payrollCost, p.otherPayments, p.headcountPaid);
    patch({ headcount: p.headcountPaid, payrollCost: p.payrollCost, otherPayments: p.otherPayments, fee }); setErr('');
  };
  const save = () => {
    const out = { ...rec, headcount: num(rec.headcount), payrollCost: Number(rec.payrollCost) || 0, otherPayments: Number(rec.otherPayments) || 0, fee: Number(rec.fee) || 0, gst: Number(rec.gst) || 0, termsDays: rec.termsDays === '' ? '' : Number(rec.termsDays), no: String(rec.no).trim() };
    out.total = T.invoiceTotal(out);
    const bad = T.invoiceError(out, inv.list); if (bad) { setErr(bad); return; }
    inv.upsert(out); logActivity({ module: 'Staffing', action: `${isNew ? 'Recorded' : 'Updated'} invoice ${out.no} for ${cn(out.clientId)} (${inr(out.total)})` }); close();
  };
  const del = () => { if (rcp.list.some(r => r.invoiceId === rec.id)) { setErr('Delete the receipts of this invoice first.'); return; } if (!window.confirm('Delete this invoice entry?')) return; inv.remove(rec.id); logActivity({ module: 'Staffing', action: `Deleted invoice ${rec.no}` }); close(); };

  const openRc = (invoiceId = '') => { setRc({ id: S.uid('RCP'), invoiceId, date: today, amount: '', tds: '', mode: T.PAY_MODES[0], ref: '', note: '', by: me }); setErr(''); };
  const saveRc = () => {
    const i = inv.list.find(x => x.id === rc.invoiceId); const out = i ? T.invoiceOutstanding(i, rcp.list.filter(r => r.id !== rc.id)) : 0;
    const bad = T.receiptError(rc, i, out); if (bad) { setErr(bad); return; }
    rcp.upsert({ ...rc, amount: Number(rc.amount) || 0, tds: Number(rc.tds) || 0, clientId: i.clientId });
    logActivity({ module: 'Staffing', action: `Receipt of ${inr((Number(rc.amount) || 0) + (Number(rc.tds) || 0))} against invoice ${i.no} (${cn(i.clientId)})` }); setRc(null); setErr('');
  };
  const delRc = (r: any) => { if (!window.confirm('Delete this receipt?')) return; rcp.remove(r.id); logActivity({ module: 'Staffing', action: 'Deleted a receipt entry' }); };
  const rcpList = rcp.list.filter(r => !client || r.clientId === client).sort((a, b) => String(b.date).localeCompare(String(a.date)));

  // Ageing per client
  const ageRows = usable.map(c => {
    const o = allOpen.filter(i => i.clientId === c.id); const b: any = { cur: 0, '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
    o.forEach(i => { const k = T.ageingBucket(i, c, today) || 'cur'; b[k] += T.invoiceOutstanding(i, rcp.list); });
    return { c, b, total: Object.values(b).reduce((a: number, x: any) => a + x, 0) as number };
  }).filter(r => r.total > 0);
  // Margin per client for FY
  const marg = usable.map(c => { const l = inv.list.filter(i => i.clientId === c.id && months.includes(i.month)); const sum = (k: string) => l.reduce((a, i) => a + (Number(i[k]) || 0), 0); return { c, n: l.length, pc: sum('payrollCost'), op: sum('otherPayments'), fee: sum('fee'), total: sum('total') }; }).filter(r => r.n > 0);
  const thCls = 'text-right';

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Invoices are made in your accounting tool. Type the numbers and amounts here to track receipts, TDS and what is overdue.">Billing &amp; Receipts</S.SectionTitle>
        <div className="flex items-center gap-2">{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{cap.edit && <><Btn kind="ghost" onClick={() => openRc()}>+ Receipt</Btn><Btn onClick={openNew}>+ Invoice</Btn></>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Outstanding', v: inr(allOpen.reduce((a, i) => a + T.invoiceOutstanding(i, rcp.list), 0)), bar: 'bg-amber-400', sub: `${allOpen.length} invoices` },
        { l: 'Overdue', v: inr(overdue.reduce((a, i) => a + T.invoiceOutstanding(i, rcp.list), 0)), bar: 'bg-red-300', sub: `${overdue.length} invoices` },
        { l: 'Billed this year', v: inr(inv.list.filter(i => months.includes(i.month)).reduce((a, i) => a + (Number(i.total) || 0), 0)), bar: 'bg-blue-400' },
        { l: 'Received this month', v: inr(rcp.list.filter(r => String(r.date).slice(0, 7) === today.slice(0, 7)).reduce((a, r) => a + (Number(r.amount) || 0), 0)), bar: 'bg-emerald-400', sub: 'Excluding TDS' },
      ]} />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex gap-1 bg-slate-100 rounded-lg p-0.5">{tabs.map(t => <button key={t} onClick={() => setTab(t as any)} className={`px-3 py-1 text-sm rounded-md ${tab === t ? 'bg-white shadow-sm text-slate-800 font-medium' : 'text-slate-500'}`}>{t}</button>)}</div>
        <select value={client} onChange={e => setClient(e.target.value)} className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700"><option value="">All clients</option>{usable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        {(tab === 'Invoices' || tab === 'Margin') && <select value={fy} onChange={e => setFy(Number(e.target.value))} className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700">{fyList.map(y => <option key={y} value={y}>{T.fyLabel(y)}</option>)}</select>}
      </div>

      {tab === 'Invoices' && <S.Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Invoice', 'Client', 'Payroll month', 'Date', 'Due', 'Total', 'Received (+TDS)', 'Outstanding', 'Status'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{invs.map(i => { const s = T.sumReceipts(rcp.list, i.id), st = stateOf(i); return (
          <tr key={i.id} onClick={() => openInv(i)} className="hover:bg-slate-50 cursor-pointer">
            <S.Td className="font-medium text-slate-800">{i.no}</S.Td><S.Td>{cn(i.clientId)}</S.Td><S.Td>{T.monthLabel(i.month)}</S.Td><S.Td>{fmtDate(i.date)}</S.Td><S.Td>{fmtDate(T.invoiceDue(i, cl(i.clientId)))}</S.Td>
            <S.Td className="tabular-nums">{inr(i.total)}</S.Td><S.Td className="tabular-nums text-xs text-slate-600">{inr(s.paid)}{s.tds ? ` + ${inr(s.tds)}` : ''}</S.Td><S.Td className="tabular-nums">{inr(T.invoiceOutstanding(i, rcp.list))}</S.Td>
            <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATE_TONE[st]}`}>{st}</span></S.Td></tr>); })}</tbody></table>
        {!invs.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No invoices recorded for this year yet.</div>}</div></S.Card>}

      {tab === 'Receipts' && <S.Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Date', 'Client', 'Invoice', 'Amount', 'TDS', 'Mode', 'Reference', 'By', ''].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{rcpList.map(r => <tr key={r.id}><S.Td>{fmtDate(r.date)}</S.Td><S.Td>{cn(r.clientId)}</S.Td><S.Td>{inv.list.find(i => i.id === r.invoiceId)?.no || '—'}</S.Td><S.Td className="tabular-nums">{inr(r.amount)}</S.Td><S.Td className="tabular-nums">{r.tds ? inr(r.tds) : '—'}</S.Td><S.Td>{r.mode}</S.Td><S.Td className="text-slate-500">{r.ref || '—'}</S.Td><S.Td className="text-slate-500">{r.by}</S.Td><S.Td>{cap.del && <button onClick={() => delRc(r)} className="text-xs text-slate-300 hover:text-red-500">Delete</button>}</S.Td></tr>)}</tbody></table>
        {!rcpList.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No receipts yet.</div>}</div></S.Card>}

      {tab === 'Ageing' && <S.Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Client</S.Th><S.Th>Terms</S.Th>{['Not yet due', '1–30 days late', '31–60', '61–90', '90+', 'Total'].map(h => <S.Th key={h} className={thCls}>{h}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{ageRows.filter(r => !client || r.c.id === client).map(({ c, b, total }) => <tr key={c.id}><S.Td className="font-medium text-slate-800">{c.name}</S.Td><S.Td className="text-xs text-slate-500">{c.paymentTermsDays || 30} days</S.Td>{(['cur', '0-30', '31-60', '61-90', '90+'] as const).map(k => <S.Td key={k} className={`text-right tabular-nums ${k !== 'cur' && b[k] ? 'text-red-600' : ''}`}>{b[k] ? inr(b[k]) : '·'}</S.Td>)}<S.Td className="text-right tabular-nums font-medium">{inr(total)}</S.Td></tr>)}</tbody></table>
        {!ageRows.length && <div className="px-4 py-10 text-center text-sm text-slate-400">Nothing outstanding.</div>}</div></S.Card>}

      {tab === 'Margin' && showMargin && <S.Card className="overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Client</S.Th>{['Invoices', 'Payroll cost billed', 'Other payments', 'Our fee (margin)', 'Total billed', 'Fee % of total'].map(h => <S.Th key={h} className={thCls}>{h}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{marg.filter(r => !client || r.c.id === client).map(r => <tr key={r.c.id}><S.Td className="font-medium text-slate-800">{r.c.name}</S.Td><S.Td className="text-right">{r.n}</S.Td><S.Td className="text-right tabular-nums">{inr(r.pc)}</S.Td><S.Td className="text-right tabular-nums">{inr(r.op)}</S.Td><S.Td className="text-right tabular-nums font-medium">{inr(r.fee)}</S.Td><S.Td className="text-right tabular-nums">{inr(r.total)}</S.Td><S.Td className="text-right">{r.total ? (r.fee / r.total * 100).toFixed(1) + '%' : '—'}</S.Td></tr>)}
          {marg.length > 0 && <tr className="bg-slate-50 font-medium"><S.Td>All clients</S.Td><S.Td className="text-right">{marg.reduce((a, r) => a + r.n, 0)}</S.Td><S.Td className="text-right tabular-nums">{inr(marg.reduce((a, r) => a + r.pc, 0))}</S.Td><S.Td className="text-right tabular-nums">{inr(marg.reduce((a, r) => a + r.op, 0))}</S.Td><S.Td className="text-right tabular-nums">{inr(marg.reduce((a, r) => a + r.fee, 0))}</S.Td><S.Td className="text-right tabular-nums">{inr(marg.reduce((a, r) => a + r.total, 0))}</S.Td><S.Td /></tr>}</tbody></table>
        {!marg.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No invoices in this year.</div>}</div></S.Card>}

      {rec && (() => { const c = cl(rec.clientId); const sug = T.suggestFee(c, Number(rec.payrollCost) || 0, Number(rec.otherPayments) || 0, Number(rec.headcount) || 0); const tot = T.invoiceTotal(rec); const irc = rcp.list.filter(r => r.invoiceId === rec.id); const outst = T.invoiceOutstanding(rec, rcp.list); return (
        <Drawer icon="receipt" tone={!isNew && stateOf(rec) === 'Overdue' ? 'rose' : !isNew && stateOf(rec) === 'Paid' ? 'emerald' : 'brand'} title={isNew ? 'Record invoice' : `Invoice ${rec.no}`} sub={isNew ? 'Made in your accounting tool; type the details here.' : `${cn(rec.clientId)} · ${stateOf(rec)}`} onClose={close}
          footer={cap.edit ? <><Btn onClick={save}>{isNew ? 'Add invoice' : 'Save changes'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn><ErrChip>{err}</ErrChip>{!isNew && cap.del && <Btn kind="danger" className="ml-auto" onClick={del}>Delete</Btn>}</> : <Btn kind="ghost" onClick={close}>Close</Btn>}>
          {!isNew && <Facts items={[{ l: 'Invoice total', v: inr(rec.total) }, { l: 'Received', v: inr(T.sumReceipts(rcp.list, rec.id).paid), tone: 'text-emerald-700' }, { l: 'TDS', v: inr(T.sumReceipts(rcp.list, rec.id).tds) }, { l: 'Outstanding', v: inr(outst), tone: outst ? 'text-amber-700' : 'text-emerald-700' }]} />}
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <Section title="Invoice details" icon="file">
              <Grid>
                <L t="Client *" span><select className={inputCls} value={rec.clientId} onChange={e => patch({ clientId: e.target.value })}><option value="">Select client</option>{usable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
                <L t="Invoice number *"><input className={inputCls} value={rec.no} onChange={e => patch({ no: e.target.value })} placeholder="As in your accounting tool" /></L>
                <L t="Payroll month *"><input type="month" className={inputCls} value={rec.month} onChange={e => patch({ month: e.target.value })} /></L>
                <L t="Invoice date *"><input type="date" className={inputCls} value={rec.date} onChange={e => patch({ date: e.target.value })} /></L>
                <L t="Payment terms (days)" hint={`Blank uses the client's terms (${c?.paymentTermsDays || 30} days)`}><input type="number" min={0} className={inputCls} value={rec.termsDays} onChange={e => patch({ termsDays: num(e.target.value) })} /></L>
              </Grid>
            </Section>
            <Section title="Amounts" icon="money" hint="As on the invoice" right={isNew && rec.clientId && <button type="button" onClick={fillFromPayroll} className="text-xs font-medium text-brand-600 hover:underline">Fill from payroll figures</button>}>
              <Grid>
                <L t="Headcount billed"><input type="number" min={0} className={inputCls} value={rec.headcount} onChange={e => patch({ headcount: num(e.target.value) })} /></L>
                <span />
                <L t="Payroll cost"><Money value={rec.payrollCost} onChange={(v: any) => patch({ payrollCost: v })} /></L>
                <L t="Other payments"><Money value={rec.otherPayments} onChange={(v: any) => patch({ otherPayments: v })} /></L>
                <L t="Our fee" hint={sug ? `Works out to ${inr(sug)} by the client's fee terms` : undefined}><Money value={rec.fee} onChange={(v: any) => patch({ fee: v })} /></L>
                <L t="GST"><Money value={rec.gst} onChange={(v: any) => patch({ gst: v })} /></L>
              </Grid>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-50 border border-brand-100 px-4 py-2.5"><span className="text-sm text-slate-600">Invoice total</span><span className="text-lg font-semibold text-brand-700 tabular-nums">{inr(tot)}</span></div>
              <div className="mt-3"><L t="Note"><input className={inputCls} value={rec.note || ''} onChange={e => patch({ note: e.target.value })} /></L></div>
            </Section>
          </fieldset>
          {!isNew && <Section title="Receipts" icon="receipt" tone="emerald" right={cap.edit && outst > 0 ? <button onClick={() => { const id = rec.id; close(); openRc(id); }} className="text-xs font-medium text-brand-600 hover:underline">+ Add receipt</button> : null}>
            {irc.map(r => <div key={r.id} className="flex items-center justify-between text-xs text-slate-600 py-1 border-b border-slate-100 last:border-0"><span>{fmtDate(r.date)} · {r.mode}{r.ref ? ` · ${r.ref}` : ''}</span><span className="tabular-nums">{inr(r.amount)}{r.tds ? ` + TDS ${inr(r.tds)}` : ''}</span></div>)}{!irc.length && <div className="text-xs text-slate-400">None yet.</div>}
            <div className="text-xs text-slate-500 mt-2">Due on {fmtDate(T.invoiceDue(rec, c))}</div>
          </Section>}
        </Drawer>); })()}

      {rc && (() => { const i = inv.list.find(x => x.id === rc.invoiceId); const out = i ? T.invoiceOutstanding(i, rcp.list.filter(r => r.id !== rc.id)) : 0; const entered = (Number(rc.amount) || 0) + (Number(rc.tds) || 0); return (
        <Modal icon="receipt" tone="emerald" title="Record receipt" sub="Money received from the client. TDS deducted counts towards the invoice." onClose={() => { setRc(null); setErr(''); }}
          footer={<><span className="mr-auto"><ErrChip>{err}</ErrChip></span><Btn kind="ghost" onClick={() => { setRc(null); setErr(''); }}>Cancel</Btn><Btn onClick={saveRc}>Save receipt</Btn></>}>
          <Section title="Which invoice" icon="file">
            <L t="Invoice *"><select className={inputCls} value={rc.invoiceId} onChange={e => setRc({ ...rc, invoiceId: e.target.value })}><option value="">Select invoice</option>{inv.list.filter(i => T.invoiceOutstanding(i, rcp.list) > 0 || i.id === rc.invoiceId).map(i => <option key={i.id} value={i.id}>{i.no} · {cn(i.clientId)} · {inr(T.invoiceOutstanding(i, rcp.list))} due</option>)}</select></L>
            {i && <div className="mt-3"><Facts items={[{ l: 'Invoice total', v: inr(i.total) }, { l: 'Still outstanding', v: inr(out), tone: 'text-amber-700' }, { l: 'This receipt', v: inr(entered) }, { l: 'Left after this', v: inr(Math.max(0, out - entered)), tone: out - entered <= 0 ? 'text-emerald-700' : 'text-slate-800' }]} /></div>}
          </Section>
          <Section title="Payment" icon="money" tone="emerald">
            <Grid>
              <L t="Amount received"><Money value={rc.amount} onChange={(v: any) => setRc({ ...rc, amount: v })} /></L>
              <L t="TDS deducted"><Money value={rc.tds} onChange={(v: any) => setRc({ ...rc, tds: v })} /></L>
              <L t="Date *"><input type="date" className={inputCls} value={rc.date} onChange={e => setRc({ ...rc, date: e.target.value })} /></L>
              <L t="Mode"><select className={inputCls} value={rc.mode} onChange={e => setRc({ ...rc, mode: e.target.value })}>{T.PAY_MODES.map(m => <option key={m}>{m}</option>)}</select></L>
              <L t="Reference (UTR / cheque no.)" span><input className={inputCls} value={rc.ref} onChange={e => setRc({ ...rc, ref: e.target.value })} /></L>
            </Grid>
          </Section>
        </Modal>); })()}
    </div>
  );
}
