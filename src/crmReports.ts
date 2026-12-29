// CRM Reports: the data rules behind the page. Every CRM list is a "source"; a report is just a choice of
// source + group by + split by + measure + period + filters, so any combination can be built.
import * as C from './crm';

export type SourceId = 'leads' | 'opps' | 'contacts' | 'clients' | 'proposals' | 'mous' | 'events';
export type Dim = { id: string; label: string; get: (r: any) => string; order?: string[] };
export type Measure = { id: string; label: string; money?: boolean; percent?: boolean; calc: (rows: any[]) => number };
export type Column = { label: string; get: (r: any) => string | number; money?: boolean };
export type DateField = { id: string; label: string };
export type Source = { id: SourceId; label: string; noun: string; section: string; rows: any[]; dims: Dim[]; measures: Measure[]; dates: DateField[]; columns: Column[] };

export type CrmData = {
  leads: any[]; opps: any[]; contacts: any[]; clients: any[]; proposals: any[]; mous: any[]; events: any[];
  nameOf?: (email: string) => string; eventStatus?: (e: any) => string;
};

export type Config = {
  source: SourceId; group: string; split: string; measure: string;
  dateField: string; period: string; from: string; to: string;
  filters: { dim: string; value: string }[];
};

export const BLANK = 'Not set';
export const OTHER = 'Other values';
const s = (v: any) => (String(v ?? '').trim() || BLANK);
const n = (v: any) => Number(v) || 0;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const validDate = (iso: any) => /^\d{4}-\d{2}-\d{2}/.test(String(iso || ''));

