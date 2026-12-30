import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import * as C from '../../clientPortal';
import { Callout, Facts, fmtDate, openFile, Ico } from '../staffing/StaffKit';
import { TicketDrawer, RaiseDrawer, StatusPill, Pill } from './Tickets';
import { Card, Count, Ring, Empty, Table, Row, Tabs, TicketCards } from './PortalKit';

const inr = (n: any) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
// What a client can start a ticket about, straight from the home page.
const QUICK: [string, string, string][] = [['Service', 'Service quality', 'check'], ['Deployment', 'People on site', 'users'], ['Payroll', 'Salary and payroll', 'money'], ['Billing', 'Invoice or payment', 'receipt'], ['Compliance', 'PF, ESI, documents', 'shield'], ['Support', 'Anything else', 'note']];
const TAB_ICONS: Record<string, string> = { Overview: 'building', Headcount: 'chart', 'Contract & terms': 'file', Hiring: 'users', Visits: 'pin', Payroll: 'shield', Billing: 'receipt', Issues: 'flag' };
const TAB_LABELS: Record<string, string> = { Issues: 'Tickets' };

export const PORTAL_TABS = ['Overview', 'Headcount', 'Contract & terms', 'Hiring', 'Visits', 'Payroll', 'Billing', 'Issues'];

