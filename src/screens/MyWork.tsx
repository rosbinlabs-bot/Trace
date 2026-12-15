import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../shared';
import * as DW from '../deptWork';
import * as T from '../staffing';
import * as PD from '../planDuty';

// "My Work": everything waiting on the signed-in person, grouped by project, ranked by priority,
// with ageing analysis and a plain, rule-based recommended action on every row.
// Reads only data the app already loads (nothing new is stored). No bulk approve, by design.

function useCountUp(target: number, ms = 700) {
  const [v, setV] = React.useState(0);
  React.useEffect(() => {
    let raf = 0; const t0 = performance.now();
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(target * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
const Num = ({ n }: { n: number }) => <>{useCountUp(n)}</>;

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

const PRI: any = {
  Critical: { c: 'bg-red-100 text-red-700', bar: 'bg-red-500', edge: 'border-l-red-500', rank: 4 },
  High:     { c: 'bg-amber-100 text-amber-700', bar: 'bg-amber-400', edge: 'border-l-amber-400', rank: 3 },
  Normal:   { c: 'bg-blue-100 text-blue-700', bar: 'bg-blue-400', edge: 'border-l-blue-300', rank: 2 },
  Low:      { c: 'bg-slate-100 text-slate-600', bar: 'bg-slate-300', edge: 'border-l-slate-200', rank: 1 },
};
const BUCKETS: [string, number, number][] = [['0–3 days', 0, 3], ['4–7 days', 4, 7], ['8–14 days', 8, 14], ['15–30 days', 15, 30], ['30+ days', 31, 9999]];
const ageWeight = (d: number) => d <= 3 ? 0 : d <= 7 ? 1 : d <= 14 ? 3 : d <= 30 ? 6 : 10;

function Ring({ pct, color, size = 64 }: { pct: number; color: string; size?: number }) {
  const r = 26, c = 2 * Math.PI * r;
  const [p, setP] = React.useState(0);
  React.useEffect(() => { const t = setTimeout(() => setP(pct), 150); return () => clearTimeout(t); }, [pct]);
  return (
    <svg viewBox="0 0 64 64" style={{ width: size, height: size }} className="-rotate-90 shrink-0">
      <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" className="text-slate-200" strokeWidth="6" />
      <circle cx="32" cy="32" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)' }} />
    </svg>
  );
}

export default function MyWork() {
  const navigate = useNavigate();
  const { tree, addNotification } = React.useContext(S.PhaseDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const projects = React.useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const { admin } = React.useContext(S.AdminDataContext);
  const { profile: me, email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const { plan: monthlyPlan } = React.useContext(S.MonthlyPlanDataContext);
  const myName = me?.name;

  const [fClient, setFClient] = React.useState('All');
  const [fType, setFType] = React.useState('All');
  const [fPri, setFPri] = React.useState('All');
  const [fBucket, setFBucket] = React.useState<number | null>(null);
  const [open, setOpen] = React.useState<Record<string, boolean>>({});
  const [showAll, setShowAll] = React.useState<Record<string, boolean>>({});
  const [deptOpen, setDeptOpen] = React.useState<Record<string, boolean>>({});
  const [reminded, setReminded] = React.useState<Record<string, boolean>>({});
  const [view, setView] = React.useState('overview');
  const [ovAllShown, setOvAllShown] = React.useState(false);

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

  // ---------- health ----------
  const onTrack = tasks.length ? Math.round(((tasks.length - overdueTasks.length) / tasks.length) * 100) : 100;
  const wsum = pending.reduce((s, i) => s + ageWeight(i.days) + (i.escalated ? 5 : 0), 0) + overdueTasks.length * 5;
  const health = Math.round(100 / (1 + wsum / 25));
  const healthBand = health >= 80 ? { t: 'Healthy', c: '#10b981' } : health >= 50 ? { t: 'Watch', c: '#f59e0b' } : { t: 'At risk', c: '#ef4444' };

  // ---------- ageing + clients ----------
  const ageCounts = BUCKETS.map(([, lo, hi]) => pending.filter(i => i.days >= lo && i.days <= hi).length);
  const maxAge = Math.max(1, ...ageCounts);
  const byClient: Record<string, any[]> = {};
  items.forEach(i => { (byClient[i.client] = byClient[i.client] || []).push(i); });
  const clientNames = Object.keys(byClient).sort();

  // ---------- filtering ----------
  const filtered = items.filter(i =>
    (fClient === 'All' || i.client === fClient) &&
    (fType === 'All' || i.type === fType) &&
    (fPri === 'All' || i.pri === fPri) &&
    (fBucket === null || (i.pending && i.days >= BUCKETS[fBucket][1] && i.days <= BUCKETS[fBucket][2])));
  const groups: Record<string, any[]> = {};
  filtered.forEach(i => { (groups[i.client] = groups[i.client] || []).push(i); });
  Object.values(groups).forEach(g => g.sort((a, b) => PRI[b.pri].rank - PRI[a.pri].rank || b.score - a.score));
  const groupList = Object.entries(groups).sort((a, b) => {
    const ra = Math.max(...a[1].map(i => PRI[i.pri].rank * 1000 + i.score)), rb = Math.max(...b[1].map(i => PRI[i.pri].rank * 1000 + i.score));
    return rb - ra || b[1].length - a[1].length;
  });
  const filtering = fClient !== 'All' || fType !== 'All' || fPri !== 'All' || fBucket !== null;
  const clearAll = () => { setFClient('All'); setFType('All'); setFPri('All'); setFBucket(null); };
  const isOpen = (name: string, idx: number) => open[name] === undefined ? (idx === 0 || filtering) : open[name];

  // Each person sees only the departments they are tagged to (PMS, Staffing, CRM), limited to the pages they have rights on.
  // A person who sees only their assigned Staffing clients gets work for those clients only.
  const pmsIn = !!myEmail && S.inDept(myEmail, admin, 'pms');
  const dept = React.useMemo(() => {
    if (!myEmail) return { staffing: null as DW.DeptItem[] | null, crm: null as DW.DeptItem[] | null };
    const sCan = (sec: string) => S.staffCan(myEmail, admin, sec, 'View'), cCan = (sec: string) => S.crmCan(myEmail, admin, sec, 'View');
    let ad: any = admin; const ids = S.staffClientIds(myEmail, admin);
    if (ids !== null) {
      const ok = (id: any) => ids.includes(String(id)); const pick = (k: string, f: (r: any) => any) => ({ [k]: (Array.isArray(admin?.[k]) ? admin[k] : []).filter((r: any) => ok(f(r))) });
      ad = { ...admin, ...pick(T.STAFF_KEYS.clients, r => r.id), ...pick(T.STAFF_KEYS.onboarding, r => r.id), ...pick(T.STAFF_KEYS2.openings, r => r.clientId), ...pick(T.STAFF_KEYS2.visits, r => r.clientId), ...pick(T.STAFF_KEYS2.invoices, r => r.clientId), ...pick(T.STAFF_KEYS2.receipts, r => r.clientId), ...pick(T.STAFF_KEYS2.reports, r => r.clientId), ...pick(T.STAFF_KEYS2.payrolls, r => String(r.id || '').split(':')[0]) };
    }
    return { staffing: S.staffAnyAccess(myEmail, admin) ? DW.staffingWork(ad, S.TODAY_ISO, sCan, S.staffCan(myEmail, admin, 'billing', 'View'), S.workDuty(myEmail, admin)) : null, crm: S.crmAnyAccess(myEmail, admin) ? DW.crmWork(admin, S.TODAY_ISO, cCan, myEmail) : null };
  }, [admin, myEmail]);
  const planItems = React.useMemo(() => (pmsIn && myEmail ? PD.planDuties(admin, projects, monthlyPlan, myEmail) : []), [pmsIn, myEmail, admin, projects, monthlyPlan]);
  const go = (n: any) => navigate('/phases', { state: { projectId: n.projectId, phaseId: n.phaseId, msId: n.msId, stId: n.stId } });

  // ---------- start-here suggestions ----------
  const sugg: any[] = [];
  const oldestApproval = [...pending].sort((a, b) => b.score - a.score)[0];
  const critByClient: Record<string, any[]> = {};
  pending.filter(i => i.pri === 'Critical').forEach(i => { (critByClient[i.client] = critByClient[i.client] || []).push(i); });
  const topCrit = Object.entries(critByClient).sort((a, b) => b[1].length - a[1].length)[0];
  if (topCrit) sugg.push({ tone: 'bg-red-500', title: `Clear ${topCrit[1].length} critical approval${topCrit[1].length === 1 ? '' : 's'} in ${topCrit[0]}`, sub: `The oldest has waited ${Math.max(...topCrit[1].map(i => i.days))} days.`, act: () => { setFClient(topCrit[0]); setFPri('Critical'); setFType('All'); setFBucket(null); } });
  if (overdueTasks.length) sugg.push({ tone: 'bg-amber-400', title: `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'} of yours`, sub: 'Finish them or update the deadline with a reason.', act: () => { setFType('Task'); setFPri('All'); setFClient('All'); setFBucket(null); } });
  const stuckOthers = waiting.filter(w => w.days >= 3);
  if (stuckOthers.length) sugg.push({ tone: 'bg-blue-400', title: `${stuckOthers.length} of your items are stuck with approvers`, sub: 'Send a reminder from the panel on the right.', act: () => document.getElementById('mw-waiting')?.scrollIntoView({ behavior: 'smooth' }) });
  if (!sugg.length) sugg.push({ tone: 'bg-emerald-500', title: 'You are all caught up', sub: 'Nothing urgent needs you right now.', act: null });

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

  // ---------- consolidated overview (for people in two or more departments) ----------
  const nDept = (pmsIn ? 1 : 0) + (dept.staffing ? 1 : 0) + (dept.crm ? 1 : 0);
  const multi = nDept >= 2;
  const tab = multi ? view : 'all';
  const DEPT_TINT: any = { PMS: 'bg-brand-50 text-brand-700', Staffing: 'bg-violet-50 text-violet-700', CRM: 'bg-sky-50 text-sky-700' };
  const APPROVAL_RE = /approval|confirmation|acknowledge|review|ready for you/i;
  type OvItem = { dept: string; pri: string; title: string; sub: string; open: () => void; score: number; approval: boolean };
  const ovAll: OvItem[] = [];
  if (pmsIn) {
    pending.forEach(i => ovAll.push({ dept: 'PMS', pri: i.pri, title: i.raw || i.title, sub: `${i.project} · waiting ${i.days} day${i.days === 1 ? '' : 's'}`, open: () => go(i.nav), score: i.score, approval: true }));
    overdueTasks.forEach(i => ovAll.push({ dept: 'PMS', pri: i.pri, title: i.title, sub: `${i.project} · ${i.late} day${i.late === 1 ? '' : 's'} late`, open: () => go(i.nav), score: i.score, approval: false }));
  }
  planItems.forEach(x => ovAll.push({ dept: 'PMS', pri: x.pri, title: x.title, sub: `${x.project} · ${x.sub}`, open: () => navigate(x.to), score: 5, approval: false }));
  ([['Staffing', dept.staffing], ['CRM', dept.crm]] as [string, DW.DeptItem[] | null][]).forEach(([d, list]) => (list || []).forEach(it => ovAll.push({ dept: d, pri: it.pri, title: it.title, sub: `${it.tag} · ${it.sub}`, open: () => navigate(it.to), score: 0, approval: APPROVAL_RE.test(it.title) })));
  ovAll.sort((a, b) => PRI[b.pri].rank - PRI[a.pri].rank || b.score - a.score);
  const ovCrit = ovAll.filter(x => x.pri === 'Critical');
  const ovAppr = ovAll.filter(x => x.approval);
  const ovOldest = Math.max(0, ...pending.map(i => i.days));
  const deptCards = ([['PMS', pmsIn], ['Staffing', !!dept.staffing], ['CRM', !!dept.crm]] as [string, boolean][]).filter(x => x[1]).map(([d]) => ({ id: d.toLowerCase(), name: d, n: ovAll.filter(x => x.dept === d).length, crit: ovAll.filter(x => x.dept === d && x.pri === 'Critical').length }));

  // ---------- small pieces ----------
  const Card = ({ children, className = '', style }: any) => <div style={style} className={`bento bg-white rounded-2xl border border-slate-200 ${className}`}>{children}</div>;
  const sel = 'text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 outline-none focus:border-brand-400';

  const Row = ({ it, i }: any) => (
    <button onClick={() => go(it.nav)} style={{ animation: `dash-row .35s ${Math.min(i, 10) * 40}ms both ease-out` }}
      className={`group w-full text-left flex items-start gap-3 pl-3 pr-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors border-l-4 ${PRI[it.pri].edge}`}>
      <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${PRI[it.pri].c}`}>{it.pri}{it.pending ? ` · ${it.days}d` : it.overdue ? ` · ${it.late}d late` : it.days !== null && it.days !== undefined ? ` · ${it.days}d left` : ''}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm text-slate-800 truncate">{it.raw || it.title}</span>
        <span className="block text-xs text-slate-400 truncate">{it.kind}</span>
        <span className="block text-xs text-brand-600 mt-0.5">→ {it.action}</span>
      </span>
      <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all mt-1">›</span>
    </button>
  );

  return (
    <div className="space-y-5 w-full">
      {/* Header + health rings */}
      <div className="flex flex-wrap items-center justify-between gap-4" style={{ animation: 'dash-rise .45s both cubic-bezier(.2,.8,.2,1)' }}>
        <div>
          <div className="text-sm text-slate-500">{greeting()}{myName ? `, ${myName.split(' ')[0]}` : ''}</div>
          <h1 className="text-2xl font-semibold text-slate-900">My Work</h1>
        </div>
        {pmsIn && tab !== 'overview' && (tab === 'all' || tab === 'pms') && <div className="flex gap-3">
          <Card className="flex items-center gap-3 px-4 py-2.5">
            <div className="relative"><Ring pct={health} color={healthBand.c} /><div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-800"><Num n={health} /></div></div>
            <div><div className="text-sm font-semibold text-slate-800">Pending health</div><div className="text-xs" style={{ color: healthBand.c }}>{healthBand.t}</div><div className="text-[10px] text-slate-400">Counts approval ageing</div></div>
          </Card>
          <Card className="flex items-center gap-3 px-4 py-2.5">
            <div className="relative"><Ring pct={onTrack} color="#3b5bdb" /><div className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-slate-800"><Num n={onTrack} /></div></div>
            <div><div className="text-sm font-semibold text-slate-800">On track</div><div className="text-xs text-slate-500">{tasks.length - overdueTasks.length} of {tasks.length} tasks</div><div className="text-[10px] text-slate-400">Not overdue</div></div>
          </Card>
        </div>}
      </div>

      {multi && (
        <div className="flex flex-wrap gap-2" style={{ animation: 'pop-fade .4s both' }}>
          {([['overview', 'Overview', ovCrit.length], ...deptCards.map(d => [d.id, d.name, d.crit])] as [string, string, number][]).map(([id, label, crit]) => (
            <button key={id} onClick={() => setView(id)} className={`text-sm px-3.5 py-1.5 rounded-xl border transition-colors ${view === id ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'}`}>
              {label}{crit > 0 && <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${view === id ? 'bg-white/25 text-white' : 'bg-red-100 text-red-700'}`}>{crit}</span>}
            </button>))}
        </div>
      )}

      {multi && view === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
            {([['Critical', ovCrit.length, ovCrit.length ? 'text-red-600' : 'text-slate-800', ''], ['Need your approval', ovAppr.length, 'text-slate-800', ''], ['Overdue tasks', overdueTasks.length, overdueTasks.length ? 'text-amber-600' : 'text-slate-800', ''], ['Stuck with approvers', stuckOthers.length, 'text-slate-800', ''], ['Oldest approval wait', ovOldest, ovOldest >= 14 ? 'text-red-600' : 'text-slate-800', ovOldest ? ' d' : '']] as [string, number, string, string][]).map(([l, v, c, u], i) => (
              <Card key={l} className="px-4 py-3" style={{ animation: `dash-rise .45s ${i * 50}ms both cubic-bezier(.2,.8,.2,1)` }}>
                <div className="text-xs text-slate-500">{l}</div>
                <div className={`text-2xl font-semibold tabular-nums ${c}`}><Num n={v} />{u}</div>
              </Card>))}
          </div>

          <div className={`grid gap-3 ${deptCards.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
            {deptCards.map((d, i) => (
              <button key={d.id} onClick={() => setView(d.id)} style={{ animation: `dash-rise .5s ${120 + i * 70}ms both cubic-bezier(.2,.8,.2,1)` }} className="bento text-left bg-white rounded-2xl border border-slate-200 px-4 py-3.5 flex items-center gap-3 hover:border-brand-300 hover:shadow-sm transition-all">
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-semibold shrink-0 ${DEPT_TINT[d.name]}`}>{d.name.slice(0, 1)}</span>
                <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-800">{d.name}</span><span className="block text-xs text-slate-400">{d.n ? `${d.n} item${d.n === 1 ? '' : 's'} to look into` : 'Nothing needs you here'}</span></span>
                {d.crit > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">{d.crit} critical</span>}
                <span className="text-slate-300">›</span>
              </button>))}
          </div>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
            <Card className="overflow-hidden" style={{ animation: 'dash-rise .5s .25s both cubic-bezier(.2,.8,.2,1)' }}>
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <div><div className="text-sm font-semibold text-slate-800">Major things to address</div><div className="text-xs text-slate-400">Across all your departments, most urgent first.</div></div>
                <span className="text-xs text-slate-400">{ovAll.length} item{ovAll.length === 1 ? '' : 's'}</span>
              </div>
              {!ovAll.length && <div className="p-10 text-center text-sm text-slate-400">You are all caught up. Nothing needs you right now.</div>}
              {(ovAllShown ? ovAll : ovAll.slice(0, 10)).map((it, i) => (
                <button key={i} onClick={it.open} style={{ animation: `dash-row .35s ${Math.min(i, 10) * 40}ms both ease-out` }} className={`group w-full text-left flex items-start gap-3 pl-3 pr-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors border-l-4 ${PRI[it.pri].edge}`}>
                  <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${PRI[it.pri].c}`}>{it.pri}</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800">{it.title}</span><span className="block text-xs text-slate-400 truncate">{it.sub}</span></span>
                  <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${DEPT_TINT[it.dept]}`}>{it.dept}</span>
                  <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all mt-1">›</span>
                </button>))}
              {ovAll.length > 10 && <button onClick={() => setOvAllShown(v => !v)} className="w-full py-2.5 text-xs text-brand-600 hover:bg-slate-50">{ovAllShown ? 'Show fewer' : `Show all ${ovAll.length}`}</button>}
            </Card>

            <div className="space-y-4 lg:sticky lg:top-4">
              <Card className="p-4" style={{ animation: 'dash-rise .5s .3s both' }}>
                <div className="text-sm font-semibold text-slate-800">Needs your approval</div>
                <div className="text-xs text-slate-400 mb-2">Waiting for your decision, oldest first.</div>
                {!ovAppr.length && <div className="text-xs text-slate-400 py-2">Nothing is waiting for your approval.</div>}
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {[...ovAppr].sort((a, b) => b.score - a.score || PRI[b.pri].rank - PRI[a.pri].rank).slice(0, 12).map((it, i) => (
                    <button key={i} onClick={it.open} className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50">
                      <span className="flex-1 min-w-0"><span className="block text-xs text-slate-800 truncate">{it.title}</span><span className="block text-[11px] text-slate-400 truncate">{it.sub}</span></span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${DEPT_TINT[it.dept]}`}>{it.dept}</span>
                    </button>))}
                </div>
              </Card>

              <Card className="p-4" style={{ animation: 'dash-rise .5s .38s both' }}>
                <div className="text-sm font-semibold text-slate-800">Alerts</div>
                <div className="text-xs text-slate-400 mb-2">Critical items and things that are stuck.</div>
                {!ovCrit.length && !stuckOthers.length && <div className="text-xs text-slate-400 py-2">No alerts right now.</div>}
                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                  {ovCrit.slice(0, 8).map((it, i) => (
                    <button key={i} onClick={it.open} className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50">
                      <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
                      <span className="flex-1 min-w-0"><span className="block text-xs text-slate-800 truncate">{it.title}</span><span className="block text-[11px] text-slate-400 truncate">{it.sub}</span></span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${DEPT_TINT[it.dept]}`}>{it.dept}</span>
                    </button>))}
                  {stuckOthers.length > 0 && pmsIn && <button onClick={() => setView('pms')} className="w-full text-left py-2 flex items-center gap-2 hover:bg-slate-50"><span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" /><span className="flex-1 text-xs text-slate-800">{stuckOthers.length} of your items are stuck with approvers</span><span className="text-[11px] text-brand-600">Remind</span></button>}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {pmsIn && (tab === 'all' || tab === 'pms') && <>
      {/* Start here */}
      <div className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(135deg,#3b5bdb 0%,#7048e8 100%)', animation: 'pop-scale .5s .05s both cubic-bezier(.2,.8,.2,1)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="text-sm font-semibold">Start here</div>
          {oldestApproval && <button onClick={() => go(oldestApproval.nav)} className="text-xs bg-white text-brand-700 font-medium rounded-lg px-3 py-1.5 hover:shadow-lg transition-shadow">Review the most urgent now →</button>}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {sugg.slice(0, 3).map((s, i) => (
            <button key={i} onClick={s.act || undefined} style={{ animation: `dash-rise .5s ${150 + i * 80}ms both` }}
              className="text-left rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur px-3.5 py-3 transition-colors">
              <div className="flex items-start gap-2"><span className={`mt-1 w-2 h-2 rounded-full shrink-0 ${s.tone}`} /><div><div className="text-sm font-medium leading-snug">{s.title}</div><div className="text-xs text-white/75 mt-0.5">{s.sub}</div></div></div>
            </button>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden" style={{ animation: 'dash-rise .5s .2s both cubic-bezier(.2,.8,.2,1)' }}>
        <button onClick={() => setDeptOpen(s => ({ ...s, pms: !(s.pms ?? true) }))} className="w-full text-left px-4 py-3.5 flex items-center gap-3 hover:bg-slate-50 transition-colors">
          <span className={`text-slate-400 transition-transform duration-200 ${(deptOpen.pms ?? true) ? 'rotate-90' : ''}`}>›</span>
          <span className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-semibold shrink-0 bg-brand-50 text-brand-700">P</span>
          <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-800">PMS</span><span className="block text-xs text-slate-400">{pending.length} to approve · {tasks.length} tasks · {clientNames.length} project{clientNames.length === 1 ? '' : 's'} · approvals and your own work</span></span>
          {pending.filter(i => i.pri === 'Critical').length > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">{pending.filter(i => i.pri === 'Critical').length} critical</span>}
        </button>
      </Card>
      {(deptOpen.pms ?? true) && (
        <div className="space-y-5 pl-3 border-l-2 border-brand-100">
      {planItems.length > 0 && (
        <Card className="overflow-hidden" style={{ animation: 'dash-rise .45s .1s both cubic-bezier(.2,.8,.2,1)' }}>
          <div className="px-4 py-3 border-b border-slate-100"><div className="text-sm font-semibold text-slate-800">Monthly plans</div><div className="text-xs text-slate-400">Plans to finalize, and plans the system had to freeze.</div></div>
          {planItems.map((x, i) => (
            <button key={x.id} onClick={() => navigate(x.to)} style={{ animation: `dash-row .35s ${Math.min(i, 10) * 40}ms both ease-out` }} className={`group w-full text-left flex items-start gap-3 pl-3 pr-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors border-l-4 ${PRI[x.pri].edge}`}>
              <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${PRI[x.pri].c}`}>{x.kind === 'auto' ? 'Auto-frozen' : x.kind === 'missing' ? 'Not prepared' : x.pri === 'High' ? 'Last day' : 'Reminder'}</span>
              <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800">{x.title}</span><span className="block text-xs text-slate-400">{x.sub}</span></span>
              <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all mt-1">›</span>
            </button>))}
        </Card>
      )}
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2" style={{ animation: 'pop-fade .5s .3s both' }}>
        <select className={sel} value={fClient} onChange={e => setFClient(e.target.value)}><option value="All">All projects</option>{clientNames.map(c => <option key={c}>{c}</option>)}</select>
        <select className={sel} value={fType} onChange={e => setFType(e.target.value)}>{['All', 'Approval', 'Carry forward', 'Task'].map(t => <option key={t} value={t}>{t === 'All' ? 'All types' : t}</option>)}</select>
        <select className={sel} value={fPri} onChange={e => setFPri(e.target.value)}>{['All', 'Critical', 'High', 'Normal', 'Low'].map(t => <option key={t} value={t}>{t === 'All' ? 'All priorities' : t}</option>)}</select>
        {fBucket !== null && <span className="text-xs px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700" style={{ animation: 'chip-in .25s both' }}>Waiting {BUCKETS[fBucket][0]}</span>}
        {filtering && <button onClick={clearAll} className="text-xs text-slate-500 hover:text-slate-800 underline">Clear filters</button>}
        <span className="ml-auto text-xs text-slate-400">{filtered.length} of {items.length} items</span>
      </div>


      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        {/* Client groups */}
        <div className="space-y-3 min-w-0">
          {!groupList.length && <Card className="p-10 text-center text-sm text-slate-400">Nothing matches. {filtering ? 'Try clearing the filters.' : 'You are all caught up.'}</Card>}
          {groupList.map(([name, list], gi) => {
            const o = isOpen(name, gi);
            const counts = ['Critical', 'High', 'Normal', 'Low'].map(p => list.filter(i => i.pri === p).length);
            const oldest = Math.max(0, ...list.filter(i => i.pending).map(i => i.days));
            const shown = showAll[name] ? list : list.slice(0, 20);
            let lastProj = '';
            return (
              <Card key={name} className="overflow-hidden" style={{ animation: `dash-rise .5s ${200 + gi * 70}ms both cubic-bezier(.2,.8,.2,1)` }}>
                <button onClick={() => setOpen(s => ({ ...s, [name]: !o }))} className="w-full text-left px-4 py-3.5 flex items-center gap-3 hover:bg-slate-50 transition-colors">
                  <span className={`text-slate-400 transition-transform duration-200 ${o ? 'rotate-90' : ''}`}>›</span>
                  <span className="w-9 h-9 rounded-xl bg-brand-50 text-brand-700 flex items-center justify-center text-sm font-semibold shrink-0">{name.slice(0, 1).toUpperCase()}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{name}</span>
                    <span className="block text-xs text-slate-400">{list.filter(i => i.pending).length} to approve · {list.filter(i => !i.pending).length} tasks{oldest ? ` · oldest wait ${oldest}d` : ''}</span>
                  </span>
                  <span className="hidden sm:flex w-28 h-2 rounded-full overflow-hidden bg-slate-100">
                    {['Critical', 'High', 'Normal', 'Low'].map((p, k) => counts[k] ? <span key={p} className={PRI[p].bar} style={{ width: `${(counts[k] / list.length) * 100}%`, transformOrigin: 'left', animation: 'bar-grow .8s .3s both' }} /> : null)}
                  </span>
                  {counts[0] > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold" style={{ animation: 'badge-pop .5s .5s both' }}>{counts[0]} critical</span>}
                </button>
                {o && (
                  <div className="border-t border-slate-100" style={{ animation: 'pop-fade .25s both' }}>
                    {shown.map((it, i) => {
                      const head = '';
                      lastProj = it.project;
                      return <React.Fragment key={i}>{head && <div className="px-4 py-1.5 text-[11px] uppercase tracking-wide text-slate-400 bg-slate-50 border-b border-slate-100">{head}</div>}<Row it={it} i={i} /></React.Fragment>;
                    })}
                    {list.length > 20 && !showAll[name] && <button onClick={() => setShowAll(s => ({ ...s, [name]: true }))} className="w-full py-2.5 text-xs text-brand-600 hover:bg-slate-50">Show all {list.length}</button>}
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        {/* Right column */}
        <div className="space-y-4 lg:sticky lg:top-4">
          <Card className="p-4" style={{ animation: 'dash-rise .5s .3s both' }}>
            <div className="text-sm font-semibold text-slate-800">Ageing of pending approvals</div>
            <div className="text-xs text-slate-400 mb-3">Click a bar to filter the list.</div>
            <div className="space-y-2">
              {BUCKETS.map(([label], i) => (
                <button key={label} onClick={() => setFBucket(fBucket === i ? null : i)} className="w-full flex items-center gap-2 group">
                  <span className="w-20 text-xs text-left text-slate-500">{label}</span>
                  <span className="flex-1 h-5 bg-slate-100 rounded-md overflow-hidden">
                    <span className={`block h-full rounded-md ${i >= 4 ? 'bg-red-500' : i === 3 ? 'bg-amber-400' : i === 2 ? 'bg-yellow-300' : 'bg-blue-400'} ${fBucket === i ? 'ring-2 ring-brand-400' : ''}`}
                      style={{ width: `${(ageCounts[i] / maxAge) * 100}%`, transformOrigin: 'left', animation: `bar-grow .8s ${0.35 + i * 0.08}s both` }} />
                  </span>
                  <span className="w-7 text-xs text-right text-slate-700 tabular-nums">{ageCounts[i]}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-4" style={{ animation: 'dash-rise .5s .38s both' }}>
            <div className="text-sm font-semibold text-slate-800 mb-3">Waiting by project</div>
            {clientNames.length === 0 && <div className="text-xs text-slate-400">Nothing yet.</div>}
            <div className="space-y-2">
              {clientNames.map(c => ({ c, n: byClient[c].length })).sort((a, b) => b.n - a.n).slice(0, 6).map((x, i, arr) => (
                <button key={x.c} onClick={() => setFClient(fClient === x.c ? 'All' : x.c)} className="w-full flex items-center gap-2">
                  <span className={`w-24 text-xs text-left truncate ${fClient === x.c ? 'text-brand-700 font-semibold' : 'text-slate-500'}`}>{x.c}</span>
                  <span className="flex-1 h-3 bg-slate-100 rounded overflow-hidden"><span className="block h-full bg-brand-400 rounded" style={{ width: `${(x.n / arr[0].n) * 100}%`, transformOrigin: 'left', animation: `bar-grow .8s ${0.4 + i * 0.07}s both` }} /></span>
                  <span className="w-7 text-xs text-right text-slate-700 tabular-nums">{x.n}</span>
                </button>
              ))}
            </div>
          </Card>

          <Card className="p-4" style={{ animation: 'dash-rise .5s .46s both' }}>
            <div id="mw-waiting" className="flex items-center justify-between mb-1">
              <div className="text-sm font-semibold text-slate-800">Waiting on others</div>
              {waiting.some(w => w.names.length && !reminded[w.id]) && <button onClick={remindAll} className="text-xs text-brand-600 hover:underline">Remind all</button>}
            </div>
            <div className="text-xs text-slate-400 mb-2">Your items sitting with an approver.</div>
            {!waiting.length && <div className="text-xs text-slate-400 py-2">Nothing of yours is waiting for approval.</div>}
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {[...waiting].sort((a, b) => b.days - a.days).slice(0, 15).map((w, i) => (
                <div key={w.id + i} className="py-2 flex items-center gap-2" style={{ animation: `dash-row .35s ${i * 40}ms both` }}>
                  <button onClick={() => go(w.nav)} className="flex-1 min-w-0 text-left"><span className="block text-xs text-slate-800 truncate">{w.name}</span><span className="block text-[11px] text-slate-400 truncate">{w.names[0] || w.level || 'Approver'} · {w.days}d</span></button>
                  <button disabled={reminded[w.id] || !w.names.length} onClick={() => remind(w)} className="text-[11px] px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:border-brand-300 disabled:opacity-50 whitespace-nowrap">{reminded[w.id] ? 'Sent ✓' : 'Remind'}</button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-4" style={{ animation: 'dash-rise .5s .54s both' }}>
            <div className="text-sm font-semibold text-slate-800 mb-2">Other places</div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button onClick={() => navigate('/onsites')} className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-brand-300 text-slate-700">Check my onsites</button>
              <button onClick={() => navigate('/monthlyplan')} className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-brand-300 text-slate-700">Monthly plan</button>
              <button onClick={() => navigate('/approvals')} className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-brand-300 text-slate-700">Client approvals</button>
            </div>
          </Card>
        </div>
      </div>
        </div>
      )}

      </>}

      {([{ id: 'staffing', title: 'Staffing', sub: 'Client reports, approvals, visits, payrolls, billing', list: dept.staffing, tint: 'bg-violet-50 text-violet-700' }, { id: 'crm', title: 'CRM', sub: 'Proposals, MoUs, deals, leads, follow-ups', list: dept.crm, tint: 'bg-sky-50 text-sky-700' }] as { id: string; title: string; sub: string; list: DW.DeptItem[] | null; tint: string }[]).filter(d => d.list && (tab === 'all' || tab === d.id)).map((d, di) => { const list = d.list as DW.DeptItem[];
        const o = deptOpen[d.id] ?? d.list.length > 0; const crit = d.list.filter(i => i.pri === 'Critical').length;
        return (
          <Card key={d.id} className="overflow-hidden" style={{ animation: `dash-rise .5s ${220 + di * 70}ms both cubic-bezier(.2,.8,.2,1)` }}>
            <button onClick={() => setDeptOpen(s => ({ ...s, [d.id]: !o }))} className="w-full text-left px-4 py-3.5 flex items-center gap-3 hover:bg-slate-50 transition-colors">
              <span className={`text-slate-400 transition-transform duration-200 ${o ? 'rotate-90' : ''}`}>›</span>
              <span className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-semibold shrink-0 ${d.tint}`}>{d.title.slice(0, 1)}</span>
              <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-800">{d.title}</span><span className="block text-xs text-slate-400">{d.list.length ? `${d.list.length} item${d.list.length === 1 ? '' : 's'} to look into` : 'Nothing needs you here'} · {d.sub}</span></span>
              {crit > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">{crit} critical</span>}
            </button>
            {o && d.list.length > 0 && <div className="border-t border-slate-100">{d.list.map((it, i) => (
              <button key={it.id} onClick={() => navigate(it.to)} style={{ animation: `dash-row .35s ${Math.min(i, 10) * 40}ms both ease-out` }} className={`group w-full text-left flex items-start gap-3 pl-3 pr-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors border-l-4 ${PRI[it.pri].bar.replace('bg-', 'border-')}`}>
                <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${PRI[it.pri].c}`}>{it.pri}</span>
                <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800">{it.title}</span><span className="block text-xs text-slate-400">{it.tag} · {it.sub}</span></span>
                <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all mt-1">›</span>
              </button>))}</div>}
          </Card>);
      })}
      {!pmsIn && !dept.staffing && !dept.crm && <Card className="p-6 text-sm text-slate-500">You are not tagged to a department yet, so there is nothing to show here. Ask an administrator to map you in Administration → Roles & Permissions.</Card>}
    </div>
  );
}
