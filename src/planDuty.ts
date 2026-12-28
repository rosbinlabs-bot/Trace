// Monthly Plan duty: the plan for the new month is prepared on the 1st to 3rd. If it is not confirmed and finalized,
// the project's L2 (the plan owner) is reminded on the 2nd and the 3rd, their reporting person and L1 are told too,
// and from the 4th the system freezes it by itself. Pure rules so they are easy to test.
import * as S from './shared';
import { hasOversight } from './noticeScope';

export const AUTO_FREEZE_DAY = 4;
export const AUTO_NOTE_DAYS = 7; // how long a "frozen by the system" note stays in My Work and the bell
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const between = (a: string, b: string) => Math.round((new Date(b + 'T00:00:00Z').getTime() - new Date(a + 'T00:00:00Z').getTime()) / 86400000);

export type PlanDuty = { id: string; kind: 'remind' | 'missing' | 'auto'; projectId: string; project: string; monthKey: string; pri: 'High' | 'Normal'; title: string; sub: string; to: string };

export const planHasContent = (pd: any): boolean => !!pd && ((pd.activities || []).some((a: any) => String(a.activity || '').trim()) || (pd.objectives || []).some((o: any) => String(o.text || '').trim()));

// The plan owner is whoever sits at the project's approver level (L2, or the highest level on the team).
export const planOwners = (project: any, admin: any): { name: string; email: string }[] => {
  const lvl = S.approverLevelFor('subtask', project);
  return (project?.team || []).filter((t: any) => t.level === lvl).map((t: any) => {
    const u = (admin?.users || []).find((x: any) => x.status === 'Active' && x.type !== 'Client' && x.name === t.name);
    return { name: t.name, email: String(u?.email || '').toLowerCase() };
  });
};
const reportersOf = (ownerEmail: string, admin: any): string[] => { const m = ownerEmail ? S.deptManagerOf(ownerEmail, admin, 'pms') : null; return m ? [m.email] : []; };

// Projects whose plan for this month should be frozen by the system now.
export const autoFreezeTargets = (projects: any[], plan: any, today: string): string[] => {
  if (dayOf(today) < AUTO_FREEZE_DAY) return [];
  const mk = today.slice(0, 7);
  return (projects || []).filter(p => { const pd = plan?.[p.id]?.[mk]; return !!pd && pd.confirmStatus !== 'Final' && planHasContent(pd); }).map(p => p.id);
};
export const freezeBySystem = (pd: any, today: string, ownerNames: string[]) => ({
  ...pd, activities: (pd.activities || []).filter((a: any) => String(a.activity || '').trim()),
  confirmStatus: 'Final', pendingLevel: undefined, approvedBy: 'System (auto)', approvedAt: today,
  autoFrozen: true, autoFrozenAt: today, autoFrozenFor: ownerNames.join(', '),
});

export const planDuties = (admin: any, projects: any[], plan: any, email: string, today: string = S.TODAY_ISO): PlanDuty[] => {
  const me = String(email || '').toLowerCase(); if (!me) return [];
  const mk = today.slice(0, 7), day = dayOf(today), label = S.monthLabel(mk), l1 = hasOversight(email, admin);
  const out: PlanDuty[] = [];
  (projects || []).forEach(p => {
    if (S.isProjectInactive(p)) return;
    const pd = plan?.[p.id]?.[mk]; const final = pd?.confirmStatus === 'Final';
    const owners = planOwners(p, admin);
    const isOwner = owners.some(o => o.email === me);
    const isReporter = owners.some(o => reportersOf(o.email, admin).includes(me));
    if (!isOwner && !isReporter && !l1) return;
    const names = owners.map(o => o.name).join(', ') || 'the project team';
    const has = planHasContent(pd);
    const base = { projectId: p.id, project: p.name, monthKey: mk, to: '/monthlyplan' };
    if (!final && (day === 2 || day === 3)) {
      const last = day === 3 ? 'Today is the last day.' : 'Tomorrow is the last day.';
      out.push(isOwner
        ? { ...base, id: `${p.id}:${mk}:remind${day}`, kind: 'remind', pri: day === 3 ? 'High' : 'Normal', title: has ? `Confirm and finalize the ${label} plan for ${p.name}` : `Prepare and finalize the ${label} plan for ${p.name}`, sub: `${last} It freezes by itself on the 4th.` }
        : { ...base, id: `${p.id}:${mk}:remind${day}`, kind: 'remind', pri: day === 3 ? 'High' : 'Normal', title: `${names}: ${label} plan for ${p.name} is not finalized`, sub: `${last} It freezes by itself on the 4th${has ? '' : ', and no plan has been prepared yet'}.` });
    }
    if (!final && !has && day > 3 && day <= 10) out.push({ ...base, id: `${p.id}:${mk}:missing`, kind: 'missing', pri: 'High', title: `No ${label} plan was prepared for ${p.name}`, sub: isOwner ? 'The window to prepare it has closed. Add it now.' : `${names} did not prepare it in time.` });
    if (pd?.autoFrozen && pd.autoFrozenAt && between(pd.autoFrozenAt, today) <= AUTO_NOTE_DAYS) out.push({ ...base, id: `${p.id}:${mk}:auto`, kind: 'auto', pri: 'High', title: isOwner ? `${p.name}: your ${label} plan was frozen by the system` : `${p.name}: ${label} plan was frozen by the system`, sub: isOwner ? 'You had not confirmed it by the 3rd.' : `${pd.autoFrozenFor || names} had not confirmed it by the 3rd.` });
  });
  return out;
};

// Same items for the notification bell.
export const planAlertItems = (admin: any, projects: any[], plan: any, email: string, today: string = S.TODAY_ISO): any[] =>
  planDuties(admin, projects, plan, email, today).map(x => ({ id: `PLAN-${x.id}`, type: 'Plan Alert', when: today, priority: x.pri === 'High' ? 'high' : 'normal', local: true, projectId: x.projectId, forEmails: [email.toLowerCase()], message: `${x.title}. ${x.sub}`, to: x.to }));
