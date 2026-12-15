import { describe, it, expect } from 'vitest';
import * as PD from '../planDuty';

const admin: any = {
  designationLevel: { Boss: 'Super Admin', PM: 'Officer', Exec: 'Officer' },
  designationHierarchyLevel: { Boss: 'L1', PM: 'L2', Exec: 'L4' },
  users: [
    { email: 'boss@x.com', name: 'Boss', designation: 'Boss', status: 'Active', type: 'Staff' },
    { email: 'lea@x.com', name: 'Lea', designation: 'PM', status: 'Active', type: 'Staff' },
    { email: 'joe@x.com', name: 'Joe', designation: 'Exec', status: 'Active', type: 'Staff' },
  ],
};
const proj: any = { id: 'p1', name: 'Alpha', status: 'Active', team: [{ name: 'Lea', level: 'L2' }, { name: 'Joe', level: 'L4' }] };
const draft = (extra: any = {}) => ({ p1: { '2027-01': { objectives: [], activities: [{ id: 'a', activity: 'Site audit', status: 'Pending' }], confirmStatus: 'Draft', ...extra } } });
const duties = (email: string, plan: any, today: string) => PD.planDuties(admin, [proj], plan, email, today);

describe('monthly plan reminders and auto-freeze', () => {
  it('finds the owner: the project L2', () => { expect(PD.planOwners(proj, admin)).toEqual([{ name: 'Lea', email: 'lea@x.com' }]); });
  it('reminds the owner and L1 on the 2nd and 3rd, not other team members', () => {
    const d2 = duties('lea@x.com', draft(), '2027-01-02'); expect(d2).toHaveLength(1);
    expect(d2[0]).toMatchObject({ kind: 'remind', pri: 'Normal' }); expect(d2[0].title).toMatch(/Confirm and finalize/); expect(d2[0].sub).toMatch(/Tomorrow is the last day/);
    const b3 = duties('boss@x.com', draft(), '2027-01-03'); expect(b3).toHaveLength(1);
    expect(b3[0]).toMatchObject({ pri: 'High' }); expect(b3[0].title).toMatch(/Lea: .* is not finalized/); expect(b3[0].sub).toMatch(/Today is the last day/);
    expect(duties('joe@x.com', draft(), '2027-01-02')).toEqual([]);
  });
  it('says so when no plan was prepared, and stays quiet once finalized or on other days', () => {
    expect(duties('lea@x.com', {}, '2027-01-03')[0].title).toMatch(/Prepare and finalize/);
    expect(duties('lea@x.com', draft({ confirmStatus: 'Final' }), '2027-01-03')).toEqual([]);
    expect(duties('lea@x.com', draft(), '2027-01-01')).toEqual([]);
    expect(duties('lea@x.com', draft(), '2027-01-15')).toEqual([]);
  });
  it('flags a plan that was never prepared after the 4th', () => {
    expect(duties('boss@x.com', {}, '2027-01-05')[0]).toMatchObject({ kind: 'missing' });
    expect(duties('boss@x.com', {}, '2027-01-11')).toEqual([]);
  });
  it('freezes from the 4th, only plans with content that are not final', () => {
    expect(PD.autoFreezeTargets([proj], draft(), '2027-01-03')).toEqual([]);
    expect(PD.autoFreezeTargets([proj], draft(), '2027-01-04')).toEqual(['p1']);
    expect(PD.autoFreezeTargets([proj], draft({ confirmStatus: 'Pending Approval' }), '2027-01-09')).toEqual(['p1']);
    expect(PD.autoFreezeTargets([proj], draft({ confirmStatus: 'Final' }), '2027-01-04')).toEqual([]);
    expect(PD.autoFreezeTargets([proj], { p1: { '2027-01': { objectives: [], activities: [], confirmStatus: 'Draft' } } }, '2027-01-04')).toEqual([]);
    expect(PD.autoFreezeTargets([proj], {}, '2027-01-04')).toEqual([]);
  });
  it('freezing marks the plan and shows it to the owner, reporting person and L1 for a week', () => {
    const frozen = PD.freezeBySystem(draft()['p1']['2027-01'], '2027-01-04', ['Lea']);
    expect(frozen).toMatchObject({ confirmStatus: 'Final', approvedBy: 'System (auto)', autoFrozen: true, autoFrozenAt: '2027-01-04', autoFrozenFor: 'Lea' });
    const plan = { p1: { '2027-01': frozen } };
    expect(duties('boss@x.com', plan, '2027-01-05')[0]).toMatchObject({ kind: 'auto' });
    expect(duties('boss@x.com', plan, '2027-01-05')[0].sub).toMatch(/Lea had not confirmed/);
    expect(duties('lea@x.com', plan, '2027-01-05')[0].sub).toMatch(/You had not confirmed/);
    expect(duties('boss@x.com', plan, '2027-01-12')).toEqual([]);
  });
});
