import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../shared';
import * as DW from '../deptWork';
import * as T from '../staffing';
import * as PD from '../planDuty';
import * as C from '../clientPortal';
import * as W from '../myWork';
import { Callout } from './staffing/StaffKit';
import { Card, Donut, Bars, Funnel, type Item } from './mywork/Charts';
import Overview, { type Stuck } from './mywork/Overview';
import PmsTab, { type PmsItem } from './mywork/PmsTab';
import DeptTab from './mywork/DeptTab';

// "My Work": everything waiting on the signed-in person, grouped by project, ranked by priority,
// with ageing analysis and a plain, rule-based recommended action on every row.
// Reads only data the app already loads (nothing new is stored). No bulk approve, by design.

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

const PRI_RANK: Record<string, number> = { Critical: 4, High: 3, Normal: 2, Low: 1 };

export default function MyWork() {
  const navigate = useNavigate();
  const { tree, addNotification } = React.useContext(S.PhaseDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const projects = React.useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const { admin } = React.useContext(S.AdminDataContext);
  const { profile: me, email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const { plan: monthlyPlan } = React.useContext(S.MonthlyPlanDataContext);
  const myName = me?.name;

  const [reminded, setReminded] = React.useState<Record<string, boolean>>({});
  const [view, setView] = React.useState('overview');

  const projById = React.useMemo(() => { const m: any = {}; projects.forEach((p: any) => { m[p.id] = p; }); return m; }, [projects]);
  const clientOf = (pid: string) => (projById[pid]?.name || 'Other') as string; // group by project name

  // ---------- build the work list ----------
  const model = React.useMemo(() => {
    const items: any[] = [];
    const approvals = S.myPendingApprovals(projects, tree, me, admin);
    approvals.forEach((a: any) => {
      const days = a.days ?? 0;
      const carry = /carry forward/i.test(a.label);
      const impl = /Implemented/.test(a.label);
      const score = days + (a.escalated ? 30 : 0);
      const pri = a.escalated || days >= 30 ? 'Critical' : days >= 14 ? 'High' : days >= 4 ? 'Normal' : 'Low';
      let action = days >= 30 ? 'Decide or hand back. It has waited over a month.' : days >= 7 ? 'Review this week.' : 'Review when you can.';
      if (a.escalated) action = 'Escalated to you. Decide today.';
      else if (carry) action = 'Decide the carry forward: approve or send back.';
      else if (/Approve milestone/.test(a.label)) {
        const ms = (tree[a.projectId] || []).flatMap((ph: any) => ph.milestones || []).find((m: any) => m.id === a.msId);
        const open = (ms?.subtasks || []).filter((s: any) => !S.isApproved(s) && s.status !== 'Completed' && s.status !== 'Implemented').length;
        action = open ? `Check first: ${open} sub task${open === 1 ? '' : 's'} still open.` : (days >= 7 ? 'Ready to approve: all sub tasks are done.' : 'Ready to approve: all sub tasks are done.');
      } else if (impl) action = 'Confirm it is live, then approve Implemented.';
      items.push({ kind: carry ? 'Carry forward' : 'Approval', type: carry ? 'Carry forward' : 'Approval', client: clientOf(a.projectId), project: a.project, title: a.label.replace(/^(Escalated — )?(approve )?/i, m => m ? '' : ''), raw: a.label, days, pri, score, action, nav: a, pending: true, escalated: !!a.escalated });
    });

    const waiting: any[] = [];
    projects.forEach((p: any) => {
      (tree[p.id] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
        const push = (item: any, kind: string, stId?: string) => {
          if (!(item.assignees || []).includes(myName)) return;
          if (S.isApproved(item) || item.status === 'Implemented') return;
          if (item.status === 'Completed' && !item.review) return;
          const nav = { projectId: p.id, phaseId: ph.id, msId: ms.id, stId };
          if (item.review === 'Pending Review' || (item.review === 'Implemented Review' && !item.headApprovedImpl)) {
            const q = S.approvalQueueFor(p, tree).find((x: any) => x.item === item);
            const lvl = q?.approverLevel || '';
            const names = S.buildRoster(p, admin).filter((r: any) => r.level === lvl && r.name !== myName).map((r: any) => r.name);
            waiting.push({ id: item.id, name: item.name, project: p.name, client: clientOf(p.id), days: S.daysPending(item) ?? 0, level: lvl, names, nav, kind, level2: q?.what });
            return;
          }
          if (item.status === 'Completed') return;
          const dl = item.deadline || '';
          const days = dl ? S.daysLeft(dl) : null;
          const overdue = !!dl && dl < S.TODAY_ISO;
          const late = overdue ? -(days as number) : 0;
          const pri = overdue ? (late > 7 ? 'Critical' : 'High') : days !== null && days <= 2 ? 'High' : days !== null && days <= 7 ? 'Normal' : 'Low';
          const score = overdue ? 20 + late : days !== null ? Math.max(0, 14 - days) : 0;
          let action = 'Plan ahead.';
          if (overdue) action = late > 7 ? 'Finish it, or change the deadline with a reason.' : 'Finish it today, or tell the approver why it is late.';
          else if (days === null) action = 'Set a deadline so it can be tracked.';
          else if (days <= 7) action = item.status === 'Not Started' ? 'Start now. It is due soon.' : 'Finish it this week.';
          items.push({ kind, type: 'Task', client: clientOf(p.id), project: p.name, title: item.name, days, late, pri, score, action, nav, overdue, deadline: dl, pending: false });
        };
        push(ms, 'Milestone');
        (ms.subtasks || []).forEach((st: any) => push(st, 'Sub Task', st.id));
      }));
    });
    return { items, waiting };
  }, [projects, tree, me, admin, myName, projById]);

  const { items, waiting } = model;
  const pending = items.filter(i => i.pending);
  const overdueTasks = items.filter(i => i.overdue);
  const tasks = items.filter(i => !i.pending);

  // Each person sees only the departments they are tagged to (PMS, Staffing, CRM), limited to the pages they have rights on.
  // A person who sees only their assigned Staffing clients gets work for those clients only.
  const pmsIn = !!myEmail && S.inDept(myEmail, admin, 'pms');
  const dept = React.useMemo(() => {
    if (!myEmail) return { staffing: null as DW.DeptItem[] | null, crm: null as DW.DeptItem[] | null, ad: admin };
    const sCan = (sec: string) => S.staffCan(myEmail, admin, sec, 'View'), cCan = (sec: string) => S.crmCan(myEmail, admin, sec, 'View');
    let ad: any = admin; const ids = S.staffClientIds(myEmail, admin);
    if (ids !== null) {
      const ok = (id: any) => ids.includes(String(id)); const pick = (k: string, f: (r: any) => any) => ({ [k]: (Array.isArray(admin?.[k]) ? admin[k] : []).filter((r: any) => ok(f(r))) });
      ad = { ...admin, ...pick(T.STAFF_KEYS.clients, r => r.id), ...pick(T.STAFF_KEYS.onboarding, r => r.id), ...pick(T.STAFF_KEYS2.openings, r => r.clientId), ...pick(T.STAFF_KEYS2.visits, r => r.clientId), ...pick(T.STAFF_KEYS2.invoices, r => r.clientId), ...pick(T.STAFF_KEYS2.receipts, r => r.clientId), ...pick(T.STAFF_KEYS2.reports, r => r.clientId), ...pick(T.STAFF_KEYS2.payrolls, r => String(r.id || '').split(':')[0]) };
    }
    return { ad, staffing: S.staffAnyAccess(myEmail, admin) ? DW.staffingWork(ad, S.TODAY_ISO, sCan, S.staffCan(myEmail, admin, 'billing', 'View'), S.workDuty(myEmail, admin)) : null, crm: S.crmAnyAccess(myEmail, admin) ? DW.crmWork(admin, S.TODAY_ISO, cCan, myEmail) : null };
  }, [admin, myEmail]);
  const planItems = React.useMemo(() => (pmsIn && myEmail ? PD.planDuties(admin, projects, monthlyPlan, myEmail) : []), [pmsIn, myEmail, admin, projects, monthlyPlan]);
  const go = (n: any) => navigate('/phases', { state: { projectId: n.projectId, phaseId: n.phaseId, msId: n.msId, stId: n.stId } });

  // ---------- reminders ----------
  const remind = (w: any) => {
    if (reminded[w.id] || !w.names.length) return;
    addNotification({
      projectId: w.nav.projectId, project: w.project, tags: w.names, priority: 'high', type: 'Pending Review',
      level: w.nav.stId ? 'subtask' : 'milestone', phaseId: w.nav.phaseId, msId: w.nav.msId, stId: w.nav.stId, itemName: w.name,
      message: `Reminder from ${myName}: "${w.name}" has been waiting for your approval for ${w.days} day${w.days === 1 ? '' : 's'}.`,
    });
    setReminded(r => ({ ...r, [w.id]: true }));
  };
  const remindAll = () => waiting.filter(w => w.names.length && !reminded[w.id]).forEach(remind);

  // ---------- one list across departments ----------
  const tickets = C.useStaffTickets(!!dept.staffing);
  const depts = [pmsIn && 'PMS', dept.staffing && 'Staffing', dept.crm && 'CRM'].filter(Boolean) as string[];
  const tab = depts.some(d => d.toLowerCase() === view) ? view : 'overview';

  const pmsItems: PmsItem[] = [];
  if (pmsIn) {
    items.forEach((i, n) => pmsItems.push({
      key: `pms-${n}`, dept: 'PMS', pri: i.pri, type: i.type, waitingApproval: i.pending, score: i.score, client: i.client, title: i.raw || i.title, action: i.action,
      area: i.pending ? 'Approvals' : i.overdue ? 'Overdue tasks' : 'Upcoming tasks',
      days: i.pending ? i.days : i.overdue ? i.late : undefined,
      sub: `${i.project} · ${i.pending ? `waiting ${i.days} day${i.days === 1 ? '' : 's'}` : i.overdue ? `${i.late} day${i.late === 1 ? '' : 's'} late` : i.days === null ? `${i.kind}, no deadline` : `${i.kind}, due in ${i.days} day${i.days === 1 ? '' : 's'}`}`,
      open: () => go(i.nav),
    }));
    planItems.forEach(x => pmsItems.push({ key: x.id, dept: 'PMS', pri: x.pri, type: 'Monthly plan', waitingApproval: false, score: 5, client: x.project, title: x.title, sub: `${x.project} · ${x.sub}`, area: 'Monthly plans', open: () => navigate(x.to) }));
    pmsItems.sort((a, b) => PRI_RANK[b.pri] - PRI_RANK[a.pri] || b.score - a.score);
  }

  const clientList: any[] = Array.isArray(dept.ad?.[T.STAFF_KEYS.clients]) ? dept.ad[T.STAFF_KEYS.clients] : [];
  const clientNames: Record<string, string> = Object.fromEntries(clientList.map(c => [c.id, c.name]));
  const duty = dept.staffing ? C.ticketCaps(myEmail, admin) : null;
  const toItem = (d: string) => (it: DW.DeptItem): Item => ({ key: `${d}-${it.id}`, dept: d, pri: it.pri, title: it.title, sub: `${it.tag} · ${it.sub}`, area: it.tag, client: it.client, days: it.days, score: it.days || 0, open: () => navigate(it.to) });
  const byUrgency = (a: Item, b: Item) => PRI_RANK[b.pri] - PRI_RANK[a.pri] || b.score - a.score;
  const staffItems = dept.staffing ? [...dept.staffing, ...W.ticketItems(tickets.list, { scope: S.staffClientIds(myEmail, admin), email: myEmail, resolver: !!duty?.resolver, approver: !!duty?.approver }, clientNames, S.TODAY_ISO)].map(toItem('Staffing')).sort(byUrgency) : [];
  const crmItems = (dept.crm || []).map(toItem('CRM')).sort(byUrgency);
  // Upcoming tasks are not yet a problem, so the Overview leaves them to the PMS tab.
  const all: Item[] = [...pmsItems.filter(i => i.area !== 'Upcoming tasks'), ...staffItems, ...crmItems].sort(byUrgency);

  // ---------- team health: only for whoever leads that department ----------
  const meUser = ((admin?.users || []) as any[]).find(u => String(u.email || '').toLowerCase() === String(myEmail || '').toLowerCase());
  const leads = (id: string) => !!myEmail && (S.isSuperAdmin(myEmail, admin) || ['L1', 'L2'].includes(S.deptLevelOf(meUser, admin, id)) || (!S.deptLevelOf(meUser, admin, id) && S.isL1(myEmail, admin)));
  const crmSees = (x: string) => !!myEmail && S.crmCan(myEmail, admin, x, 'View');
  const team = {
    pms: pmsIn && leads('pms') ? W.pmsTeam(projects, tree, S.TODAY_ISO, S.isApproved) : undefined,
    staffing: dept.staffing && leads('staffing') && S.staffCan(myEmail, admin, 'clients', 'View') ? W.staffingPulse(dept.ad, tickets.list, S.TODAY_ISO, S.staffCan(myEmail, admin, 'billing', 'View')) : undefined,
    crm: dept.crm && leads('bd') && crmSees('opps') ? W.crmPulse(admin) : undefined,
  };
  const myPipeline = dept.crm && crmSees('opps') ? (team.crm || W.crmPulse(admin, myName)) : undefined;

  // ---------- stuck with others ----------
  const pmsStuck: Stuck[] = [...waiting].sort((a, b) => b.days - a.days).slice(0, 15).map((w, i) => ({
    key: `w-${w.id}-${i}`, dept: 'PMS', title: w.name, sub: `${w.project} · ${w.days}d with ${w.names.join(', ') || w.level || 'the approver'}`, open: () => go(w.nav),
    remind: w.names.length ? () => remind(w) : undefined, reminded: !!reminded[w.id],
  }));
  const otherStuck: Stuck[] = [];
  if (dept.staffing) {
    S.workRecords(admin).filter((r: any) => String(r.email || '').toLowerCase() === String(myEmail).toLowerCase() && r.submittedOn && !r.review?.on)
      .forEach((r: any) => otherStuck.push({ key: `ws-${r.id}`, dept: 'Staffing', title: `Work report: ${T.workWeekLabel(r.week)}`, sub: `Submitted ${r.submittedOn}, not yet acknowledged`, open: () => navigate('/staffworksummary') }));
    tickets.list.filter(t => C.isUnresolved(t) && t.status === 'Awaiting approval' && String(t.resolution?.byEmail || '').toLowerCase() === String(myEmail).toLowerCase())
      .forEach(t => otherStuck.push({ key: `tk-${t.id}`, dept: 'Staffing', title: t.subject, sub: `${clientNames[t.clientId] || 'Client'} · resolution waiting for L1 approval`, open: () => navigate('/stafftickets') }));
  }
  if (dept.crm && crmSees('proposals')) {
    const opps: any[] = Array.isArray(admin?.['crm:opps']) ? admin['crm:opps'] : [];
    ((Array.isArray(admin?.['crm:proposals']) ? admin['crm:proposals'] : []) as any[]).filter(p => (p.status === 'Sent' || p.status === 'Negotiating') && opps.find(o => o.id === p.oppId)?.owner === myName)
      .forEach(p => otherStuck.push({ key: `pr-${p.id}`, dept: 'CRM', title: p.title || 'Proposal', sub: `With the client${p.sentOn ? ` since ${p.sentOn}` : ''}`, open: () => navigate('/crmproposals') }));
  }
  const stuck = [...pmsStuck, ...otherStuck];
  const remindEveryone = waiting.some(w => w.names.length && !reminded[w.id]) ? remindAll : undefined;

  return (
    <div className="space-y-4 w-full">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">My Work</h1>
        {depts.length > 0 && <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1" role="tablist">
          {['Overview', ...depts].map(label => { const id = label.toLowerCase(), on = tab === id; const crit = (label === 'Overview' ? all : all.filter(x => x.dept === label)).filter(x => x.pri === 'Critical').length;
            return <button key={id} type="button" role="tab" aria-selected={on} onClick={() => setView(id)} className={`text-sm px-3.5 py-1.5 rounded-xl transition-colors ${on ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
              {label}{crit > 0 && <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${on ? 'bg-white/25' : 'bg-red-100 text-red-700'}`}>{crit}</span>}</button>; })}
        </div>}
      </div>
      {tickets.error && <Callout tone="bad">{tickets.error}</Callout>}

      {!depts.length && <Card><p className="text-sm text-slate-500">You are not tagged to a department yet, so there is nothing to show here. Ask an administrator to map you in Administration → Roles & Permissions.</p></Card>}
      {depts.length > 0 && <div key={tab} className="cp-tab">
        {tab === 'overview' && <Overview greeting={`${greeting()}${myName ? `, ${myName.split(' ')[0]}` : ''}`} items={all} approvals={pmsItems.filter(i => i.waitingApproval).length + [...staffItems, ...crmItems].filter(x => /approv|confirmation|acknowledge|review|ready for you/i.test(x.title)).length}
          overdue={pmsItems.filter(i => i.area === 'Overdue tasks').length} depts={depts} stuck={stuck} onRemindAll={remindEveryone} go={setView} team={team} />}
        {tab === 'pms' && <PmsTab items={pmsItems} stuck={pmsStuck} onRemindAll={remindEveryone} team={team.pms} go={navigate} />}
        {tab === 'staffing' && <DeptTab key="staffing" dept="Staffing" items={staffItems} byClient>
          {team.staffing && <div className="grid gap-4 md:grid-cols-2">
            <Card i={1} title="Staffed against required" sub="Team health across your clients.">
              <div className="flex items-center gap-4 mb-3">
                <Donut size={104} parts={[{ label: 'Deployed', value: team.staffing.deployed, color: '#7c3aed' }, { label: 'Short', value: Math.max(0, team.staffing.required - team.staffing.deployed), color: '#fbbf24' }]} centre={`${team.staffing.fill}%`} caption="filled" />
                <div className="text-xs text-slate-500 space-y-0.5"><div><b className="text-slate-800">{team.staffing.deployed}</b> of {team.staffing.required} deployed</div><div><b className="text-slate-800">{team.staffing.openTickets}</b> open complaint{team.staffing.openTickets === 1 ? '' : 's'}{team.staffing.lateTickets ? `, ${team.staffing.lateTickets} late` : ''}</div><div><b className="text-slate-800">{team.staffing.expiring}</b> contract{team.staffing.expiring === 1 ? '' : 's'} ending in 60 days</div>{team.staffing.overdueAmount !== null && <div><b className={team.staffing.overdueAmount ? 'text-red-600' : 'text-slate-800'}>₹{Math.round(team.staffing.overdueAmount).toLocaleString('en-IN')}</b> invoices overdue</div>}</div>
              </div>
            </Card>
            <Card i={2} title="Fill by client" sub="Lowest first.">
              <Bars wide max={100} empty="No required headcount recorded." rows={team.staffing.byClient.slice(0, 8).map(c => ({ key: c.id, label: c.name, note: `${c.deployed}/${c.required}`, segments: [{ value: c.deployed / c.required * 100, color: c.deployed < c.required ? '#fbbf24' : '#10b981', label: 'Filled %' }] }))} />
            </Card>
          </div>}
        </DeptTab>}
        {tab === 'crm' && <DeptTab key="crm" dept="CRM" items={crmItems}>
          {myPipeline && <Card i={1} title={team.crm ? 'Deal pipeline' : 'My deal pipeline'} sub={`${myPipeline.openDeals} open deal${myPipeline.openDeals === 1 ? '' : 's'}`}><Funnel rows={myPipeline.funnel} color="#0284c7" /></Card>}
        </DeptTab>}
      </div>}
    </div>
  );
}
