import * as S from './shared';

// Incentive calculations (Team Management -> Incentives). Pure functions over data the screen already has --
// nothing is stored except approvals (admin_data rows keyed 'inc:*') and the closure-certificate date.
// Rules + assumptions are documented on DEFAULT_INCENTIVE_SETTINGS in shared.tsx.

export const ymOf = (iso?: string) => (iso || '').slice(0, 7);
// On Hold and Terminated projects never count toward any incentive.
export const EXCLUDED_STATUSES = ['On Hold', 'Terminated'];
export const countable = (projects: any[]) => (projects || []).filter((p) => !EXCLUDED_STATUSES.includes(p.status));
export const monthStart = (ym: string) => `${ym}-01`;
export const monthEnd = (ym: string) => { const [y, m] = ym.split('-').map(Number); return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
export const shiftMonth = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); const dt = new Date(y, m - 1 + d, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; };
export const monthLabel = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }); };
export const inr = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

export const getSettings = (admin: any) => {
  const d = S.DEFAULT_INCENTIVE_SETTINGS, v = admin?.incentiveSettings || {};
  return { pm: { ...d.pm, ...(v.pm || {}), rateByCategory: { ...(v.pm?.rateByCategory || {}) } }, associate: { ...d.associate, ...(v.associate || {}) }, head: { ...d.head, ...(v.head || {}) } };
};
// Project Manager rate per month billed for one project: the category's own rate if set (Project Master category,
// e.g. A), otherwise the default rate (covers B, C and anything else).
export const pmRate = (st: any, p: any) => { const v = st.pm.rateByCategory?.[p?.category]; return v !== undefined && v !== null && v !== '' ? Number(v) || 0 : Number(st.pm.ratePerMonth) || 0; };
export type Settings = ReturnType<typeof getSettings>;

// ---- people ----------------------------------------------------------------------------------------------------
// Only active accounts take part; suspended/deactivated users are never shown or paid.
export const isActiveUser = (u: any) => !!u && (!u.status || u.status === 'Active');
export const userByName = (admin: any, name: string) => (admin?.users || []).find((u: any) => u.name === name);
export const userByEmail = (admin: any, email: string) => (admin?.users || []).find((u: any) => (u.email || '').toLowerCase() === (email || '').toLowerCase());
export const levelOf = (u: any, admin: any) => u?.level || S.designationHierarchyLevel(u?.designation, admin) || '';
export const levelNum = (l: string) => { const n = parseInt(String(l || '').replace(/\D/g, ''), 10); return Number.isFinite(n) ? n : 99; };
export const isHrOrAccounts = (u: any) => /(^|[^a-z])(hr|hrm|human|account)/i.test(`${u?.dept || ''} ${u?.designation || ''}`);
// Who may see whose incentive: everyone sees their own. L1 (and Super Admin) and HR/Accounts see everyone. L2 and L3
// see everyone EXCEPT L2 colleagues -- L2 details are for L1, HR and Accounts (and the L2 person themself) only.
export const canSeePerson = (viewer: any, viewerEmail: string, target: any, admin: any) => {
  if (!viewer || !target) return false;
  if (viewer.id === target.id) return true;
  if (S.isSuperAdmin(viewerEmail, admin) || isHrOrAccounts(viewer)) return true;
  const v = levelNum(levelOf(viewer, admin)), t = levelNum(levelOf(target, admin));
  if (v === 1) return true;
  if (v <= 3) return t !== 2;
  return false;
};
const onTeam = (p: any, name: string) => (p.team || []).some((t: any) => t.name === name);
export const onProjectAs = (p: any, user: any, designation: string) => !!user && user.designation === designation && onTeam(p, user.name);

// ---- project facts ---------------------------------------------------------------------------------------------
const items = (tree: any, projectId: string) => {
  const out: any[] = [];
  (tree[projectId] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => { out.push(ms); (ms.subtasks || []).forEach((st: any) => out.push(st)); }));
  return out;
};
// Share of a project's deliverables (milestones + sub tasks) approved by `asOf` (inclusive; default = now).
export const completion = (tree: any, projectId: string, asOf?: string) => {
  const all = items(tree, projectId);
  if (!all.length) return { total: 0, done: 0, pct: 0 };
  const done = all.filter((it) => S.isApproved(it) && (!asOf || !S.itemDoneDate(it) || S.itemDoneDate(it) <= asOf)).length;
  return { total: all.length, done, pct: Math.round((done / all.length) * 100) };
};
export const monthsReceived = (invoices: any[], projectId: string) =>
  new Set((invoices || []).filter((i) => i.project === projectId && i.status === 'Received' && i.receivedDate).map((i) => ymOf(i.receivedDate))).size;

