import { describe, it, expect } from 'vitest';
import * as S from '../shared';
import * as T from '../staffing';
import * as DW from '../deptWork';

describe('Staffing roles', () => {
  const admin: any = {
    designationLevel: { Boss: 'Super Admin', Lead: 'Manager', 'Key Accounts': 'Officer', 'Project Head': 'Manager' },
    designationHierarchyLevel: { Boss: 'L1', Lead: 'L1', 'Project Head': 'L2', 'Key Accounts': 'L4' },
    users: [
      { email: 'boss@x.com', designation: 'Boss', status: 'Active', type: 'Staff' }, { email: 'lead@x.com', designation: 'Lead', status: 'Active', type: 'Staff' },
      { email: 'ph@x.com', designation: 'Project Head', status: 'Active', type: 'Staff' }, { email: 'ka@x.com', designation: 'Key Accounts', status: 'Active', type: 'Staff' },
      { email: 'cl@x.com', designation: 'Key Accounts', status: 'Active', type: 'Client' },
    ],
  };
  it('defaults: Super Admin full, L1 full, L2 view, everyone else none', () => {
    expect(S.staffRight('boss@x.com', admin, 'clients')).toBe('Full'); expect(S.staffRight('lead@x.com', admin, 'clients')).toBe('Full'); expect(S.staffRight('ph@x.com', admin, 'onboarding')).toBe('View');
    expect(S.staffRight('ka@x.com', admin, 'clients')).toBe('None'); expect(S.staffRight('cl@x.com', admin, 'clients')).toBe('None'); expect(S.staffAnyAccess('ka@x.com', admin)).toBe(false);
  });
  it('saved rules give rights per page and the best of designation and level', () => {
    const rules = [{ kind: 'designation', name: 'Key Accounts', rights: { clients: 'Edit', onboarding: 'View' }, push: false }, { kind: 'level', name: 'L1', rights: { clients: 'Full', onboarding: 'Full' }, push: false }];
    const a2 = { ...admin, staffAccess: { rules } };
    expect(S.staffRight('ka@x.com', a2, 'clients')).toBe('Edit'); expect(S.staffRight('ka@x.com', a2, 'onboarding')).toBe('View');
    expect(S.staffCan('ka@x.com', a2, 'clients', 'Edit')).toBe(true); expect(S.staffCan('ka@x.com', a2, 'clients', 'Full')).toBe(false);
    expect(S.staffRight('lead@x.com', a2, 'onboarding')).toBe('Full'); expect(S.staffRight('ph@x.com', a2, 'clients')).toBe('None');
    expect(S.staffSectionOfKey('staff:clients')).toBe('clients'); expect(S.staffSectionOfKey('staff:config')).toBe('onboarding'); expect(S.staffSectionOfKey('crm:leads')).toBe('');
  });
  it('only L1 or Super Admin counts as the onboarding approver', () => {
    expect(S.isL1('lead@x.com', admin)).toBe(true); expect(S.isL1('boss@x.com', admin)).toBe(true); expect(S.isL1('ph@x.com', admin)).toBe(false); expect(S.isL1('cl@x.com', admin)).toBe(false);
  });
});

describe('Staffing clients', () => {
  it('weekly counts are due until updated on or after this Monday', () => {
    expect(T.lastMonday('2026-12-14')).toBe('2026-12-14'); expect(T.lastMonday('2026-12-20')).toBe('2026-12-14'); expect(T.lastMonday('2026-12-13')).toBe('2026-12-07');
    const c = { status: 'Active', countsUpdatedOn: '2026-12-10' };
    expect(T.countsDue(c, '2026-12-14')).toBe(true); expect(T.countsDue({ ...c, countsUpdatedOn: '2026-12-14' }, '2026-12-17')).toBe(false);
    expect(T.countsDue({ status: 'Active' }, '2026-12-14')).toBe(true); expect(T.countsDue({ status: 'On hold' }, '2026-12-14')).toBe(false);
  });
  it('headcount totals and shortfall', () => {
    const c = { depts: [{ required: 10, deployed: 8 }, { required: 5, deployed: '' }, { required: '', deployed: 3 }] };
    expect(T.deptTotal(c, 'required')).toBe(15); expect(T.deptTotal(c, 'deployed')).toBe(11); expect(T.deptTotal({}, 'deployed')).toBe(0);
  });
  it('contract renewal warnings at 60 and 30 days, only for Active and On hold', () => {
    const f = (end: string, status = 'Active') => T.renewalState({ status, contractEnd: end }, '2026-12-14');
    expect(f('2027-03-01')).toBe(''); expect(f('2027-02-10')).toBe('d60'); expect(f('2027-01-10')).toBe('d30'); expect(f('2026-12-01')).toBe('ended');
    expect(f('2026-12-01', 'Contract ended')).toBe(''); expect(T.renewalState({ status: 'Active' }, '2026-12-14')).toBe('');
  });
  it('every status change needs a reason, and Active comes only from the L1 approval', () => {
    expect(T.statusChangeError('Active', 'On hold', '')).toMatch(/reason/); expect(T.statusChangeError('Active', 'On hold', 'Client paused work')).toBe('');
    expect(T.statusChangeError('Onboarding', 'Active', 'x')).toMatch(/L1/); expect(T.statusChangeError('Active', 'Onboarding', 'x')).toMatch(/Onboarding/);
    expect(T.statusChangeError('Active', 'Active', 'x')).toMatch(/already/); expect(T.statusChangeError('On hold', 'Active', 'Resumed')).toBe('');
  });
  it('fee and payroll cycle wording', () => {
    expect(T.feeSummary({ feeModel: T.FEE_MODELS[0], payrollPct: 8, otherPct: 4 })).toBe('8% of payroll cost, 4% on other payments');
    expect(T.feeSummary({ feeModel: T.FEE_MODELS[1], perWorkerFee: 1500 })).toBe('₹1,500 per worker per month'); expect(T.feeSummary({ feeModel: T.FEE_MODELS[0], payrollPct: '' })).toBe('Fee not set');
    expect(T.cycleLabel({ cycleFrom: 26, cycleTo: 25 })).toBe('26th to 25th'); expect(T.cycleLabel({})).toBe('—');
  });
  it('a won deal becomes an Onboarding client with the CRM details', () => {
    const c: any = T.staffClientFromDeal({ id: 'SCL-1', today: '2026-12-14', opp: { id: 'OPP-1', company: 'Acme Hospitals', startDate: '2027-01-01', endDate: '2027-12-31' }, lead: { location: 'Kochi, Kerala' }, contacts: [{ name: 'Ravi', phone: '99', email: 'r@a.com' }] });
    expect(c.status).toBe('Onboarding'); expect(c.name).toBe('Acme Hospitals'); expect(c.contractEnd).toBe('2027-12-31'); expect(c.sites[0].state).toBe('Kerala'); expect(c.contacts[0].name).toBe('Ravi'); expect(c.statusLog.length).toBe(1);
  });
});

