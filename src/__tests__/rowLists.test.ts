import { describe, it, expect } from 'vitest';
import { changedIds, planRowSave, putRow, dropRow } from '../rowLists';

const A = { id: 'A', name: 'a', phone: '1' };
const B = { id: 'B', name: 'b' };

describe('row lists', () => {
  it('writes only the records that changed', () => {
    const mine = [{ ...A, name: 'a2' }, B, { id: 'C', name: 'c' }];
    expect(changedIds([A, B], mine)).toEqual(['A', 'C']);
    expect(planRowSave([A, B], mine, [A])).toEqual({ upserts: [mine[0], mine[2]], deletes: [] });
  });
  it('keeps a change a teammate made to another field of the same record', () => {
    const plan = planRowSave([A], [{ ...A, name: 'mine' }], [{ ...A, phone: '999' }]);
    expect(plan.upserts).toEqual([{ id: 'A', name: 'mine', phone: '999' }]);
  });
  it('deletes what was removed, and does not bring back what a teammate removed', () => {
    expect(planRowSave([A, B], [A], [B])).toEqual({ upserts: [], deletes: ['B'] });
    expect(planRowSave([A, B], [A], [])).toEqual({ upserts: [], deletes: [] });
    expect(planRowSave([A, B], [A, B], [A])).toEqual({ upserts: [], deletes: [] });
  });
  it('deletes a record even when the database returns its fields in another order', () => {
    expect(planRowSave([A], [], [{ phone: '1', name: 'a', id: 'A' }])).toEqual({ upserts: [], deletes: ['A'] });
    expect(changedIds([A], [{ phone: '1', name: 'a', id: 'A' }])).toEqual([]);
  });
  it('does not delete a record a teammate edited meanwhile', () => {
    expect(planRowSave([B], [], [{ ...B, name: 'edited' }])).toEqual({ upserts: [], deletes: [] });
  });
  it('applies rows arriving from the database', () => {
    expect(putRow([A], B)).toEqual([A, B]);
    expect(putRow([A, B], { ...A, name: 'x' })[0].name).toBe('x');
    expect(dropRow([A, B], 'A')).toEqual([B]);
  });
});
