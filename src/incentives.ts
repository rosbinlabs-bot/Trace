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
const onTeam = (p: any, name: string) => (p.team || []).some((t: any) => t.name === name);
// Who may see whose incentive: everyone sees their own. L1 and L2 (and Super Admin) and HR/Accounts see everyone. An L3
// Project Manager sees their own plus the teammates on the projects they share with them. Anyone else sees only themself.
export const canSeePerson = (viewer: any, viewerEmail: string, target: any, admin: any, projects: any[] = []) => {
  if (!viewer || !target) return false;
  if (viewer.id === target.id) return true;
  if (S.isSuperAdmin(viewerEmail, admin) || isHrOrAccounts(viewer)) return true;
  const v = levelNum(levelOf(viewer, admin));
  if (v <= 2) return true;
  if (v === 3) return (projects || []).some((p: any) => onTeam(p, viewer.name) && onTeam(p, target.name));
  return false;
};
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
// Deliverables planned for ONE month: those due in `ym`, plus those that were due in it and were carried forward
// after the month had begun (they stay in that month's plan). Something rescheduled before the month began was never
// part of that month, and undated items belong to no month. One counts as done when its status is Completed or
// Implemented and the work was finished by month end. Each row says why, so the screen can show the working.
export const DONE_STATUSES = ['Completed', 'Implemented'];
export type Deliv = { id: string; type: 'Milestone' | 'Sub Task'; name: string; phase: string; parent: string; deadline: string; movedFrom: string; status: string; doneOn: string; counted: boolean; note: string };
export const monthDeliverables = (tree: any, projectId: string, ym: string): Deliv[] => {
  const start = monthStart(ym), end = monthEnd(ym), out: Deliv[] = [];
  const add = (it: any, type: Deliv['type'], phase: string, parent: string) => {
    const moved = (it.carryForwards || []).find((c: any) => ymOf(c.from) === ym && (!c.at || String(c.at).slice(0, 10) >= start));
    if (ymOf(it.deadline) !== ym && !moved) return;
    const finished = DONE_STATUSES.includes(it.status);
    // The date the work was finished, not the date it was reviewed or accepted by the client.
    const doneOn = finished ? String(it.actualDate || it.reviewSince || it.clientAcceptedDate || '').slice(0, 10) : '';
    const counted = finished && (!doneOn || doneOn <= end);
    const movedFrom = ymOf(it.deadline) !== ym ? String(moved.from).slice(0, 10) : '';
    const note = counted ? (it.review ? 'Counted · review still pending' : 'Counted')
      : finished ? 'Finished after the month ended'
      : movedFrom ? 'Carried forward to a later month' : 'Not completed';
    out.push({ id: it.id, type, name: it.name, phase, parent, deadline: it.deadline || '', movedFrom, status: it.status || 'Not Started', doneOn, counted, note });
  };
  (tree[projectId] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
    add(ms, 'Milestone', ph.name || '', '');
    (ms.subtasks || []).forEach((st: any) => add(st, 'Sub Task', ph.name || '', ms.name || ''));
  }));
  return out;
};
export const monthCompletion = (tree: any, projectId: string, ym: string) => {
  const planned = monthDeliverables(tree, projectId, ym);
  const done = planned.filter((d) => d.counted).length;
  return { total: planned.length, done, pct: planned.length ? Math.round((done / planned.length) * 100) : 0 };
};
export const monthsReceived = (invoices: any[], projectId: string) =>
  new Set((invoices || []).filter((i) => i.project === projectId && i.status === 'Received' && i.receivedDate).map((i) => ymOf(i.receivedDate))).size;

// ---- collections, read from Project Master ----------------------------------------------------------------------
// Due dates come from Project Master -> Payment Receipts (each receipt's Due Date, Amount, Received Amt and
// Received Date). Billing Tracker invoices are used only for money that has no Project Master receipt behind it
// (e.g. the auto-generated monthly invoices, whose due day is itself set from Project Master's Billing Day), and
// never twice: an invoice already written for a confirmed receipt is skipped.
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dueIn = (y: number, m0: number, day: number) => ymd(new Date(y, m0, Math.min(day, new Date(y, m0 + 1, 0).getDate())));
// Monthly billing: the day of month set as "Billing Day of Month" in Project Master (clamped to short months).
const billingDay = (p: any) => { if (p?.billing !== 'Monthly' || !p.billingDueDate) return 0; const d = Number(String(p.billingDueDate).slice(8, 10)); return d > 0 && d <= 31 ? d : 0; };
const cycleMode = (p: any) => !!billingDay(p);
// The bill a payment belongs to: the latest billing-day on or before the payment date. Paid within the window after
// it = on time; paid after the window but before the next billing day = late for that bill.
const cycleFor = (p: any, receivedDate: string) => {
  const day = billingDay(p); const [y, m] = receivedDate.slice(0, 10).split('-').map(Number);
  const here = dueIn(y, m - 1, day);
  const eff = here <= receivedDate ? here : dueIn(y, m - 2, day);
  return p.start && eff < p.start ? here : eff;
};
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
  // Monthly billing with a Billing Day and Monthly Fee in Project Master: due dates are the billing day each month, NOT
  // whatever date a receipt row happens to carry (new receipt rows default to the day they are added). Every payment
  // is matched to a bill by its received date.
  if (cycleMode(p)) {
    return out.filter((c) => c.received > 0 && c.receivedDate).map((c) => { const eff = cycleFor(p, c.receivedDate); return { ...c, due: eff, effDue: eff }; });
  }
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