describe('Staffing onboarding', () => {
  it('needs every required step done, then fee and payroll cycle, before it can go to L1', () => {
    const o: any = T.newOnboarding('SCL-1', T.DEFAULT_ONBOARDING_STEPS, '2026-12-14');
    const client = { feeModel: T.FEE_MODELS[0], payrollPct: 8, cycleFrom: 1, cycleTo: 30 };
    expect(T.onboardingState(o)).toBe('draft'); expect(T.stepsLeft(o)).toBe(T.DEFAULT_ONBOARDING_STEPS.filter(s => s.required).length); expect(T.submitError(o, client)).toMatch(/required step/);
    o.steps.forEach((s: any) => { s.status = 'Done'; });
    expect(T.submitError(o, client)).toBe(''); expect(T.submitError(o, { ...client, cycleFrom: '' })).toMatch(/payroll cycle/); expect(T.submitError(o, { ...client, payrollPct: '' })).toMatch(/fee/);
    expect(T.stepsProgress(o).done).toBe(T.stepsProgress(o).total);
    expect(T.onboardingState({ ...o, submittedOn: '2026-12-15' })).toBe('submitted'); expect(T.onboardingState({ ...o, submittedOn: '2026-12-15', approvedOn: '2026-12-16' })).toBe('approved');
  });
  it('optional steps do not block, overdue steps are counted', () => {
    const o: any = T.newOnboarding('SCL-1', [{ title: 'A', required: true }, { title: 'B', required: false }], '2026-12-14');
    o.steps[0].status = 'Done'; expect(T.stepsLeft(o)).toBe(0);
    o.steps[1].due = '2026-12-10'; expect(T.overdueSteps(o, '2026-12-14')).toBe(1); o.steps[1].status = 'Done'; expect(T.overdueSteps(o, '2026-12-14')).toBe(0);
  });
});

import * as T2 from '../staffing';
describe('staffing phases 2-4 helpers', () => {
  it('financial year runs April to March', () => {
    const m = T2.fyMonths(2026); expect(m[0]).toBe('2026-04'); expect(m[11]).toBe('2027-03'); expect(T2.fyStartOf('2027-02-10')).toBe(2026);
  });
  it('statutory dates fall in the next month', () => {
    const d = T2.statutoryDates('2026-11'); expect(d.start).toBe('2026-12-11'); expect(d.due).toBe('2026-12-15'); expect(d.mail).toBe('2026-12-16');
  });
  it('salary stays locked until client payment is received', () => {
    const p = T2.newPayroll('c1', '2026-11'); expect(T2.salaryLocked(p)).toBe(true);
    p.steps.paid.done = true; expect(T2.salaryLocked(p)).toBe(false);
  });
  it('invoice outstanding counts receipts and TDS', () => {
    const inv = { id: 'i1', total: 1000, date: '2026-11-01', clientId: 'c1', termsDays: 10 };
    const r = [{ invoiceId: 'i1', amount: 800, tds: 100 }];
    expect(T2.invoiceOutstanding(inv, r)).toBe(100);
    expect(T2.invoiceState(inv, r, {}, '2026-12-01')).toBe('Overdue');
    expect(T2.invoiceState(inv, [{ invoiceId: 'i1', amount: 900, tds: 100 }], {}, '2026-12-01')).toBe('Paid');
  });
  it('fixed per-worker fee ignores payroll percentage', () => {
    expect(T2.suggestFee({ feeModel: T2.FEE_MODELS[1], perWorkerFee: 500, otherPct: 5 }, 100000, 20000, 10)).toBe(5000);
  });
});

