// Staffing (contract labour) module: pure helpers. Stored in admin_data keys 'staff:clients', 'staff:onboarding', 'staff:config'.
export const STAFF_KEYS = { clients: 'staff:clients', onboarding: 'staff:onboarding', config: 'staff:config' };
export const STAFF_STATUSES = ['Onboarding', 'Active', 'On hold', 'Contract ended'];
export const STAFF_STATUS_TONE: Record<string, string> = {
  Onboarding: 'bg-blue-100 text-blue-700', Active: 'bg-emerald-100 text-emerald-700',
  'On hold': 'bg-amber-100 text-amber-700', 'Contract ended': 'bg-slate-200 text-slate-600',
};
export const STAFF_STATES = ['Kerala', 'Tamil Nadu', 'Karnataka'];
export const FEE_MODELS = ['% of payroll cost', 'Fixed amount per worker per month'];
// Client contact escalation levels by seniority: L1 is the most senior.
export const CONTACT_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5'];
// One contact list per client. Records saved before had a separate 3-slot escalation box (first contact,
// one level above, ultimate contact); those are folded in here, so L3, L2 and L1.
export const clientContacts = (c: any): any[] => {
  const list: any[] = (Array.isArray(c?.contacts) ? c.contacts : []).map((x: any) => ({ ...x, level: x.level || '' }));
  const key = (x: any) => String(x.email || x.name || '').trim().toLowerCase();
  (Array.isArray(c?.escalation) ? c.escalation : []).forEach((e: any, i: number) => {
    if (!key(e)) return;
    const level = CONTACT_LEVELS[2 - i] || '';
    const same = list.find(x => key(x) === key(e) || (x.name && String(x.name).trim().toLowerCase() === String(e.name || '').trim().toLowerCase()));
    if (same) same.level = same.level || level; else list.push({ name: e.name || '', designation: e.designation || '', phone: e.phone || '', email: e.email || '', level });
  });
  return list;
};
const filled = (x: any) => ['name', 'designation', 'phone', 'email'].some(k => String(x?.[k] || '').trim());
export const contactError = (list: any[]): string => {
  for (const x of (list || []).filter(filled)) {
    const name = String(x.name || '').trim();
    if (!name) return 'Every contact person needs a name.';
    if (!x.level) return `Choose an escalation level for ${name}.`;
    if (x.email && !/^\S+@\S+\.\S+$/.test(String(x.email).trim())) return `Check the email address of ${name}.`;
  }
  return '';
};
export const STEP_STATUSES = ['Pending', 'In progress', 'Done'];

export type StepDef = { title: string; required: boolean };
export const DEFAULT_ONBOARDING_STEPS: StepDef[] = [
  { title: 'Agreement signed', required: true },
  { title: 'Rates and management fee agreed', required: true },
  { title: 'Sites and departments listed', required: true },
  { title: 'Payroll cycle recorded', required: true },
  { title: 'PF / ESI registration for the client locations', required: true },
  { title: 'Billing and bank details received', required: true },
  { title: 'Escalation matrix received', required: true },
  { title: 'Client documents received', required: true },
  { title: 'Kickoff meeting held', required: false },
  { title: 'HRMS set up for the client', required: true },
];

const toUtc = (iso: string) => new Date(iso + 'T00:00:00Z');
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b).getTime() - toUtc(a).getTime()) / 86400000);
// The Monday of the week that `iso` falls in (a Monday returns itself).
export const lastMonday = (iso: string) => { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return isoOf(d); };

export const deptTotal = (c: any, k: 'required' | 'deployed') => (Array.isArray(c?.depts) ? c.depts : []).reduce((a: number, d: any) => a + (Number(d?.[k]) || 0), 0);
// Active clients whose deployed numbers have not been updated since this week's Monday.
export const countsDue = (c: any, today: string) => c?.status === 'Active' && (!c.countsUpdatedOn || c.countsUpdatedOn < lastMonday(today));
// 'ended' (past the end date), 'd30', 'd60', or '' (fine / no end date). Only for Active and On hold clients.
export const renewalState = (c: any, today: string): '' | 'ended' | 'd30' | 'd60' => {
  if (!c?.contractEnd || (c.status !== 'Active' && c.status !== 'On hold')) return '';
  const d = daysBetween(today, c.contractEnd);
  return d < 0 ? 'ended' : d <= 30 ? 'd30' : d <= 60 ? 'd60' : '';
};
export const feeSummary = (c: any) => c?.feeModel === FEE_MODELS[1]
  ? (Number(c.perWorkerFee) ? `₹${Number(c.perWorkerFee).toLocaleString('en-IN')} per worker per month` : 'Fixed per worker (rate not set)')
  : (c?.payrollPct !== undefined && c?.payrollPct !== '' ? `${c.payrollPct}% of payroll cost${c.otherPct !== undefined && c.otherPct !== '' ? `, ${c.otherPct}% on other payments` : ''}` : 'Fee not set');
export const cycleLabel = (c: any) => c?.cycleFrom && c?.cycleTo ? `${c.cycleFrom}th to ${c.cycleTo}th` : '—';

// Status changes always need a reason. Onboarding -> Active happens only through the L1 approval on the Onboarding page.
export const statusChangeError = (from: string, to: string, reason: string): string => {
  if (!STAFF_STATUSES.includes(to)) return 'Pick a status.';
  if (from === to) return 'The client already has this status.';
  if (to === 'Onboarding') return 'A client cannot go back to Onboarding.';
  if (from === 'Onboarding' && to === 'Active') return 'A client becomes Active when L1 approves the onboarding.';
  if (!String(reason || '').trim()) return 'Please give a reason for the change.';
  return '';
};