// ---- collections, read from Project Master ----------------------------------------------------------------------
// Due dates come from Project Master -> Payment Receipts (each receipt's Due Date, Amount, Received Amt and
// Received Date). Billing Tracker invoices are used only for money that has no Project Master receipt behind it
// (e.g. the auto-generated monthly invoices, whose due day is itself set from Project Master's Billing Day), and
// never twice: an invoice already written for a confirmed receipt is skipped.
const prevMonthSameDay = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); const last = new Date(y, m - 1, 0).getDate(); const dt = new Date(y, m - 2, Math.min(d, last)); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; };
export type Coll = { id: string; project: string; due: string; amount: number; received: number; receivedDate: string; source: string; effDue: string };
export function collectionsFor(p: any, invoices: any[]): Coll[] {
  const mine = (invoices || []).filter((i) => i.project === p.id);
  const byId = new Map(mine.map((i) => [i.id, i]));
  const linked = new Set<string>(), seen = new Set<string>();
  const out: Coll[] = [];
  (p.paymentReceipts || []).forEach((r: any) => {
    const amount = Number(r.amount) || 0;
    if (!r.due || amount <= 0) return;
    const inv: any = r.invoiceId ? byId.get(r.invoiceId) : undefined;
    if (r.invoiceId) linked.add(r.invoiceId);
    seen.add(`${r.due}|${amount}`);
    const got = Math.min(amount, r.status === 'Received' ? (Number(r.receivedAmount) || amount) : (Number(r.receivedAmount) || 0));
    const date = got > 0 ? (r.receivedDate || inv?.receivedDate || String(r.confirmedAt || '').slice(0, 10) || r.due) : '';
    out.push({ id: `pr-${r.id}`, project: p.id, due: r.due, amount, received: got, receivedDate: date, source: 'Project Master', effDue: r.due });
  });
  mine.forEach((i: any) => {
    const amount = Number(i.amount) || 0;
    if (!i.dueDate || amount <= 0 || linked.has(i.id) || seen.has(`${i.dueDate}|${amount}`)) return;
    const got = i.status === 'Received';
    out.push({ id: i.id, project: p.id, due: i.dueDate, amount, received: got ? amount : 0, receivedDate: got ? (i.receivedDate || '') : '', source: 'Billing Tracker', effDue: i.dueDate });
  });
  // Monthly billing: money banked BEFORE a bill's own due date is not early for that bill -- it falls after the
  // previous cycle's on-time window and before the next due date, so it is a LATE payment of the previous cycle.
  // (Payments on or after their own due date, however late, stay with their own bill. One Time / Phase Wise
  // billing has no fixed cycle, so early payment there stays on time.)
  if (p.billing === 'Monthly') {
    const dues = [...new Set(out.map((c) => c.due))].sort();
    out.forEach((c) => {
      if (c.received > 0 && c.receivedDate && c.receivedDate < c.due) {
        // The previous bill: the latest scheduled due on or before the payment date; if the schedule has none
        // (earlier months were never logged), the same day one month before this due date -- as long as the
        // project had already started by then (a first-ever bill has no previous bill to be late for).
        let prior = dues.filter((d) => d <= c.receivedDate).pop();
        if (!prior) { const cand = prevMonthSameDay(c.due); if (cand <= c.receivedDate && (!p.start || p.start <= cand)) prior = cand; }
        if (prior) c.effDue = prior;
      }
    });
  }
  return out;
}

// ---- ledger (approvals) ----------------------------------------------------------------------------------------
export const closureKey = (projectId: string) => `inc:C:${projectId}`;
export const pmKey = (projectId: string, userId: string) => `inc:P:${projectId}:${userId}`;
export const assocKey = (projectId: string, userId: string, ym: string) => `inc:A:${projectId}:${userId}:${ym}`;

// ---- Project Manager: closure incentive ------------------------------------------------------------------------
export function pmRows(projects: any[], tree: any, invoices: any[], admin: any, st: Settings) {
  const rows: any[] = [];
  countable(projects).forEach((p) => {
    const cert = admin?.[closureKey(p.id)];
    const c = completion(tree, p.id);
    (p.team || []).forEach((t: any) => {
      const u = userByName(admin, t.name);
      if (!u || !isActiveUser(u) || u.designation !== 'Project Manager') return;
      // Months of billing received, each credited in full if collected within the window after its Project Master
      // due date, else at the late factor (weighted by amount when a month is part on time, part late).
      const byMonth = new Map<string, { within: number; late: number }>();
      collectionsFor(p, invoices).filter((c) => c.received > 0 && c.receivedDate).forEach((c) => {
        const ym = ymOf(c.receivedDate); const m = byMonth.get(ym) || { within: 0, late: 0 };
        if (c.receivedDate <= S.addDays(c.effDue, st.pm.windowDays)) m.within += c.received; else m.late += c.received;
        byMonth.set(ym, m);
      });
      const monthsDetail = [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([ym, m]) => ({ ym, within: m.within, late: m.late, credit: (m.within + st.pm.lateFactor * m.late) / (m.within + m.late) }));
      const months = monthsDetail.length;
      const credit = monthsDetail.reduce((a, d) => a + d.credit, 0);
      const reasons: string[] = [];
      if (p.status !== 'Completed') reasons.push(`Project not closed (${p.status})`);
      if (c.total === 0 || c.done < c.total) reasons.push(`Deliverables ${c.pct}% delivered`);
      if (!cert?.date) reasons.push('Closure certificate not recorded');
      const eligible = reasons.length === 0;
      const rec = admin?.[pmKey(p.id, u.id)];
      rows.push({
        project: p, user: u, months, credit, monthsDetail, completion: c, cert, reasons, eligible,
        rate: pmRate(st, p),
        amount: eligible ? pmRate(st, p) * credit : 0,
        projected: pmRate(st, p) * credit,
        due: cert?.date ? S.addDays(cert.date, st.pm.payoutDays) : '',
        rec, status: !eligible ? 'Not eligible' : rec?.confirmedBy ? 'Confirmed' : 'Awaiting confirmation',
      });
    });
  });
  return rows;
}