// The Client Portal page itself. `preview` is a teammate looking at what the client sees: nothing can be changed there.
export default function PortalView({ data, tickets, ticketError, email, admin, preview, viewOnly, initialTab }: { data: any; tickets: any[]; ticketError?: string; email: string; admin: any; preview?: boolean; viewOnly?: boolean; initialTab?: string }) {
  const today = S.TODAY_ISO;
  const locked = preview || viewOnly; // no changes from this screen
  const c = data.client;
  const canRaise = !preview || S.isSuperAdmin(email, admin); // only the client or a Super Admin raises complaints
  const [tab, setTab] = React.useState(initialTab || 'Overview');
  const [open, setOpen] = React.useState(''); const [raising, setRaising] = React.useState<string | null>(null);
  const [month, setMonth] = React.useState(''); const [why, setWhy] = React.useState(false);
  // Raising: ticked client logins raise their own; a teammate previewing raises it on the client's behalf.
  const raise = (category = '') => viewOnly ? setWhy(true) : setRaising(category);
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
    const known = depts.map(d => T.closingAt(c, d.id, m, today)).filter((n): n is number => n !== null);
    return { m, count: known.length ? known.reduce((a, b) => a + b, 0) : (m === thisMonth ? deployed : null), joined: T.movesIn(data.moves || [], c.id, m, 'Joined'), left: T.movesIn(data.moves || [], c.id, m, 'Left'), replaced: T.movesIn(data.moves || [], c.id, m, 'Replaced') };
  });
  const top = Math.max(required, ...history.map(h => h.count || 0), 1);
  const deptName = (id: string) => depts.find(d => d.id === id)?.name || '—';
  const nextVisit = visits.filter(v => v.status === 'Planned' && v.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const current = mine.find(t => t.id === open);
  const fill = required ? Math.round(deployed / required * 100) : 0;
  const Kpi = ({ l, v, sub, to, tone, icon, i }: any) => (
    <button type="button" onClick={() => setTab(to)} style={{ animationDelay: `${i * 70}ms` }} className="cp-in cp-lift group text-left rounded-2xl bg-white border border-slate-200 p-4">
      <div className="flex items-center justify-between"><span className="text-xs text-slate-500">{l}</span><span className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center transition group-hover:scale-110"><Ico n={icon} className="w-4 h-4" /></span></div>
      <div className={`text-3xl font-semibold tabular-nums mt-1 ${tone || 'text-slate-800'}`}>{typeof v === 'number' ? <Count to={v} /> : v}</div>
      <div className="text-[11px] text-slate-500 flex items-center justify-between">{sub}<span className="text-brand-600 opacity-0 group-hover:opacity-100 transition">View →</span></div>
    </button>);
  const picked = history.find(h => h.m === month) || history[0];
  const raiseLabel = 'Raise Complaint';

  return (
    <div className="max-w-6xl mx-auto">
      <header className="cp-hero cp-in rounded-3xl p-5 sm:p-7 mb-4 text-white overflow-hidden relative">
        <span className="cp-blob w-56 h-56 -top-24 -right-10" /><span className="cp-blob w-40 h-40 -bottom-20 left-1/3" style={{ animationDelay: '-6s' }} />
        <div className="relative flex items-center gap-5 flex-wrap">
          <div className="flex-1 min-w-[15rem]">
            <div className="text-xs uppercase tracking-widest opacity-80">Client Portal</div>
            <h2 className="text-2xl sm:text-3xl font-semibold mt-1">{c.name}</h2>
            <p className="text-sm opacity-90 mt-1">{data.contact ? `Your account manager: ${data.contact}` : 'Your deployment, contract and support in one place'}</p>
            <div className="flex gap-2 flex-wrap mt-4">
              {canRaise && <button type="button" onClick={() => raise()} className={`cp-btn bg-white text-slate-900 font-semibold text-sm rounded-xl px-4 py-2.5 ${viewOnly ? 'opacity-70' : ''}`}>+ {raiseLabel}</button>}
              <button type="button" onClick={() => setTab('Issues')} className="cp-btn border border-white/40 text-white text-sm rounded-xl px-4 py-2.5">My tickets{openCount ? ` (${openCount} open)` : ''}</button>
              {viewOnly && <span className="self-center text-xs border border-white/30 rounded-full px-3 py-1">View only</span>}
            </div>
          </div>
          <div className="flex gap-4">
            <Ring pct={fill} label="Staffed" value={`${fill}%`} onClick={() => setTab('Headcount')} />
            {left !== null && <Ring pct={100 - used} label="Contract left" value={left < 0 ? 'Ended' : `${left}d`} onClick={() => setTab('Contract & terms')} />}
          </div>
        </div>
      </header>
      {why && <div className="cp-in mb-3"><Callout tone="warn">Your login is view only, so it cannot raise tickets. Ask your account manager{data.contact ? ` (${data.contact})` : ''} to turn on “Can raise issues and comment” for you.</Callout></div>}

      <Tabs tabs={PORTAL_TABS} value={tab} onChange={setTab} icons={TAB_ICONS} labels={TAB_LABELS} badge={{ Issues: openCount }} alert={waiting.length > 0 && !viewOnly} />

      <div key={tab} className="cp-tab">
      {tab === 'Overview' && <>
        {waiting.length > 0 && !viewOnly && <div className="cp-in mb-3"><Callout tone="warn">{waiting.length} resolution{waiting.length === 1 ? ' is' : 's are'} waiting for your confirmation: {waiting.map(t => <button key={t.id} type="button" className="underline font-medium mr-2" onClick={() => setOpen(t.id)}>{t.subject}</button>)}</Callout></div>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <Kpi i={0} icon="users" l="Deployed now" v={deployed} sub={`of ${required} required`} to="Headcount" tone={deployed < required ? 'text-amber-600' : 'text-emerald-600'} />
          <Kpi i={1} icon="file" l="Contract" v={left === null ? '—' : left < 0 ? 'Ended' : `${left} days`} sub={c.contractEnd ? `${left !== null && left < 0 ? 'on' : 'till'} ${fmtDate(c.contractEnd)}` : 'No end date'} to="Contract & terms" tone={left !== null && left <= 60 ? 'text-red-600' : ''} />
          <Kpi i={2} icon="user" l="Open vacancies" v={vacancies} sub="being hired" to="Hiring" />
          <Kpi i={3} icon="flag" l="Open tickets" v={openCount} sub={waiting.length ? `${waiting.length} waiting for you` : preview ? 'not yet closed' : 'raised by you'} to="Issues" tone={waiting.length ? 'text-red-600' : ''} />
        </div>
        {canRaise && <Card title="Need help? Raise a complaint" icon="flag" delay={200}>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {QUICK.map(([cat, text, icon]) => <button key={cat} type="button" onClick={() => raise(cat)} className="cp-lift group rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center">
              <span className="mx-auto w-10 h-10 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-2 transition group-hover:scale-110 group-hover:-rotate-6"><Ico n={icon} className="w-5 h-5" /></span>
              <span className="block text-xs font-medium text-slate-700">{text}</span></button>)}
          </div>
        </Card>}
        <div className="grid lg:grid-cols-2 gap-x-4">
          <Card title="By department" icon="users" delay={260}>
            {depts.map((d, i) => { const p = Math.min(100, Number(d.required) ? (Number(d.deployed) || 0) / Number(d.required) * 100 : 0); return <div key={d.id} className="mb-3"><div className="flex justify-between text-sm mb-1"><span className="text-slate-700">{d.name}</span><span className="tabular-nums text-slate-500">{Number(d.deployed) || 0} / {Number(d.required) || 0}</span></div><div className="h-2.5 rounded-full bg-slate-100 overflow-hidden"><div className={`cp-bar h-full rounded-full ${p < 100 ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${p}%`, animationDelay: `${300 + i * 90}ms` }} /></div></div>; })}
            {!depts.length && <Empty>No departments recorded yet.</Empty>}
          </Card>
          <Card title="Coming up" icon="calendar" delay={320}>
            <Row l="Next site visit" v={nextVisit ? fmtDate(nextVisit.date) : 'Not scheduled'} />
            <Row l="Amount due" v={inr(due)} />
            <Row l="Counts last updated" v={c.countsUpdatedOn ? fmtDate(c.countsUpdatedOn) : ''} />
            {mine.slice(0, 3).map(t => <button key={t.id} type="button" onClick={() => setOpen(t.id)} className="w-full flex items-center justify-between gap-2 py-2 text-left text-sm border-b border-slate-100 hover:bg-slate-50 rounded-lg px-1"><span className="truncate text-slate-700">{t.subject}</span><StatusPill t={t} side="client" /></button>)}
          </Card>
        </div>
      </>}

      {tab === 'Headcount' && <>
        <Card title="Deployed, month by month" icon="chart">
          <div className="flex items-end gap-1.5 h-40 mb-2">{history.slice().reverse().map((h, i) => <button type="button" key={h.m} onClick={() => setMonth(h.m)} aria-pressed={picked?.m === h.m} aria-label={`${T.monthLabel(h.m)}: ${h.count ?? 'no count'}`} className="group flex-1 flex flex-col items-center justify-end h-full">
            <span className="text-[11px] text-slate-500 tabular-nums">{h.count ?? ''}</span>
            <span className={`cp-col block w-full max-w-[2.75rem] rounded-t-lg transition-colors ${picked?.m === h.m ? 'bg-brand-600' : 'bg-brand-300 group-hover:bg-brand-500'}`} style={{ height: `${((h.count || 0) / top) * 80}%`, minHeight: 3, animationDelay: `${i * 60}ms` }} />
            <span className={`text-[11px] ${picked?.m === h.m ? 'text-slate-800 font-semibold' : 'text-slate-400'}`}>{T.monthLabel(h.m).slice(0, 3)}</span></button>)}</div>
          {picked && <div key={picked.m} className="cp-in grid grid-cols-4 gap-2 text-center">{[[T.monthLabel(picked.m), picked.count ?? '—', 'text-slate-800'], ['Joined', picked.joined, 'text-emerald-600'], ['Left', picked.left, 'text-red-600'], ['Replaced', picked.replaced, 'text-amber-600']].map(([l, v, tone]) => <div key={String(l)} className="rounded-xl bg-slate-50 py-2"><div className={`text-xl font-semibold tabular-nums ${tone}`}>{v}</div><div className="text-[11px] text-slate-500">{l}</div></div>)}</div>}
          <p className="text-[11px] text-slate-400 mt-2">Tap a month to see who joined, left or was replaced.</p>
        </Card>
        <Card title="Movements" icon="swap" delay={120}>
          <Table head={['Date', 'Department', 'Movement', 'People']} rows={(data.moves || []).slice().sort((a: any, b: any) => String(b.date).localeCompare(String(a.date))).map((m: any) => [fmtDate(m.date), deptName(m.deptId), m.type, m.count])} empty="No movements recorded yet." />
        </Card>
      </>}

      {tab === 'Contract & terms' && <>
        <Card title="Contract" icon="file">
          {span > 0 && <div className="mb-3"><div className="flex justify-between text-xs text-slate-500 mb-1"><span>{fmtDate(c.contractStart)}</span><span className={left !== null && left <= 60 ? 'text-red-600 font-semibold' : ''}>{left !== null && left < 0 ? 'Contract date has passed' : `${left} days to expiry`}</span><span>{fmtDate(c.contractEnd)}</span></div><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full ${left !== null && left <= 60 ? 'bg-red-400' : 'bg-brand-400'}`} style={{ width: `${used}%` }} /></div></div>}
          <div className="grid lg:grid-cols-2 gap-x-6">
            <div><Row l="Start date" v={c.contractStart && fmtDate(c.contractStart)} /><Row l="Expiry date" v={c.contractEnd && fmtDate(c.contractEnd)} /><Row l="Notice period" v={c.noticeDays && `${c.noticeDays} days`} /><Row l="Management fee" v={T.feeSummary(c)} /></div>
            <div><Row l="Payment terms" v={c.paymentTermsDays ? `${c.paymentTermsDays} days` : ''} /><Row l="Payroll cycle" v={c.cycleFrom && c.cycleTo ? `${c.cycleFrom} to ${c.cycleTo}` : ''} /><Row l="GST" v={c.gst} /><Row l="PAN" v={c.pan} /></div>
          </div>
          {c.agreement?.path && <div className="mt-3"><button type="button" onClick={() => openFile(c.agreement)} className="text-sm text-brand-600 hover:underline inline-flex items-center gap-1.5"><Ico n="file" />Download the signed agreement</button></div>}
        </Card>
        <Card title="Terms and conditions" icon="shield">{c.portalTerms ? <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{c.portalTerms}</p> : <Empty>The written terms have not been added here yet.</Empty>}</Card>
        <Card title="Sites and contacts" icon="pin">
          <Table head={['Site', 'Location', 'State']} rows={(c.sites || []).filter((x: any) => x.name || x.location).map((x: any) => [x.name, x.location, x.state])} empty="No sites recorded." />
          <div className="mt-3"><Table head={['Level', 'Your contact person', 'Designation', 'Phone', 'Email']} rows={T.clientContacts(c).filter((x: any) => x.name).sort((a: any, b: any) => (a.level || 'L9').localeCompare(b.level || 'L9')).map((x: any) => [x.level || '—', x.name, x.designation, x.phone, x.email])} empty="No contacts recorded." /></div>
        </Card>
      </>}

      {tab === 'Hiring' && <Card title="Vacancies being hired" icon="users">
        <Table head={['Position', 'Department', 'Needed', 'Filled', 'Needed by', 'Status']} rows={openings.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map(o => [o.position, o.dept, o.needed, o.filled, o.dateNeeded ? fmtDate(o.dateNeeded) : '—', <Pill tone={o.status === 'Filled' ? 'bg-emerald-100 text-emerald-700' : o.status === 'Cancelled' ? 'bg-slate-100 text-slate-500' : 'bg-blue-100 text-blue-700'}>{o.status}</Pill>])} empty="No vacancies recorded." />
      </Card>}

      {tab === 'Visits' && <Card title="Site visits" icon="pin">
        {visits.filter(v => v.status !== 'Cancelled' && v.status !== 'Rescheduled').sort((a, b) => b.date.localeCompare(a.date)).map(v => (
          <div key={v.id} className="border-b border-slate-100 py-2.5">
            <div className="flex items-center gap-2 text-sm"><b className="text-slate-700">{fmtDate(v.date)}</b><Pill tone={v.status === 'Completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}>{v.status}</Pill>{v.report?.satisfaction && <Pill tone={T.SAT_TONE[v.report.satisfaction]}>{v.report.satisfaction}</Pill>}</div>
            {v.report && <div className="text-sm text-slate-600 mt-1 space-y-0.5">{[['Met', v.report.contactMet], ['Issues noted', v.report.issues], ['Actions', v.report.actions], ['Next step', v.report.nextAction]].filter(x => x[1]).map(x => <div key={x[0]}><span className="text-slate-400">{x[0]}: </span>{x[1]}</div>)}</div>}
          </div>))}
        {!visits.length && <Empty>No visits scheduled yet.</Empty>}
      </Card>}

      {tab === 'Payroll' && <Card title="Payroll and statutory status" icon="shield">
        <Table head={['Month', 'People paid', 'Salary released', 'Statutory filings', 'Sent to you']} rows={payrolls.slice().sort((a, b) => b.month.localeCompare(a.month)).map(p => [T.monthLabel(p.month), p.headcountPaid || '—', p.salaryOn ? fmtDate(p.salaryOn) : <span className="text-amber-600">Not yet</span>,
          <div className="flex flex-wrap gap-1">{(p.items || []).map((i: any) => <Pill key={i.title} tone={i.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{i.done ? '✓ ' : ''}{i.title}</Pill>)}</div>, p.mailedOn ? fmtDate(p.mailedOn) : '—'])} empty="No payroll months recorded yet." />
      </Card>}

      {tab === 'Billing' && <>
        <Facts items={[{ l: 'Invoiced', v: inr(invoices.reduce((a, i) => a + (Number(i.total) || 0), 0)) }, { l: 'Paid (incl. TDS)', v: inr(receipts.reduce((a, r) => a + (Number(r.amount) || 0) + (Number(r.tds) || 0), 0)), tone: 'text-emerald-600' }, { l: 'Amount due', v: inr(due), tone: due ? 'text-amber-600' : 'text-slate-800' }]} />
        <Card title="Invoices" icon="receipt">
          <Table head={['Invoice', 'Date', 'For month', 'Amount', 'Due by', 'Balance', 'Status']} rows={invoices.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(i => { const st = T.invoiceState(i, receipts, c, today); return [i.no || '—', fmtDate(i.date), T.monthLabel(i.month), inr(i.total), fmtDate(T.invoiceDue(i, c)), inr(T.invoiceOutstanding(i, receipts)), <Pill tone={st === 'Paid' ? 'bg-emerald-100 text-emerald-700' : st === 'Overdue' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}>{st}</Pill>]; })} empty="No invoices yet." />
        </Card>
        <Card title="Receipts" icon="money"><Table head={['Date', 'Amount', 'TDS', 'Mode', 'Reference']} rows={receipts.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).map(r => [fmtDate(r.date), inr(r.amount), inr(r.tds), r.mode, r.ref || '—'])} empty="No receipts yet." /></Card>
      </>}

      {tab === 'Issues' && <>
        {ticketError && <div className="mb-3"><Callout tone="bad">{ticketError}</Callout></div>}
        <TicketCards list={mine} today={today} onOpen={setOpen} onRaise={canRaise ? () => raise() : undefined} raiseLabel={raiseLabel} />
      </>}
      </div>

      {canRaise && <div className="sticky bottom-4 flex justify-end pointer-events-none mt-2">
        <button type="button" onClick={() => raise()} aria-label={raiseLabel} className={`cp-fab pointer-events-auto rounded-full bg-brand-600 text-white text-sm font-semibold pl-4 pr-5 py-3 flex items-center gap-2 ${viewOnly ? 'opacity-70' : ''}`}><span className="text-lg leading-none">+</span>{raiseLabel}</button>
      </div>}

      {current && <TicketDrawer key={current.id} t={current} side="client" readOnly={locked} email={email} admin={admin} today={today} onClose={() => setOpen('')} />}
      {raising !== null && <RaiseDrawer side={preview ? 'team' : 'client'} clients={preview ? [{ id: c.id, name: c.name }] : undefined} category={raising || undefined} onClose={() => setRaising(null)} onDone={id => { setRaising(null); setTab('Issues'); setOpen(id); }} />}
    </div>
  );
}
