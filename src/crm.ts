import { applyProduct } from './products';
// CRM module (Super Admin only). Pure data rules, so they can be unit-tested.
// Storage: one admin_data row per list ('crm:leads', 'crm:opps', ...), each an array of records with an `id`.
// The app's normal admin_data save already merges concurrent edits by id (see merge.ts).

export const CRM_KEYS = {
  leads: 'crm:leads', opps: 'crm:opps', contacts: 'crm:contacts', clients: 'crm:clients',
  proposals: 'crm:proposals', mous: 'crm:mous', events: 'crm:events',
} as const;

export const LEAD_STAGES = ['New', 'Contacted', 'Qualified', 'Lost'];
export const OPP_STAGES = ['Discovery', 'Proposal', 'Negotiation', 'MoU', 'Won', 'Lost', 'Future prospects'];
export const PROPOSAL_STATUS = ['Draft', 'Sent', 'Negotiating', 'Accepted', 'Rejected'];
export const MOU_STATUS = ['Draft', 'Sent', 'Negotiating', 'Signed', 'Expired'];
export const LEAD_SOURCES = ['Referral', 'Website', 'LinkedIn', 'Event', 'Cold outreach', 'Existing client', 'Other'];
export const EVENT_TYPES = ['Follow-up', 'Meeting', 'Proposal due', 'MoU signing', 'Other'];
export const BILLING_TYPES = ['Monthly', 'One Time', 'Phase Wise'];