export const blankStaffClient = (id: string, today: string) => ({
  id, createdAt: today, status: 'Onboarding', name: '', contacts: [{ name: '', designation: '', phone: '', email: '', level: '' }], sites: [{ name: '', location: '', state: STAFF_STATES[0] }],
  gst: '', pan: '', contractStart: '', contractEnd: '', noticeDays: '', agreement: null, ownerEmail: '',
  feeModel: FEE_MODELS[0], payrollPct: '', otherPct: '', perWorkerFee: '', paymentTermsDays: 30, cycleFrom: '', cycleTo: '',
  depts: [] as any[], countsUpdatedOn: '', countsUpdatedBy: '', headLog: [] as any[], statusLog: [] as any[], notes: '', portalTerms: '',
});

// A staffing client made from a won CRM deal. Details already in CRM are carried over.
export const staffClientFromDeal = (p: { id: string; today: string; opp: any; client?: any; lead?: any; contacts: any[]; mou?: any }) => {
  const { id, today, opp, client, lead, contacts, mou } = p;
  const b: any = blankStaffClient(id, today);
  b.name = String(client?.name || opp.company || lead?.name || '').trim();
  b.oppId = opp.id; b.crmClientId = client?.id || ''; b.leadId = opp.leadId || '';
  b.contractStart = mou?.startDate || opp.startDate || ''; b.contractEnd = mou?.endDate || opp.endDate || '';
  const loc = String(client?.location || lead?.location || '');
  const st = STAFF_STATES.find(s => loc.toLowerCase().includes(s.toLowerCase())) || STAFF_STATES[0];
  b.sites = [{ name: 'Main site', location: loc, state: st }];
  if (contacts.length) b.contacts = contacts.map((c: any) => ({ name: c.name || '', designation: c.designation || '', phone: c.phone || '', email: c.email || '', level: '' }));
  b.statusLog = [{ date: today, from: '', to: 'Onboarding', reason: 'Deal won in CRM and pushed to Staffing', by: '' }];
  return b;
};

export const newOnboarding = (clientId: string, steps: StepDef[], today: string) => ({
  id: clientId, createdAt: today, submittedOn: '', submittedBy: '', approvedOn: '', approvedBy: '', returnNote: '',
  steps: steps.map((s, i) => ({ id: 's' + (i + 1), title: s.title, required: s.required, owner: '', due: '', status: 'Pending', remarks: '', file: null as any })),
});
export const stepsLeft = (o: any) => (Array.isArray(o?.steps) ? o.steps : []).filter((s: any) => s.required && s.status !== 'Done').length;
export const stepsProgress = (o: any) => { const l = Array.isArray(o?.steps) ? o.steps : []; const req = l.filter((s: any) => s.required); return { done: req.filter((s: any) => s.status === 'Done').length, total: req.length }; };
// 'draft' (steps being worked), 'submitted' (waiting for L1), 'approved'.
export const onboardingState = (o: any): 'draft' | 'submitted' | 'approved' => o?.approvedOn ? 'approved' : o?.submittedOn ? 'submitted' : 'draft';
export const submitError = (o: any, c: any): string => {
  if (stepsLeft(o)) return `${stepsLeft(o)} required step(s) are not Done yet.`;
  if (!c?.cycleFrom || !c?.cycleTo) return 'Record the payroll cycle on the client first.';
  if (c?.feeModel === FEE_MODELS[1] ? !Number(c?.perWorkerFee) : (c?.payrollPct === '' || c?.payrollPct === undefined)) return 'Record the management fee on the client first.';
  return '';
};
export const overdueSteps = (o: any, today: string) => (Array.isArray(o?.steps) ? o.steps : []).filter((s: any) => s.status !== 'Done' && s.due && s.due < today).length;

/* ===================== Phases 2 to 4 ===================== */
export const STAFF_KEYS2 = { openings: 'staff:openings', moves: 'staff:moves', visits: 'staff:visits', visitplans: 'staff:visitplans', payrolls: 'staff:payrolls', invoices: 'staff:invoices', receipts: 'staff:receipts', reports: 'staff:reports' };
export const addDays = (iso: string, n: number) => { const d = toUtc(iso); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); };
export const monthOf = (iso: string) => String(iso || '').slice(0, 7);
export const addMonth = (m: string, n: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
export const monthLabel = (m: string) => m ? new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
// Financial year runs April to March. fyStart(2026) = Apr 2026 to Mar 2027.
export const fyStartOf = (iso: string) => { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); return m >= 4 ? y : y - 1; };
export const fyMonths = (fyStart: number) => Array.from({ length: 12 }, (_, i) => addMonth(`${fyStart}-04`, i));
export const fyLabel = (fyStart: number) => `FY ${fyStart}-${String(fyStart + 1).slice(2)}`;
// Non-working days: Sundays and the 2nd and 4th Saturdays.
export const offDay = (iso: string) => { const d = toUtc(iso); const w = d.getUTCDay(); if (w === 0) return true; if (w === 6) { const n = Math.ceil(d.getUTCDate() / 7); return n === 2 || n === 4; } return false; };

