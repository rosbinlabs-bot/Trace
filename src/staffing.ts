// Staffing (contract labour) module: pure helpers. Stored in admin_data keys 'staff:clients', 'staff:onboarding', 'staff:config'.
export const STAFF_KEYS = { clients: 'staff:clients', onboarding: 'staff:onboarding', config: 'staff:config' };
export const STAFF_STATUSES = ['Onboarding', 'Active', 'On hold', 'Contract ended'];
export const STAFF_STATUS_TONE: Record<string, string> = {
  Onboarding: 'bg-blue-100 text-blue-700', Active: 'bg-emerald-100 text-emerald-700',
  'On hold': 'bg-amber-100 text-amber-700', 'Contract ended': 'bg-slate-200 text-slate-600',
};
export const STAFF_STATES = ['Kerala', 'Tamil Nadu', 'Karnataka'];
export const FEE_MODELS = ['% of payroll cost', 'Fixed amount per worker per month'];
export const ESCALATION_LEVELS = ['Level 1: contact person', 'Level 2: one level above', 'Level 3: ultimate contact'];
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
  id, createdAt: today, status: 'Onboarding', name: '', contacts: [{ name: '', designation: '', phone: '', email: '' }], sites: [{ name: '', location: '', state: STAFF_STATES[0] }],
  gst: '', pan: '', contractStart: '', contractEnd: '', noticeDays: '', agreement: null, ownerEmail: '',
  escalation: ESCALATION_LEVELS.map(() => ({ name: '', designation: '', phone: '', email: '' })),
  feeModel: FEE_MODELS[0], payrollPct: '', otherPct: '', perWorkerFee: '', paymentTermsDays: 30, cycleFrom: '', cycleTo: '',
  depts: [] as any[], countsUpdatedOn: '', countsUpdatedBy: '', headLog: [] as any[], statusLog: [] as any[], notes: '',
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
  if (contacts.length) b.contacts = contacts.map((c: any) => ({ name: c.name || '', designation: c.designation || '', phone: c.phone || '', email: c.email || '' }));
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