export const STAGE_TONE: Record<string, string> = {
  New: 'bg-slate-100 text-slate-600', Contacted: 'bg-blue-100 text-blue-700', Qualified: 'bg-emerald-100 text-emerald-700', Lost: 'bg-red-100 text-red-700',
  Discovery: 'bg-slate-100 text-slate-600', Proposal: 'bg-blue-100 text-blue-700', Negotiation: 'bg-amber-100 text-amber-700', MoU: 'bg-violet-100 text-violet-700', Won: 'bg-emerald-100 text-emerald-700', 'Future prospects': 'bg-cyan-100 text-cyan-700',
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
// Won, Lost and Future prospects are not part of the live pipeline.
export const openOpp = (o: any) => o && o.stage !== 'Won' && o.stage !== 'Lost' && o.stage !== 'Future prospects';

// Default win probability per stage (used when a new opportunity is created or its stage is dragged).
export const STAGE_PROB: Record<string, number> = { Discovery: 15, Proposal: 35, Negotiation: 60, MoU: 85, Won: 100, Lost: 0, 'Future prospects': 5 };

// Why a deal cannot be pushed to Project Master yet. Empty string = ready.
export const pushBlockers = (opp: any, mouNo: any, existingIds: any[]): string => {
  if (!opp) return 'No opportunity.';
  const no = String(mouNo ?? '').trim();
  if (!no) return 'MoU No. is required: it becomes the project ID.';
  if ((existingIds || []).some(id => String(id ?? '').trim().toLowerCase() === no.toLowerCase())) return 'This MoU No. is already used by another project.';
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
    _key: key, id: String(mouNo ?? '').trim(), name: opp.projectName || opp.name || client?.name || '', client: client?.name || opp.company || '',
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


// ---------- Lead locations (stored in admin_data 'crm:locations'; this is the starting list) ----------
export const KERALA_DISTRICTS = ['Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 'Kottayam', 'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod'];
export const DEFAULT_LOCATIONS = [...KERALA_DISTRICTS, 'Karnataka', 'Tamil Nadu'];
export const LOCATIONS_KEY = 'crm:locations';

// ---------- Excel / CSV import of leads ----------
export const LEAD_IMPORT_COLUMNS = ['Company', 'Contact person', 'Designation', 'Email', 'Phone', 'Source', 'Stage', 'Industry', 'Location', 'Website', 'Estimated monthly fee', 'Lead owner', 'Notes'];
const ALIASES: Record<string, string[]> = {
  name: ['company', 'company name', 'lead', 'lead name', 'name', 'organisation', 'organization', 'business'],
  contactName: ['contact person', 'contact', 'contact name', 'person', 'poc'],
  designation: ['designation', 'title', 'role', 'position'],
  email: ['email', 'e-mail', 'email id', 'mail'],
  phone: ['phone', 'mobile', 'phone number', 'mobile number', 'contact number', 'tel'],
  source: ['source', 'lead source'],
  stage: ['stage', 'status', 'lead status'],
  industry: ['industry', 'sector'],
  location: ['location', 'district', 'city', 'place', 'state'],
  website: ['website', 'web', 'url', 'site'],
  estValue: ['estimated monthly fee', 'est fee', 'est. fee', 'fee', 'monthly fee', 'value', 'estimated value', 'est value'],
  owner: ['lead owner', 'owner', 'assigned to', 'assignee', 'sales owner'],
  notes: ['notes', 'remarks', 'comments', 'note'],
};
const norm = (v: any) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const same = (a: any, b: any) => norm(a) === norm(b);

export function parseLeadRows(rows: any[][], opts: { owners: string[]; locations: string[]; existing: any[]; today: string; newId: () => string }) {
  const out: { ready: any[]; skipped: { row: number; reason: string }[]; warnings: { row: number; text: string }[]; unknownHeaders: string[] } = { ready: [], skipped: [], warnings: [], unknownHeaders: [] };
  if (!rows || !rows.length) return out;
  const header = rows[0].map(norm);
  const col: Record<string, number> = {};
  header.forEach((h, i) => { for (const k of Object.keys(ALIASES)) if (col[k] === undefined && ALIASES[k].includes(h)) { col[k] = i; return; } if (h) out.unknownHeaders.push(String(rows[0][i])); });
  const get = (r: any[], k: string) => col[k] === undefined ? '' : String(r[col[k]] ?? '').trim();
  const seenEmail = new Set((opts.existing || []).map(l => norm(l.email)).filter(Boolean));
  const seenPhone = new Set((opts.existing || []).filter(l => !l.productId).map(l => checkPhone(l.phone).key).filter(Boolean));
  const seenName = new Set((opts.existing || []).map(l => norm(l.name) + '|' + norm(l.contactName)));
  if (col.name === undefined) { out.skipped.push({ row: 1, reason: 'No "Company" column found in the first row.' }); return out; }
  rows.slice(1).forEach((r, idx) => {
    const n = idx + 2;
    if (!r || r.every(c => String(c ?? '').trim() === '')) return;
    const name = get(r, 'name');
    if (!name) { out.skipped.push({ row: n, reason: 'Company is empty' }); return; }
    const email = get(r, 'email'), contactName = get(r, 'contactName');
    const key = norm(name) + '|' + norm(contactName);
    if ((email && seenEmail.has(norm(email))) || seenName.has(key)) { out.skipped.push({ row: n, reason: 'Already exists (same email or company and contact)' }); return; }
    const ph = checkPhone(get(r, 'phone'));
    if (!ph.ok) { out.skipped.push({ row: n, reason: ph.error }); return; }
    if (ph.key) { if (seenPhone.has(ph.key)) { out.skipped.push({ row: n, reason: 'Phone number already used by another lead' }); return; } seenPhone.add(ph.key); }
    if (email) seenEmail.add(norm(email)); seenName.add(key);
    let notes = get(r, 'notes');
    let stage = get(r, 'stage');
    const stageMatch = LEAD_STAGES.find(s => same(s, stage));
    if (stage && !stageMatch) out.warnings.push({ row: n, text: `Stage "${stage}" is not valid, set to New` });
    let location = get(r, 'location');
    const locMatch = opts.locations.find(l => same(l, location));
    if (location && !locMatch) { out.warnings.push({ row: n, text: `Location "${location}" is not in the list, saved in notes` }); notes = (notes ? notes + ' | ' : '') + `Location (from file): ${location}`; }
    const owner0 = get(r, 'owner');
    const ownerMatch = opts.owners.find(o => same(o, owner0));
    if (owner0 && !ownerMatch) out.warnings.push({ row: n, text: `Owner "${owner0}" is not a Trace teammate, left empty` });
    const source0 = get(r, 'source');
    const sourceMatch = LEAD_SOURCES.find(s => same(s, source0));
    const fee = Number(String(get(r, 'estValue')).replace(/[^0-9.]/g, '')) || 0;
    out.ready.push({
      id: opts.newId(), createdAt: opts.today, name, contactName, designation: get(r, 'designation'), email, phone: checkPhone(get(r, 'phone')).value,
      source: sourceMatch || source0 || 'Other', stage: stageMatch || 'New', industry: get(r, 'industry'), location: locMatch || '', website: get(r, 'website'),
      estValue: fee || '', owner: ownerMatch || '', notes, imported: true,
    });
  });
  return out;
}



// ---------- Phone numbers: India and GCC only ----------
// Digits only (spaces, dashes and brackets are fine, one leading +). Allowed: India (+91, mobile 10 digits starting 6-9) and the GCC countries.
const GCC_CODES: Record<string, { name: string; len: number[] }> = {
  '971': { name: 'UAE', len: [8, 9] }, '966': { name: 'Saudi Arabia', len: [8, 9] }, '974': { name: 'Qatar', len: [8] },
  '965': { name: 'Kuwait', len: [8] }, '973': { name: 'Bahrain', len: [8] }, '968': { name: 'Oman', len: [8] },
};
// Returns the number in one standard form ("+91 9876543210") or an error message. An empty number is allowed (it is optional).
export function checkPhone(raw: any): { ok: boolean; value: string; key: string; error: string } {
  const t = String(raw ?? '').trim();
  const fail = (error: string) => ({ ok: false, value: t, key: '', error });
  if (!t) return { ok: true, value: '', key: '', error: '' };
  if (!/^\+?[0-9\s\-().]+$/.test(t) || (t.indexOf('+') > 0)) return fail('Phone number can have digits only (no letters or symbols). Use an Indian or GCC number.');
  let d = t.replace(/[^0-9]/g, '');
  if (t.startsWith('+')) { /* country code given */ }
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.length === 10) d = '91' + d;                        // plain Indian mobile
  else if (d.length === 11 && d.startsWith('0')) d = '91' + d.slice(1);
  if (d.startsWith('91')) {
    const n = d.slice(2);
    if (n.length !== 10) return fail('Indian numbers need 10 digits after +91.');
    if (!/^[6-9]/.test(n)) return fail('Indian mobile numbers start with 6, 7, 8 or 9.');
    return { ok: true, value: '+91 ' + n, key: '91' + n, error: '' };
  }
  const code = Object.keys(GCC_CODES).find(c => d.startsWith(c));
  if (code) {
    const n = d.slice(3); const g = GCC_CODES[code];
    if (!g.len.includes(n.length)) return fail(`${g.name} numbers need ${g.len.join(' or ')} digits after +${code}.`);
    return { ok: true, value: '+' + code + ' ' + n, key: code + n, error: '' };
  }
  return fail('Only Indian (+91) and GCC numbers (+971 UAE, +966 Saudi, +974 Qatar, +965 Kuwait, +973 Bahrain, +968 Oman) are accepted.');
}
// A lead is the same person for the same product when the phone matches. Returns the clashing lead, if any.
export function phoneClash(leads: any[], rec: any): any | undefined {
  const k = checkPhone(rec.phone).key; if (!k) return undefined;
  return (leads || []).find(l => l.id !== rec.id && checkPhone(l.phone).key === k && String(l.productId || '') === String(rec.productId || ''));
}

export const COMPANY_SIZES = ['1-100', '100-500', '500-1000', '1000+'];
// Client Type (category) follows company size: A+ 1000+ staff, A 500-1000, B 100-500, C below 100. The list is editable in Administration -> CRM Setup.
export const SIZE_TYPE: Record<string, string> = { '1000+': 'A+', '500-1000': 'A', '100-500': 'B', '1-100': 'C' };
export const DEFAULT_CLIENT_TYPES = [
  { id: 'A+', desc: '1000+ employees' }, { id: 'A', desc: '500 to 1000 employees' }, { id: 'B', desc: '100 to 500 employees' }, { id: 'C', desc: 'Less than 100 employees' },
];
export const DEFAULT_INDUSTRIES = [
  'Information Technology and Software', 'IT-enabled Services and BPO', 'Banking and Financial Services', 'Insurance', 'Manufacturing (general)',
  'Automobiles and Auto Components', 'Pharmaceuticals and Life Sciences', 'Healthcare and Hospitals', 'FMCG and Consumer Goods', 'Retail and E-commerce',
  'Textiles and Apparel', 'Gems and Jewellery', 'Construction and Real Estate', 'Infrastructure and Engineering', 'Oil, Gas, Power and Energy',
  'Telecom', 'Education and Training', 'Hospitality, Travel and Tourism', 'Logistics, Transport and Shipping', 'Agriculture and Food Processing', 'Other',
];
export const CRM_SETTINGS_KEY = 'crm:settings';
export const CRM_TRANSFERS_KEY = 'crm:transfers';
export const DEFAULT_REMINDERS = { deliveryDays: 90, deliveryOverdueDays: 7, keyAccountDays: 7, mouRenewalMonths: 1, loginPopup: true };
export type CrmSettings = { industries: string[]; clientTypes: { id: string; desc: string }[]; reminders: typeof DEFAULT_REMINDERS };
export const crmSettings = (admin: any): CrmSettings => {
  const v = admin?.[CRM_SETTINGS_KEY] || {};
  return {
    industries: Array.isArray(v.industries) && v.industries.length ? v.industries : DEFAULT_INDUSTRIES,
    clientTypes: Array.isArray(v.clientTypes) && v.clientTypes.length ? v.clientTypes : DEFAULT_CLIENT_TYPES,
    reminders: { ...DEFAULT_REMINDERS, ...(v.reminders || {}) },
  };
};
export const addDays = (iso: string, n: number): string => { if (!iso) return ''; const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// A lead is flagged "Duplicate lead" when an earlier lead has the same phone number (any product), the same email, or the same company name.
export function isDuplicateLead(leads: any[], rec: any): boolean {
  const nm = (x: any) => String(x ?? '').trim().toLowerCase();
  const pk = checkPhone(rec.phone).key;
  return (leads || []).some(l => {
    if (l.id === rec.id) return false;
    const earlier = String(l.createdAt || '') < String(rec.createdAt || '') || (String(l.createdAt || '') === String(rec.createdAt || '') && String(l.id) < String(rec.id));
    if (!earlier) return false;
    return (!!pk && checkPhone(l.phone).key === pk) || (!!nm(rec.email) && nm(l.email) === nm(rec.email)) || (!!nm(rec.name) && nm(l.name) === nm(rec.name));
  });
}

// ---------- Qualified lead -> Discovery opportunity (automatic) ----------
export function oppFromLead(lead: any, today: string, newId: (p: string) => string, product?: any) {
  let contact: any = null; let cid = lead.contactId || '';
  if (lead.contactName && !cid) {
    cid = newId('CON');
    contact = { id: cid, name: lead.contactName, designation: lead.designation || '', email: lead.email || '', phone: lead.phone || '', company: lead.name, leadId: lead.id, createdAt: today };
  }
  const opp = { id: newId('OPP'), name: `${lead.name} - Consulting`, company: lead.name, leadId: lead.id, industry: lead.industry || '', stage: 'Discovery', probability: STAGE_PROB.Discovery, monthlyFee: Number(lead.estValue) || 0, months: 12, billing: 'Monthly', owner: lead.owner || '', contactIds: cid ? [cid] : [], createdAt: today };
  if (product) {
    const a = applyProduct(product, lead.baseValue);
    Object.assign(opp, { productId: product.id, productName: product.name, baseValue: lead.baseValue || '', paymentTerms: a.paymentTerms, validityMonths: a.validityMonths, billing: a.billing, months: a.months, monthlyFee: Number(lead.estValue) || a.monthlyFee });
  }
  return { contact, opp, contactId: cid };
}

// ---------- Versioned documents (proposals, MoUs): append-only, newest version is the live one ----------
export type DocFile = { path: string; name: string; size?: number };
export function addDocVersion(rec: any, file: DocFile, meta: { at: string; by: string; note?: string }) {
  const versions = Array.isArray(rec.versions) ? rec.versions : [];
  const n = versions.length + 1;
  const v = { n, label: `v${n}`, file, at: meta.at, by: meta.by || '', note: (meta.note || '').trim() };
  return { ...rec, versions: [...versions, v], file, version: v.label };
}