// ---- Opening & Hiring ----
export const HIRING_STATUSES = ['Open', 'In progress', 'Partly filled', 'Filled', 'Cancelled'];
export const HIRING_TONE: Record<string, string> = { Open: 'bg-blue-100 text-blue-700', 'In progress': 'bg-indigo-100 text-indigo-700', 'Partly filled': 'bg-amber-100 text-amber-700', Filled: 'bg-emerald-100 text-emerald-700', Cancelled: 'bg-slate-200 text-slate-600' };
export const openingLive = (o: any) => o?.status !== 'Filled' && o?.status !== 'Cancelled';
export const openingLeft = (o: any) => Math.max(0, (Number(o?.needed) || 0) - (Number(o?.filled) || 0));
// Status follows the numbers unless the opening is Cancelled (or someone marks it In progress while nothing is filled yet).
export const autoOpeningStatus = (o: any): string => {
  if (o.status === 'Cancelled') return 'Cancelled';
  const n = Number(o.needed) || 0, f = Number(o.filled) || 0;
  if (n > 0 && f >= n) return 'Filled'; if (f > 0) return 'Partly filled';
  return o.status === 'In progress' ? 'In progress' : 'Open';
};
export const openingDaysOpen = (o: any, today: string) => Math.max(0, daysBetween(o.createdAt || today, o.closedOn && !openingLive(o) ? o.closedOn : today));
export const openingOverdue = (o: any, today: string) => openingLive(o) && !!o.dateNeeded && o.dateNeeded < today;
export const openingUpdateDue = (o: any, today: string) => openingLive(o) && (o.updatedOn || o.createdAt || '') < lastMonday(today);
export const openingError = (o: any): string => {
  if (!o.clientId) return 'Pick the client.'; if (!String(o.dept || '').trim()) return 'Pick or type the department.'; if (!String(o.position || '').trim()) return 'Enter the position.';
  if (!(Number(o.needed) > 0)) return 'Enter how many people are needed.'; if (Number(o.filled) < 0 || Number(o.filled) > Number(o.needed)) return 'Filled cannot be more than needed.';
  return '';
};

// ---- Deployment ----
export const MOVE_TYPES = ['Joined', 'Left', 'Replaced'];
// Deployed count at the end of a month for one department: the last weekly update in that month, else carried from earlier months.
// Pass `today` so the running month shows the client's actual deployed count; earlier months come from the history.
export const closingAt = (client: any, deptId: string, month: string, today?: string): number | null => {
  if (today && month === monthOf(today)) {
    const now = (client?.depts || []).find((d: any) => d.id === deptId)?.deployed;
    if (now !== undefined && now !== null && now !== '') return Number(now) || 0;
  }
  const log = (Array.isArray(client?.headLog) ? client.headLog : []).filter((l: any) => monthOf(l.date) <= month && l.counts && l.counts[deptId] !== undefined);
  if (!log.length) return null;
  return Number(log[log.length - 1].counts[deptId]) || 0;
};
export const movesIn = (moves: any[], clientId: string, month: string, type?: string, deptId?: string) =>
  moves.filter(m => m.clientId === clientId && monthOf(m.date) === month && (!type || m.type === type) && (!deptId || m.deptId === deptId)).reduce((a, m) => a + (Number(m.count) || 0), 0);

// ---- Visits ----
export const VISIT_STATUSES = ['Planned', 'Completed', 'Rescheduled', 'Cancelled'];
export const SATISFACTION = ['Green', 'Amber', 'Red'];
export const SAT_TONE: Record<string, string> = { Green: 'bg-emerald-100 text-emerald-700', Amber: 'bg-amber-100 text-amber-700', Red: 'bg-red-100 text-red-700' };
export const VISIT_TONE: Record<string, string> = { Planned: 'bg-blue-100 text-blue-700', Completed: 'bg-emerald-100 text-emerald-700 line-through', Rescheduled: 'bg-yellow-100 text-yellow-800', Cancelled: 'bg-red-100 text-red-700 line-through', Pending: 'bg-red-100 text-red-700 font-semibold animate-pulse' };
// A Planned visit whose date has passed without an update is shown as Pending (red, blinking) until it is completed, rescheduled or cancelled with a remark.
export const visitStatus = (v: any, today: string): string => (v?.status === 'Planned' && v.date && v.date < today ? 'Pending' : (v?.status || 'Planned'));
export const MIN_REMARK = 10;
export const remarkOk = (s: any): boolean => String(s || '').trim().length >= MIN_REMARK;
export const statusEntry = (from: string, to: string, remark: string, by: string, on: string) => ({ on, by, from, to, remark: String(remark || '').trim() });
export const planStage = (p: any): 'draft' | 'confirmed' | 'frozen' => p?.frozenOn ? 'frozen' : p?.confirmedOn ? 'confirmed' : 'draft';
// Active clients with no planned or completed visit in the month.
export const clientsWithoutVisit = (clients: any[], visits: any[], month: string) =>
  clients.filter(c => c.status === 'Active' && !visits.some(v => v.clientId === c.id && v.month === month && (v.status === 'Planned' || v.status === 'Completed')));
export const planDueDate = (month: string) => month + '-05';
export const planLate = (p: any, month: string, today: string) => planStage(p) === 'draft' && today > planDueDate(month);
// Spread one visit per client over the working days of the month (skips Sundays and 2nd/4th Saturdays).
export const suggestVisitDates = (clientIds: string[], month: string, from: string): Record<string, string> => {
  const days: string[] = []; for (let d = 1; d <= 31; d++) { const iso = `${month}-${String(d).padStart(2, '0')}`; if (iso.slice(0, 7) !== month || isNaN(toUtc(iso).getTime())) break; if (iso >= from && !offDay(iso)) days.push(iso); }
  const out: Record<string, string> = {}; if (!days.length) return {};
  clientIds.forEach((id, i) => { out[id] = days[Math.min(days.length - 1, Math.floor(i * days.length / Math.max(1, clientIds.length)))]; });
  return out;
};
export const reportError = (r: any): string => {
  if (!SATISFACTION.includes(r?.satisfaction)) return 'Pick the client satisfaction colour.';
  if (r.count === '' || r.count === undefined || !(Number(r.count) >= 0)) return 'Enter the latest headcount.';
  if (r.openings === '' || r.openings === undefined || !(Number(r.openings) >= 0)) return 'Enter the number of openings listed.';
  if (!String(r.issues || '').trim()) return 'Write the major issues and concerns (or "None").';
  if (!String(r.actions || '').trim()) return 'Write the actions taken (or "None").';
  if (!remarkOk(r.remarks)) return `Write proper remarks for completing the visit (at least ${MIN_REMARK} characters).`;
  return '';
};
export const reportsPending = (visits: any[], email: string, today: string) => visits.filter(v => v.status === 'Planned' && v.visitor && v.visitor.toLowerCase() === (email || '').toLowerCase() && v.date < today);
export const latestHealth = (visits: any[], clientId: string): any => visits.filter(v => v.clientId === clientId && v.status === 'Completed' && v.report?.satisfaction).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;

