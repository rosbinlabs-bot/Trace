import { describe, it, expect } from 'vitest';
import { associateRows, monthCompletion, monthDeliverables, getSettings } from '../incentives';

const item = (deadline: string, extra: any = {}) => ({ deadline, approved: false, ...extra });
const done = (deadline: string, on: string) => item(deadline, { status: 'Completed', approved: true, actualDate: on });
const treeOf = (...milestones: any[]) => ({ p: [{ milestones }] });

describe('monthly incentive counts only that month\'s deliverables', () => {
  it('ignores deliverables due in other months and undated ones', () => {
    const tree = treeOf(done('2026-12-10', '2026-12-09'), item('2027-01-15'), item('2026-11-05'), item(''));
    expect(monthCompletion(tree, 'p', '2026-12')).toEqual({ total: 1, done: 1, pct: 100 });
  });
  it('counts sub tasks by their own deadline', () => {
    const tree = treeOf(item('2027-03-01', { subtasks: [done('2026-12-02', '2026-12-02'), item('2026-12-20')] }));
    expect(monthCompletion(tree, 'p', '2026-12')).toEqual({ total: 2, done: 1, pct: 50 });
  });
  it('does not count work finished after the month ended as done', () => {
    expect(monthCompletion(treeOf(done('2026-12-10', '2027-01-04')), 'p', '2026-12').done).toBe(0);
  });
  it('keeps an item carried forward during the month as planned but not done there', () => {
    const tree = treeOf(item('2027-01-10', { carryForwards: [{ from: '2026-12-10', to: '2027-01-10', at: '2026-12-08' }] }));
    expect(monthCompletion(tree, 'p', '2026-12')).toEqual({ total: 1, done: 0, pct: 0 });
    expect(monthCompletion(tree, 'p', '2027-01').total).toBe(1);
  });
  it('drops an item rescheduled before the month began', () => {
    const tree = treeOf(item('2027-01-10', { carryForwards: [{ from: '2026-12-10', to: '2027-01-10', at: '2026-11-25' }] }));
    expect(monthCompletion(tree, 'p', '2026-12').total).toBe(0);
  });
  it('counts Completed (even while review is pending) and Implemented, and nothing else', () => {
    const tree = treeOf(
      item('2026-12-05', { status: 'Completed', review: 'Pending Review', reviewSince: '2026-12-04' }),
      item('2026-12-06', { status: 'Implemented', approved: true, actualDate: '2026-12-06', clientAcceptedDate: '2027-01-08' }),
      item('2026-12-07', { status: 'In Progress' }),
    );
    expect(monthCompletion(tree, 'p', '2026-12')).toEqual({ total: 3, done: 2, pct: 67 });
    expect(monthDeliverables(tree, 'p', '2026-12').map((d) => d.note)).toEqual(['Counted · review still pending', 'Counted', 'Not completed']);
  });
  it('pays an associate on the month\'s deliverables, not the whole project', () => {
    const admin = { users: [{ id: 'u', name: 'A', designation: 'Associate', status: 'Active' }], incentiveSettings: { associate: { ratePerProject: 1000 } } };
    const projects = [{ id: 'p', status: 'In Progress', start: '2026-01-01', team: [{ name: 'A' }] }];
    const tree = treeOf(done('2026-12-10', '2026-12-09'), item('2027-01-15'), item('2027-02-15'));
    const [row] = associateRows(projects, tree, admin, getSettings(admin), '2026-12');
    expect(row.counted).toBe(true);
    expect(row.amount).toBe(1000);
  });
});