import * as SH from '../shared';
describe('staffing roles, flow and client report', () => {
  const admin: any = { users: [{ name: 'Sup', email: 's@x.com', status: 'Active', type: 'Staff', designation: 'Site Supervisor' }, { name: 'Boss', email: 'b@x.com', status: 'Active', type: 'Staff', designation: 'COO' }], designationLevel: {}, designationHierarchyLevel: { COO: 'L1' }, 'staff:clients': [{ id: 'C1', ownerEmail: '', flow: [{ role: 'L5', people: ['s@x.com'], duties: { visits: true } }] }, { id: 'C2', ownerEmail: '', flow: [] }], staffAccess: { rules: SH.STAFF_RECOMMENDED() } };
  it('site supervisor sees only the clients they are named on', () => {
    expect(SH.staffClientIds('s@x.com', admin)).toEqual(['C1']);
    expect(SH.staffRoleIds('s@x.com', admin)).toContain('L5');
    expect(SH.staffRight('s@x.com', admin, 'billing')).toBe('None'); expect(SH.staffRight('s@x.com', admin, 'visits')).toBe('Edit');
  });
  it('the COO sees all clients and everything', () => { expect(SH.staffClientIds('b@x.com', admin)).toBeNull(); expect(SH.staffRight('b@x.com', admin, 'report')).toBe('Full'); });
  it('flow defaults give each role its duties', () => { const f = T.normalizeFlow([]); expect(f.map(x => x.role)).toEqual(T.FLOW_ORDER); expect(f.find(x => x.role === 'L4')!.duties.payrollPrep).toBe(true); expect(f.find(x => x.role === 'L5')!.duties.payrollPrep).toBeFalsy(); });
  it('opening belongs to the month it was open in', () => { const o = { createdAt: '2026-10-05', closedOn: '2026-11-10' }; expect(T.openingInMonth(o, '2026-09')).toBe(false); expect(T.openingInMonth(o, '2026-11')).toBe(true); expect(T.openingInMonth(o, '2026-12')).toBe(false); });
  it('report state moves from none to complete', () => {
    expect(T.reportState(undefined)).toBe('none'); const r: any = { remarks: { L4: { text: 'a' } } }; expect(T.reportState(r)).toBe('partial');
    r.remarks.L3 = { text: 'b' }; r.remarks.L2 = { text: 'c' }; expect(T.reportState(r)).toBe('complete'); r.l1 = { ackOn: '2026-12-01' }; expect(T.reportState(r)).toBe('acknowledged');
  });
  it('builds a report with a shortfall flag', () => {
    const c: any = { id: 'C1', name: 'Acme', status: 'Active', depts: [{ id: 'D1', name: 'HK', required: 10, deployed: 8 }], headLog: [{ date: '2026-11-20', counts: { D1: 8 } }] };
    const r = T.buildClientReport({ client: c, month: '2026-11', today: '2026-12-14', openings: [], moves: [{ clientId: 'C1', deptId: 'D1', type: 'Joined', count: 2, date: '2026-11-03' }], visits: [], payrolls: [], invoices: [], receipts: [] });
    expect(r.headcount.closing).toBe(8); expect(r.headcount.shortfall).toBe(2); expect(r.headcount.joined).toBe(2); expect(r.flags.some(f => f.text.includes('Short of 2'))).toBe(true);
  });
});

describe('Ping group channels', () => {
  const u = (name: string, designation: string, extra: any = {}) => ({ name, email: name.toLowerCase() + '@x.com', designation, status: 'Active', type: 'Staff', ...extra });
  const admin: any = { users: [u('Sup', 'Site Supervisor'), u('Bd', 'BD Executive'), u('Hr', 'HRM'), u('Acc', 'Accounts'), u('Dev', 'Developer'), u('Cli', 'Staffing Lead', { type: 'Client' }), u('Gone', 'Staffing In-charge', { status: 'Inactive' })], staffAccess: { rules: SH.STAFF_RECOMMENDED() } };
  it('puts staffing designations in Team Staffing and BD designations in Team BD, with HRM and Accounts in both', () => {
    const vis = (id: string, n: string) => SH.pingGroupVisible(id, n.toLowerCase() + '@x.com', admin);
    expect(vis('__staffing__', 'Sup')).toBe(true); expect(vis('__bd__', 'Sup')).toBe(false);
    expect(vis('__bd__', 'Bd')).toBe(true); expect(vis('__staffing__', 'Bd')).toBe(false);
    ['Hr', 'Acc'].forEach(n => { expect(vis('__staffing__', n)).toBe(true); expect(vis('__bd__', n)).toBe(true); });
    expect(vis('__staffing__', 'Dev')).toBe(false); expect(vis('__bd__', 'Dev')).toBe(false);
  });
  it('leaves out clients and inactive users, and lists members once', () => {
    const names = SH.pingGroupMembers('__staffing__', admin).map((x: any) => x.name).sort();
    expect(names).toEqual(['Acc', 'Hr', 'Sup']);
  });
  it('treats the group ids as common channels', () => { expect(SH.isCommonChannel('__bd__')).toBe(true); expect(SH.isCommonChannel('__team__')).toBe(true); expect(SH.isCommonChannel('p1')).toBe(false); });
});

describe('Ping channel access rules', () => {
  const u = (name: string, designation: string) => ({ name, email: name.toLowerCase() + '@x.com', designation, status: 'Active', type: 'Staff' });
  const base: any = { users: [u('Dev', 'Developer'), u('Sup', 'Site Supervisor'), u('Pm', 'PM')], designationHierarchyLevel: {} };
  const R = (a: any, id: string, n: string) => SH.pingRight(id, n.toLowerCase() + '@x.com', a);
  it('Team PMS is open to all staff by default', () => { expect(R(base, '__team__', 'Dev')).toBe('Post'); });
  it('a saved list replaces the default and the best right wins', () => {
    const a = { ...base, pingAccess: { channels: { __team__: [{ kind: 'designation', name: 'PM', right: 'View' }, { kind: 'person', name: 'pm@x.com', right: 'Post' }, { kind: 'designation', name: 'Developer', right: 'View' }] } } };
    expect(R(a, '__team__', 'Pm')).toBe('Post'); expect(R(a, '__team__', 'Dev')).toBe('View'); expect(R(a, '__team__', 'Sup')).toBe('None');
    expect(SH.pingMembers('__team__', a).map((x: any) => x.name).sort()).toEqual(['Dev', 'Pm']);
  });
  it('an empty saved list shuts everyone but Super Admin out, and Reset brings the default back', () => {
    const a = { ...base, pingAccess: { channels: { __bd__: [] } } };
    expect(R(a, '__bd__', 'Dev')).toBe('None'); expect(SH.pingGroupVisible('__bd__', 'dev@x.com', a)).toBe(false);
    expect(SH.pingGroupVisible('p1', 'dev@x.com', a)).toBe(true);
  });
});

