// CRM module (Super Admin only). Pure data rules, so they can be unit-tested.
// Storage: one admin_data row per list ('crm:leads', 'crm:opps', ...), each an array of records with an `id`.
// The app's normal admin_data save already merges concurrent edits by id (see merge.ts).

export const CRM_KEYS = {
  leads: 'crm:leads', opps: 'crm:opps', contacts: 'crm:contacts', clients: 'crm:clients',
  proposals: 'crm:proposals', mous: 'crm:mous', events: 'crm:events',
} as const;

export const LEAD_STAGES = ['New', 'Contacted', 'Qualified', 'Lost'];
export const OPP_STAGES = ['Discovery', 'Proposal', 'Negotiation', 'MoU', 'Won', 'Lost'];
export const PROPOSAL_STATUS = ['Draft', 'Sent', 'Negotiating', 'Accepted', 'Rejected'];
export const MOU_STATUS = ['Draft', 'Sent', 'Negotiating', 'Signed', 'Expired'];
export const LEAD_SOURCES = ['Referral', 'Website', 'LinkedIn', 'Event', 'Cold outreach', 'Existing client', 'Other'];
export const EVENT_TYPES = ['Follow-up', 'Meeting', 'Proposal due', 'MoU signing', 'Other'];
export const BILLING_TYPES = ['Monthly', 'One Time', 'Phase Wise'];

export const STAGE_TONE: Record<string, string> = {
  New: 'bg-slate-100 text-slate-600', Contacted: 'bg-blue-100 text-blue-700', Qualified: 'bg-emerald-100 text-emerald-700', Lost: 'bg-red-100 text-red-700',
  Discovery: 'bg-slate-100 text-slate-600', Proposal: 'bg-blue-100 text-blue-700', Negotiation: 'bg-amber-100 text-amber-700', MoU: 'bg-violet-100 text-violet-700', Won: 'bg-emerald-100 text-emerald-700',
  Draft: 'bg-slate-100 text-slate-600', Sent: 'bg-blue-100 text-blue-700', Negotiating: 'bg-amber-100 text-amber-700', Accepted: 'bg-emerald-100 text-emerald-700', Rejected: 'bg-red-100 text-red-700',
  Signed: 'bg-emerald-100 text-emerald-700', Expired: 'bg-red-100 text-red-700', Active: 'bg-emerald-100 text-emerald-700', Inactive: 'bg-slate-100 text-slate-500',
};

export const isSuperAdminOnly = (isSuper: boolean) => !!isSuper;

export const monthsBetween = (start: string, end: string): number => {
  if (!start || !end) return 0;
  const a = new Date(start), b = new Date(end);
  if (isNaN(+a) || isNaN(+b) || b < a) return 0;
  return Math.max(1, Math.round((+b - +a) / (30.44 * 864e5)));
};
export const addMonths = (iso: string, n: number): string => {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(+d)) return '';
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Opportunity weighted value for the pipeline total: value x months x probability.
export const dealValue = (o: any) => (Number(o?.monthlyFee) || 0) * (Number(o?.months) || 0);
export const weightedValue = (o: any) => Math.round(dealValue(o) * ((Number(o?.probability) || 0) / 100));
export const openOpp = (o: any) => o && o.stage !== 'Won' && o.stage !== 'Lost';

// Default win probability per stage (used when a new opportunity is created or its stage is dragged).
export const STAGE_PROB: Record<string, number> = { Discovery: 15, Proposal: 35, Negotiation: 60, MoU: 85, Won: 100, Lost: 0 };

// Why a deal cannot be pushed to Project Master yet. Empty string = ready.
export const pushBlockers = (opp: any, mouNo: string, existingIds: string[]): string => {
  if (!opp) return 'No opportunity.';
  if (!(mouNo || '').trim()) return 'MoU No. is required: it becomes the project ID.';
  if (existingIds.some(id => (id || '').trim().toLowerCase() === mouNo.trim().toLowerCase())) return 'This MoU No. is already used by another project.';
  return '';
};

// Builds the Project Master record from everything captured in the lead, opportunity, client, contacts and MoU.
// Mirrors the shape ProjectMaster's own "New Project" form creates, so the result opens and edits normally there.
export function buildProjectFromDeal(p: { opp: any; client: any; contacts: any[]; mou?: any; mouNo: string; defaults: any; key: string }): any {
  const { opp, client, contacts, mou, mouNo, defaults, key } = p;
  const start = mou?.startDate || opp.startDate || defaults.today;
  const months = Number(opp.months) || 0;
  const end = mou?.endDate || opp.endDate || (months ? addMonths(start, months) : start);
  const people = (contacts || []).filter(c => c && c.name);
  const ownerId = client?.ownerContactId || people[0]?.id;
  return {
    _key: key, id: mouNo.trim(), name: opp.projectName || opp.name || client?.name || '', client: client?.name || opp.company || '',
    category: '', industry: client?.industry || opp.industry || '', noOfSbu: '',
    consultingCategory: opp.category || '', engagement: opp.engagement || defaults.engagement || 'Fixed Scope',
    start, end, monthlyFee: Number(mou?.monthlyFee ?? opp.monthlyFee) || 0, directCost: 0,
    team: [], guests: [],
    clients: people.map(c => ({ name: c.name, designation: c.designation || '', phone: c.phone || '', email: c.email || '', owner: c.id === ownerId })),
    clientLocation: client?.location || '', clientWebsite: client?.website || '', clientSoftware: client?.software || [],
    status: 'Yet to Start', priority: 'Medium', billing: mou?.billing || opp.billing || 'Monthly', billingDueDate: '', completion: 0, risk: 'Low', margin: 0,
    paymentStatus: 'Pending', visitsMonth: 0, visitsTotal: 0, confirmed: false, extension: null, specialRequest: null, paymentReceipts: [],
  };
}

// Events shown on the CRM calendar that come from other records (read-only), plus the user's own events.
export function calendarEvents(d: { events: any[]; opps: any[]; proposals: any[]; mous: any[] }): any[] {
  const out: any[] = (d.events || []).map(e => ({ ...e, own: true }));
  (d.opps || []).filter(openOpp).forEach(o => { if (o.expectedClose) out.push({ id: 'oc-' + o.id, title: `Expected close: ${o.name}`, type: 'Deal close', date: o.expectedClose, own: false }); });
  (d.proposals || []).forEach(p => {
    if (p.validUntil && p.status !== 'Accepted' && p.status !== 'Rejected') out.push({ id: 'pv-' + p.id, title: `Proposal expires: ${p.title}`, type: 'Proposal due', date: p.validUntil, own: false });
  });
  (d.mous || []).forEach(m => { if (m.signedOn) out.push({ id: 'ms-' + m.id, title: `MoU signed: ${m.mouNo}`, type: 'MoU signing', date: m.signedOn, own: false }); });
  return out;
}
