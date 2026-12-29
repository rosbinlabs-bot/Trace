// "My Work" for the COO (L1): what other departments (Staffing, CRM) need a look or a decision.
// Pure functions: the page passes in the admin data and what the person is allowed to see, so this is easy to test.
import * as T from './staffing';

export type DeptItem = { id: string; pri: 'Critical' | 'High' | 'Normal'; title: string; sub: string; to: string; tag: string; days?: number; client?: string };
export type DeptWork = { staffing: DeptItem[]; crm: DeptItem[] };
const RANK = { Critical: 3, High: 2, Normal: 1 } as const;
const sortItems = (l: DeptItem[]) => l.sort((a, b) => RANK[b.pri] - RANK[a.pri] || a.title.localeCompare(b.title));
const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const L = (admin: any, k: string): any[] => Array.isArray(admin?.[k]) ? admin[k] : [];
const dayDiff = (a: string, b: string) => T.daysBetween(a, b);

// Staffing: client reports to acknowledge, onboarding approvals, visit schedule and red clients, openings, payrolls and statutory filings, overdue invoices.
export const staffingWork = (admin: any, today: string, can: (section: string) => boolean, money: boolean, work?: { pendingWeeks: string[]; pendingGeneral?: string[]; toReview: any[] }): DeptItem[] => {
  const out: DeptItem[] = [];
  (work?.pendingWeeks || []).forEach(w => out.push({ id: `work-${w}`, pri: w < T.lastMonday(today) ? 'Critical' : 'High', tag: 'Work Summary', days: Math.max(0, dayDiff(String(w).slice(0, 10), today)), title: `Pending work report: ${T.workWeekLabel(w)}`, sub: 'Update vacancies, filled, site issues, client recommendations and flags for your assigned clients.', to: '/staffworksummary' }));
  (work?.pendingGeneral || []).forEach(w => out.push({ id: `workg-${w}`, pri: w < T.lastMonday(today) ? 'Critical' : 'High', tag: 'Work Summary', days: Math.max(0, dayDiff(String(w).slice(0, 10), today)), title: `Pending general work report: ${T.workWeekLabel(w)}`, sub: 'Overall weekly report for Staffing: vacancies, filled, site issues, recommendations and flags.', to: '/staffworksummary' }));
  if (work?.toReview?.length) out.push({ id: 'work-review', pri: 'High', tag: 'Work Summary', title: `${plural(work.toReview.length, 'work summary')} waiting for your review`, sub: [...new Set(work.toReview.map((r: any) => r.name || r.email))].slice(0, 4).join(', '), to: '/staffworksummary' }); const clients = L(admin, T.STAFF_KEYS.clients); const active = clients.filter(c => c.status === 'Active');
  const name = (id: string) => (clients.find(c => c.id === id) || {}).name || 'a client';
  const prev = T.addMonth(T.monthOf(today), -1);
  if (can('report')) {
    const reps = L(admin, T.STAFF_KEYS2.reports).filter(r => r.month === prev);
    const state = (c: any) => T.reportState(reps.find(r => r.clientId === c.id));
    active.filter(c => state(c) === 'complete').forEach(c => out.push({ id: `rep-${c.id}`, pri: 'High', tag: 'Client Report', client: c.name, title: `${c.name}: ${T.monthLabel(prev)} report is ready for you`, sub: 'Remarks are in. Review it, then acknowledge and lock it.', to: '/staffreport' }));
    const waiting = active.filter(c => state(c) === 'none' || state(c) === 'partial');
    if (waiting.length) out.push({ id: 'rep-wait', pri: today.slice(8) > '12' ? 'High' : 'Normal', tag: 'Client Report', title: `${plural(waiting.length, 'client report')} for ${T.monthLabel(prev)} still need remarks`, sub: waiting.slice(0, 4).map(c => c.name).join(', ') + (waiting.length > 4 ? '…' : ''), to: '/staffreport' });
  }
  if (can('onboarding')) L(admin, T.STAFF_KEYS.onboarding).filter(o => o.submittedOn && !o.approvedOn).forEach(o => out.push({ id: `onb-${o.id}`, pri: 'High', tag: 'Onboarding', client: name(o.id), days: Math.max(0, dayDiff(String(o.submittedOn).slice(0, 10), today)), title: `${name(o.id)}: onboarding waiting for your approval`, sub: 'Submitted by the team. Approve it to make the client active.', to: '/staffonboarding' }));
  if (can('visits')) {
    const plans = L(admin, T.STAFF_KEYS2.visitplans), visits = L(admin, T.STAFF_KEYS2.visits);
    plans.filter(p => T.planStage(p) === 'confirmed').forEach(p => out.push({ id: `vp-${p.id}`, pri: 'High', tag: 'Visits', title: `Visit schedule for ${T.monthLabel(p.id)} is waiting for your confirmation`, sub: 'Confirmed by the in-charge. Freeze it so visits can start.', to: '/staffvisits' }));
    active.forEach(c => { const v = T.latestHealth(visits, c.id); if (v?.report?.satisfaction === 'Red') out.push({ id: `red-${c.id}`, pri: 'Critical', tag: 'Visits', client: c.name, days: v.date ? Math.max(0, dayDiff(String(v.date).slice(0, 10), today)) : undefined, title: `${c.name}: client rated Red on the latest visit`, sub: String(v.report.issues || 'Open the visit report to see the issues.').slice(0, 120), to: '/staffvisits' }); });
    const missed = visits.filter(v => v.status === 'Planned' && v.date && v.date < today);
    if (missed.length) out.push({ id: 'visit-missed', pri: 'Normal', tag: 'Visits', days: Math.max(...missed.map(v => Math.max(0, dayDiff(String(v.date).slice(0, 10), today)))), title: `${plural(missed.length, 'planned visit')} past the date and not marked done`, sub: [...new Set(missed.map(v => name(v.clientId)))].slice(0, 4).join(', '), to: '/staffvisits' });
  }
  if (can('hiring')) {
    const by: Record<string, number> = {}; L(admin, T.STAFF_KEYS2.openings).filter(o => T.openingOverdue(o, today)).forEach(o => { by[o.clientId] = (by[o.clientId] || 0) + 1; });
    Object.entries(by).forEach(([cid, n]) => out.push({ id: `open-${cid}`, pri: 'Normal', tag: 'Opening & Hiring', client: name(cid), title: `${name(cid)}: ${plural(n, 'opening')} past the needed-by date`, sub: 'Positions are still unfilled after the date the client needed them.', to: '/staffhiring' }));
  }
  if (can('payrolls')) {
    const pr = L(admin, T.STAFF_KEYS2.payrolls); const sd = T.statutoryDates(prev);
    pr.filter(p => p.stat?.stage === 'l1').forEach(p => { const cid = String(p.id || '').split(':')[0]; out.push({ id: `stat-${p.id}`, pri: 'High', tag: 'Payrolls', client: name(cid), title: `${name(cid)}: statutory filing waiting for your approval`, sub: 'PF, ESI and other filings reviewed by the in-charge.', to: '/staffpayrolls' }); });
    const open = active.filter(c => { const p = pr.find(x => x.id === `${c.id}:${prev}`); return !p?.stat?.mailedOn && p?.stat?.stage !== 'approved'; });
    if (today > sd.due && open.length) out.push({ id: 'stat-late', pri: 'Critical', tag: 'Payrolls', days: Math.max(0, dayDiff(String(sd.due).slice(0, 10), today)), title: `Statutory filings for ${T.monthLabel(prev)} are overdue for ${plural(open.length, 'client')}`, sub: open.slice(0, 4).map(c => c.name).join(', ') + (open.length > 4 ? '…' : '') + `. Due on ${sd.due}.`, to: '/staffpayrolls' });
    const unpaid = active.filter(c => { const p = pr.find(x => x.id === `${c.id}:${prev}`); return !p?.steps?.salary?.done && today.slice(8) > '07'; });
    if (unpaid.length) out.push({ id: 'salary-late', pri: 'High', tag: 'Payrolls', title: `Salary release not recorded for ${T.monthLabel(prev)}: ${plural(unpaid.length, 'client')}`, sub: unpaid.slice(0, 4).map(c => c.name).join(', ') + (unpaid.length > 4 ? '…' : ''), to: '/staffpayrolls' });
  }
  if (can('billing') && money) {
    const inv = L(admin, T.STAFF_KEYS2.invoices), rc = L(admin, T.STAFF_KEYS2.receipts);
    const by: Record<string, { n: number; amt: number; days: number }> = {};
    inv.forEach(i => { const c = clients.find(x => x.id === i.clientId); if (T.invoiceState(i, rc, c, today) !== 'Overdue') return; const e = by[i.clientId] || (by[i.clientId] = { n: 0, amt: 0, days: 0 }); e.n++; e.amt += T.invoiceOutstanding(i, rc); e.days = Math.max(e.days, dayDiff(T.invoiceDue(i, c), today)); });
    Object.entries(by).forEach(([cid, e]) => out.push({ id: `inv-${cid}`, pri: e.days > 60 ? 'Critical' : 'High', tag: 'Billing & Receipts', client: name(cid), days: e.days, title: `${name(cid)}: ${inr(e.amt)} overdue on ${plural(e.n, 'invoice')}`, sub: `Oldest is ${e.days} days past due.`, to: '/staffbilling' }));
  }
  return sortItems(out);
};

