import { describe, it, expect } from 'vitest';
import * as S from '../shared';
import * as O from '../onsites';
import * as PR from '../products';
import { canSeePerson } from '../incentives';

describe('utilization bands', () => {
  it('Low below 90, Healthy 90-100, Busy >100-110, Overloaded >110', () => {
    expect(S.utilBand(0)).toBe('low');
    expect(S.utilBand(89)).toBe('low');
    expect(S.utilBand(90)).toBe('healthy');
    expect(S.utilBand(100)).toBe('healthy');
    expect(S.utilBand(101)).toBe('busy');
    expect(S.utilBand(110)).toBe('busy');
    expect(S.utilBand(111)).toBe('overloaded');
    expect(S.utilBand(150)).toBe('overloaded');
  });
});

describe('who appears in performance figures', () => {
  it('only active PMS members who are not L1', () => {
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L3', status: 'Active' })).toBe(true);
    expect(S.isPerfTracked({ dept: 'pms ', level: 'L4' })).toBe(true);
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L1', status: 'Active' })).toBe(false);
    expect(S.isPerfTracked({ dept: 'Management', level: 'L3', status: 'Active' })).toBe(false);
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L3', status: 'Suspended' })).toBe(false);
    expect(S.isPerfTracked({ dept: '', level: 'L3' })).toBe(false);
  });
});

describe('carry-forward approval', () => {
  it('needs approval only while Pending, and legacy items by the carrier level', () => {
    expect(S.carryNeedsApproval({ status: 'In Progress' })).toBe(false);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryApproval: { state: 'Pending' } })).toBe(true);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryApproval: { state: 'Approved' } })).toBe(false);
    const team = [{ name: 'Felix', level: 'L4' }, { name: 'Pradeep', level: 'L2' }];
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryForwards: [{ by: 'Felix' }] }, team)).toBe(true);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryForwards: [{ by: 'Pradeep' }] }, team)).toBe(false);
  });
});

describe('incentive visibility', () => {
  const admin: any = { designationHierarchyLevel: {} };
  const mk = (id: string, name: string, level: string) => ({ id, name, level, designation: 'x', status: 'Active' });
  const projects = [{ team: [{ name: 'A' }, { name: 'B' }] }, { team: [{ name: 'C' }] }];
  it('L4 sees only self; L3 sees teammates on shared projects; L1/L2 see everyone', () => {
    const l4 = mk('1', 'D', 'L4'), l3 = mk('2', 'A', 'L3'), l2 = mk('3', 'Z', 'L2'), l1 = mk('4', 'Y', 'L1');
    expect(canSeePerson(l4, 'd@x', mk('9', 'A', 'L3'), admin, projects)).toBe(false);
    expect(canSeePerson(l4, 'd@x', l4, admin, projects)).toBe(true);
    expect(canSeePerson(l3, 'a@x', mk('5', 'B', 'L4'), admin, projects)).toBe(true);
    expect(canSeePerson(l3, 'a@x', mk('6', 'C', 'L4'), admin, projects)).toBe(false);
    expect(canSeePerson(l2, 'z@x', mk('6', 'C', 'L4'), admin, projects)).toBe(true);
    expect(canSeePerson(l1, 'y@x', mk('6', 'C', 'L4'), admin, projects)).toBe(true);
  });
});