// Indian financial year: April to March.
export const fyStart = (iso: string) => Number(iso.slice(0, 4)) - (Number(iso.slice(5, 7)) < 4 ? 1 : 0);
export const fyLabel = (iso: string) => { const y = fyStart(iso); return `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
export const monthLabel = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const quarterLabel = (iso: string) => `${fyLabel(iso)} Q${Math.floor(((Number(iso.slice(5, 7)) + 8) % 12) / 3) + 1}`;

export const TIME_DIMS = ['month', 'quarter', 'year'];
const timeDims = (dateField: string): Dim[] => [
  { id: 'month', label: 'Month', get: r => validDate(r[dateField]) ? monthLabel(r[dateField]) : BLANK },
  { id: 'quarter', label: 'Quarter (Apr-Mar)', get: r => validDate(r[dateField]) ? quarterLabel(r[dateField]) : BLANK },
  { id: 'year', label: 'Financial year', get: r => validDate(r[dateField]) ? fyLabel(r[dateField]) : BLANK },
];

const count = (label = 'Count'): Measure => ({ id: 'count', label, calc: rows => rows.length });
const sum = (id: string, label: string, get: (r: any) => number): Measure => ({ id, label, money: true, calc: rows => Math.round(rows.reduce((a, r) => a + get(r), 0)) });
const avg = (id: string, label: string, get: (r: any) => number): Measure => ({ id, label, money: true, calc: rows => rows.length ? Math.round(rows.reduce((a, r) => a + get(r), 0) / rows.length) : 0 });
const share = (id: string, label: string, hit: (r: any) => boolean, base: (r: any) => boolean = () => true): Measure =>
  ({ id, label, percent: true, calc: rows => { const b = rows.filter(base); return b.length ? Math.round(100 * b.filter(hit).length / b.length) : 0; } });

const dim = (id: string, label: string, get: (r: any) => any, order?: string[]): Dim => ({ id, label, get: r => s(get(r)), order });
const col = (label: string, get: (r: any) => any, money?: boolean): Column => ({ label, get: r => money ? n(get(r)) : String(get(r) ?? ''), money });
const fmtDate = (iso: any) => validDate(iso) ? String(iso).slice(0, 10).split('-').reverse().join('/') : '';

// Builds every source, with lookups between lists already joined in. `dateField` picks the date that
// drives the period filter and the month/quarter/year groupings for the chosen source.
export function buildSources(d: CrmData, dateFor: Partial<Record<SourceId, string>> = {}): Record<SourceId, Source> {
  const byId = (l: any[]) => new Map((l || []).map(x => [x.id, x]));
  const oppBy = byId(d.opps); const clientBy = byId(d.clients); const leadBy = byId(d.leads);
  const name = (e: string) => (d.nameOf ? d.nameOf(e) : e);

  // An opportunity carries its lead's source and location, so deals can be reported by them too.
  const opps = (d.opps || []).map(o => { const l: any = leadBy.get(o.leadId) || {}; return { ...o, _source: l.source, _location: l.location, _client: (clientBy.get(o.clientId) as any)?.name }; });
  const fromOpp = (r: any) => { const o: any = oppBy.get(r.oppId) || {}; const l: any = leadBy.get(o.leadId) || {};
    return { ...r, _opp: o.name, _company: o.company, _owner: o.owner, _industry: o.industry, _stage: o.stage, _product: o.productName, _service: o.category, _source: l.source, _location: l.location }; };
  const wonBy = new Map<string, number>();
  (d.opps || []).filter(o => o.projectId && o.clientId).forEach(o => wonBy.set(o.clientId, (wonBy.get(o.clientId) || 0) + n(o.monthlyFee)));
  const clients = (d.clients || []).map(c => ({ ...c, _fee: wonBy.get(c.id) || 0, _deals: (d.opps || []).filter(o => o.clientId === c.id).length }));
  const contacts = (d.contacts || []).map(c => ({ ...c, _client: (clientBy.get(c.clientId) as any)?.name }));
  const events = (d.events || []).map(e => { const o: any = oppBy.get(e.oppId) || {}; return { ...e, _status: d.eventStatus ? d.eventStatus(e) : e.status, _owner: e.owner ? name(e.owner) : '', _opp: o.name, _company: o.company }; });

  const make = (id: SourceId, label: string, noun: string, section: string, rows: any[], dates: DateField[], dims: Dim[], measures: Measure[], columns: Column[]): Source => {
    const dateField = dates.some(x => x.id === dateFor[id]) ? dateFor[id]! : dates[0].id;
    return { id, label, noun, section, rows, dates, dims: [...dims, ...timeDims(dateField)], measures, columns };
  };

  return {
    leads: make('leads', 'Leads', 'leads', 'leads', d.leads || [], [{ id: 'createdAt', label: 'Added on' }],
      [dim('stage', 'Stage', r => r.stage, C.LEAD_STAGES), dim('source', 'Source', r => r.source), dim('owner', 'Lead owner', r => r.owner), dim('industry', 'Industry', r => r.industry),
        dim('location', 'Location', r => r.location), dim('product', 'Product', r => r.productName), dim('clientType', 'Client type', r => r.clientType), dim('companySize', 'Company size', r => r.companySize)],
      [count('Number of leads'), sum('estValue', 'Estimated monthly fee', r => n(r.estValue)), avg('avgValue', 'Average monthly fee', r => n(r.estValue)), share('qualified', 'Qualified %', r => r.stage === 'Qualified')],
      [col('Company', r => r.name), col('Contact', r => r.contactName), col('Phone', r => r.phone), col('Email', r => r.email), col('Stage', r => r.stage), col('Source', r => r.source), col('Owner', r => r.owner), col('Location', r => r.location), col('Monthly fee', r => r.estValue, true), col('Added on', r => fmtDate(r.createdAt))]),

    opps: make('opps', 'Opportunities', 'opportunities', 'opps', opps, [{ id: 'createdAt', label: 'Added on' }, { id: 'expectedClose', label: 'Expected close' }, { id: 'wonOn', label: 'Won on' }],
      [dim('stage', 'Stage', r => r.stage, C.OPP_STAGES), dim('owner', 'Deal owner', r => r.owner), dim('industry', 'Industry', r => r.industry), dim('service', 'Service', r => r.category), dim('product', 'Product', r => r.productName),
        dim('source', 'Lead source', r => r._source), dim('location', 'Location', r => r._location), dim('engagement', 'Engagement type', r => r.engagement), dim('clientType', 'Client type', r => r.clientType), dim('billing', 'Billing', r => r.billing), dim('lostReason', 'Lost reason', r => r.lostReason)],
      [count('Number of opportunities'), sum('value', 'Deal value', C.dealValue), sum('weighted', 'Weighted value', C.weightedValue), sum('fee', 'Monthly fee', r => n(r.monthlyFee)), avg('avgValue', 'Average deal value', C.dealValue),
        share('winRate', 'Win rate %', r => r.stage === 'Won', r => r.stage === 'Won' || r.stage === 'Lost')],
      [col('Opportunity', r => r.name), col('Company', r => r.company), col('Stage', r => r.stage), col('Owner', r => r.owner), col('Probability %', r => r.probability), col('Monthly fee', r => r.monthlyFee, true), col('Months', r => r.months), col('Deal value', C.dealValue, true), col('Expected close', r => fmtDate(r.expectedClose)), col('Won on', r => fmtDate(r.wonOn))]),

    contacts: make('contacts', 'Contacts', 'contacts', 'contacts', contacts, [{ id: 'createdAt', label: 'Added on' }],
      [dim('company', 'Company', r => r.company), dim('client', 'Client', r => r._client), dim('designation', 'Designation', r => r.designation),
        dim('hasEmail', 'Email on record', r => r.email ? 'Yes' : 'No'), dim('hasPhone', 'Phone on record', r => r.phone ? 'Yes' : 'No')],
      [count('Number of contacts')],
      [col('Name', r => r.name), col('Designation', r => r.designation), col('Company', r => r.company), col('Client', r => r._client), col('Phone', r => r.phone), col('Email', r => r.email), col('Added on', r => fmtDate(r.createdAt))]),

    clients: make('clients', 'Clients', 'clients', 'clients', clients, [{ id: 'createdAt', label: 'Added on' }],
      [dim('status', 'Status', r => r.status, ['Active', 'Inactive']), dim('industry', 'Industry', r => r.industry), dim('clientType', 'Client type', r => r.clientType), dim('location', 'Location', r => r.location),
        dim('keyAccount', 'Key account manager', r => r.keyAccount), dim('delivery', 'Delivery status', r => r.deliveryStatus), dim('client', 'Client', r => r.name)],
      [count('Number of clients'), sum('fee', 'Monthly fees won', r => r._fee), avg('avgFee', 'Average monthly fees', r => r._fee)],
      [col('Client', r => r.name), col('Industry', r => r.industry), col('Location', r => r.location), col('Status', r => r.status), col('Key account manager', r => r.keyAccount), col('Delivery', r => r.deliveryStatus), col('Deals', r => r._deals), col('Monthly fees won', r => r._fee, true), col('Added on', r => fmtDate(r.createdAt))]),

    proposals: make('proposals', 'Proposals', 'proposals', 'proposals', (d.proposals || []).map(fromOpp), [{ id: 'createdAt', label: 'Added on' }, { id: 'sentOn', label: 'Sent on' }, { id: 'validUntil', label: 'Valid until' }],
      [dim('status', 'Status', r => r.status, C.PROPOSAL_STATUS), dim('owner', 'Deal owner', r => r._owner), dim('company', 'Company', r => r._company), dim('industry', 'Industry', r => r._industry),
        dim('product', 'Product', r => r._product), dim('service', 'Service', r => r._service), dim('source', 'Lead source', r => r._source), dim('oppStage', 'Deal stage', r => r._stage, C.OPP_STAGES), dim('version', 'Version', r => r.version)],
      [count('Number of proposals'), sum('value', 'Proposal value', r => n(r.value)), avg('avgValue', 'Average value', r => n(r.value)), share('accepted', 'Acceptance rate %', r => r.status === 'Accepted', r => r.status === 'Accepted' || r.status === 'Rejected')],
      [col('Proposal', r => r.title), col('Company', r => r._company), col('Status', r => r.status), col('Owner', r => r._owner), col('Version', r => r.version), col('Value', r => r.value, true), col('Sent on', r => fmtDate(r.sentOn)), col('Valid until', r => fmtDate(r.validUntil))]),

    mous: make('mous', 'MoUs', 'MoUs', 'mous', (d.mous || []).map(fromOpp), [{ id: 'createdAt', label: 'Added on' }, { id: 'signedOn', label: 'Signed on' }, { id: 'startDate', label: 'Start date' }, { id: 'endDate', label: 'End date' }, { id: 'expiryDate', label: 'MoU expiry' }],
      [dim('status', 'Status', r => r.status, C.MOU_STATUS), dim('company', 'Company', r => r._company), dim('owner', 'Deal owner', r => r._owner), dim('keyAccount', 'Key account manager', r => r.keyAccount),
        dim('industry', 'Industry', r => r._industry), dim('product', 'Product', r => r._product), dim('billing', 'Billing', r => r.billing)],
      [count('Number of MoUs'), sum('fee', 'Monthly fee', r => n(r.monthlyFee)), avg('avgFee', 'Average monthly fee', r => n(r.monthlyFee))],
      [col('MoU No.', r => r.mouNo), col('Company', r => r._company), col('Status', r => r.status), col('Billing', r => r.billing), col('Monthly fee', r => r.monthlyFee, true), col('Signed on', r => fmtDate(r.signedOn)), col('Start', r => fmtDate(r.startDate)), col('End', r => fmtDate(r.endDate)), col('Expiry', r => fmtDate(r.expiryDate))]),

    events: make('events', 'Calendar activities', 'activities', 'calendar', events, [{ id: 'date', label: 'Activity date' }],
      [dim('type', 'Type', r => r.type, C.EVENT_TYPES), dim('status', 'Status', r => r._status), dim('owner', 'Owner', r => r._owner), dim('company', 'Company', r => r._company)],
      [count('Number of activities'), share('done', 'Completed %', r => r._status === 'Completed')],
      [col('Activity', r => r.title), col('Type', r => r.type), col('Date', r => fmtDate(r.date)), col('Status', r => r._status), col('Owner', r => r._owner), col('Opportunity', r => r._opp)]),
  };
}

export const PERIODS = [
  { id: 'all', label: 'All time' }, { id: 'thisMonth', label: 'This month' }, { id: 'lastMonth', label: 'Last month' }, { id: 'thisQuarter', label: 'This quarter' },
  { id: 'thisFy', label: 'This financial year' }, { id: 'lastFy', label: 'Last financial year' }, { id: 'last12', label: 'Last 12 months' }, { id: 'custom', label: 'Custom dates' },
];
const iso = (y: number, m: number, day: number) => new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
export function periodRange(period: string, today: string, from = '', to = ''): { from: string; to: string } {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)) - 1, f = fyStart(today);
  if (period === 'thisMonth') return { from: iso(y, m, 1), to: iso(y, m + 1, 0) };
  if (period === 'lastMonth') return { from: iso(y, m - 1, 1), to: iso(y, m, 0) };
  if (period === 'thisQuarter') { const q = m - (m % 3); return { from: iso(y, q, 1), to: iso(y, q + 3, 0) }; }
  if (period === 'thisFy') return { from: iso(f, 3, 1), to: iso(f + 1, 3, 0) };
  if (period === 'lastFy') return { from: iso(f - 1, 3, 1), to: iso(f, 3, 0) };
  if (period === 'last12') return { from: iso(y, m - 11, 1), to: iso(y, m + 1, 0) };
  if (period === 'custom') return { from, to };
  return { from: '', to: '' };
}

export function applyConfig(src: Source, cfg: Config, today: string): any[] {
  const { from, to } = periodRange(cfg.period, today, cfg.from, cfg.to);
  const dateField = src.dates.some(x => x.id === cfg.dateField) ? cfg.dateField : src.dates[0].id;
  return src.rows.filter(r => {
    if (from || to) {
      const v = String(r[dateField] || '').slice(0, 10);
      if (!v || (from && v < from) || (to && v > to)) return false;
    }
    // Several values picked on the same field mean "any of these"; different fields must all match.
    const fields = [...new Set(cfg.filters.map(x => x.dim))];
    return fields.every(f => { const d = src.dims.find(x => x.id === f); return !d || cfg.filters.some(x => x.dim === f && x.value === d.get(r)); });
  });
}

const timeKey = (label: string) => {
  if (label === BLANK) return '9999';
  const m = label.match(/^([A-Z][a-z]{2}) (\d{4})$/);
  return m ? `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}` : label;
};

export function valuesOf(rows: any[], d: Dim): string[] {
  const seen = [...new Set(rows.map(d.get))];
  if (TIME_DIMS.includes(d.id)) return seen.sort((a, b) => timeKey(a).localeCompare(timeKey(b)));
  const rank = (v: string) => { const i = d.order ? d.order.indexOf(v) : -1; return v === BLANK ? 1e6 : i < 0 ? 1e5 : i; };
  return seen.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

export type PivotRow = { key: string; total: number; cells: Record<string, number>; rows: any[] };
export type Pivot = { rows: PivotRow[]; columns: string[]; totals: Record<string, number>; total: number; folded: string[] };

// Rows = "group by" values, columns = "split by" values. At most `maxColumns` split columns; the rest fold into one.
export function pivot(data: any[], group: Dim, split: Dim | null, measure: Measure, maxColumns = 9): Pivot {
  let columns = split ? valuesOf(data, split) : [];
  let folded: string[] = [];
  if (split && columns.length > maxColumns) {
    const size = new Map<string, number>();
    data.forEach(r => size.set(split.get(r), (size.get(split.get(r)) || 0) + 1));
    const keep = new Set([...columns].sort((a, b) => size.get(b)! - size.get(a)!).slice(0, maxColumns - 1));
    folded = columns.filter(c => !keep.has(c));
    columns = [...columns.filter(c => keep.has(c)), OTHER];
  }
  const colOf = (r: any) => { const v = split!.get(r); return folded.includes(v) ? OTHER : v; };
  const bucket = (list: any[]) => Object.fromEntries(columns.map(c => [c, measure.calc(list.filter(r => colOf(r) === c))]));
  let rows: PivotRow[] = valuesOf(data, group).map(key => {
    const list = data.filter(r => group.get(r) === key);
    return { key, total: measure.calc(list), cells: split ? bucket(list) : {}, rows: list };
  });
  // Unordered categories read best biggest first; months and stages keep their natural order.
  if (!TIME_DIMS.includes(group.id) && !group.order) rows = rows.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
  return { rows, columns, folded, totals: split ? bucket(data) : {}, total: measure.calc(data) };
}

// ---- Scorecard: one row per owner / source / industry..., leads and deals side by side ----
export const SCORE_BY = [{ id: 'owner', label: 'Sales owner' }, { id: 'source', label: 'Lead source' }, { id: 'industry', label: 'Industry' }, { id: 'location', label: 'Location' }, { id: 'product', label: 'Product' }];
export function scorecard(leads: any[], opps: any[], leadSrc: Source, oppSrc: Source, by: string) {
  const ld = leadSrc.dims.find(d => d.id === by)!; const od = oppSrc.dims.find(d => d.id === by)!;
  const keys = [...new Set([...leads.map(ld.get), ...opps.map(od.get)])];
  return keys.map(key => {
    const l = leads.filter(r => ld.get(r) === key); const o = opps.filter(r => od.get(r) === key);
    const won = o.filter(x => x.stage === 'Won'); const lost = o.filter(x => x.stage === 'Lost'); const open = o.filter(C.openOpp);
    return {
      key, leads: l.length, qualified: l.filter(x => x.stage === 'Qualified').length, opps: o.length, open: open.length,
      pipeline: open.reduce((a, x) => a + C.dealValue(x), 0), won: won.length, lost: lost.length,
      wonValue: won.reduce((a, x) => a + C.dealValue(x), 0), winRate: won.length + lost.length ? Math.round(100 * won.length / (won.length + lost.length)) : null,
    };
  }).sort((a, b) => b.wonValue - a.wonValue || b.pipeline - a.pipeline || b.leads - a.leads);
}

// ---- Funnel: how far the leads in this period have travelled ----
export function funnel(leads: any[], opps: any[]) {
  const ids = new Set(leads.map(l => l.id));
  const mine = opps.filter(o => ids.has(o.leadId));
  const reached = (stages: string[]) => new Set(mine.filter(o => stages.includes(o.stage)).map(o => o.leadId)).size;
  const steps = [
    { label: 'Leads', count: leads.length },
    { label: 'Became an opportunity', count: new Set(mine.map(o => o.leadId)).size },
    { label: 'Reached proposal', count: reached(['Proposal', 'Negotiation', 'MoU', 'Won']) },
    { label: 'Reached negotiation', count: reached(['Negotiation', 'MoU', 'Won']) },
    { label: 'Reached MoU', count: reached(['MoU', 'Won']) },
    { label: 'Won', count: reached(['Won']) },
  ];
  return steps.map((x, i) => ({ ...x, ofAll: leads.length ? Math.round(100 * x.count / leads.length) : 0, ofPrev: i && steps[i - 1].count ? Math.round(100 * x.count / steps[i - 1].count) : (i ? 0 : 100) }));
}

// ---- The ready-made report list shown down the left, grouped like PMS Reports ----
export type Preset = { key: string; label: string; kind?: 'pivot' | 'funnel' | 'scorecard'; source: SourceId; group?: string; split?: string; measure?: string; dateField?: string; period?: string; by?: string; filters?: { dim: string; value: string }[] };
const p = (key: string, label: string, source: SourceId, group: string, extra: Partial<Preset> = {}): Preset => ({ key, label, source, group, ...extra });
export const CRM_REPORT_CATALOG: Record<string, Preset[]> = {
  'Executive Reports': [
    { key: 'funnel', label: 'Sales Funnel', kind: 'funnel', source: 'leads' },
    p('pipeline', 'Pipeline by Stage', 'opps', 'stage', { measure: 'value' }),
    p('wontrend', 'Won Deals Trend', 'opps', 'month', { measure: 'value', dateField: 'wonOn', period: 'last12', filters: [{ dim: 'stage', value: 'Won' }] }),
    p('forecast', 'Expected Closures', 'opps', 'month', { measure: 'weighted', dateField: 'expectedClose' }),
  ],
  'Performance Reports': [
    { key: 'sales', label: 'Sales Owner Scorecard', kind: 'scorecard', source: 'opps', by: 'owner' },
    { key: 'srcperf', label: 'Lead Source Performance', kind: 'scorecard', source: 'opps', by: 'source' },
    { key: 'indperf', label: 'Industry Performance', kind: 'scorecard', source: 'opps', by: 'industry' },
    { key: 'locperf', label: 'Location Performance', kind: 'scorecard', source: 'opps', by: 'location' },
    { key: 'prodperf', label: 'Product Performance', kind: 'scorecard', source: 'opps', by: 'product' },
  ],
  'Lead Reports': [
    p('leadstage', 'Leads by Stage', 'leads', 'stage'),
    p('leadsource', 'Leads by Source', 'leads', 'source', { split: 'stage' }),
    p('leadowner', 'Leads by Owner', 'leads', 'owner', { split: 'stage' }),
    p('leadind', 'Leads by Industry', 'leads', 'industry'),
    p('leadloc', 'Leads by Location', 'leads', 'location'),
    p('leadtrend', 'New Leads by Month', 'leads', 'month', { period: 'last12' }),
  ],
  'Opportunity Reports': [
    p('oppowner', 'Opportunities by Owner', 'opps', 'owner', { split: 'stage' }),
    p('oppsvc', 'Deal Value by Service', 'opps', 'service', { measure: 'value' }),
    p('oppind', 'Deal Value by Industry', 'opps', 'industry', { measure: 'value' }),
    p('winrate', 'Win Rate by Owner', 'opps', 'owner', { measure: 'winRate' }),
    p('lost', 'Lost Deal Reasons', 'opps', 'lostReason'),
  ],
  'Proposal & MoU Reports': [
    p('propstatus', 'Proposals by Status', 'proposals', 'status', { measure: 'value' }),
    p('propowner', 'Proposals by Owner', 'proposals', 'owner', { split: 'status' }),
    p('moustatus', 'MoUs by Status', 'mous', 'status'),
    p('mousigned', 'MoUs Signed by Month', 'mous', 'month', { measure: 'fee', dateField: 'signedOn', period: 'last12' }),
    p('mouexpiry', 'MoU Expiry Schedule', 'mous', 'month', { dateField: 'expiryDate' }),
  ],
  'Client & Contact Reports': [
    p('clientind', 'Clients by Industry', 'clients', 'industry', { split: 'status' }),
    p('clientfee', 'Monthly Fees by Client', 'clients', 'client', { measure: 'fee' }),
    p('clientam', 'Clients by Account Manager', 'clients', 'keyAccount'),
    p('clientdel', 'Client Delivery Status', 'clients', 'delivery'),
    p('contacts', 'Contacts by Company', 'contacts', 'company'),
  ],
  'Activity Reports': [
    p('acttype', 'Activities by Type', 'events', 'type', { split: 'status' }),
    p('actowner', 'Activities by Owner', 'events', 'owner', { split: 'status' }),
    p('acttrend', 'Activities by Month', 'events', 'month', { split: 'type', period: 'last12' }),
  ],
  'Custom Report': [p('custom', 'Build Your Own', 'leads', 'stage')],
};

export const configFor = (preset: Preset, src?: Source): Config => ({
  source: preset.source, group: preset.group || 'stage', split: preset.split || '', measure: preset.measure || 'count',
  dateField: preset.dateField || src?.dates[0].id || 'createdAt', period: preset.period || 'all', from: '', to: '', filters: preset.filters ? [...preset.filters] : [],
});