describe('Staffing client Ping channels', () => {
  const u = (name: string, designation: string) => ({ name, email: name.toLowerCase() + '@x.com', designation, status: 'Active', type: 'Staff' });
  const admin: any = { users: [u('Sup', 'Site Supervisor'), u('Hr', 'HRM'), u('Dev', 'Developer')], designationHierarchyLevel: {}, staffAccess: { rules: SH.STAFF_RECOMMENDED() },
    'staff:clients': [{ id: 'C1', name: 'Acme', status: 'Active', ownerEmail: '', flow: [{ role: 'L5', people: ['sup@x.com'], duties: {} }] }, { id: 'C2', name: 'Beta', status: 'Active', ownerEmail: '', flow: [] }, { id: 'C3', name: 'Old', status: 'Contract ended', ownerEmail: '', flow: [] }] };
  const names = (e: string) => SH.staffClientChannels(admin, e).map(c => c.name);
  it('every client gets a channel under Team Staffing, with the client name', () => { expect(SH.isCommonChannel('sc:C1')).toBe(true); expect(names('hr@x.com')).toEqual(['Acme', 'Beta', 'Old']); });
  it('an assigned site supervisor sees only their own clients; people outside Team Staffing see none', () => { expect(names('sup@x.com')).toEqual(['Acme']); expect(names('dev@x.com')).toEqual([]); });
  it('a channel for an ended contract is read-only', () => { expect(SH.pingRight('sc:C3', 'hr@x.com', admin)).toBe('View'); expect(SH.pingRight('sc:C2', 'hr@x.com', admin)).toBe('Post'); });
  it('a client that is removed loses its channel', () => { expect(SH.pingRight('sc:NOPE', 'hr@x.com', admin)).toBe('None'); });
});

describe('My Work: other departments for the COO', () => {
  const today = '2026-12-14'; const all = () => true;
  const admin: any = {
    'staff:clients': [{ id: 'C1', name: 'Acme', status: 'Active', depts: [] }, { id: 'C2', name: 'Beta', status: 'Active', depts: [] }],
    'staff:reports': [{ id: 'R1', clientId: 'C1', month: '2026-11', remarks: { L4: { text: 'a' }, L3: { text: 'b' }, L2: { text: 'c' } } }],
    'staff:onboarding': [{ id: 'C2', submittedOn: '2026-12-10' }],
    'staff:openings': [{ id: 'O1', clientId: 'C1', status: 'Open', dateNeeded: '2026-12-01', needed: 3, filled: 0, createdAt: '2026-11-20' }],
    'staff:invoices': [{ id: 'I1', clientId: 'C1', date: '2026-10-01', total: 1000, termsDays: 30 }], 'staff:receipts': [],
    'crm:proposals': [{ id: 'P1', title: 'Prop', status: 'Sent', validUntil: '2026-12-01', oppId: 'X' }],
    'crm:opps': [{ id: 'X', name: 'Deal X', stage: 'Proposal', expectedClose: '2026-12-01' }],
    'crm:leads': [{ id: 'L1', name: 'Cold Co', stage: 'New', createdAt: '2026-12-01' }],
  };
  it('lists Staffing items: report to acknowledge, onboarding, openings, overdue invoices', () => {
    const t = DW.staffingWork(admin, today, all, true).map(i => i.id);
    expect(t).toEqual(expect.arrayContaining(['rep-C1', 'onb-C2', 'open-C1', 'inv-C1']));
  });
  it('hides pages the person has no right on, and money without billing rights', () => {
    expect(DW.staffingWork(admin, today, s => s === 'report', true).map(i => i.id)).toEqual(expect.arrayContaining(['rep-C1']));
    expect(DW.staffingWork(admin, today, s => s === 'report', true).some(i => i.id === 'onb-C2')).toBe(false);
    expect(DW.staffingWork(admin, today, all, false).some(i => i.id.startsWith('inv-'))).toBe(false);
  });
  it('lists CRM items: expired proposal, deal past close, cold leads', () => {
    expect(DW.crmWork(admin, today, all, 'a@x.com').map(i => i.id)).toEqual(expect.arrayContaining(['pro-P1', 'opp-X', 'lead-cold']));
    expect(DW.crmWork(admin, today, () => false, 'a@x.com')).toEqual([]);
  });
});

