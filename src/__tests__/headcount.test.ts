import { describe, it, expect } from 'vitest';
import { closingAt, withHeadLog } from '../staffing';

const client = { depts: [{ id: 'F', deployed: 103 }], headLog: [{ date: '2026-11-30', counts: { F: 90 } }, { date: '2026-12-28', counts: { F: 100 } }] };

describe('headcount shown by month', () => {
  it('shows the actual count in the running month and the history before it', () => {
    expect(closingAt(client, 'F', '2026-12', '2026-12-30')).toBe(103);
    expect(closingAt(client, 'F', '2026-11', '2026-12-30')).toBe(90);
    expect(closingAt(client, 'F', '2026-10', '2026-12-30')).toBeNull();
  });
  it('records a changed count, once per day', () => {
    const after = withHeadLog({ depts: [{ id: 'F', deployed: 100 }] }, client, '2026-12-28', 'me');
    expect(after.headLog).toHaveLength(2);
    expect(after.headLog[1]).toMatchObject({ date: '2026-12-28', total: 103, counts: { F: 103 } });
  });
  it('leaves the history alone when counts did not change', () => {
    expect(withHeadLog(client, client, '2026-12-30', 'me')).toBe(client);
  });
});
