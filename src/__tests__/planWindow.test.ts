import { describe, it, expect } from 'vitest';
import * as PW from '../planWindow';

describe('monthly plan status window', () => {
  it('opens on the 1st of the next month and closes after the 3rd', () => {
    expect(PW.statusWindow('2026-12', '2026-12-31').open).toBe(false);
    expect(PW.statusWindow('2026-12', '2027-01-01').open).toBe(true);
    expect(PW.statusWindow('2026-12', '2027-01-03').open).toBe(true);
    expect(PW.statusWindow('2026-12', '2027-01-04').open).toBe(false);
    expect(PW.statusWindow('2026-12', '2027-01-03')).toMatchObject({ opensOn: '2027-01-01', closesOn: '2027-01-03' });
  });
  it('is only for last month: other months never open', () => {
    expect(PW.statusWindow('2026-11', '2027-01-02').open).toBe(false);
    expect(PW.statusWindow('2027-01', '2027-01-02').open).toBe(false);
  });
  it('handles year ends', () => { expect(PW.nextMonthKey('2026-12')).toBe('2027-01'); expect(PW.prevMonthKey('2027-01')).toBe('2026-12'); expect(PW.nextMonthKey('2026-02')).toBe('2026-03'); });
  it('flags last month when the window closed with nothing updated', () => {
    const acts = [{ status: 'Pending' }, { status: 'Done' }];
    expect(PW.statusMissed('2026-12', '2027-01-05', undefined, acts)).toBe(true);
    expect(PW.statusMissed('2026-12', '2027-01-03', undefined, acts)).toBe(false);
    expect(PW.statusMissed('2026-12', '2027-01-05', '2027-01-02', acts)).toBe(false);
    expect(PW.statusMissed('2026-12', '2027-01-05', undefined, [{ status: 'Done' }])).toBe(false);
    expect(PW.statusMissed('2026-11', '2027-01-05', undefined, acts)).toBe(false);
  });
});