// ---- Payrolls ----
export const PAY_STEPS = [
  { id: 'att', title: 'Attendance checked' }, { id: 'leave', title: 'Leave tracked' }, { id: 'prep', title: 'Payroll prepared' }, { id: 'invchk', title: 'Invoicing checklist done' },
  { id: 'bill', title: 'Billing details done' }, { id: 'shared', title: 'Bill shared with the client' }, { id: 'paid', title: 'Client payment received' }, { id: 'salary', title: 'Salary released to employees' },
];
export const STAT_ITEMS = ['PF challan and return', 'ESI challan and return', 'Professional tax', 'Other reports and statements'];
export const STAT_STAGES = ['draft', 'incharge', 'l1', 'approved'] as const;
// The payroll cycle of a client for a payroll month. 1 to 30 stays inside the month; 26 to 25 starts in the month before.
export const cyclePeriod = (c: any, month: string): { from: string; to: string } | null => {
  const f = Number(c?.cycleFrom), t = Number(c?.cycleTo); if (!(f >= 1 && t >= 1) || !month) return null;
  const clamp = (m: string, d: number) => { const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate(); return `${m}-${String(Math.min(d, last)).padStart(2, '0')}`; };
  return f <= t ? { from: clamp(month, f), to: clamp(month, t) } : { from: clamp(addMonth(month, -1), f), to: clamp(month, t) };
};
// Statutory filing for a payroll month is due on the 15th of the next month, starts on the 11th, and the client is mailed by the 16th.
export const statutoryDates = (month: string) => { const n = addMonth(month, 1); return { start: n + '-11', due: n + '-15', mail: n + '-16' }; };
export const newPayroll = (clientId: string, month: string) => ({
  id: `${clientId}:${month}`, clientId, month, headcountPaid: '', payrollCost: '', otherPayments: '',
  steps: Object.fromEntries(PAY_STEPS.map(s => [s.id, { done: false, on: '', by: '', note: '' }])) as Record<string, any>,
  stat: { items: STAT_ITEMS.map((t, i) => ({ id: 'i' + (i + 1), title: t, done: false, file: null as any, note: '' })), stage: 'draft', submittedOn: '', submittedBy: '', reviewedOn: '', reviewedBy: '', approvedOn: '', approvedBy: '', mailedOn: '', mailedBy: '', returnNote: '' },
});
export const payDone = (p: any) => PAY_STEPS.filter(s => p?.steps?.[s.id]?.done).length;
// Salary release stays locked until the client's payment is marked received.
export const salaryLocked = (p: any) => !p?.steps?.paid?.done;
export const statLabel = (p: any): string => { const s = p?.stat; if (!s) return 'Not started'; if (s.mailedOn) return 'Mailed to client'; if (s.stage === 'approved') return 'Approved'; if (s.stage === 'l1') return 'With L1'; if (s.stage === 'incharge') return 'With in-charge'; return (s.items || []).some((i: any) => i.done) ? 'In progress' : 'Not started'; };
export const STAT_TONE: Record<string, string> = { 'Not started': 'bg-slate-100 text-slate-600', 'In progress': 'bg-blue-100 text-blue-700', 'With in-charge': 'bg-amber-100 text-amber-700', 'With L1': 'bg-violet-100 text-violet-700', Approved: 'bg-emerald-100 text-emerald-700', 'Mailed to client': 'bg-emerald-100 text-emerald-700' };
export const statOverdue = (month: string, p: any, today: string) => !p?.stat?.mailedOn && today > statutoryDates(month).mail;
export const statSubmitError = (p: any): string => { const left = (p?.stat?.items || []).filter((i: any) => !i.done || !i.file?.path).length; return left ? `${left} filing item(s) still need to be ticked and uploaded.` : ''; };

// ---- Billing & Receipts ----
export const PAY_MODES = ['Bank transfer', 'UPI', 'Cheque', 'Other'];
export const sumReceipts = (receipts: any[], invoiceId: string) => receipts.filter(r => r.invoiceId === invoiceId).reduce((a, r) => ({ paid: a.paid + (Number(r.amount) || 0), tds: a.tds + (Number(r.tds) || 0) }), { paid: 0, tds: 0 });
export const invoiceOutstanding = (inv: any, receipts: any[]) => { const s = sumReceipts(receipts, inv.id); return Math.max(0, Math.round(((Number(inv.total) || 0) - s.paid - s.tds) * 100) / 100); };
export const invoiceDue = (inv: any, client: any) => addDays(inv.date, Number(inv.termsDays ?? client?.paymentTermsDays ?? 30) || 0);
export const invoiceState = (inv: any, receipts: any[], client: any, today: string): 'Paid' | 'Part paid' | 'Overdue' | 'Unpaid' => {
  const out = invoiceOutstanding(inv, receipts); if (out <= 0) return 'Paid';
  if (invoiceDue(inv, client) < today) return 'Overdue'; return sumReceipts(receipts, inv.id).paid > 0 ? 'Part paid' : 'Unpaid';
};
// Days past the due date: 0 (not due) or the bucket name.
export const ageingBucket = (inv: any, client: any, today: string): '' | '0-30' | '31-60' | '61-90' | '90+' => {
  const d = daysBetween(invoiceDue(inv, client), today); if (d <= 0) return ''; return d <= 30 ? '0-30' : d <= 60 ? '31-60' : d <= 90 ? '61-90' : '90+';
};
// What the management fee works out to, as a suggestion (the real invoice is made in the accounting tool).
export const suggestFee = (c: any, payrollCost: number, otherPayments: number, headcount: number) =>
  c?.feeModel === FEE_MODELS[1] ? Math.round((Number(c.perWorkerFee) || 0) * (Number(headcount) || 0) * 100) / 100
    : Math.round(((Number(payrollCost) || 0) * (Number(c?.payrollPct) || 0) / 100 + (Number(otherPayments) || 0) * (Number(c?.otherPct) || 0) / 100) * 100) / 100;
