import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import * as C from '../../clientPortal';
import { Btn, Callout, Section, Facts, fmtDate, openFile, Ico } from '../staffing/StaffKit';
import { TicketTable, TicketDrawer, RaiseDrawer, Pill } from './Tickets';

const inr = (n: any) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const Empty = ({ children }: any) => <div className="text-sm text-slate-400 py-6 text-center">{children}</div>;
const Table = ({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) => rows.length ? (
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 border-b border-slate-200"><tr>{head.map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
    <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i} className="align-top">{r.map((c, j) => <S.Td key={j}>{c}</S.Td>)}</tr>)}</tbody></table></div>
) : <Empty>{empty}</Empty>;
const Row = ({ l, v }: { l: string; v: any }) => <div className="flex justify-between gap-4 py-1.5 border-b border-slate-50 text-sm"><span className="text-slate-500">{l}</span><span className="text-slate-800 font-medium text-right">{v || '—'}</span></div>;

export const PORTAL_TABS = ['Overview', 'Headcount', 'Contract & terms', 'Hiring', 'Visits', 'Payroll', 'Billing', 'Issues'];

// The Client Portal page itself. `preview` is a teammate looking at what the client sees: nothing can be changed there.
export default function PortalView({ data, tickets, ticketError, email, admin, preview, viewOnly, initialTab }: { data: any; tickets: any[]; ticketError?: string; email: string; admin: any; preview?: boolean; viewOnly?: boolean; initialTab?: string }) {
  const today = S.TODAY_ISO;
  const locked = preview || viewOnly; // no changes from this screen
  const c = data.client;
  const [tab, setTab] = React.useState(initialTab || 'Overview');
  const [open, setOpen] = React.useState(''); const [raising, setRaising] = React.useState(false);
  const mine = tickets.filter(t => t.clientId === c.id);
  const waiting = mine.filter(t => t.status === 'Awaiting client');
  const openCount = mine.filter(t => t.status !== 'Closed').length;
  const depts: any[] = c.depts || [];
  const required = T.deptTotal(c, 'required'), deployed = T.deptTotal(c, 'deployed');
  const left = c.contractEnd ? T.daysBetween(today, c.contractEnd) : null;
  const span = c.contractStart && c.contractEnd ? Math.max(1, T.daysBetween(c.contractStart, c.contractEnd)) : 0;
  const used = span ? Math.min(100, Math.max(0, Math.round(T.daysBetween(c.contractStart, today) / span * 100))) : 0;
  const openings: any[] = data.openings || [], visits: any[] = data.visits || [], payrolls: any[] = data.payrolls || [], invoices: any[] = data.invoices || [], receipts: any[] = data.receipts || [];
  const vacancies = openings.filter(T.openingLive).reduce((a, o) => a + T.openingLeft(o), 0);
  const due = invoices.reduce((a, i) => a + T.invoiceOutstanding(i, receipts), 0);
  const thisMonth = T.monthOf(today);
  const months = Array.from({ length: 12 }, (_, i) => T.addMonth(thisMonth, -i)).filter(m => m >= T.monthOf(c.contractStart || c.createdAt || today));
  const history = months.map(m => {
    const known = depts.map(d => T.closingAt(c, d.id, m)).filter((n): n is number => n !== null);
    return { m, count: known.length ? known.reduce((a, b) => a + b, 0) : (m === thisMonth ? deployed : null), joined: T.movesIn(data.moves || [], c.id, m, 'Joined'), left: T.movesIn(data.moves || [], c.id, m, 'Left'), replaced: T.movesIn(data.moves || [], c.id, m, 'Replaced') };
  });
  const top = Math.max(required, ...history.map(h => h.count || 0), 1);
  const deptName = (id: string) => depts.find(d => d.id === id)?.name || '—';
  const nextVisit = visits.filter(v => v.status === 'Planned' && v.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const current = mine.find(t => t.id === open);
  const Kpi = ({ l, v, sub, to, tone }: any) => <button type="button" onClick={() => setTab(to)} className="text-left rounded-2xl bg-white border border-slate-200 px-4 py-3 shadow-sm hover:border-brand-300 hover:shadow transition"><div className="text-[11px] text-slate-400">{l}</div><div className={`text-2xl font-semibold tabular-nums ${tone || 'text-slate-800'}`}>{v}</div><div className="text-[11px] text-slate-500">{sub}</div></button>;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
        <div><h2 className="text-xl font-semibold text-slate-800">{c.name}</h2><p className="text-sm text-slate-500">{data.contact ? `Your contact: ${data.contact}` : 'Your deployment, contract and support in one place'}</p></div>
        {!locked && <Btn onClick={() => setRaising(true)}>+ Raise an issue</Btn>}
        {viewOnly && <span className="text-xs text-slate-500 bg-white border border-slate-200 rounded-full px-3 py-1">View only</span>}
      </div>
      <div className="flex gap-1.5 overflow-x-auto mb-4 pb-1" role="tablist">
        {PORTAL_TABS.map(x => <button key={x} type="button" role="tab" aria-selected={tab === x} onClick={() => setTab(x)} className={`text-sm px-3.5 py-1.5 rounded-full border whitespace-nowrap transition ${tab === x ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{x}{x === 'Issues' && openCount > 0 && <span className={`ml-1.5 text-[11px] px-1.5 rounded-full ${waiting.length ? 'bg-red-500 text-white' : 'bg-slate-100 text-slate-600'}`}>{openCount}</span>}</button>)}
      </div>

      {tab === 'Overview' && <>
        {waiting.length > 0 && !viewOnly && <div className="mb-3"><Callout tone="warn">{waiting.length} resolution{waiting.length === 1 ? ' is' : 's are'} waiting for your confirmation: {waiting.map(t => <button key={t.id} type="button" className="underline font-medium mr-2" onClick={() => setOpen(t.id)}>{t.subject}</button>)}</Callout></div>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <Kpi l="Deployed now" v={deployed} sub={`of ${required} required`} to="Headcount" tone={deployed < required ? 'text-amber-600' : 'text-emerald-600'} />
          <Kpi l="Contract" v={left === null ? '—' : left < 0 ? 'Ended' : `${left} days`} sub={c.contractEnd ? `${left !== null && left < 0 ? 'on' : 'left, till'} ${fmtDate(c.contractEnd)}` : 'No end date recorded'} to="Contract & terms" tone={left !== null && left <= 60 ? 'text-red-600' : ''} />
          <Kpi l="Open vacancies" v={vacancies} sub="being hired" to="Hiring" />
          <Kpi l="Open issues" v={openCount} sub={waiting.length ? `${waiting.length} waiting for you` : 'raised by you'} to="Issues" tone={waiting.length ? 'text-red-600' : ''} />
        </div>
        <div className="grid lg:grid-cols-2 gap-3">
          <Section title="By department" icon="users">
            {depts.map(d => <div key={d.id} className="mb-2"><div className="flex justify-between text-sm"><span className="text-slate-700">{d.name}</span><span className="tabular-nums text-slate-500">{Number(d.deployed) || 0} / {Number(d.required) || 0}</span></div><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand-400" style={{ width: `${Math.min(100, Number(d.required) ? (Number(d.deployed) || 0) / Number(d.required) * 100 : 0)}%` }} /></div></div>)}
            {!depts.length && <Empty>No departments recorded yet.</Empty>}
          </Section>
          <Section title="Coming up" icon="calendar">
            <Row l="Next site visit" v={nextVisit ? fmtDate(nextVisit.date) : 'Not scheduled'} />
            <Row l="Amount due" v={inr(due)} />
            <Row l="Counts last updated" v={c.countsUpdatedOn ? fmtDate(c.countsUpdatedOn) : ''} />
          </Section>
        </div>
      </>}

      {tab === 'Headcount' && <>
        <Section title="Deployed, month by month" icon="chart">
          <div className="flex items-end gap-2 h-32 mb-3" aria-hidden>{history.slice().reverse().map(h => <div key={h.m} className="flex-1 flex flex-col items-center justify-end h-full"><span className="text-[10px] text-slate-500 tabular-nums">{h.count ?? ''}</span><div className="w-full max-w-[2.5rem] rounded-t bg-brand-300" style={{ height: `${((h.count || 0) / top) * 85}%` }} /><span className="text-[10px] text-slate-400">{T.monthLabel(h.m).slice(0, 3)}</span></div>)}</div>
          <Table head={['Month', 'Deployed', 'Joined', 'Left', 'Replaced']} rows={history.map(h => [T.monthLabel(h.m), h.count ?? '—', h.joined, h.left, h.replaced])} empty="No history yet." />
        </Section>
        <Section title="Movements" icon="swap">
          <Table head={['Date', 'Department', 'Movement', 'People']} rows={(data.moves || []).slice().sort((a: any, b: any) => String(b.date).localeCompare(String(a.date))).map((m: any) => [fmtDate(m.date), deptName(m.deptId), m.type, m.count])} empty="No movements recorded yet." />
        </Section>
      </>}

      {tab === 'Contract & terms' && <>
        <Section title="Contract" icon="file">
          {span > 0 && <div className="mb-3"><div className="flex justify-between text-xs text-slate-500 mb-1"><span>{fmtDate(c.contractStart)}</span><span className={left !== null && left <= 60 ? 'text-red-600 font-semibold' : ''}>{left !== null && left < 0 ? 'Contract date has passed' : `${left} days to expiry`}</span><span>{fmtDate(c.contractEnd)}</span></div><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full ${left !== null && left <= 60 ? 'bg-red-400' : 'bg-brand-400'}`} style={{ width: `${used}%` }} /></div></div>}
          <div className="grid lg:grid-cols-2 gap-x-6">
            <div><Row l="Start date" v={c.contractStart && fmtDate(c.contractStart)} /><Row l="Expiry date" v={c.contractEnd && fmtDate(c.contractEnd)} /><Row l="Notice period" v={c.noticeDays && `${c.noticeDays} days`} /><Row l="Management fee" v={T.feeSummary(c)} /></div>
            <div><Row l="Payment terms" v={c.paymentTermsDays ? `${c.paymentTermsDays} days` : ''} /><Row l="Payroll cycle" v={c.cycleFrom && c.cycleTo ? `${c.cycleFrom} to ${c.cycleTo}` : ''} /><Row l="GST" v={c.gst} /><Row l="PAN" v={c.pan} /></div>
          </div>
          {c.agreement?.path && <div className="mt-3"><button type="button" onClick={() => openFile(c.agreement)} className="text-sm text-brand-600 hover:underline inline-flex items-center gap-1.5"><Ico n="file" />Download the signed agreement</button></div>}
        </Section>
        <Section title="Terms and conditions" icon="shield">{c.portalTerms ? <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{c.portalTerms}</p> : <Empty>The written terms have not been added here yet.</Empty>}</Section>
        <Section title="Sites and contacts" icon="pin">
          <Table head={['Site', 'Location', 'State']} rows={(c.sites || []).filter((x: any) => x.name || x.location).map((x: any) => [x.name, x.location, x.state])} empty="No sites recorded." />
          <div className="mt-3"><Table head={['Level', 'Your contact person', 'Designation', 'Phone', 'Email']} rows={T.clientContacts(c).filter((x: any) => x.name).sort((a: any, b: any) => (a.level || 'L9').localeCompare(b.level || 'L9')).map((x: any) => [x.level || '—', x.name, x.designation, x.phone, x.email])} empty="No contacts recorded." /></div>
        </Section>
      </>}

      {tab === 'Hiring' && <Section title="Vacancies being hired" icon="users">
        <Table head={['Position', 'Department', 'Needed', 'Filled', 'Needed by', 'Status']} rows={openings.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(o => [o.position, o.dept, o.needed, o.filled, o.dateNeeded ? fmtDate(o.dateNeeded) : '—', <Pill tone={o.status === 'Filled' ? 'bg-emerald-100 text-emerald-700' : o.status === 'Cancelled' ? 'bg-slate-100 text-slate-500' : 'bg-blue-100 text-blue-700'}>{o.status}</Pill>])} empty="No vacancies recorded." />
      </Section>}

      {tab === 'Visits' && <Section title="Site visits" icon="pin">
        {visits.filter(v => v.status !== 'Cancelled' && v.status !== 'Rescheduled').sort((a, b) => b.date.localeCompare(a.date)).map(v => (
          <div key={v.id} className="border-b border-slate-100 py-2.5">
            <div className="flex items-center gap-2 text-sm"><b className="text-slate-700">{fmtDate(v.date)}</b><Pill tone={v.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}>{v.status}</Pill>{v.report?.satisfaction && <Pill tone={T.SAT_TONE[v.report.satisfaction]}>{v.report.satisfaction}</Pill>}</div>
            {v.report && <div className="text-sm text-slate-600 mt-1 space-y-0.5">{[['Met', v.report.contactMet], ['Issues noted', v.report.issues], ['Actions', v.report.actions], ['Next step', v.report.nextAction]].filter(x => x[1]).map(x => <div key={x[0]}><span className="text-slate-400">{x[0]}: </span>{x[1]}</div>)}</div>}
          </div>))}
        {!visits.length && <Empty>No visits scheduled yet.</Empty>}
      </Section>}

      {tab === 'Payroll' && <Section title="Payroll and statutory status" icon="shield">
        <Table head={['Month', 'People paid', 'Salary released', 'Statutory filings', 'Sent to you']} rows={payrolls.slice().sort((a, b) => b.month.localeCompare(a.month)).map(p => [T.monthLabel(p.month), p.headcountPaid || '—', p.salaryOn ? fmtDate(p.salaryOn) : <span className="text-amber-600">Not yet</span>,
          <div className="flex flex-wrap gap-1">{(p.items || []).map((i: any) => <Pill key={i.title} tone={i.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{i.done ? '✓ ' : ''}{i.title}</Pill>)}</div>, p.mailedOn ? fmtDate(p.mailedOn) : '—'])} empty="No payroll months recorded yet." />
      </Section>}

      {tab === 'Billing' && <>
        <Facts items={[{ l: 'Invoiced', v: inr(invoices.reduce((a, i) => a + (Number(i.total) || 0), 0)) }, { l: 'Paid (incl. TDS)', v: inr(receipts.reduce((a, r) => a + (Number(r.amount) || 0) + (Number(r.tds) || 0), 0)), tone: 'text-emerald-600' }, { l: 'Amount due', v: inr(due), tone: due ? 'text-amber-600' : 'text-slate-800' }]} />
        <Section title="Invoices" icon="receipt">
          <Table head={['Invoice', 'Date', 'For month', 'Amount', 'Due by', 'Balance', 'Status']} rows={invoices.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(i => { const st = T.invoiceState(i, receipts, c, today); return [i.no || '—', fmtDate(i.date), T.monthLabel(i.month), inr(i.total), fmtDate(T.invoiceDue(i, c)), inr(T.invoiceOutstanding(i, receipts)), <Pill tone={st === 'Paid' ? 'bg-emerald-100 text-emerald-700' : st === 'Overdue' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}>{st}</Pill>]; })} empty="No invoices yet." />
        </Section>
        <Section title="Receipts" icon="money"><Table head={['Date', 'Amount', 'TDS', 'Mode', 'Reference']} rows={receipts.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(r => [fmtDate(r.date), inr(r.amount), inr(r.tds), r.mode, r.ref || '—'])} empty="No receipts yet." /></Section>
      </>}

      {tab === 'Issues' && <S.Card className="overflow-hidden">
        {ticketError && <div className="p-3"><Callout tone="bad">{ticketError}</Callout></div>}
        <TicketTable list={mine} side="client" today={today} onOpen={setOpen} />
      </S.Card>}

      {current && <TicketDrawer key={current.id} t={current} side="client" readOnly={locked} email={email} admin={admin} today={today} onClose={() => setOpen('')} />}
      {raising && <RaiseDrawer side="client" onClose={() => setRaising(false)} onDone={id => { setRaising(false); setTab('Issues'); setOpen(id); }} />}
    </div>
  );
}