describe('Departments & levels mapping', () => {
  const U = (name: string, designation: string, level?: string) => ({ id: name, name, email: name.toLowerCase() + '@x.com', designation, level, status: 'Active', type: 'Staff' });
  const base: any = { designationLevel: { Boss: 'Super Admin' }, designationHierarchyLevel: { Boss: 'L1', Mgr: 'L2', Staffing: 'L5', Dev: 'L6' },
    users: [U('Boss', 'Boss'), U('Mgr', 'Mgr'), U('Jijin', 'Staffing'), U('Dev', 'Dev'), U('Sup', 'Site Supervisor')], staffAccess: { rules: SH.STAFF_RECOMMENDED() } };
  const on = (extra: any = {}) => ({ ...base, deptMap: { enabled: true, ...extra } });
  it('switch off: nothing changes for anyone', () => {
    expect(SH.inDept('dev@x.com', base, 'staffing')).toBe(true); expect(SH.inDept('dev@x.com', base, 'pms')).toBe(true);
  });
  it('switch on: PMS stays open to everyone; Staffing and BD need a mapping', () => {
    const a = on(); expect(SH.inDept('dev@x.com', a, 'pms')).toBe(true); expect(SH.inDept('dev@x.com', a, 'staffing')).toBe(false); expect(SH.inDept('dev@x.com', a, 'bd')).toBe(false);
    expect(SH.staffAnyAccess('dev@x.com', a)).toBe(false); expect(SH.crmAnyAccess('dev@x.com', a)).toBe(false);
  });
  it('Super Admin and L1 are mapped everywhere automatically; L2 is not', () => { const a = on(); expect(SH.inDept('boss@x.com', a, 'staffing')).toBe(true); expect(SH.inDept('boss@x.com', a, 'bd')).toBe(true);
    expect(SH.inDept('mgr@x.com', a, 'staffing')).toBe(false); expect(SH.inDept('mgr@x.com', a, 'bd')).toBe(false); });
  it('L1 is mandatory in the Staffing and CRM tables, always Full', () => {
    const a: any = { ...base, staffAccess: { rules: [] }, crmAccess: { rules: [{ kind: 'level', name: 'L1', rights: SH.crmRuleRights('View'), push: false }] } };
    expect(SH.staffRules(a).some(r => r.kind === 'level' && r.name === 'L1' && Object.values(r.rights).every(v => v === 'Full'))).toBe(true);
    const c = SH.crmRules(a).filter(r => r.kind === 'level' && r.name === 'L1'); expect(c.length).toBe(1); expect(Object.values(c[0].rights).every(v => v === 'Full')).toBe(true);
  });
  it('a designation mapping or a person mapping brings the department in, with its own level', () => {
    const a = on({ designations: { staffing: { 'Site Supervisor': 'L5' } }, members: [{ email: 'jijin@x.com', deptId: 'staffing', level: 'L3' }] });
    expect(SH.inDept('sup@x.com', a, 'staffing')).toBe(true); expect(SH.inDept('jijin@x.com', a, 'staffing')).toBe(true); expect(SH.inDept('jijin@x.com', a, 'bd')).toBe(false);
    expect(SH.deptLevelOf(a.users[2], a, 'staffing')).toBe('L3'); expect(SH.deptLevelOf(a.users[4], a, 'staffing')).toBe('L5');
  });
  it('the level in the department decides the Staffing rights (Jijin is L5 as a person but L3 in Staffing)', () => {
    const rules = [{ kind: 'level', name: 'L3', role: 'L3', scope: 'all', push: false, rights: SH.staffRuleRights('Edit') }];
    const a = on({ members: [{ email: 'jijin@x.com', deptId: 'staffing', level: 'L3' }] }); a.staffAccess = { rules };
    expect(SH.staffRight('jijin@x.com', a, 'clients')).toBe('Edit');
  });
  it('PMS can be switched to explicit mapping', () => {
    const a = on({ departments: [{ id: 'pms', everyone: false }] }); expect(SH.inDept('dev@x.com', a, 'pms')).toBe(false); expect(SH.inDept('mgr@x.com', a, 'pms')).toBe(false); expect(SH.inDept('boss@x.com', a, 'pms')).toBe(true);
  });
  it('Staffing people below L2 do not get PMS; L2 and above, or an explicit PMS mapping, do', () => {
    const a = on({ designations: { staffing: { Staffing: 'L5', Dev: 'L2' } }, members: [{ email: 'sup@x.com', deptId: 'staffing', level: 'L5' }, { email: 'sup@x.com', deptId: 'pms', level: '' }] });
    expect(SH.inDept('jijin@x.com', a, 'staffing')).toBe(true); expect(SH.inDept('jijin@x.com', a, 'pms')).toBe(false);
    expect(SH.inDept('dev@x.com', a, 'pms')).toBe(true); // Dev is L2 in Staffing
    expect(SH.inDept('sup@x.com', a, 'pms')).toBe(true); // mapped to PMS on purpose
    expect(SH.inDept('boss@x.com', a, 'pms')).toBe(true);
  });
  it("a person's Department in Users maps them too (Staffing, Sales & BD), so Jijin is a Staffing person without being ticked", () => {
    const a = on(); a.users = [...a.users, { id: 'J', name: 'Jijin2', email: 'jijin2@x.com', designation: 'Staffing In-charge', level: 'L3', dept: 'Staffing', status: 'Active', type: 'Staff' }, { id: 'M', name: 'Manu', email: 'manu@x.com', designation: 'BD', level: 'L5', dept: 'Sales & BD', status: 'Active', type: 'Staff' }];
    expect(SH.inDept('jijin2@x.com', a, 'staffing')).toBe(true); expect(SH.inDept('jijin2@x.com', a, 'pms')).toBe(false); expect(SH.inDept('jijin2@x.com', a, 'bd')).toBe(false);
    expect(SH.inDept('manu@x.com', a, 'bd')).toBe(true); expect(SH.inDept('manu@x.com', a, 'staffing')).toBe(false); expect(SH.inDept('manu@x.com', a, 'pms')).toBe(true);
  });
  it('a person can be taken out of a department even when "everyone", their designation or their Users department put them in', () => {
    const a = on({ excluded: [{ email: 'dev@x.com', deptId: 'pms' }, { email: 'jijin@x.com', deptId: 'staffing' }], designations: { staffing: { Staffing: 'L3' } } });
    expect(SH.inDept('dev@x.com', a, 'pms')).toBe(false); expect(SH.inDept('jijin@x.com', a, 'staffing')).toBe(false); expect(SH.inDept('boss@x.com', a, 'pms')).toBe(true);
  });
  it('nothing is automatic except Super Admin: an L1 person must be mapped, and the L1 rule is not forced', () => {
    const a: any = on({ designations: { staffing: { Staffing: 'L3' } } }); a.designationHierarchyLevel.Chief = 'L1'; a.users = [...a.users, U('Chief', 'Chief')];
    expect(SH.deptAutoAll(a.users[5], a)).toBe(false); expect(SH.inDept('chief@x.com', a, 'staffing')).toBe(false);
    const b: any = { ...a, staffAccess: { rules: [] } }; expect(SH.staffRules(b).length).toBe(0); expect(SH.staffRules({ ...b, deptMap: { enabled: false } }).some(r => r.name === 'L1')).toBe(true);
    const c = { ...a, deptMap: { enabled: true, members: [{ email: 'chief@x.com', deptId: 'staffing', level: 'L2' }] }, staffAccess: { rules: [{ kind: 'level', name: 'L2', rights: SH.staffRuleRights('Edit'), push: false }] } };
    expect(SH.staffRight('chief@x.com', c, 'clients')).toBe('Edit'); expect(SH.staffRight('boss@x.com', c, 'clients')).toBe('Full');
  });
  it('a personal exception replaces the level rights for that person only', () => {
    const a: any = on({ members: [{ email: 'jijin@x.com', deptId: 'staffing', level: 'L3' }, { email: 'sup@x.com', deptId: 'staffing', level: 'L3' }], overrides: [{ email: 'jijin@x.com', deptId: 'staffing', rights: { clients: 'View', payrolls: 'None' } }] });
    a.staffAccess = { rules: [{ kind: 'level', name: 'L3', rights: SH.staffRuleRights('Edit'), push: false }] };
    expect(SH.staffRight('jijin@x.com', a, 'clients')).toBe('View'); expect(SH.staffRight('jijin@x.com', a, 'payrolls')).toBe('None'); expect(SH.staffRight('sup@x.com', a, 'payrolls')).toBe('Edit');
  });
  it('reporting: a named manager wins, otherwise the first person at the level above', () => {
    const a: any = on({ members: [{ email: 'mgr@x.com', deptId: 'staffing', level: 'L2' }, { email: 'jijin@x.com', deptId: 'staffing', level: 'L3' }, { email: 'sup@x.com', deptId: 'staffing', level: 'L3' }], levelParent: { staffing: { L3: 'L2' } }, managers: [{ email: 'sup@x.com', deptId: 'staffing', managerEmail: 'jijin@x.com' }] });
    expect(SH.deptManagerOf('jijin@x.com', a, 'staffing')).toEqual({ email: 'mgr@x.com', by: 'level' }); expect(SH.deptManagerOf('sup@x.com', a, 'staffing')).toEqual({ email: 'jijin@x.com', by: 'person' }); expect(SH.deptManagerOf('mgr@x.com', a, 'staffing')).toBe(null);
  });
  it('Ping common channels follow the department tags when the mapping is on (HR and Accounts too), whatever the saved list says', () => {
    const a: any = on({ members: [{ email: 'jijin@x.com', deptId: 'staffing', level: 'L3' }], designations: {}, excluded: [{ email: 'dev@x.com', deptId: 'pms' }] });
    a.pingAccess = { channels: { __staffing__: [{ kind: 'designation', name: 'Mgr', right: 'Post' }, { kind: 'designation', name: 'Dev', right: 'Post' }, { kind: 'designation', name: 'Staffing', right: 'Post' }] } };
    expect(SH.pingRight('__staffing__', 'jijin@x.com', a)).toBe('Post'); expect(SH.pingRight('__staffing__', 'dev@x.com', a)).toBe('None'); expect(SH.pingRight('__staffing__', 'mgr@x.com', a)).toBe('None');
    expect(SH.pingRight('__team__', 'dev@x.com', a)).toBe('None'); expect(SH.pingRight('__team__', 'jijin@x.com', a)).toBe('None'); expect(SH.pingRight('__team__', 'mgr@x.com', a)).toBe('Post'); expect(SH.pingRight('__bd__', 'boss@x.com', a)).toBe('Post');
    expect(SH.pingRight('__team__', 'dev@x.com', { ...a, deptMap: { enabled: false } })).toBe('Post');
  });

describe('Visit calendar status rules', () => {
  const v = (status: string, date: string) => ({ status, date });
  it('an overdue Planned visit shows as Pending; others keep their status', () => {
    expect(T.visitStatus(v('Planned', '2026-12-10'), '2026-12-15')).toBe('Pending'); expect(T.visitStatus(v('Planned', '2026-12-15'), '2026-12-15')).toBe('Planned');
    expect(T.visitStatus(v('Completed', '2026-12-10'), '2026-12-15')).toBe('Completed'); expect(T.visitStatus(v('Cancelled', '2026-12-10'), '2026-12-15')).toBe('Cancelled');
  });
  it('colours: upcoming blue, completed green struck, cancelled red struck, rescheduled yellow, pending red blinking', () => {
    expect(T.VISIT_TONE.Planned).toMatch(/blue/); expect(T.VISIT_TONE.Completed).toMatch(/emerald.*line-through/); expect(T.VISIT_TONE.Cancelled).toMatch(/red.*line-through/);
    expect(T.VISIT_TONE.Rescheduled).toMatch(/yellow/); expect(T.VISIT_TONE.Rescheduled).not.toMatch(/line-through/); expect(T.VISIT_TONE.Pending).toMatch(/red.*animate-pulse/);
  });
  it('a status change needs a proper remark', () => {
    expect(T.remarkOk('')).toBe(false); expect(T.remarkOk('ok')).toBe(false); expect(T.remarkOk('   short   ')).toBe(false); expect(T.remarkOk('Client asked to move it to next week')).toBe(true);
    const r = { satisfaction: 'Green', count: 5, openings: 1, issues: 'None', actions: 'None', remarks: '' }; expect(T.reportError(r)).toMatch(/remarks/i); expect(T.reportError({ ...r, remarks: 'Visit done, all fine at site' })).toBe('');
  });
});
});