// What fell due in a month, per due date. Monthly billing: one bill of Monthly Fee on the Project Master billing day.
// Otherwise: the Project Master receipts / invoices whose own due date is in that month.
export function scheduleFor(p: any, items: Coll[], ym: string): { due: string; amount: number }[] {
  if (cycleMode(p)) {
    const [y, m] = ym.split('-').map(Number); const due = dueIn(y, m - 1, billingDay(p));
    if (p.start && due < p.start) return [];
    if (['Completed', 'Dropped'].includes(p.status) && p.end && due > p.end) return [];
    // Monthly Fee from Project Master; if it is blank, the amount of the most recent payment stands in for it.
    const latest = [...items].sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate)))[0];
    return [{ due, amount: Number(p.monthlyFee) || latest?.amount || 0 }];
  }
  const by = new Map<string, number>();
  items.filter((c) => ymOf(c.due) === ym).forEach((c) => by.set(c.due, (by.get(c.due) || 0) + c.amount));
  return [...by.entries()].map(([due, amount]) => ({ due, amount }));
}

// ---- ledger (approvals) ----------------------------------------------------------------------------------------
export const closureKey = (projectId: string) => `inc:C:${projectId}`;
export const relKey = (projectId: string, userId: string) => `inc:R:${projectId}:${userId}`;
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
      // Accrued as on date = rate x months credited so far (late collections at the late share). It builds up as billing
      // is collected, is released in full once the project is closed, and can be released in parts before that.
      const accrued = pmRate(st, p) * credit;
      const releases: any[] = admin?.[relKey(p.id, u.id)]?.releases || [];
      const released = releases.reduce((a, x) => a + (Number(x.amount) || 0), 0);
      const balance = Math.max(0, Math.round((accrued - released) * 100) / 100);
      rows.push({
        project: p, user: u, months, credit, monthsDetail, completion: c, cert, reasons, eligible,
        rate: pmRate(st, p), accrued, released, balance, releases,
        amount: eligible ? accrued : 0,
        projected: accrued,
        due: cert?.date ? S.addDays(cert.date, st.pm.payoutDays) : '',
        rec, status: accrued > 0 && balance <= 0.005 ? 'Released' : !eligible ? 'Accruing' : rec?.confirmedBy ? 'Confirmed' : 'Awaiting confirmation',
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
    const c = monthCompletion(tree, p.id, ym);
    (p.team || []).forEach((t: any) => {
      const u = userByName(admin, t.name);
      if (!u || !isActiveUser(u) || u.designation !== 'Associate') return;
      const counted = c.total > 0 && c.pct >= st.associate.minCompletionPct;
      const rec = admin?.[assocKey(p.id, u.id, ym)];
      rows.push({
        project: p, user: u, completion: c, items: monthDeliverables(tree, p.id, ym), counted, amount: counted ? st.associate.ratePerProject : 0, rec,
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
      const sched = scheduleFor(p, items, ym);
      const recvItems = items.filter((c) => c.received > 0 && ymOf(c.receivedDate) === ym);
      const dueTotal = sched.reduce((a, d) => a + d.amount, 0);
      const isWithin = (c: Coll) => c.receivedDate <= S.addDays(c.effDue, st.head.windowDays);
      const within = recvItems.filter(isWithin).reduce((a, c) => a + c.received, 0);
      const total = recvItems.reduce((a, c) => a + c.received, 0);
      const sameMonth = recvItems.filter((c) => ymOf(c.effDue) === ym).reduce((a, c) => a + c.received, 0);
      const lines: any[] = recvItems.map((c) => ({ project: p.name, amount: c.received, due: c.effDue, received: c.receivedDate, kind: isWithin(c) ? 'within' : 'late', source: c.source }));
      sched.forEach((d) => {
        const got = items.filter((c) => c.effDue === d.due && c.received > 0 && c.receivedDate <= monthEnd(ym)).reduce((a, c) => a + c.received, 0);
        if (got < d.amount) lines.push({ project: p.name, amount: d.amount - got, due: d.due, kind: 'open', source: cycleMode(p) ? 'Project Master billing day' : 'Project Master' });
      });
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
