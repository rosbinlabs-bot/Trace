import * as S from './shared';

// Who receives which update. One rule for the bell, pop-ups and Ping, so nothing about a project or a department
// reaches someone it does not concern. Having the Admin permission level lets a person open records; it does NOT
// subscribe them to every project's updates.
//   Project updates: the PMS team and guests of that project, plus oversight (Super Admin, and PMS L1).
//   Billing due:     the same people, plus Accounts.
//   Staffing alerts: people tagged to Staffing. Common Ping channels: whoever may open that channel.
//   Company-wide notices: everyone, unless the notice names people, then only them.
const low = (v: any) => String(v || '').trim().toLowerCase();
const userOf = (email: string, admin: any) => (admin?.users || []).find((u: any) => low(u.email) === low(email));

// Tagged to Staffing or Business Development, with no explicit PMS tag (PMS is otherwise open to everyone by default).
const otherDeptOnly = (u: any, admin: any): boolean => {
  const m = S.deptMapOf(admin); if (!m.enabled) return false;
  const pms = m.departments.find((d) => d.kind === 'pms'); if (!pms) return false;
  const explicit = m.members.some((x) => x.deptId === pms.id && low(x.email) === low(u.email))
    || Object.keys(m.designations[pms.id] || {}).some((x) => low(x) === low(u.designation)) || S.deptByUserDept(u, pms);
  return !explicit && m.departments.some((d) => (d.kind === 'staffing' || d.kind === 'bd' || d.kind === 'marketing') && S.inDept(u.email, admin, d.id));
};
const pmsId = (admin: any) => S.deptMapOf(admin).departments.find((d) => d.kind === 'pms')?.id || 'pms';
const inPms = (email: string, admin: any) => S.inDept(email, admin, pmsId(admin));

export const hasOversight = (email: string, admin: any): boolean => {
  const u = userOf(email, admin);
  if (!u || u.status !== 'Active' || u.type === 'Client') return false;
  if (S.isSuperAdmin(email, admin)) return true;
  if (!inPms(email, admin) || otherDeptOnly(u, admin)) return false;
  return (S.deptLevelOf(u, admin, pmsId(admin)) || u.level || S.designationHierarchyLevel(u.designation, admin) || '') === 'L1';
};
const isMember = (p: any, name: string) => !!name && ((p?.team || []).some((t: any) => t.name === name) || (p?.guests || []).includes(name));
const isAccounts = (u: any) => /(^|[^a-z])accounts?([^a-z]|$|ant)/i.test(`${u?.dept || ''} ${u?.designation || ''}`);

// The projects whose updates this person receives.
export const noticeProjects = (projects: any[], email: string, admin: any): any[] => {
  if (!inPms(email, admin)) return [];
  if (hasOversight(email, admin)) return projects || [];
  const name = userOf(email, admin)?.name;
  return (projects || []).filter((p) => isMember(p, name));
};

export const canReceive = (n: any, ctx: { email: string; admin: any; role: string; projects: any[] }): boolean => {
  const { email, admin, role, projects } = ctx;
  const u = userOf(email, admin);
  if (!u) return false;
  const type = String(n.type || '');
  if (n.forEmails && !n.forEmails.some((e: string) => low(e) === low(email))) return false;
  const kindId = (k: string) => S.deptMapOf(admin).departments.find((d) => d.kind === k)?.id || k;
  if (type === 'Staff Alert' || type === 'Staff') return S.inDept(email, admin, kindId('staffing'));
  if (type.startsWith('CRM Event')) return true; // already addressed to the tagged people
  if (type === 'Plan Alert') return inPms(email, admin); // built per person: plan owner, their reporting person or L1
  const named = (n.tags || []).length > 0;
  const taggedMe = (n.tags || []).includes(u.name);
  const noProject = !n.projectId && (!n.project || n.project === 'General');
  if (n.audience === 'admins') return role === 'admin' && (noProject || inPms(email, admin));
  if (n.projectId && S.isCommonChannel(n.projectId)) return S.pingRight(n.projectId, email, admin) !== 'None' && (!named || taggedMe);
  if (noProject) return !named || taggedMe || S.isSuperAdmin(email, admin);
  if (type === 'Billing Due Soon' && isAccounts(u)) return true;
  return noticeProjects(projects, email, admin).some((p) => (n.projectId ? p.id === n.projectId : p.name === n.project));
};