describe('Weekly Work Summary', () => {
  const rules = [{ kind: 'designation', name: 'Site Supervisor', rights: { clients: 'View', visits: 'Edit' }, push: false, role: 'L5', scope: 'assigned' }];
  const admin: any = {
    designationHierarchyLevel: { Boss: 'L1', 'Site Supervisor': 'L5', 'Staffing In-charge': 'L3' },
    users: [
      { email: 'boss@x.com', designation: 'Boss', status: 'Active', type: 'Staff', name: 'Boss' }, { email: 'sup@x.com', designation: 'Site Supervisor', status: 'Active', type: 'Staff', name: 'Sup' },
      { email: 'inc@x.com', designation: 'Staffing In-charge', status: 'Active', type: 'Staff', name: 'Inc' }, { email: 'dev@x.com', designation: 'Dev', status: 'Active', type: 'Staff', name: 'Dev' },
    ],
    staffAccess: { rules: [...rules, { kind: 'designation', name: 'Staffing In-charge', rights: { clients: 'Edit', visits: 'Edit' }, push: true, role: 'L3', scope: 'all' }] },
    'staff:clients': [{ id: 'c1', name: 'Acme', status: 'Active', ownerEmail: 'sup@x.com' }, { id: 'c2', name: 'Beta', status: 'Active', ownerEmail: 'inc@x.com', flow: [{ role: 'L5', people: ['sup@x.com'] }] }],
  };
  it('weeks are Mondays, newest first, never before the start date', () => {
    expect(T.workWeeks('2026-12-15')).toEqual(['2026-12-14']); expect(T.workWeeks('2026-12-30')).toEqual(['2026-12-28', '2026-12-21', '2026-12-14']);
    expect(T.workWeeks('2027-02-10', 3)).toEqual(['2027-02-08', '2027-02-01', '2027-01-25']);
  });
  it('a report needs vacancies, filled, issues and recommendations for every assigned client ("None" is fine)', () => {
    const cl = [{ id: 'c1', name: 'Acme' }, { id: 'c2', name: 'Beta' }]; const ok = { ...T.workBlankRow('c1'), vacancies: 4, filled: 2, issues: 'None', recommendations: 'None' };
    expect(T.workError([], cl)).toMatch(/Acme/); expect(T.workError([T.workBlankRow('c1')], [cl[0]])).toMatch(/vacancies/); expect(T.workError([{ ...ok, issues: '' }], [cl[0]])).toMatch(/issues/);
    expect(T.workError([ok], cl)).toMatch(/Beta/); expect(T.workError([ok, { ...ok, clientId: 'c2', vacancies: 0, filled: 0 }], cl)).toBe('');
  });
  it('state: Pending until submitted, then Submitted, then Reviewed; totals add up with key-account flags', () => {
    expect(T.workState(undefined)).toBe('Pending'); expect(T.workState({ submittedOn: '2026-12-14' })).toBe('Submitted'); expect(T.workState({ submittedOn: '2026-12-14', review: { on: '2026-12-15' } })).toBe('Reviewed');
    const t = T.workTotals([{ ...T.workBlankRow('a'), keyAccount: true, vacancies: 5, filled: 3, flags: ['Attrition'] }, { ...T.workBlankRow('b'), vacancies: 2, filled: 2, flags: [] }] as any);
    expect(t).toEqual({ vacancies: 7, filled: 5, flagged: 1, keyFlagged: 1, keyAccounts: 1 });
  });
  it('required for Staffing teammates below L1 with assigned clients; L1 and Super Admin are exempt', () => {
    expect(S.workRequired('sup@x.com', admin)).toBe(true); expect(S.workRequired('inc@x.com', admin)).toBe(true); expect(S.workRequired('boss@x.com', admin)).toBe(false); expect(S.workRequired('dev@x.com', admin)).toBe(false);
    expect(S.workClients('sup@x.com', admin).map((c: any) => c.id)).toEqual(['c1', 'c2']);
  });
  it('reviewer is the reporting manager, otherwise any L1; never the owner', () => {
    const a: any = { ...admin, deptMap: { enabled: true, members: [{ email: 'sup@x.com', deptId: 'staffing', level: 'L5' }, { email: 'inc@x.com', deptId: 'staffing', level: 'L3' }], managers: [{ deptId: 'staffing', email: 'sup@x.com', managerEmail: 'inc@x.com' }] } };
    expect(S.workReviewerOf('sup@x.com', a)).toBe('inc@x.com'); expect(S.canReviewWork('inc@x.com', 'sup@x.com', a)).toBe(true); expect(S.canReviewWork('boss@x.com', 'sup@x.com', a)).toBe(false); expect(S.canReviewWork('sup@x.com', 'sup@x.com', a)).toBe(false);
    expect(S.workReviewerOf('inc@x.com', a)).toBe(''); expect(S.canReviewWork('boss@x.com', 'inc@x.com', a)).toBe(true);
  });
  it('duty: pending weeks for the teammate, submitted reports to review for the reviewer, shown in the bell and My Work', () => {
    const a: any = { ...admin, 'staff:worklog': [{ id: 'sup@x.com:2026-12-14', email: 'sup@x.com', week: '2026-12-14', submittedOn: '2026-12-14', rows: [] }] };
    expect(S.workDuty('sup@x.com', admin, '2026-12-15').pendingWeeks).toEqual(['2026-12-14']); expect(S.workDuty('sup@x.com', a, '2026-12-15').pendingWeeks).toEqual([]);
    expect(S.workDuty('boss@x.com', a, '2026-12-15').toReview.length).toBe(1); expect(S.workDuty('boss@x.com', admin, '2026-12-15').pendingWeeks).toEqual([]);
    expect(S.staffAlertItems(admin, 'sup@x.com', '2026-12-15').some((x: any) => x.message.includes('Work Summary'))).toBe(true);
    expect(DW.staffingWork(admin, '2026-12-15', () => false, false, S.workDuty('sup@x.com', admin, '2026-12-15')).some(i => i.tag === 'Work Summary')).toBe(true);
  });
  it('general report: for Staffing L2 and L3 only, needs totals and text, pending until submitted, reviewed by the manager or L1', () => {
    const a: any = { ...admin, designationHierarchyLevel: { ...admin.designationHierarchyLevel, 'Ops Manager': 'L2' }, users: [...admin.users, { email: 'ops@x.com', designation: 'Ops Manager', status: 'Active', type: 'Staff', name: 'Ops' }],
      staffAccess: { rules: [...admin.staffAccess.rules, { kind: 'designation', name: 'Ops Manager', rights: { clients: 'View' }, push: false, role: 'L2', scope: 'all' }] } };
    expect(S.workGeneralRequired('ops@x.com', a)).toBe(true); expect(S.workGeneralRequired('inc@x.com', a)).toBe(true); expect(S.workGeneralRequired('sup@x.com', a)).toBe(false); expect(S.workGeneralRequired('boss@x.com', a)).toBe(false);
    expect(T.workGeneralError({ vacancies: '', filled: 0, summary: 'ok', issues: 'None', recommendations: 'None' })).toMatch(/vacancies/); expect(T.workGeneralError({ vacancies: 3, filled: 1, summary: '', issues: 'None', recommendations: 'None' })).toMatch(/summary/);
    expect(T.workGeneralError({ vacancies: 3, filled: 1, summary: 'Steady week', issues: 'None', recommendations: 'None' })).toBe('');
    expect(S.workDuty('ops@x.com', a, '2026-12-15').pendingGeneral).toEqual(['2026-12-14']);
    const b: any = { ...a, 'staff:worklog': [{ id: T.workGenId('ops@x.com', '2026-12-14'), kind: 'general', email: 'ops@x.com', week: '2026-12-14', submittedOn: '2026-12-14' }] };
    expect(S.workDuty('ops@x.com', b, '2026-12-15').pendingGeneral).toEqual([]); expect(S.workDuty('boss@x.com', b, '2026-12-15').toReview.length).toBe(1);
  });
  it('only Staffing operations roles file reports: HRM, BD and Accounts are left out even at level L2 or L3', () => {
    const u = (email: string, designation: string) => ({ email, designation, level: 'L3', status: 'Active', type: 'Staff', name: email });
    const a: any = { ...admin, users: [...admin.users, u('hr@x.com', 'HRM'), u('bd@x.com', 'BD'), u('acc@x.com', 'Accounts')],
      staffAccess: { rules: [...admin.staffAccess.rules, { kind: 'level', name: 'L3', role: 'L3', scope: 'all', push: false, rights: { clients: 'View' } }] },
      'staff:clients': [{ id: 'c1', name: 'Acme', status: 'Active', ownerEmail: 'hr@x.com', flow: [{ role: 'BD', people: ['bd@x.com'] }, { role: 'ACC', people: ['acc@x.com'] }] }] };
    for (const e of ['hr@x.com', 'bd@x.com', 'acc@x.com']) { expect(S.workRequired(e, a)).toBe(false); expect(S.workGeneralRequired(e, a)).toBe(false); expect(S.workDuty(e, a, '2026-12-15').pendingGeneral).toEqual([]); }
    expect(S.workGeneralTeam('boss@x.com', a)).toEqual(['inc@x.com']);
  });
  it('a reporting person remark counts as new for the sender until they open it', () => {
    const rec = (review: any, week = '2026-12-14') => ({ id: `sup@x.com:${week}`, email: 'sup@x.com', week, submittedOn: week, rows: [], review });
    const count = (review: any, who = 'sup@x.com') => S.workDuty(who, { ...admin, 'staff:worklog': [rec(review)] }, '2026-12-15').newRemarks.length;
    const review = { by: 'Boss', byEmail: 'boss@x.com', on: '2026-12-15', note: 'Follow up on Acme' };
    expect(count(review)).toBe(1); expect(count({ ...review, seenOn: '2026-12-15' })).toBe(0); expect(count(null)).toBe(0); expect(count(review, 'inc@x.com')).toBe(0);
  });
});