export const invoiceTotal = (i: any) => Math.round(((Number(i.payrollCost) || 0) + (Number(i.otherPayments) || 0) + (Number(i.fee) || 0) + (Number(i.gst) || 0)) * 100) / 100;
export const invoiceError = (i: any, others: any[]): string => {
  if (!i.clientId) return 'Pick the client.'; if (!String(i.no || '').trim()) return 'Enter the invoice number.';
  if (others.some(o => o.id !== i.id && String(o.no).trim().toLowerCase() === String(i.no).trim().toLowerCase())) return 'This invoice number is already used.';
  if (!i.date) return 'Enter the invoice date.'; if (!i.month) return 'Pick the payroll month.'; if (!(invoiceTotal(i) > 0)) return 'The invoice total is zero. Enter the amounts.';
  return '';
};
export const receiptError = (r: any, inv: any, outstanding: number): string => {
  if (!inv) return 'Pick the invoice.'; if (!r.date) return 'Enter the receipt date.'; if (!(Number(r.amount) > 0) && !(Number(r.tds) > 0)) return 'Enter the amount received (or the TDS).';
  if ((Number(r.amount) || 0) + (Number(r.tds) || 0) > outstanding + 0.005) return `This is more than the ₹${outstanding.toLocaleString('en-IN')} still outstanding.`; return '';
};

// ---- Bell reminders for the signed-in person ----
// `can(section)` says whether this login may view a page; `isL1`/`inCharge` are the approver roles.
export const staffAlerts = (a: { admin: any; email: string; today: string; can: (s: string) => boolean; edit: (s: string) => boolean; isL1: boolean; inCharge: boolean; roles?: string[]; work?: { pending: number; review: number } }): { id: string; message: string; to: string; priority: string }[] => {
  const { admin, email, today } = a; const me = (email || '').toLowerCase(); const out: any[] = [];
  const L = (k: string): any[] => Array.isArray(admin?.[k]) ? admin[k] : [];
  const clients = L(STAFF_KEYS.clients); const mine = (c: any) => (c.ownerEmail || '').toLowerCase() === me;
  const resp = (c: any, duty: string) => { const named = normalizeFlow(c?.flow).filter(f => f.duties[duty] && f.people.length); return named.length ? named.some(f => f.people.some((p: string) => (p || '').toLowerCase() === me)) : mine(c); };
  const push = (kind: string, message: string, to: string, priority = 'normal') => out.push({ id: `STAFF-${kind}-${today}`, message, to, priority });
  if (a.work?.pending) push('work', `Your Work Summary is pending for ${a.work.pending} week${a.work.pending === 1 ? '' : 's'}. Update it for your assigned clients.`, '/staffworksummary', 'high');
  if (a.work?.review) push('workrev', `${a.work.review} Work Summar${a.work.review === 1 ? 'y is' : 'ies are'} waiting for your review.`, '/staffworksummary', 'high');
  if (a.can('clients')) {
    const due = clients.filter(c => countsDue(c, today) && (resp(c, 'deployments') || a.inCharge));
    if (due.length && a.edit('clients')) push('counts', `Update this week's deployed counts for ${due.length} client${due.length === 1 ? '' : 's'}: ${due.slice(0, 3).map(c => c.name).join(', ')}${due.length > 3 ? '…' : ''}.`, '/staffclients', 'high');
  }
  if (a.can('onboarding') && a.isL1) { const w = L(STAFF_KEYS.onboarding).filter(o => o.submittedOn && !o.approvedOn); if (w.length) push('onb', `${w.length} client onboarding${w.length === 1 ? ' is' : 's are'} waiting for your approval.`, '/staffonboarding', 'high'); }
  if (a.can('hiring')) {
    const ops = L(STAFF_KEYS2.openings).filter(o => openingUpdateDue(o, today) && ((o.owner || '').toLowerCase() === me || resp(clients.find(c => c.id === o.clientId) || {}, 'openings')));
    if (ops.length && a.edit('hiring')) push('open', `${ops.length} opening${ops.length === 1 ? '' : 's'} need this week's status update.`, '/staffhiring');
  }
  if (a.can('visits')) {
    const plans = L(STAFF_KEYS2.visitplans); const m = monthOf(today); const plan = plans.find(p => p.id === m);
    const pend = reportsPending(L(STAFF_KEYS2.visits), email, today);
    if (pend.length) push('vrep', `Fill the visit report for ${pend.length} past visit${pend.length === 1 ? '' : 's'}: ${pend.slice(0, 2).map(v => (clients.find(c => c.id === v.clientId) || {}).name || 'client').join(', ')}${pend.length > 2 ? '…' : ''}.`, '/staffvisits', 'high');
    if (a.inCharge && planStage(plan) === 'draft' && (today.slice(8) <= '05' || planLate(plan, m, today))) push('vplan', planLate(plan, m, today) ? `The visit schedule for ${monthLabel(m)} is late. It was due on the 5th.` : `Prepare the visit schedule for ${monthLabel(m)} by the 5th.`, '/staffvisits', 'high');
    if (a.isL1 && plans.some(p => planStage(p) === 'confirmed')) push('vl1', 'A visit schedule is waiting for your confirmation.', '/staffvisits', 'high');
  }
  if (a.can('payrolls')) {
    const prev = addMonth(monthOf(today), -1); const sd = statutoryDates(prev); const pr = L(STAFF_KEYS2.payrolls);
    const recs = clients.filter(c => c.status === 'Active').map(c => ({ c, p: pr.find(x => x.id === `${c.id}:${prev}`) }));
    const open = recs.filter(r => !r.p?.stat?.approvedOn && r.p?.stat?.stage !== 'approved' && (mine(r.c) || a.inCharge || a.isL1));
    if (today >= sd.start && today <= addDays(sd.mail, 5) && open.length) push('stat', `${today > sd.due ? 'Overdue: ' : ''}Statutory filings for ${monthLabel(prev)} are pending for ${open.length} client${open.length === 1 ? '' : 's'} (due ${sd.due.split('-').reverse().join('/')}).`, '/staffpayrolls', today >= addDays(sd.due, -1) ? 'high' : 'normal');
    const withIn = pr.filter(p => p.stat?.stage === 'incharge'), withL1 = pr.filter(p => p.stat?.stage === 'l1');
    if (a.inCharge && withIn.length) push('statin', `${withIn.length} statutory filing${withIn.length === 1 ? ' is' : 's are'} waiting for your review.`, '/staffpayrolls', 'high');
    if (a.isL1 && withL1.length) push('statl1', `${withL1.length} statutory filing${withL1.length === 1 ? ' is' : 's are'} waiting for your approval.`, '/staffpayrolls', 'high');
  }
  if (a.can('report')) {
    const prev = addMonth(monthOf(today), -1); const reps = L(STAFF_KEYS2.reports).filter(r => r.month === prev); const act = clients.filter(c => c.status === 'Active');
    if (today.slice(8) <= '12' && a.edit('report')) {
      const myRole = REPORT_ROLES.find(r => (a.roles || []).includes(r.id));
      if (myRole) { const need = act.filter(c => !reportRemarkDone(reps.find(r => r.clientId === c.id), myRole.id)); if (need.length) push('rrem', `Add your remarks to the ${monthLabel(prev)} client reports (${need.length} pending).`, '/staffreport'); }
    }
    if (a.isL1) { const w = reps.filter(r => reportState(r) === 'complete'); if (w.length) push('rl1', `${w.length} client report${w.length === 1 ? ' is' : 's are'} ready for your review.`, '/staffreport', 'high'); }
  }
  return out;
};

