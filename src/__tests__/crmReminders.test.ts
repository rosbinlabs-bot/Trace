import { describe, it, expect } from 'vitest';
import { crmReminders, missingKeyAccounts } from '../crmReminders';
import { crmSettings, SIZE_TYPE, addDays } from '../crm';

const admin = (over: any = {}) => ({
  users: [{ email: 'a@x.com', name: 'A', status: 'Active', designation: 'Strategic Lead', permissionLevel: 'Super Admin' }],
  'crm:clients': [{ id: 'C1', name: 'Acme', wonOn: '2026-09-01', ownerEmail: 'a@x.com', status: 'Active' }],
  'crm:mous': [{ id: 'M1', mouNo: 'M-1', expiryDate: '2027-01-10' }],
  ...over,
});
describe('crm settings and size to type', () => {
  it('has defaults', () => {
    const s = crmSettings({});
    expect(s.industries.length).toBe(21); expect(s.reminders.deliveryDays).toBe(90);
    expect(SIZE_TYPE['1000+']).toBe('A+'); expect(SIZE_TYPE['1-100']).toBe('C');
    expect(addDays('2026-09-01', 90)).toBe('2026-11-30');
  });
});
describe('crmReminders', () => {
  it('shows the delivery status when due and key account when missing', () => {
    const r = crmReminders(admin(), 'a@x.com', '2026-12-17');
    expect(r.some(x => x.kind === 'delivery' && x.overdue)).toBe(true);
    expect(r.some(x => x.kind === 'keyaccount')).toBe(true);
  });
  it('hides delivery reminders once answered, and early ones', () => {
    expect(crmReminders(admin({ 'crm:clients': [{ id: 'C1', name: 'Acme', wonOn: '2026-09-01', ownerEmail: 'a@x.com', deliveryStatus: 'Yes', keyAccount: 'B' }] }), 'a@x.com', '2026-12-17').length).toBe(1); // only the MoU one
    expect(crmReminders(admin(), 'a@x.com', '2026-09-20').some(x => x.kind === 'delivery')).toBe(false);
  });
  it('shows MoU renewal one month before expiry', () => {
    expect(crmReminders(admin(), 'a@x.com', '2026-12-09').some(x => x.kind === 'mou')).toBe(false);
    expect(crmReminders(admin(), 'a@x.com', '2026-12-10').some(x => x.kind === 'mou')).toBe(true);
  });
  it('lists clients missing a key account after 7 days', () => {
    expect(missingKeyAccounts(admin(), '2026-09-05').length).toBe(0);
    expect(missingKeyAccounts(admin(), '2026-09-09').length).toBe(1);
  });
});
