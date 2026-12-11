import { describe, it, expect } from 'vitest';
import * as S from '../shared';
import * as O from '../onsites';
import { canSeePerson } from '../incentives';

describe('utilization bands', () => {
  it('Low below 90, Healthy 90-100, Busy >100-110, Overloaded >110', () => {
    expect(S.utilBand(0)).toBe('low');
    expect(S.utilBand(89)).toBe('low');
    expect(S.utilBand(90)).toBe('healthy');
    expect(S.utilBand(100)).toBe('healthy');
    expect(S.utilBand(101)).toBe('busy');
    expect(S.utilBand(110)).toBe('busy');
    expect(S.utilBand(111)).toBe('overloaded');
    expect(S.utilBand(150)).toBe('overloaded');
  });
});

describe('who appears in performance figures', () => {
  it('only active PMS members who are not L1', () => {
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L3', status: 'Active' })).toBe(true);
    expect(S.isPerfTracked({ dept: 'pms ', level: 'L4' })).toBe(true);
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L1', status: 'Active' })).toBe(false);
    expect(S.isPerfTracked({ dept: 'Management', level: 'L3', status: 'Active' })).toBe(false);
    expect(S.isPerfTracked({ dept: 'PMS', level: 'L3', status: 'Suspended' })).toBe(false);
    expect(S.isPerfTracked({ dept: '', level: 'L3' })).toBe(false);
  });
});

describe('carry-forward approval', () => {
  it('needs approval only while Pending, and legacy items by the carrier level', () => {
    expect(S.carryNeedsApproval({ status: 'In Progress' })).toBe(false);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryApproval: { state: 'Pending' } })).toBe(true);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryApproval: { state: 'Approved' } })).toBe(false);
    const team = [{ name: 'Felix', level: 'L4' }, { name: 'Pradeep', level: 'L2' }];
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryForwards: [{ by: 'Felix' }] }, team)).toBe(true);
    expect(S.carryNeedsApproval({ status: 'Carry Forwarded', carryForwards: [{ by: 'Pradeep' }] }, team)).toBe(false);
  });
});

describe('incentive visibility', () => {
  const admin: any = { designationHierarchyLevel: {} };
  const mk = (id: string, name: string, level: string) => ({ id, name, level, designation: 'x', status: 'Active' });
  const projects = [{ team: [{ name: 'A' }, { name: 'B' }] }, { team: [{ name: 'C' }] }];
  it('L4 sees only self; L3 sees teammates on shared projects; L1/L2 see everyone', () => {
    const l4 = mk('1', 'D', 'L4'), l3 = mk('2', 'A', 'L3'), l2 = mk('3', 'Z', 'L2'), l1 = mk('4', 'Y', 'L1');
    expect(canSeePerson(l4, 'd@x', mk('9', 'A', 'L3'), admin, projects)).toBe(false);
    expect(canSeePerson(l4, 'd@x', l4, admin, projects)).toBe(true);
    expect(canSeePerson(l3, 'a@x', mk('5', 'B', 'L4'), admin, projects)).toBe(true);
    expect(canSeePerson(l3, 'a@x', mk('6', 'C', 'L4'), admin, projects)).toBe(false);
    expect(canSeePerson(l2, 'z@x', mk('6', 'C', 'L4'), admin, projects)).toBe(true);
    expect(canSeePerson(l1, 'y@x', mk('6', 'C', 'L4'), admin, projects)).toBe(true);
  });
});

describe('onsites', () => {
  const projects: any[] = [
    { id: 'p1', name: 'Alpha', status: 'In Progress', team: [{ name: 'Ann', level: 'L3' }, { name: 'Boss', level: 'L1' }] },
    { id: 'p2', name: 'Beta', status: 'In Progress', team: [{ name: 'Ann', level: 'L3' }] },
  ];
  const day = (s: string) => ({ id: 'a' + s, date: s, activity: 'x', onsite: 'Onsite' });
  const plan = { p1: { '2026-12': { activities: [day('2026-12-03'), day('2026-12-04')] } }, p2: { '2026-12': { activities: [day('2026-12-04')] } } };
  const run = (admin: any) => O.computeOnsites(projects, plan, admin, ['2026-12']);

  it('tags the project team minus L1 and flags one person on two projects the same day', () => {
    const r = run({});
    expect(r.entries.every((e: any) => e.person === 'Ann')).toBe(true);
    expect(r.conflicts.map((c: any) => c.date)).toEqual(['2026-12-04']);
  });
  it('"Neither" clears the conflict and drops both onsites that day', () => {
    const r = run({ [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: '', none: true } });
    expect(r.conflicts).toHaveLength(0);
    expect(r.entries.filter((e: any) => e.date === '2026-12-04')).toHaveLength(0);
  });
  it('confirming one project keeps only that one', () => {
    const r = run({ [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Beta' } });
    expect(r.conflicts).toHaveLength(0);
    expect(r.entries.filter((e: any) => e.date === '2026-12-04').map((e: any) => e.project)).toEqual(['Beta']);
  });
  it('counts planned vs actual vs not made vs pending', () => {
    const r = run({
      [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Alpha' },
      [O.visitKey('2026-12-03', 'Ann', 'Alpha')]: { date: '2026-12-03', person: 'Ann', project: 'Alpha', visited: true },
    });
    const st = O.monthStats(r, '2026-12', 'Ann', '2026-12-20');
    expect(st.actual).toBe(1);
    expect(st.pending).toBe(1);
    expect(st.notMade).toBe(0);
  });
  it('a date change keeps the original as planned and records the change', () => {
    const r = run({
      [O.confirmKey('2026-12-04', 'Ann')]: { date: '2026-12-04', person: 'Ann', project: 'Alpha' },
      [O.changeKey('c1')]: { id: 'c1', type: 'date', person: 'Ann', project: 'Alpha', from: '2026-12-03', to: '2026-12-09', remark: 'client asked', at: '2026-12-02T00:00:00Z' },
    });
    expect(r.entries.some((e: any) => e.date === '2026-12-09' && e.project === 'Alpha')).toBe(true);
    expect(r.entries.some((e: any) => e.date === '2026-12-03')).toBe(false);
    expect(r.planned.some((e: any) => e.date === '2026-12-03')).toBe(true);
    expect(O.monthStats(r, '2026-12', 'Ann', '2026-12-20').changed).toHaveLength(1);
  });
});

describe('approval escalation', () => {
  it('stages by waiting time', () => {
    expect(S.escalationStage(2, 3)).toBe(0);
    expect(S.escalationStage(3, 3)).toBe(1);
    expect(S.escalationStage(6, 3)).toBe(2);
    expect(S.escalationStage(9, 0)).toBe(0);
    expect(S.escalationStage(null, 3)).toBe(0);
  });
  it('can be switched off', () => {
    expect(S.escalationAfterDays({ approvalEscalation: { enabled: false } })).toBe(0);
    expect(S.escalationAfterDays({})).toBe(3);
  });
});