// ---- Weekly Work Summary (each Staffing teammate below L1 reports on their assigned clients every Monday) ----
// Stored in admin_data 'staff:worklog': one record per teammate per week, id "<email>:<monday>".
export const WORK_KEY = 'staff:worklog';
export const WORK_START = '2026-12-14'; // first Monday that counts; nothing earlier is ever shown as pending
export const WORK_FLAGS = ['Attrition', 'Payment delay', 'Compliance', 'Client escalation', 'Safety at site', 'Other'];
export const WORK_MIN_TEXT = 3; // "None" is a fine answer; blank is not
export type WorkRow = { clientId: string; keyAccount: boolean; vacancies: number | ''; filled: number | ''; issues: string; recommendations: string; flags: string[] };
export const workId = (email: string, week: string) => `${(email || '').toLowerCase()}:${week}`;
// The Mondays that count as of `today`, newest first (this week plus the 3 before it, never before WORK_START).
export const workWeeks = (today: string, n = 4): string[] => { const out: string[] = []; let w = lastMonday(today); while (out.length < n && w >= WORK_START) { out.push(w); w = addDays(w, -7); } return out; };
export const workWeekLabel = (w: string) => `Week of ${w.slice(8)}/${w.slice(5, 7)}/${w.slice(0, 4)}`;
export const workGenId = (email: string, week: string) => `${workId(email, week)}:general`;
export const workGeneralError = (r: any): string => {
  const n = (v: any) => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0;
  if (!n(r.vacancies)) return 'Enter the total number of vacancies (0 if none).'; if (!n(r.filled)) return 'Enter the total number filled (0 if none).';
  for (const [k, l] of [['summary', 'the overall summary'], ['issues', 'the major issues across sites'], ['recommendations', 'the major recommendations']] as const) if (String(r[k] || '').trim().length < WORK_MIN_TEXT) return `Write ${l}, or "None".`;
  return '';
};
export const workBlankRow = (clientId: string, prev?: WorkRow): WorkRow => ({ clientId, keyAccount: !!prev?.keyAccount, vacancies: '', filled: '', issues: '', recommendations: '', flags: [] });
export const workRowError = (r: WorkRow, name: string): string => {
  const n = (v: any) => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0;
  if (!n(r.vacancies)) return `${name}: enter the number of vacancies (0 if none).`;
  if (!n(r.filled)) return `${name}: enter how many were filled (0 if none).`;
  if (String(r.issues || '').trim().length < WORK_MIN_TEXT) return `${name}: write the major issues at the site, or "None".`;
  if (String(r.recommendations || '').trim().length < WORK_MIN_TEXT) return `${name}: write the major recommendations from the client, or "None".`;
  return '';
};
export const workError = (rows: WorkRow[], clients: { id: string; name: string }[]): string => {
  for (const c of clients) { const r = rows.find(x => x.clientId === c.id); if (!r) return `${c.name}: add this client's update.`; const e = workRowError(r, c.name); if (e) return e; }
  return '';
};
// 'Pending' (red, blinking): nothing submitted. 'Submitted': waiting for the reviewer. 'Reviewed': acknowledged.
export const workState = (rec: any): 'Pending' | 'Submitted' | 'Reviewed' => !rec?.submittedOn ? 'Pending' : rec.review?.on ? 'Reviewed' : 'Submitted';
export const workTotals = (rows: WorkRow[]) => ({
  vacancies: rows.reduce((a, r) => a + (Number(r.vacancies) || 0), 0), filled: rows.reduce((a, r) => a + (Number(r.filled) || 0), 0),
  flagged: rows.filter(r => (r.flags || []).length).length, keyFlagged: rows.filter(r => r.keyAccount && (r.flags || []).length).length, keyAccounts: rows.filter(r => r.keyAccount).length,
});