describe('onsites', () => {
  const projects: any[] = [
    { id: 'p1', name: 'Alpha', status: 'In Progress', team: [{ name: 'Ann', level: 'L3' }, { name: 'Boss', level: 'L1' }] },
    { id: 'p2', name: 'Beta', status: 'In Progress', team: [{ name: 'Ann', level: 'L3' }] },
  ];
  const day = (s: string) => ({ id: 'a' + s, date: s, activity: 'x', onsite: 'Onsite' });
  const plan = { p1: { '2026-12': { confirmStatus: 'Final', activities: [day('2026-12-03'), day('2026-12-04')] } }, p2: { '2026-12': { confirmStatus: 'Final', activities: [day('2026-12-04')] } } };
  const run = (admin: any) => O.computeOnsites(projects, plan, admin, ['2026-12']);

  it('shows no onsites for a plan that is not Final', () => {
    const draft = { p1: { '2026-12': { confirmStatus: 'Draft', activities: [day('2026-12-03')] } }, p2: { '2026-12': { confirmStatus: 'Pending Approval', activities: [day('2026-12-04')] } }, p3: { '2026-12': { activities: [day('2026-12-05')] } } };
    expect(O.computeOnsites(projects, draft, {}, ['2026-12']).entries).toEqual([]);
  });

  it('tags the project team minus L1 and flags one person on two projects the same day', () => {
    const r = run({});
    expect(r.entries.every((e: any) => e.person === 'Ann')).toBe(true);
    expect(r.conflicts.map((c: any) => c.date)).toEqual(['2026-12-04']);
  });
  it('"Neither" clears the conflict and drops both onsites that day', () => {
    const r = run({ [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: '', none: true } });
    expect(r.conflicts).toHaveLength(0);
    expect(r.entries.filter((e: any) => e.date === '2026-12-04')).toHaveLength(0);
  });
  it('confirming one project keeps only that one', () => {
    const r = run({ [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Beta' } });
    expect(r.conflicts).toHaveLength(0);
    expect(r.entries.filter((e: any) => e.date === '2026-12-04').map((e: any) => e.project)).toEqual(['Beta']);
  });
  it('counts planned vs actual vs not made vs pending', () => {
    const r = run({
      [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Alpha' },
      [O.visitKey('2026-12-03', 'Ann', 'Alpha')]: { date: '2026-12-03', person: 'Ann', project: 'Alpha', visited: true },
    });
    const st = O.monthStats(r, '2026-12', 'Ann', '2026-12-20');
    expect(st.actual).toBe(1);
    expect(st.pending).toBe(1);
    expect(st.notMade).toBe(0);
  });
  it('a date change keeps the original as planned and records the change', () => {
    const r = run({
      [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Alpha' },
      [O.changeKey('c1')]: { id: 'c1', type: 'date', person: 'Ann', project: 'Alpha', from: '2026-12-03', to: '2026-12-09', remark: 'client asked', at: '2026-12-02T00:00:00Z' },
    });
    expect(r.entries.some((e: any) => e.date === '2026-12-09' && e.project === 'Alpha')).toBe(true);
    expect(r.entries.some((e: any) => e.date === '2026-12-03')).toBe(false);
    expect(r.planned.some((e: any) => e.date === '2026-12-03')).toBe(true);
    expect(O.monthStats(r, '2026-12', 'Ann', '2026-12-20').changed).toHaveLength(1);
  });
});

describe('approval escalation', () => {
  it('stages by waiting time', () => {
    expect(S.escalationStage(2, 3)).toBe(0);
    expect(S.escalationStage(3, 3)).toBe(1);
    expect(S.escalationStage(6, 3)).toBe(2);
    expect(S.escalationStage(9, 0)).toBe(0);
    expect(S.escalationStage(null, 3)).toBe(0);
  });
  it('can be switched off', () => {
    expect(S.escalationAfterDays({ approvalEscalation: { enabled: false } })).toBe(0);
    expect(S.escalationAfterDays({})).toBe(3);
  });
});

import * as C from '../crm';
describe('crm', () => {
  it('works out months and end dates', () => {
    expect(C.monthsBetween('2026-01-01', '2026-07-01')).toBe(6);
    expect(C.addMonths('2026-01-31', 1).startsWith('2026-0')).toBe(true);
    expect(C.monthsBetween('', '2026-07-01')).toBe(0);
  });
  it('weights deal value by probability', () => {
    expect(C.dealValue({ monthlyFee: 100000, months: 6 })).toBe(600000);
    expect(C.weightedValue({ monthlyFee: 100000, months: 6, probability: 50 })).toBe(300000);
  });
  it('blocks a push without a unique MoU number', () => {
    expect(C.pushBlockers({}, '', [])).toMatch(/required/);
    expect(C.pushBlockers({}, 'mou-1', ['MOU-1'])).toMatch(/already used/);
    expect(C.pushBlockers({}, 'MOU-2', ['MOU-1'])).toBe('');
  });
  it('builds a project from the deal', () => {
    const p = C.buildProjectFromDeal({
      opp: { name: 'HR roll-out', category: 'HR Consulting', monthlyFee: 200000, months: 6 },
      client: { name: 'Acme', industry: 'Retail', location: 'Kochi', website: 'acme.com', software: ['Tally'], ownerContactId: 'c2' },
      contacts: [{ id: 'c1', name: 'A', email: 'a@x.com' }, { id: 'c2', name: 'B', email: 'b@x.com' }],
      mouNo: ' MOU-9 ', defaults: { today: '2026-12-14', engagement: 'Fixed Scope' }, key: 'KEY-1',
    });
    expect(p.id).toBe('MOU-9'); expect(p.client).toBe('Acme'); expect(p.consultingCategory).toBe('HR Consulting');
    expect(p.monthlyFee).toBe(200000); expect(p.end).toBe('2027-06-14');
    expect(p.clients.map((c: any) => c.owner)).toEqual([false, true]);
    expect(p.status).toBe('Yet to Start');
  });
});

describe('crm lead import', () => {
  const opts = (existing: any[] = []) => { let n = 0; return { owners: ['Mobin', 'Anu'], locations: C.DEFAULT_LOCATIONS, existing, today: '2026-12-14', newId: () => 'L' + (++n) }; };
  it('has 14 Kerala districts plus Karnataka and Tamil Nadu', () => {
    expect(C.KERALA_DISTRICTS.length).toBe(14);
    expect(C.DEFAULT_LOCATIONS).toEqual(expect.arrayContaining(['Karnataka', 'Tamil Nadu', 'Wayanad', 'Kasaragod']));
    expect(C.DEFAULT_LOCATIONS.length).toBe(16);
  });
  it('reads rows, matches owner and location, flags the rest', () => {
    const rows = [['Company', 'Contact', 'Email', 'Location', 'Owner', 'Stage', 'Fee'],
      ['Acme', 'Ravi', 'r@acme.com', 'ernakulam', 'mobin', 'qualified', '₹1,50,000'],
      ['Beta', '', '', 'Mumbai', 'Zed', 'Weird', ''],
      ['', 'x', '', '', '', '', ''],
      ['Acme dup', 'Ravi', 'R@ACME.com', '', '', '', '']];
    const r = C.parseLeadRows(rows, opts());
    expect(r.ready.length).toBe(2);
    expect(r.ready[0]).toMatchObject({ name: 'Acme', location: 'Ernakulam', owner: 'Mobin', stage: 'Qualified', estValue: 150000 });
    expect(r.ready[1]).toMatchObject({ stage: 'New', location: '', owner: '' });
    expect(r.ready[1].notes).toMatch(/Mumbai/);
    expect(r.skipped.map(s => s.row)).toEqual([4, 5]);
    expect(r.warnings.length).toBe(3);
  });
  it('skips leads that already exist and needs a Company column', () => {
    expect(C.parseLeadRows([['Company', 'Email'], ['Acme', 'a@a.com']], opts([{ name: 'X', email: 'A@a.com' }])).skipped.length).toBe(1);
    expect(C.parseLeadRows([['Foo'], ['bar']], opts()).skipped[0].reason).toMatch(/Company/);
  });
});

describe('crm auto opportunity and versions', () => {
  let n = 0; const id = (p: string) => p + (++n);
  it('creates a Discovery opportunity and contact from a qualified lead', () => {
    const r = C.oppFromLead({ id: 'L1', name: 'Acme', contactName: 'Ravi', email: 'r@a.com', estValue: '150000', owner: 'Anu' }, '2026-12-14', id);
    expect(r.opp).toMatchObject({ stage: 'Discovery', leadId: 'L1', monthlyFee: 150000, owner: 'Anu', company: 'Acme' });
    expect(r.contact?.name).toBe('Ravi');
    expect(r.opp.contactIds).toEqual([r.contactId]);
    expect(C.oppFromLead({ id: 'L2', name: 'B' }, 'x', id).contact).toBeNull();
  });
  it('adds versions without losing old ones; latest becomes the live file', () => {
    const a = C.addDocVersion({ id: 'P1' }, { path: 'a', name: 'a.pdf' }, { at: '2026-12-14T10:00:00Z', by: 'Abin' });
    const b = C.addDocVersion(a, { path: 'b', name: 'b.pdf' }, { at: '2026-12-15T10:00:00Z', by: 'Abin', note: ' revised ' });
    expect(b.versions.map((v: any) => v.label)).toEqual(['v1', 'v2']);
    expect(b.file.path).toBe('b'); expect(b.version).toBe('v2'); expect(b.versions[0].file.path).toBe('a'); expect(b.versions[1].note).toBe('revised');
  });
});

describe('crm event reminders', () => {
  const admin = { crmreminders: [
    { id: 'E1', title: 'Call Acme', date: '2026-12-15', time: '10:30 AM', attendees: ['a@x.com', 'B@x.com'] },
    { id: 'E2', title: 'Review', date: '2026-12-14', attendees: ['b@x.com'] },
    { id: 'E3', title: 'Later', date: '2026-12-20', attendees: ['b@x.com'] },
    { id: 'E4', title: 'Done one', date: '2026-12-14', attendees: ['b@x.com'], done: true },
  ] };
  it('shows today and tomorrow only, for tagged people only, today first', () => {
    const r = S.crmEventReminders(admin, 'b@x.com', '2026-12-14');
    expect(r.map(x => [x.eventId, x.kind])).toEqual([['E2', 'today'], ['E1', 'tomorrow']]);
    expect(S.crmEventReminders(admin, 'a@x.com', '2026-12-14').map(x => x.eventId)).toEqual(['E1']);
    expect(S.crmEventReminders(admin, 'z@x.com', '2026-12-14')).toEqual([]);
  });
  it('adds days across month ends', () => { expect(S.addDaysISO('2026-12-31', 1)).toBe('2027-01-01'); });
});

describe('products catalogue', () => {
  const P = (o: any = {}) => ({ ...PR.blankProduct('P1'), name: 'GST filing', amount: 5000, ...o });
  it('summarises price, validity and payment terms', () => {
    expect(PR.priceSummary(P())).toBe('₹5,000');
    expect(PR.priceSummary(P({ model: 'Retainer', billingCycle: 'Quarterly' }))).toBe('₹5,000 per quarter');
    expect(PR.priceSummary(P({ pricingType: '% fee', percent: 2.5, percentBase: 'Funds raised' }))).toBe('2.5% of funds raised');
    expect(PR.validitySummary(P({ validityMonths: 12 }))).toBe('12 months'); expect(PR.validitySummary(P())).toBe('No expiry');
    expect(PR.paymentSummary(P({ paymentType: 'Part advance', advancePct: 40 }))).toBe('40% advance, balance after service');
  });
  it('validates required fields and duplicates', () => {
    expect(PR.validateProduct(P(), [])).toBe('');
    expect(PR.validateProduct(P({ name: ' ' }), [])).toMatch(/name/);
    expect(PR.validateProduct(P({ amount: '' }), [])).toMatch(/price/);
    expect(PR.validateProduct(P({ pricingType: '% fee', percent: 120 }), [])).toMatch(/percentage/);
    expect(PR.validateProduct(P({ paymentType: 'Part advance', advancePct: 100 }), [])).toMatch(/advance/);
    expect(PR.validateProduct(P(), [{ ...P(), id: 'P2', name: 'gst FILING' }])).toMatch(/already exists/);
  });
});

describe('products by department and service', () => {
  const base = PR.blankProduct('P');
  it('puts old products under PMS, or Staffing for staffing-type, using the old category as the service', () => {
    expect(PR.productDept({ ...base, kind: 'Service', category: 'Audit' })).toBe('PMS');
    expect(PR.productService({ ...base, category: 'Audit' })).toBe('Audit');
    expect(PR.productDept({ ...base, kind: 'Staffing' })).toBe('Staffing');
    expect(PR.productService({ ...base, kind: 'Staffing' })).toBe('Contract Staffing');
    expect(PR.productDept({ ...base, dept: 'HPO' })).toBe('HPO');
    expect(PR.productService({ ...base, dept: 'HPO' })).toBe('Recruitment Services');
  });
  it('lists services: PMS from Project Settings, others from their own list with one default each', () => {
    expect(PR.servicesFor('PMS', undefined, ['Audit', 'Business Plan'])).toEqual(['Audit', 'Business Plan']);
    expect(PR.servicesFor('Staffing', undefined, [])).toEqual(['Contract Staffing']);
    expect(PR.servicesFor('HPO', {}, [])).toEqual(['Recruitment Services']);
    expect(PR.servicesFor('HPO', { HPO: ['Recruitment Services', 'Executive Search'] }, [])).toEqual(['Recruitment Services', 'Executive Search']);
    expect(PR.servicesFor('HPO', { HPO: [] }, [])).toEqual([]);
  });
  it('keeps kind Staffing only for the Staffing department', () => {
    expect(PR.kindFor('Staffing', 'Service')).toBe('Staffing');
    expect(PR.kindFor('HPO', 'Staffing')).toBe('Service');
    expect(PR.kindFor('PMS', 'Product')).toBe('Product');
  });
});

describe('service details', () => {
  it('needs a name, and a new name must be unique in the department (any case)', () => {
    expect(PR.validateService(' ', [], true)).toMatch(/name/);
    expect(PR.validateService('audit', ['Audit', 'Business Plan'], true)).toMatch(/already exists/);
    expect(PR.validateService('Audit', ['Audit'], false)).toBe('');
    expect(PR.validateService('Executive Search', ['Recruitment Services'], true)).toBe('');
  });
  it('keys details by department and name, blank form is active', () => {
    expect(PR.serviceInfoKey('HPO', 'Recruitment Services')).toBe('HPO|Recruitment Services');
    expect(PR.blankServiceInfo()).toMatchObject({ active: true, description: '', owner: '' });
  });
});

describe('product mapping for the BD team', () => {
  const base = PR.blankProduct('P');
  const prods = [{ ...base, id: 'a', name: 'Audit Pack' }, { ...base, id: 'b', name: 'Site staff', dept: 'Staffing' }, { ...base, id: 'c', name: 'Old', active: false }];
  const admin: any = { productMap: { 'bd@x.com': ['a', 'b', 'c'] } };
  it('reads a person\'s mapped products by lower-case email, empty when none', () => {
    expect(PR.mappedProductIds(admin, 'BD@x.com')).toEqual(['a', 'b', 'c']);
    expect(PR.mappedProductIds(admin, 'other@x.com')).toEqual([]);
    expect(PR.mappedProductIds({}, 'bd@x.com')).toEqual([]);
  });
  it('L1 is not limited; others get only their mapped set', () => {
    expect(PR.allowedProductSet(admin, 'bd@x.com', true)).toBeNull();
    expect([...(PR.allowedProductSet(admin, 'bd@x.com', false) as Set<string>)]).toEqual(['a', 'b', 'c']);
    expect([...(PR.allowedProductSet(admin, 'other@x.com', false) as Set<string>)]).toEqual([]);
  });
  it('the picker lists active mapped products, plus the one already on the record', () => {
    expect(PR.pickableProducts(prods, new Set(['a', 'c']), undefined).map(p => p.id)).toEqual(['a']);
    expect(PR.pickableProducts(prods, new Set(['a']), 'b').map(p => p.id)).toEqual(['a', 'b']);
    expect(PR.pickableProducts(prods, new Set(), undefined)).toEqual([]);
    expect(PR.pickableProducts(prods, null, undefined).map(p => p.id)).toEqual(['a', 'b']);
  });
});

describe('product pricing applied to deals', () => {
  const base = PR.blankProduct('P');
  it('fixed one-time and retainer', () => {
    expect(PR.applyProduct({ ...base, amount: 50000 })).toMatchObject({ monthlyFee: 50000, months: 1, billing: 'One Time', total: 50000 });
    expect(PR.applyProduct({ ...base, amount: 30000, model: 'Retainer', billingCycle: 'Quarterly', minMonths: 6 })).toMatchObject({ monthlyFee: 10000, months: 6, billing: 'Monthly', total: 60000 });
    expect(PR.applyProduct({ ...base, amount: 10000, model: 'Retainer' })).toMatchObject({ months: 12, total: 120000 });
  });
  it('% fee needs a base amount', () => {
    const p = { ...base, pricingType: '% fee', percent: 2, percentBase: 'Funds raised' };
    expect(PR.applyProduct(p, '')).toMatchObject({ missingBase: true, monthlyFee: 0 });
    expect(PR.applyProduct(p, 5000000)).toMatchObject({ missingBase: false, monthlyFee: 100000, total: 100000 });
  });
  it('lead to opportunity carries the product price', () => {
    const prod = { ...base, id: 'PRD1', name: 'Retainer A', amount: 20000, model: 'Retainer', minMonths: 6, paymentType: 'Advance' };
    const r = C.oppFromLead({ id: 'L9', name: 'Z', estValue: 20000, productId: 'PRD1' }, 'd', (p: string) => p + 'x', prod);
    expect(r.opp).toMatchObject({ productId: 'PRD1', monthlyFee: 20000, months: 6, billing: 'Monthly', paymentTerms: 'Full advance' });
  });
});

describe('CRM roles', () => {
  const admin: any = {
    designationLevel: { Boss: 'Super Admin', BD: 'Officer', HR: 'Officer', Accounts: 'Officer', Associate: 'Officer', 'Project Head': 'Manager' },
    designationHierarchyLevel: { 'Project Head': 'L2', Associate: 'L4', BD: 'L3', HR: 'L5', Accounts: 'L5', Boss: 'L1' },
    users: [
      { email: 'boss@x.com', designation: 'Boss', status: 'Active', type: 'Staff' }, { email: 'bd@x.com', designation: 'BD', status: 'Active', type: 'Staff' },
      { email: 'hr@x.com', designation: 'hr', status: 'Active', type: 'Staff' }, { email: 'ph@x.com', designation: 'Project Head', status: 'Active', type: 'Staff' },
      { email: 'as@x.com', designation: 'Associate', status: 'Active', type: 'Staff' }, { email: 'off@x.com', designation: 'BD', status: 'Inactive', type: 'Staff' },
      { email: 'cl@x.com', designation: 'BD', status: 'Active', type: 'Client' },
    ],
  };
  it('defaults: Super Admin full; BD, HR, Accounts and L1/L2 view everything; others none', () => {
    const f = (e: string, s = 'leads') => S.crmRight(e, admin, s);
    expect(f('boss@x.com')).toBe('Full'); expect(f('bd@x.com')).toBe('View'); expect(f('hr@x.com', 'mous')).toBe('View'); expect(f('ph@x.com', 'dashboard')).toBe('View');
    expect(f('as@x.com')).toBe('None'); expect(f('off@x.com')).toBe('None'); expect(f('cl@x.com')).toBe('None'); expect(f('nobody@x.com')).toBe('None');
    expect(S.crmCanPush('bd@x.com', admin)).toBe(false); expect(S.crmCanPush('boss@x.com', admin)).toBe(true);
  });
  it('saved rules: per section rights, best of designation and level, push switch', () => {
    const rules = [
      { kind: 'designation', name: 'BD', rights: { ...S.crmRuleRights('View'), leads: 'Full', opps: 'Edit' }, push: true },
      { kind: 'level', name: 'L3', rights: { ...S.crmRuleRights('None'), mous: 'Edit' }, push: false },
      { kind: 'designation', name: 'Associate', rights: { ...S.crmRuleRights('None'), calendar: 'Edit' }, push: false },
    ];
    const a2 = { ...admin, crmAccess: { rules } };
    expect(S.crmRight('bd@x.com', a2, 'leads')).toBe('Full'); expect(S.crmRight('bd@x.com', a2, 'opps')).toBe('Edit'); expect(S.crmRight('bd@x.com', a2, 'mous')).toBe('Edit');
    expect(S.crmRight('bd@x.com', a2, 'contacts')).toBe('View'); expect(S.crmCanPush('bd@x.com', a2)).toBe(true);
    expect(S.crmRight('as@x.com', a2, 'calendar')).toBe('Edit'); expect(S.crmRight('as@x.com', a2, 'leads')).toBe('None');
    expect(S.crmRight('ph@x.com', a2, 'leads')).toBe('None'); expect(S.crmCan('as@x.com', a2, 'calendar', 'View')).toBe(true); expect(S.crmAnyAccess('ph@x.com', a2)).toBe(false);
    expect(S.crmSectionOfKey('crm:events')).toBe('calendar'); expect(S.crmSectionOfKey('crm:locations')).toBe('leads');
  });
});


describe('CRM calendar status and replies', () => {
  it('maps status and old done flag', () => {
    expect(S.crmEventStatus({})).toBe('Upcoming');
    expect(S.crmEventStatus({ done: true })).toBe('Completed');
    expect(S.crmEventStatus({ status: 'Cancelled' })).toBe('Cancelled');
    expect(S.CRM_EVENT_STATUS.Completed.strike && S.CRM_EVENT_STATUS.Cancelled.strike && S.CRM_EVENT_STATUS.Rescheduled.strike).toBe(true);
    expect(S.CRM_EVENT_STATUS.Upcoming.strike).toBe(false);
  });
  it('asks for confirmation only after the end time, only for upcoming events with an end time', () => {
    const e = { date: '2026-12-14', endTime: '11:00', status: 'Upcoming' };
    expect(S.crmEventNeedsConfirm(e, new Date('2026-12-14T10:59:00'))).toBe(false);
    expect(S.crmEventNeedsConfirm(e, new Date('2026-12-14T11:00:00'))).toBe(true);
    expect(S.crmEventNeedsConfirm({ ...e, status: 'Completed' }, new Date('2026-12-15T09:00:00'))).toBe(false);
    expect(S.crmEventNeedsConfirm({ date: '2026-12-01', time: '10 AM' }, new Date('2026-12-15T09:00:00'))).toBe(false);
  });
  it('formats times, builds reply keys and finds replies', () => {
    expect(S.fmtClock('13:05')).toBe('1:05 PM'); expect(S.fmtClock('00:30')).toBe('12:30 AM');
    expect(S.crmEventTimeText({ startTime: '10:00', endTime: '11:30' })).toBe('10:00 AM – 11:30 AM');
    expect(S.crmRsvpKey('EVT-1', 'A@x.com')).toBe('crmrsvp:EVT-1:a@x.com');
    const admin = { 'crmrsvp:EVT-1:a@x.com': { answer: 'Yes' }, 'crmrsvp:EVT-2:a@x.com': { answer: 'No' } };
    expect(Object.keys(S.crmRsvpMap(admin, 'EVT-1'))).toEqual(['a@x.com']);
  });
  it('notifies everyone else when someone replies', () => {
    const patched: any[] = [], notes: any[] = [];
    S.respondToCrmEvent({ patchAdmin: (k: string, v: any) => patched.push([k, v]), addNotification: (n: any) => notes.push(n) },
      { id: 'EVT-1', title: 'Call', date: '2026-12-20', startTime: '10:00', owner: 'boss@x.com', attendees: ['a@x.com', 'b@x.com'] }, 'Maybe', { email: 'A@x.com', name: 'Asha' });
    expect(patched[0][0]).toBe('crmrsvp:EVT-1:a@x.com'); expect(patched[0][1].answer).toBe('Maybe');
    expect(notes[0].forEmails.sort()).toEqual(['b@x.com', 'boss@x.com']); expect(notes[0].message).toContain('Asha replied Maybe');
  });
});
