import { describe, it, expect } from 'vitest';
import * as W from '../myWork';
import { staffingWork, crmWork } from '../deptWork';

const today = '2026-12-29';
describe('score', () => {
  it('is 100 with nothing waiting and falls with urgency', () => {
    expect(W.score([]).value).toBe(100);
    expect(W.score([{ pri: 'Low' }]).value).toBe(100);
    expect(W.score([{ pri: 'Critical' }, { pri: 'Critical' }]).value).toBeLessThan(W.score([{ pri: 'Normal' }]).value);
    expect(W.score(Array(20).fill({ pri: 'Critical' })).band).toBe('At risk');
  });
});
describe('waiting time', () => {
  it('buckets by days and department, and counts undated items apart', () => {
    const a = W.ageing([{ dept: 'PMS', days: 2 }, { dept: 'PMS', days: 40 }, { dept: 'CRM', days: 9 }, { dept: 'Staffing' }]);
    expect(a.buckets.map(b => b.total)).toEqual([1, 0, 1, 0, 1]);
    expect(a.buckets[2].by.CRM).toBe(1); expect(a.undated).toBe(1);
  });
});
describe('team health', () => {
  it('PMS counts open, overdue and in-review work per project', () => {
    const tree = { p1: [{ milestones: [{ id: 'm', status: 'In Progress', deadline: '2026-12-01', subtasks: [{ id: 's', status: 'In Progress', review: 'Pending Review', deadline: '2027-01-10' }, { id: 'd', status: 'Implemented', deadline: '2026-01-01' }] }] }] };
    const r = W.pmsTeam([{ id: 'p1', name: 'HSBS' }], tree, today, (x: any) => x.status === 'Implemented');
    expect([r.open, r.overdue, r.inReview, r.onTrack]).toEqual([2, 1, 1, 50]);
    expect(r.byProject[0]).toMatchObject({ name: 'HSBS', overdue: 1, open: 2 });
  });
  it('Staffing: fill, tickets, contracts ending; money only when allowed', () => {
    const admin = { 'staff:clients': [{ id: 'a', name: 'A', status: 'Active', contractEnd: '2027-01-20', depts: [{ required: 10, deployed: 8 }] }, { id: 'z', name: 'Z', status: 'Closed', depts: [{ required: 5, deployed: 0 }] }], 'staff:invoices': [{ id: 'i', clientId: 'a', total: 500, date: '2026-10-01' }] };
    const tickets = [{ clientId: 'a', status: 'Open', due: '2026-12-01' }, { clientId: 'a', status: 'Closed' }, { clientId: 'other', status: 'Open' }];
    const r = W.staffingPulse(admin, tickets, today, false);
    expect([r.required, r.deployed, r.fill, r.openTickets, r.lateTickets, r.expiring]).toEqual([10, 8, 80, 1, 1, 1]);
    expect(r.overdueAmount).toBeNull();
    expect(W.staffingPulse(admin, tickets, today, true).overdueAmount).toBeGreaterThan(0);
  });
  it('CRM pipeline counts open stages, for everyone or one owner', () => {
    const admin = { 'crm:opps': [{ stage: 'Discovery', owner: 'Anu' }, { stage: 'Proposal', owner: 'Bea' }, { stage: 'Lost' }, { stage: 'Won', owner: 'Anu' }], 'crm:leads': [{ stage: 'New' }, { stage: 'Lost' }] };
    const all = W.crmPulse(admin);
    expect(all.funnel.map(f => f.n)).toEqual([1, 1, 0, 0, 1]); expect(all.openDeals).toBe(2); expect(all.openLeads).toBe(1);
    expect(W.crmPulse(admin, 'Anu').openDeals).toBe(1);
  });
});
describe('client complaints in My Work', () => {
  const t = (o: any) => ({ id: 'CT-1', clientId: 'a', subject: 'S', status: 'Open', raisedOn: '2026-12-20', due: '2026-12-22', priority: 'High', ...o });
  const who = { scope: null, email: 'i@x', resolver: true, approver: false };
  it('shows only what this person can act on, inside their clients', () => {
    expect(W.ticketItems([t({})], who, {}, today)[0]).toMatchObject({ pri: 'Critical', days: 9, to: '/stafftickets' });
    expect(W.ticketItems([t({ status: 'Awaiting client' }), t({ status: 'Closed' })], who, {}, today)).toHaveLength(0);
    expect(W.ticketItems([t({ status: 'Awaiting approval' })], who, {}, today)).toHaveLength(0);
    expect(W.ticketItems([t({})], { ...who, scope: ['b'] }, {}, today)).toHaveLength(0);
    expect(W.ticketItems([t({ assignee: { email: 'S@x' } })], { ...who, resolver: false, email: 's@x' }, {}, today)).toHaveLength(1);
  });
});
describe('department items carry age and client', () => {
  it('for proposals and overdue invoices', () => {
    const admin = { 'crm:proposals': [{ id: 'p', status: 'Sent', sentOn: '2026-12-01', oppId: 'o' }], 'crm:opps': [], 'staff:clients': [{ id: 'a', name: 'Acme', status: 'Active' }], 'staff:invoices': [{ id: 'i', clientId: 'a', total: 500, date: '2026-10-01' }] };
    expect(crmWork(admin, today, s => s === 'proposals', 'x')[0].days).toBe(28);
    const inv = staffingWork(admin, today, s => s === 'billing', true)[0];
    expect(inv.client).toBe('Acme'); expect(inv.days).toBeGreaterThan(0);
  });
});
