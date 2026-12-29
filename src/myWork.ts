// Calculations behind the My Work page. Pure functions: the page passes in data the person may already see.
import * as T from './staffing';
import * as C from './clientPortal';
import type { DeptItem } from './deptWork';

export const WEIGHT: Record<string, number> = { Critical: 6, High: 3, Normal: 1, Low: 0 };
export const score = (items: { pri: string }[]) => {
  const value = Math.round(100 / (1 + items.reduce((a, i) => a + (WEIGHT[i.pri] || 0), 0) / 25));
  return { value, band: value >= 80 ? 'Healthy' : value >= 50 ? 'Watch' : 'At risk', color: value >= 80 ? '#10b981' : value >= 50 ? '#f59e0b' : '#ef4444' };
};

export const AGE_BUCKETS: [string, number, number][] = [['0–3 days', 0, 3], ['4–7 days', 4, 7], ['8–14 days', 8, 14], ['15–30 days', 15, 30], ['30+ days', 31, 99999]];
export const ageing = (items: { dept: string; days?: number }[]) => {
  const buckets = AGE_BUCKETS.map(([label, lo, hi]) => {
    const inside = items.filter(i => i.days != null && i.days >= lo && i.days <= hi);
    const by: Record<string, number> = {}; inside.forEach(i => { by[i.dept] = (by[i.dept] || 0) + 1; });
    return { label, lo, hi, total: inside.length, by };
  });
  return { buckets, undated: items.filter(i => i.days == null).length };
};

export const pmsTeam = (projects: any[], tree: any, today: string, isDone: (x: any) => boolean) => {
  const byProject = projects.map(p => {
    const r = { id: p.id, name: p.name as string, open: 0, overdue: 0, inReview: 0 };
    const see = (x: any) => {
      if (isDone(x) || x.status === 'Implemented' || (x.status === 'Completed' && !x.review)) return;
      r.open++;
      if (x.review) r.inReview++; else if (x.deadline && x.deadline < today && x.status !== 'Completed') r.overdue++;
    };
    (tree[p.id] || []).forEach((ph: any) => (ph.milestones || []).forEach((m: any) => { see(m); (m.subtasks || []).forEach(see); }));
    return r;
  }).filter(r => r.open).sort((a, b) => b.overdue - a.overdue || b.open - a.open);
  const sum = (k: 'open' | 'overdue' | 'inReview') => byProject.reduce((a, r) => a + r[k], 0);
  const open = sum('open'), overdue = sum('overdue');
  return { byProject, open, overdue, inReview: sum('inReview'), onTrack: open ? Math.round((open - overdue) / open * 100) : 100 };
};

const list = (admin: any, k: string): any[] => Array.isArray(admin?.[k]) ? admin[k] : [];
// `admin` must already be limited to the clients this person may see.
export const staffingPulse = (admin: any, tickets: any[], today: string, money: boolean) => {
  const clients = list(admin, 'staff:clients').filter(c => c.status === 'Active' || c.status === 'On hold');
  const byClient = clients.map(c => ({ id: c.id, name: c.name as string, required: T.deptTotal(c, 'required'), deployed: T.deptTotal(c, 'deployed') }))
    .filter(c => c.required).sort((a, b) => a.deployed / a.required - b.deployed / b.required);
  const required = byClient.reduce((a, c) => a + c.required, 0), deployed = byClient.reduce((a, c) => a + c.deployed, 0);
  const ids = new Set(clients.map(c => c.id));
  const open = tickets.filter(t => ids.has(t.clientId) && C.isUnresolved(t));
  const receipts = list(admin, T.STAFF_KEYS2.receipts);
  const overdueAmount = money ? list(admin, T.STAFF_KEYS2.invoices).reduce((a, i) => {
    const c = clients.find(x => x.id === i.clientId);
    return c && T.invoiceState(i, receipts, c, today) === 'Overdue' ? a + T.invoiceOutstanding(i, receipts) : a;
  }, 0) : null;
  const expiring = clients.filter(c => c.contractEnd && T.daysBetween(today, c.contractEnd) <= 60).length;
  return { clients: clients.length, byClient, required, deployed, fill: required ? Math.round(deployed / required * 100) : 0, openTickets: open.length, lateTickets: open.filter(t => C.isOverdue(t, today)).length, expiring, overdueAmount };
};

export const PIPELINE = ['Discovery', 'Proposal', 'Negotiation', 'MoU', 'Won'];
export const crmPulse = (admin: any, owner?: string) => {
  const mine = (r: any) => !owner || r.owner === owner;
  const opps = list(admin, 'crm:opps').filter(mine);
  const funnel = PIPELINE.map(l => ({ l, n: opps.filter(o => o.stage === l).length }));
  return { funnel, openDeals: funnel.filter(f => f.l !== 'Won').reduce((a, f) => a + f.n, 0), openLeads: list(admin, 'crm:leads').filter(l => mine(l) && l.stage !== 'Lost' && !l.oppId).length };
};

// Client complaints this person has to act on: to resolve, to approve, or assigned to them.
export const ticketItems = (tickets: any[], who: { scope: string[] | null; email: string; resolver: boolean; approver: boolean }, names: Record<string, string>, today: string): DeptItem[] => {
  const me = String(who.email || '').toLowerCase();
  return tickets.filter(t => C.isUnresolved(t) && (!who.scope || who.scope.includes(t.clientId))).flatMap(t => {
    const approving = t.status === 'Awaiting approval';
    const assigned = !approving && !!me && String(t.assignee?.email || '').toLowerCase() === me;
    if (!(approving ? who.approver : who.resolver || assigned)) return [];
    const late = C.isOverdue(t, today), client = names[t.clientId] || 'a client';
    return [{ id: `tk-${t.id}`, pri: (late ? 'Critical' : t.priority === 'High' ? 'High' : 'Normal') as DeptItem['pri'], tag: 'Client Tickets', client, days: Math.max(0, T.daysBetween(t.raisedOn, today)), title: `${approving ? 'Approve resolution' : 'Resolve complaint'}: ${t.subject}`, sub: `${client}. ${late ? 'Past its target date' : 'Target ' + t.due}.`, to: '/stafftickets' }];
  });
};