// CRM: proposals and MoUs waiting on the client, deals past their expected close, new leads nobody has contacted, follow-ups gone by.
export const crmWork = (admin: any, today: string, can: (section: string) => boolean, email: string): DeptItem[] => {
  const out: DeptItem[] = []; const opps = L(admin, 'crm:opps'); const oppName = (id: string) => (opps.find(o => o.id === id) || {}).name || 'a deal';
  if (can('proposals')) L(admin, 'crm:proposals').filter(p => p.status === 'Sent' || p.status === 'Negotiating').forEach(p => {
    const age = p.sentOn ? dayDiff(p.sentOn, today) : 0;
    if (p.validUntil && p.validUntil < today) out.push({ id: `pro-${p.id}`, pri: 'High', tag: 'Proposals', days: Math.max(0, dayDiff(String(p.validUntil).slice(0, 10), today)), title: `${p.title || 'Proposal'}: validity ended on ${p.validUntil}`, sub: `${oppName(p.oppId)}. Extend it, close it or follow up.`, to: '/crmproposals' });
    else if (age >= 14) out.push({ id: `pro-${p.id}`, pri: 'Normal', tag: 'Proposals', days: age, title: `${p.title || 'Proposal'}: no answer for ${age} days`, sub: `${oppName(p.oppId)}. ${p.status}.`, to: '/crmproposals' });
  });
  if (can('mous')) L(admin, 'crm:mous').filter(m => m.status === 'Sent' || m.status === 'Negotiating').forEach(m => { const age = m.createdAt ? dayDiff(m.createdAt, today) : 0; if (age >= 14) out.push({ id: `mou-${m.id}`, pri: 'Normal', tag: 'MoU', days: age, title: `${m.mouNo || 'MoU'}: still not signed after ${age} days`, sub: `${oppName(m.oppId)}. ${m.status}.`, to: '/crmmous' }); });
  if (can('opps')) opps.forEach(o => {
    if (o.stage === 'Future prospects') { if (o.revisitOn && o.revisitOn <= today) out.push({ id: `rev-${o.id}`, pri: 'Normal', tag: 'Opportunities', days: Math.max(0, dayDiff(String(o.revisitOn).slice(0, 10), today)), title: `${o.name}: time to revisit`, sub: `Revisit date was ${o.revisitOn}.`, to: '/crmopps' }); return; }
    if (o.stage === 'Won' || o.stage === 'Lost') return;
    if (o.expectedClose && o.expectedClose < today) out.push({ id: `opp-${o.id}`, pri: 'High', tag: 'Opportunities', days: Math.max(0, dayDiff(String(o.expectedClose).slice(0, 10), today)), title: `${o.name}: past its expected close date`, sub: `Stage ${o.stage}, expected ${o.expectedClose}${o.monthlyFee ? `, ${inr(o.monthlyFee)} a month` : ''}.`, to: '/crmopps' });
  });
  if (can('leads')) { const cold = L(admin, 'crm:leads').filter(l => l.stage === 'New' && l.createdAt && dayDiff(l.createdAt, today) >= 7); if (cold.length) out.push({ id: 'lead-cold', pri: 'Normal', tag: 'Leads', days: Math.max(...cold.map(l => dayDiff(String(l.createdAt).slice(0, 10), today))), title: `${plural(cold.length, 'new lead')} not contacted for a week or more`, sub: cold.slice(0, 4).map(l => l.name).join(', ') + (cold.length > 4 ? '…' : ''), to: '/crmleads' }); }
  if (can('calendar')) { const me = (email || '').toLowerCase(); const gone = L(admin, 'crm:events').filter(e => e.date && e.date < today && (e.status ? e.status === 'Upcoming' : !e.done) && ((e.owner || '').toLowerCase() === me || (e.attendees || []).some((a: string) => (a || '').toLowerCase() === me)));
    if (gone.length) out.push({ id: 'evt-gone', pri: 'Normal', tag: 'Calendar', days: Math.max(...gone.map(e => Math.max(0, dayDiff(String(e.date).slice(0, 10), today)))), title: `${plural(gone.length, 'meeting or follow-up')} of yours not marked done`, sub: gone.slice(0, 3).map(e => e.title).join(', ') + (gone.length > 3 ? '…' : ''), to: '/crmcalendar' }); }
  return sortItems(out);
};
