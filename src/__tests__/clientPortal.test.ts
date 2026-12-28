import { describe, it, expect } from 'vitest';
import * as C from '../clientPortal';

const t = (over: any = {}) => ({ id: 'CT-0001', clientId: 'A', status: 'Open', due: '2026-12-31', ...over });
const admin = { users: [
  { name: 'Boss', email: 'l1@x.in', type: 'Team', status: 'Active', designation: 'Director' },
  { name: 'Ops', email: 'ops@x.in', type: 'Team', status: 'Active', designation: 'Operations Manager' },
] };

describe('client tickets', () => {
  it('is overdue only while still on our side', () => {
    expect(C.isOverdue(t({ due: '2026-12-27' }), '2026-12-28')).toBe(true);
    expect(C.isOverdue(t({ due: '2026-12-28' }), '2026-12-28')).toBe(false);
    expect(C.isOverdue(t({ due: '2026-12-01', status: 'Awaiting client' }), '2026-12-28')).toBe(false);
    expect(C.isOverdue(t({ due: '2026-12-01', status: 'Closed' }), '2026-12-28')).toBe(false);
  });
  it('words statuses for each side', () => {
    expect(C.statusLabel('Awaiting client', 'client')).toBe('Waiting for you');
    expect(C.statusLabel('Awaiting approval', 'team')).toBe('Awaiting L1 approval');
    expect(C.statusLabel('Closed', 'team')).toBe('Closed');
  });
  it('counts for the client what waits for their confirmation', () => {
    expect(C.ticketBadge([t(), t({ status: 'Awaiting client' })], { client: true }, '2026-12-28')).toEqual({ total: 1, stuck: 1 });
  });
  it('counts unresolved tickets for the team, within the person\'s clients', () => {
    const list = [t(), t({ clientId: 'B' }), t({ status: 'Closed' }), t({ status: 'Awaiting approval' })];
    expect(C.ticketBadge(list, { scope: ['A'] }, '2026-12-28')).toEqual({ total: 2, stuck: 0 });
    expect(C.ticketBadge(list, { scope: null, approver: true }, '2026-12-28')).toEqual({ total: 3, stuck: 1 });
    expect(C.ticketBadge(list, { scope: null, resolver: true }, '2026-12-28')).toEqual({ total: 3, stuck: 2 });
  });
  it('does not give resolve or approve rights to someone without Staffing access', () => {
    expect(C.ticketCaps('nobody@x.in', admin)).toMatchObject({ resolver: false, approver: false });
  });
});