// ---- Month filter helpers ----
export const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`; };
// An opening belongs to a month when it was raised by then and was not already closed before the month began.
export const openingInMonth = (o: any, m: string) => String(o.createdAt || '').slice(0, 7) <= m && (!o.closedOn || String(o.closedOn).slice(0, 7) >= m);

// ---- Process flow of a client: which role does what, and who is named for it ----
export const FLOW_ORDER = ['L5', 'L4', 'L3', 'L2', 'L1', 'BD', 'ACC', 'HRM'];
export const normalizeFlow = (flow: any): { role: string; people: string[]; duties: Record<string, boolean> }[] =>
  FLOW_ORDER.map(role => {
    const f = (Array.isArray(flow) ? flow : []).find((x: any) => x.role === role);
    const base = f?.duties ? f.duties : Object.fromEntries((STAFF_ROLE_DUTIES_DEFAULT[role] || []).map(d => [d, true]));
    return { role, people: f?.people || [], duties: base };
  });
export const STAFF_ROLE_DUTIES_DEFAULT: Record<string, string[]> = {
  L5: ['visits', 'deployments'], L4: ['payrollPrep', 'openings', 'deployments', 'reportPrep'], L3: ['visits', 'payrollApprove', 'reportApprove'],
  L2: ['visits', 'reportApprove'], L1: ['payrollApprove', 'reportApprove'], BD: [], ACC: [], HRM: ['openings'],
};
// Names of the people on the flow who hold a duty (for the Client Report).
export const flowPeople = (c: any, duty: string): string[] => normalizeFlow(c?.flow).filter(f => f.duties[duty]).flatMap(f => f.people);

// ---- Client Report: the monthly summary built automatically from everything else ----
export const REPORT_ROLES: { id: string; label: string }[] = [{ id: 'L4', label: 'Key Accounts Officer (L4)' }, { id: 'L3', label: 'Staffing In-charge (L3)' }, { id: 'L2', label: 'Operations Manager (L2)' }];
export type ReportFlag = { tone: 'bad' | 'warn' | 'ok'; text: string };
export const buildClientReport = (a: { client: any; month: string; today: string; openings: any[]; moves: any[]; visits: any[]; payrolls: any[]; invoices: any[]; receipts: any[] }) => {
  const { client: c, month, today } = a; const id = c.id; const asOf = month === monthOf(today) ? today : monthEnd(month);
  const depts = (c.depts || []).map((d: any) => { const cl = closingAt(c, d.id, month, today); const prev = closingAt(c, d.id, addMonth(month, -1), today); return { id: d.id, name: d.name, required: Number(d.required) || 0, closing: cl, opening: prev, joined: movesIn(a.moves, id, month, 'Joined', d.id), left: movesIn(a.moves, id, month, 'Left', d.id), replaced: movesIn(a.moves, id, month, 'Replaced', d.id) }; });
  const required = depts.reduce((t: number, d: any) => t + d.required, 0);
  const known = depts.some((d: any) => d.closing !== null);
  const closing = known ? depts.reduce((t: number, d: any) => t + (d.closing || 0), 0) : (month === monthOf(today) ? deptTotal(c, 'deployed') : null);
  const opening = depts.some((d: any) => d.opening !== null) ? depts.reduce((t: number, d: any) => t + (d.opening || 0), 0) : null;
  const headcount = { required, closing, opening, joined: movesIn(a.moves, id, month, 'Joined'), left: movesIn(a.moves, id, month, 'Left'), replaced: movesIn(a.moves, id, month, 'Replaced'), shortfall: closing === null ? null : Math.max(0, required - closing), depts };
  const ops = a.openings.filter(o => o.clientId === id && openingInMonth(o, month));
  const openings = { raised: ops.filter(o => monthOf(o.createdAt) === month).length, filled: ops.filter(o => o.status === 'Filled' && monthOf(o.closedOn) === month).length, live: ops.filter(openingLive).length, positionsLeft: ops.filter(openingLive).reduce((t, o) => t + openingLeft(o), 0), overdue: ops.filter(o => openingOverdue(o, asOf)).length, list: ops.filter(openingLive).slice(0, 6) };
  const vs = a.visits.filter(v => v.clientId === id && v.month === month);
  const reports = vs.filter(v => v.status === 'Completed' && v.report).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  const last = reports[reports.length - 1]?.report || null;
  const visits = { planned: vs.filter(v => v.status === 'Planned').length, completed: reports.length, cancelled: vs.filter(v => v.status === 'Cancelled').length, health: last?.satisfaction || '', reports: reports.map(v => ({ date: v.date, by: v.report.by, satisfaction: v.report.satisfaction, count: v.report.count, openings: v.report.openings, issues: v.report.issues, actions: v.report.actions, nextAction: v.report.nextAction, contactMet: v.report.contactMet })) };
  const p = a.payrolls.find(x => x.id === `${id}:${month}`); const sd = statutoryDates(month);
  const payroll = { exists: !!p, steps: payDone(p), of: PAY_STEPS.length, paid: p?.steps?.paid?.on || '', salary: p?.steps?.salary?.on || '', headcountPaid: p?.headcountPaid, cost: p?.payrollCost, other: p?.otherPayments, statLabel: statLabel(p), statDue: sd.due, statMailed: p?.stat?.mailedOn || '', statLate: !p?.stat?.mailedOn && today > sd.mail };
  const inv = a.invoices.filter(i => i.clientId === id && i.month === month);
  const rcpMonth = a.receipts.filter(r => r.clientId === id && monthOf(r.date) === month);
  const rcpAt = a.receipts.filter(r => String(r.date) <= asOf);
  const openInv = a.invoices.filter(i => i.clientId === id && String(i.date) <= asOf && invoiceOutstanding(i, rcpAt) > 0);
  const billing = { invoices: inv.length, billed: inv.reduce((t, i) => t + (Number(i.total) || 0), 0), fee: inv.reduce((t, i) => t + (Number(i.fee) || 0), 0), received: rcpMonth.reduce((t, r) => t + (Number(r.amount) || 0), 0), tds: rcpMonth.reduce((t, r) => t + (Number(r.tds) || 0), 0), outstanding: openInv.reduce((t, i) => t + invoiceOutstanding(i, rcpAt), 0), overdue: openInv.filter(i => invoiceState(i, rcpAt, c, asOf) === 'Overdue').reduce((t, i) => t + invoiceOutstanding(i, rcpAt), 0), overdueCount: openInv.filter(i => invoiceState(i, rcpAt, c, asOf) === 'Overdue').length };
  const flags: ReportFlag[] = [];
  if (headcount.shortfall) flags.push({ tone: headcount.shortfall >= 10 ? 'bad' : 'warn', text: `Short of ${headcount.shortfall} people against the required ${required}.` });
  if (visits.health === 'Red') flags.push({ tone: 'bad', text: 'Client rated Red on the latest visit.' }); else if (visits.health === 'Amber') flags.push({ tone: 'warn', text: 'Client rated Amber on the latest visit.' });
  if (!vs.some(v => v.status === 'Planned' || v.status === 'Completed') && c.status === 'Active') flags.push({ tone: 'warn', text: 'No visit planned or done this month.' });
  if (openings.overdue) flags.push({ tone: 'warn', text: `${openings.overdue} opening(s) past the needed-by date.` });
  if (c.status === 'Active' && month <= monthOf(today)) { if (!payroll.salary && month < monthOf(today)) flags.push({ tone: 'bad', text: 'Salary release not recorded for this month.' }); if (payroll.statLate) flags.push({ tone: 'bad', text: 'Statutory filing not mailed to the client by the 16th.' }); }
  if (billing.overdueCount) flags.push({ tone: 'bad', text: `${billing.overdueCount} overdue invoice(s).` });
  if (c.contractEnd && daysBetween(asOf, c.contractEnd) <= 60 && daysBetween(asOf, c.contractEnd) >= -30) flags.push({ tone: 'warn', text: `Contract ends on ${c.contractEnd}.` });
  if (!flags.length && c.status === 'Active') flags.push({ tone: 'ok', text: 'No issues flagged.' });
  return { headcount, openings, visits, payroll, billing, flags };
};
export type ClientReport = ReturnType<typeof buildClientReport>;
export const reportRemarkDone = (rec: any, role: string) => !!String(rec?.remarks?.[role]?.text || '').trim();
export const reportState = (rec: any): 'none' | 'partial' | 'complete' | 'acknowledged' => rec?.l1?.ackOn ? 'acknowledged' : REPORT_ROLES.every(r => reportRemarkDone(rec, r.id)) ? 'complete' : REPORT_ROLES.some(r => reportRemarkDone(rec, r.id)) ? 'partial' : 'none';
export const reportText = (c: any, month: string, r: ClientReport, showMoney: boolean, rec?: any): string => {
  const L: string[] = []; const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
  L.push(`Client report: ${c.name} · ${monthLabel(month)}`, '');
  L.push(`Headcount: ${r.headcount.closing ?? 'not updated'} deployed of ${r.headcount.required} required${r.headcount.shortfall ? ` (short by ${r.headcount.shortfall})` : ''}. Joined ${r.headcount.joined}, left ${r.headcount.left}, replaced ${r.headcount.replaced}.`);
  L.push(`Openings: ${r.openings.raised} raised, ${r.openings.filled} filled, ${r.openings.positionsLeft} positions still open${r.openings.overdue ? `, ${r.openings.overdue} overdue` : ''}.`);
  L.push(`Visits: ${r.visits.completed} done, ${r.visits.planned} planned${r.visits.health ? `. Client health: ${r.visits.health}` : ''}.`);
  r.visits.reports.forEach(v => L.push(`  - ${v.date}: ${v.satisfaction}. Issues: ${v.issues}. Actions: ${v.actions}`));
  L.push(`Payroll: ${r.payroll.steps} of ${r.payroll.of} steps done${r.payroll.salary ? `, salary released ${r.payroll.salary}` : ''}. Statutory: ${r.payroll.statLabel}${r.payroll.statMailed ? ` (mailed ${r.payroll.statMailed})` : ''}.`);
  if (showMoney) L.push(`Billing: ${inr(r.billing.billed)} billed, ${inr(r.billing.received)} received, ${inr(r.billing.outstanding)} outstanding${r.billing.overdue ? ` (${inr(r.billing.overdue)} overdue)` : ''}.`);
  L.push('', 'Highlights:'); r.flags.forEach(f => L.push(`  - ${f.text}`));
  REPORT_ROLES.forEach(x => { const m = rec?.remarks?.[x.id]; if (m?.text) { L.push('', `${x.label} remarks (${m.by}, ${m.on}): ${m.text}`); if (m.followUp) L.push(`  Follow-up: ${m.followUp}`); } });
  if (rec?.l1?.ackOn) L.push('', `COO reviewed on ${rec.l1.ackOn}${rec.l1.note ? `: ${rec.l1.note}` : ''}`);
  return L.join('\n');
};

// Every change to deployed numbers is written to the client's history (one entry a day), so past months stay true.
export const withHeadLog = (before: any, after: any, today: string, by: string): any => {
  const counts = (c: any) => Object.fromEntries((c?.depts || []).map((d: any) => [d.id, Number(d.deployed) || 0]));
  const now: Record<string, number> = counts(after); const was: Record<string, number> = counts(before);
  if (Object.keys(now).every((id) => now[id] === (was[id] || 0))) return after;
  const entry = { date: today, by, total: Object.values(now).reduce((a, n) => a + n, 0), counts: now };
  return { ...after, headLog: [...(after.headLog || []).filter((l: any) => l.date !== today), entry].slice(-80) };
};