// ---- Associate: monthly incentive ------------------------------------------------------------------------------
export function associateRows(projects: any[], tree: any, admin: any, st: Settings, ym: string) {
  const s = monthStart(ym), e = monthEnd(ym);
  const rows: any[] = [];
  projects.forEach((p) => {
    if (['Yet to Start', 'Dropped', ...EXCLUDED_STATUSES].includes(p.status)) return;
    if ((p.start && p.start > e) || (p.end && p.end < s && p.status !== 'In Progress')) return;
    const c = completion(tree, p.id, e);
    (p.team || []).forEach((t: any) => {
      const u = userByName(admin, t.name);
      if (!u || !isActiveUser(u) || u.designation !== 'Associate') return;
      const counted = c.total > 0 && c.pct >= st.associate.minCompletionPct;
      const rec = admin?.[assocKey(p.id, u.id, ym)];
      rows.push({
        project: p, user: u, completion: c, counted, amount: counted ? st.associate.ratePerProject : 0, rec,
        status: !counted ? 'Not counted' : rec?.approvedBy ? 'Approved' : rec?.confirmedBy ? 'Awaiting approval' : 'Awaiting PM confirmation',
        payBy: `${shiftMonth(ym, 1)}-${String(st.associate.payByDay).padStart(2, '0')}`,
      });
    });
  });
  return rows;
}

// ---- Project Head: collections incentive -----------------------------------------------------------------------
export function headRows(projects: any[], invoices: any[], admin: any, st: Settings, ym: string) {
  const byUser: Record<string, any> = {};
  countable(projects).forEach((p) => {
    (p.team || []).forEach((t: any) => {
      const u = userByName(admin, t.name);
      if (!u || !isActiveUser(u) || u.designation !== 'Project Head') return;
      const items = collectionsFor(p, invoices);
      const dueItems = items.filter((c) => ymOf(c.due) === ym);
      const recvItems = items.filter((c) => c.received > 0 && ymOf(c.receivedDate) === ym);
      const dueTotal = dueItems.reduce((a, c) => a + c.amount, 0);
      const isWithin = (c: Coll) => c.receivedDate <= S.addDays(c.effDue, st.head.windowDays);
      const within = recvItems.filter(isWithin).reduce((a, c) => a + c.received, 0);
      const total = recvItems.reduce((a, c) => a + c.received, 0);
      const sameMonth = recvItems.filter((c) => ymOf(c.effDue) === ym).reduce((a, c) => a + c.received, 0);
      const lines: any[] = recvItems.map((c) => ({ project: p.name, amount: c.received, due: c.due, effDue: c.effDue, received: c.receivedDate, kind: isWithin(c) ? 'within' : 'late', source: c.source }));
      dueItems.filter((c) => !(c.received > 0 && ymOf(c.receivedDate) === ym)).forEach((c) => lines.push({ project: p.name, amount: c.amount - c.received, due: c.due, kind: 'open', source: c.source }));
      const r = (byUser[u.id] = byUser[u.id] || { user: u, projects: [], dueTotal: 0, within: 0, late: 0, sameMonth: 0 });
      r.projects.push({ project: p, dueTotal, within, late: total - within, collected: total, lines });
      r.dueTotal += dueTotal; r.within += within; r.late += total - within; r.sameMonth += sameMonth;
    });
  });
  return Object.values(byUser).map((r: any) => {
    const ratio = r.dueTotal > 0 ? Math.round((r.sameMonth / r.dueTotal) * 100) : null;
    const eligible = ratio !== null && ratio >= st.head.minCollectionPct;
    const amount = eligible ? (st.head.pct / 100) * r.within + (st.head.pct / 100) * st.head.lateFactor * r.late : 0;
    return { ...r, ratio, eligible, amount, collected: r.within + r.late };
  });
}
