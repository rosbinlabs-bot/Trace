import { describe, it, expect } from 'vitest';
import { merge3 } from '../merge';

const base = { phases: [{ id: 'p', name: 'P', milestones: [{ id: 'm', subtasks: [{ id: 's1', status: 'Not Started', owner: 'A' }, { id: 's2', status: 'Not Started', owner: 'A' }] }] }] };
const clone = (x: any) => JSON.parse(JSON.stringify(x));

describe('merge3 (two people editing at once)', () => {
  it("keeps both people's edits to different sub tasks", () => {
    const mine = clone(base); mine.phases[0].milestones[0].subtasks[0].status = 'Completed';
    const theirs = clone(base); theirs.phases[0].milestones[0].subtasks[1].status = 'In Progress';
    const r = merge3(base, mine, theirs);
    const st = r.phases[0].milestones[0].subtasks;
    expect(st[0].status).toBe('Completed');
    expect(st[1].status).toBe('In Progress');
  });
  it('keeps both people\'s edits to different fields of the SAME sub task', () => {
    const mine = clone(base); mine.phases[0].milestones[0].subtasks[0].status = 'Completed';
    const theirs = clone(base); theirs.phases[0].milestones[0].subtasks[0].owner = 'B';
    const s = merge3(base, mine, theirs).phases[0].milestones[0].subtasks[0];
    expect(s.status).toBe('Completed'); expect(s.owner).toBe('B');
  });
  it('keeps a sub task added by someone else and one added by me', () => {
    const mine = clone(base); mine.phases[0].milestones[0].subtasks.push({ id: 's3' });
    const theirs = clone(base); theirs.phases[0].milestones[0].subtasks.push({ id: 's4' });
    const ids = merge3(base, mine, theirs).phases[0].milestones[0].subtasks.map((x: any) => x.id);
    expect(ids.sort()).toEqual(['s1', 's2', 's3', 's4']);
  });
  it('honours my deletion, but not if they edited that item meanwhile', () => {
    const mine = clone(base); mine.phases[0].milestones[0].subtasks = [mine.phases[0].milestones[0].subtasks[1]];
    const theirsUntouched = clone(base);
    expect(merge3(base, mine, theirsUntouched).phases[0].milestones[0].subtasks.map((x: any) => x.id)).toEqual(['s2']);
    const theirsEdited = clone(base); theirsEdited.phases[0].milestones[0].subtasks[0].status = 'Completed';
    expect(merge3(base, mine, theirsEdited).phases[0].milestones[0].subtasks.map((x: any) => x.id).sort()).toEqual(['s1', 's2']);
  });
  it('when we both change the same field, mine wins', () => {
    const mine = clone(base); mine.phases[0].milestones[0].subtasks[0].status = 'Completed';
    const theirs = clone(base); theirs.phases[0].milestones[0].subtasks[0].status = 'On Hold';
    expect(merge3(base, mine, theirs).phases[0].milestones[0].subtasks[0].status).toBe('Completed');
  });
  it('plain admin objects merge by key', () => {
    expect(merge3({ a: 1, b: 1 }, { a: 2, b: 1 }, { a: 1, b: 9 })).toEqual({ a: 2, b: 9 });
  });
  it('if I changed nothing, I take theirs', () => {
    expect(merge3(base, clone(base), { x: 1 })).toEqual({ x: 1 });
  });
});
