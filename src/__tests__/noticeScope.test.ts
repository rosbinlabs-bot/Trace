import { describe, it, expect } from 'vitest';
import * as N from '../noticeScope';

const user = (name: string, extra: any = {}) => ({ name, email: `${name.toLowerCase()}@x.com`, status: 'Active', type: 'Staff', designation: 'Exec', ...extra });
const admin: any = {
  users: [
    user('Root', { permissionOverride: 'Super Admin' }),
    user('Coo', { level: 'L1' }),
    user('Adm', { permissionOverride: 'Admin' }),
    user('Lea'),
    user('Sam', { level: 'L1' }),
    user('Acc', { dept: 'Accounts' }),
  ],
  deptMap: { enabled: true, members: [{ email: 'sam@x.com', deptId: 'staffing', level: 'L1' }] },
};
const projects = [{ id: 'p1', name: 'HSBS', team: [{ name: 'Lea' }] }, { id: 'p2', name: 'Other', team: [{ name: 'Adm' }] }];
const notice = { type: 'Status Update', projectId: 'p1', project: 'HSBS', tags: ['Lea'] };
const gets = (name: string, n: any = notice, role = 'consultant') => N.canReceive(n, { email: `${name.toLowerCase()}@x.com`, admin, role, projects });

describe('who receives a project update', () => {
  it('reaches the project team, Super Admin and PMS L1', () => {
    expect(['Lea', 'Root', 'Coo'].map((x) => gets(x))).toEqual([true, true, true]);
  });
  it('does not reach someone only because they have Admin permission', () => {
    expect(gets('Adm', notice, 'admin')).toBe(false);
    expect(N.noticeProjects(projects, 'adm@x.com', admin).map((p) => p.id)).toEqual(['p2']);
  });
  it('does not treat a Staffing-only L1 as PMS oversight', () => {
    expect(gets('Sam', notice, 'admin')).toBe(false);
  });
  it('matches by project name when there is no id', () => {
    const byName = { type: 'Calendar Reminder', project: 'HSBS' };
    expect([gets('Lea', byName), gets('Adm', byName, 'admin')]).toEqual([true, false]);
  });
  it('sends billing due to Accounts as well, but not to other admins', () => {
    const bill = { type: 'Billing Due Soon', projectId: 'p1', project: 'HSBS' };
    expect([gets('Acc', bill), gets('Lea', bill), gets('Adm', bill, 'admin')]).toEqual([true, true, false]);
  });
  it('limits a notice without a project to the people it names', () => {
    const general = { type: 'Calendar Reminder', project: 'General', tags: ['Lea'] };
    expect([gets('Lea', general), gets('Acc', general)]).toEqual([true, false]);
    expect(gets('Acc', { type: 'Announcement' })).toBe(true);
  });
  it('keeps Staffing alerts to Staffing and addressed notices to the addressee', () => {
    expect([gets('Sam', { type: 'Staff Alert' }), gets('Lea', { type: 'Staff Alert' })]).toEqual([true, false]);
    expect(gets('Root', { type: 'CRM Event RSVP', forEmails: ['lea@x.com'] })).toBe(false);
  });
});
