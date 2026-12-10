import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as S from '../shared';

// Stagger order for the page-load entrance (see .dash-rise in index.css).
const ri = (i:number): React.CSSProperties => ({ ['--i' as any]: i });
const prefersReducedMotion = () => typeof window!=='undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// Counts every number inside a KPI value up from 0 (or from its previous value when live data changes),
// keeping the surrounding text ("62%", "3/1/2", "₹4.2L") intact. Static under reduced motion.
function CountUp({ value, duration=1000 }:{ value:string|number; duration?:number }){
  const text = String(value);
  const target = (text.match(/\d+(?:\.\d+)?/g)||[]).map(Number);
  const key = target.join('|');
  const reduced = prefersReducedMotion();
  const shownRef = React.useRef<number[]>(reduced ? target : target.map(()=>0));
  const [shown,setShown] = React.useState<number[]>(shownRef.current);
  React.useEffect(()=>{
    if (reduced || !target.length) { shownRef.current = target; setShown(target); return; }
    const base = shownRef.current.slice();
    const t0 = performance.now();
    let raf = 0;
    const tick = (now:number) => {
      const k = Math.min(1, (now-t0)/duration);
      const e = 1-Math.pow(1-k,3);
      const next = target.map((v,i)=> (base[i]??0) + (v-(base[i]??0))*e);
      shownRef.current = next; setShown(next);
      if (k<1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[key]);
  let n = 0;
  return <>{text.replace(/\d+(?:\.\d+)?/g, m=>{ const v = shown[n++]; return v===undefined ? m : v.toFixed((m.split('.')[1]||'').length); })}</>;
}

// One benchmark-vs-actual cell for the Team Performance card (same colouring rules as Team Management's MetricCell).
const PerfCell = ({ actual, benchmark, pct, lowerIsBetter }: any) => {
  if (actual == null) return <span className="text-xs text-slate-300">No data yet</span>;
  const met = lowerIsBetter ? (benchmark > 0 ? actual <= benchmark : true) : (benchmark > 0 ? actual >= benchmark : actual > 0);
  const w = benchmark > 0 ? Math.min(100, Math.round(actual / benchmark * 100)) : (actual > 0 ? 100 : 0);
  const f = (v: any) => pct ? `${v}%` : v;
  return (
    <div>
      <div className="flex items-baseline gap-1"><span className={`text-sm font-semibold ${met ? 'text-emerald-600' : 'text-slate-700'}`}>{f(actual)}</span><span className="text-[10px] text-slate-400">/ {f(benchmark)}</span></div>
      <div className="h-1 bg-slate-200 rounded-full mt-1 overflow-hidden"><div className={`h-full ${met ? 'bg-emerald-500' : 'bg-amber-400'}`} style={{ width: w + '%' }}></div></div>
    </div>
  );
};

export default function Dashboard(){
  const navigate = useNavigate();
  const { tree } = React.useContext(S.PhaseDataContext);
  const { risks, issues, changes } = React.useContext(S.GovernanceDataContext);
  const { projects: allScopedProjects } = React.useContext(S.ProjectsDataContext);
  // Terminated projects are closed out: dropped from this screen's project list, figures and team load.
  const projects = React.useMemo(() => S.liveProjects(allScopedProjects), [allScopedProjects]);
  // A Suspended/deactivated account is never shown or counted on this dashboard -- same rule Team
  // Management (Team.tsx) already applies to itself. Shadows `team` so every existing usage below
  // (avgUtil/avgAvail/overloaded, dept averages, the Utilization KPI drill-down, computeInsights'
  // overloadedMembers) picks this up automatically.
  const { team: rawTeam } = React.useContext(S.TeamDataContext);
  const team = rawTeam.filter((m:any) => !m.status || m.status === 'Active');
  const { invoices } = React.useContext(S.InvoicesDataContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { profile: myProfile } = React.useContext(S.CurrentUserContext);
  // Personalized, not org-wide -- items genuinely awaiting THIS signed-in account's own approval
  // decision right now (milestone/sub task review, the Implemented chain, phase confirmation), across
  // every project they can see. Distinct from the "Approvals Pending"/"Approval Bottlenecks" widgets
  // below, which are the COO's org-wide view of who's sitting on what.
  const myApprovals = S.myPendingApprovals(projects, tree, myProfile, admin);
  const dueBillings = projects.filter((p:any) => S.billingDueSoon(p) && !S.isProjectInactive(p)).sort((a,b)=>S.daysLeft(S.nextBillingDueDate(a)!)-S.daysLeft(S.nextBillingDueDate(b)!));
  const [billingDuesOpen, setBillingDuesOpen] = React.useState(true);
  // Which KPI tile's detail pop-up is open, if any — each tile is clickable and shows the live list
  // of records behind its number, so a number is never a dead end.
  const [openKpi, setOpenKpi] = React.useState<string|null>(null);
  const insights = S.computeInsights({ tree, risks, issues, changes, projects, team });

  // Flatten every phase/milestone/sub task across every project into one list, each entry keeping
  // its project name — this one pass feeds every KPI/widget/insight below, all from the same live
  // Phase Management tree (no separate mock numbers).
  // Memoized (2026-08-24, perf pass): this walk is O(every project × phase × milestone × subtask),
  // and Dashboard re-renders on every Realtime event across the whole tenant (any teammate's edit,
  // anywhere), not just when this data actually changes. useMemo keeps the same array reference
  // across renders that don't touch tree/projects, so this rebuild only happens when it needs to.
  // Everything downstream still reads allEntries/msOnly/stOnly exactly as before -- only the
  // construction of these three arrays moved into useMemo, nothing about what they contain changed.
  // A project On Hold contributes nothing to any of this dashboard's work-item views (overdue, due
  // today, upcoming, pending review/approvals, portfolio health below) until it's resumed -- billing
  // widgets (Revenue Collected, Billing Due Soon, receivables) deliberately keep reading the raw
  // `projects` list further down, since billing stays live through a hold.
  // Renamed to avoid colliding with the `activeProjects` KPI count declared further below
  // (count of status==='In Progress' projects, a pre-existing and unrelated variable).
  const unfrozenProjects = React.useMemo(() => projects.filter((p:any) => !S.isProjectInactive(p)), [projects]);
  const allEntries: any[] = React.useMemo(() => {
    const out: any[] = [];
    unfrozenProjects.forEach((p:any)=>{
      (tree[p.id]||[]).forEach((ph:any)=>{
        ph.milestones.forEach((ms:any)=>{
          out.push({ item:ms, project:p.name, level:'Milestone', projectId:p.id, phaseId:ph.id, msId:ms.id });
          (ms.subtasks||[]).forEach((s:any)=> out.push({ item:s, project:p.name, level:'Sub Task', projectId:p.id, phaseId:ph.id, msId:ms.id, stId:s.id }));
        });
      });
    });
    return out;
  }, [unfrozenProjects, tree]);
  const msOnly: any[] = React.useMemo(() => {
    const out: any[] = [];
    unfrozenProjects.forEach((p:any)=>(tree[p.id]||[]).forEach((ph:any)=>ph.milestones.forEach((ms:any)=>out.push(ms))));
    return out;
  }, [unfrozenProjects, tree]);
  const stOnly = React.useMemo(() => msOnly.flatMap((ms:any)=>ms.subtasks||[]), [msOnly]);

  const monthKey = S.CURRENT_MONTH_END.slice(0,7);
  const overdueEntries = allEntries.filter(e=>S.isOverdue(e.item));
  const todayEntries = allEntries.filter(e=>e.item.deadline===S.TODAY_ISO);
  const upcomingEntries = allEntries.filter(e=>e.item.deadline && e.item.deadline>S.TODAY_ISO && e.item.deadline<=S.addDays(S.TODAY_ISO,14) && !S.isApproved(e.item));
  const clientPendingEntries = allEntries.filter(e=>e.item.review==='Implemented Review' && e.item.headApprovedImpl && !e.item.clientApprovedImpl);
  // `review` is a generic 'Pending Review' sentinel now (level-based approval) — e.level tells a
  // pending Sub Task apart from a pending Milestone.
  const pmPendingEntries = allEntries.filter(e=>e.item.review==='Pending Review' && e.level==='Sub Task');
  const headPendingEntries = allEntries.filter(e=>e.item.review==='Pending Review' && e.level==='Milestone');
  const pendingReviewEntries = [...pmPendingEntries, ...headPendingEntries];
  const approvedEntries = allEntries.filter(e=>S.isApproved(e.item));
  const implementedEntries = allEntries.filter(e=>e.item.status==='Implemented');
  const implementedThisMonth = implementedEntries.filter(e=>e.item.clientAcceptedDate && e.item.clientAcceptedDate.slice(0,7)===monthKey);

  const msCompletionPct = msOnly.length ? Math.round(100*msOnly.filter(S.isApproved).length/msOnly.length) : 0;
  const stCompletionPct = stOnly.length ? Math.round(100*stOnly.filter(S.isApproved).length/stOnly.length) : 0;
  const avgUtil = team.length ? Math.round(team.reduce((a:number,m:any)=>a+m.util,0)/team.length) : 0;
  const avgAvail = team.length ? Math.round(team.reduce((a:number,m:any)=>a+(Number(String(m.avail).replace('%',''))||0),0)/team.length) : 0;
  // Overloaded = at or above 100% utilization (not the >90% Team Management uses elsewhere) — this
  // dashboard's own definition, per the COO's call.
  const overloaded = team.filter((m:any)=>m.util>=100).length;
  // "Management" is excluded from department utilization -- that department isn't billable/delivery
  // headcount whose utilization is meaningful to track this way, per direct request.
  const deptTotals: any = {};
  team.forEach((m:any)=>{ if (m.dept==='Management') return; (deptTotals[m.dept]=deptTotals[m.dept]||[]).push(m.util); });
  const deptAvg = Object.entries(deptTotals).map(([d,arr]: any) =>[d, Math.round(arr.reduce((a:number,b:number)=>a+b,0)/arr.length)]).sort((a:any,b:any)=>b[1]-a[1]);

  // Team Performance card: only PMS-department members, scored exactly as Team Management's Team Productivity
  // (benchmarks from Administration -> Team Productivity; actuals from Phase Management + Project Master).
  const pmsPerf = React.useMemo(() => {
    const items: any[] = [];
    projects.forEach((pr:any) => (tree[pr.id]||[]).forEach((ph:any) => (ph.milestones||[]).forEach((ms:any) => { items.push(ms); (ms.subtasks||[]).forEach((st:any) => items.push(st)); })));
    return team.filter((m:any) => /^pms$/i.test(String(m.dept||'').trim())).map((m:any) => {
      const mine = items.filter((it:any) => (it.assignees||[]).includes(m.name));
      const done = mine.filter((it:any) => S.isApproved(it) && it.deadline && it.actualDate);
      const onTime = done.length ? Math.round(done.filter((it:any)=>it.actualDate<=it.deadline).length/done.length*100) : null;
      const signed = mine.filter((it:any) => it.clientApprovedImpl && it.deadline && it.clientAcceptedDate);
      const signOn = signed.length ? Math.round(signed.filter((it:any)=>it.clientAcceptedDate<=it.deadline).length/signed.length*100) : null;
      const bench = { ...S.DEFAULT_PRODUCTIVITY_BENCHMARK, ...((m.id && (admin.productivity||{})[m.id]) || {}) };
      return { m, p: {
        onTimeDelivery: { benchmark:bench.onTimeDelivery, actual:onTime },
        concurrentProjects: { benchmark:bench.concurrentProjects, actual:m.activeProjectCount },
        onTimeClientSignoff: { benchmark:bench.onTimeClientSignoff, actual:signOn },
      } };
    }).sort((a:any,b:any)=>String(a.m.name).localeCompare(String(b.m.name)));
  }, [team, projects, tree, admin.productivity]);

  // ---- on-time delivery rate — replaces the old unused `margin`/`sla` legacy columns (never
  // exposed in any edit UI, so always empty for real projects) with something computed live: of
  // everything approved so far that had a deadline, what share finished on or before it. ----
  const doneWithDeadline = allEntries.filter(e=>S.isApproved(e.item) && e.item.deadline && e.item.actualDate);
  const onTimeCount = doneWithDeadline.filter(e=>e.item.actualDate<=e.item.deadline).length;
  const onTimeRate = doneWithDeadline.length ? Math.round(100*onTimeCount/doneWithDeadline.length) : null;

  // ---- risk coverage — of every still-open risk, how many have someone tagged Supporting By ----
  const openRisks = risks.filter((r:any)=>r.status!=='Closed' && r.status!=='Mitigated');
  const highImpactOpenRisks = openRisks.filter((r:any)=>r.impact==='High');
  const unassignedHighRisks = highImpactOpenRisks.filter((r:any)=>!r.supportBy);
  const riskCoverage = openRisks.length ? Math.round(100*openRisks.filter((r:any)=>r.supportBy).length/openRisks.length) : 100;

  // ---- portfolio health (Red/Amber/Green) per project — derived from real signals (overdue
  // deliverables, an unaddressed High-impact risk, a lapsed end date with no extension on file)
  // rather than the legacy `project.risk` column, which nothing in the UI ever sets. ----
  const projectOpenRisks = (p:any) => openRisks.filter((r:any)=>r.project===p.name);
  const projectHealth = (p:any) => {
    const overdue = allEntries.some(e=>e.project===p.name && S.isOverdue(e.item));
    const highRisk = projectOpenRisks(p).some((r:any)=>r.impact==='High');
    if (overdue || highRisk || S.needsExtension(p)) return 'red';
    const dueSoon = upcomingEntries.some(e=>e.project===p.name);
    if (dueSoon || projectOpenRisks(p).length>0) return 'amber';
    return 'green';
  };
  const trackedProjects = projects.filter((p:any)=>p.status!=='Completed' && p.status!=='Dropped' && !S.isProjectInactive(p));
  const healthCounts = { red:0, amber:0, green:0 };
  trackedProjects.forEach((p:any)=>{ (healthCounts as any)[projectHealth(p)]++; });
  const projCompletionPct = (p:any) => {
    const mss = (tree[p.id]||[]).flatMap((ph:any)=>ph.milestones||[]);
    return mss.length ? Math.round(100*mss.filter(S.isApproved).length/mss.length) : 0;
  };
  const nextMilestoneFor = (p:any) => {
    const mss = (tree[p.id]||[]).flatMap((ph:any)=>ph.milestones||[]).filter((m:any)=>!S.isApproved(m) && m.deadline);
    if (!mss.length) return null;
    return [...mss].sort((a:any,b:any)=>a.deadline<b.deadline?-1:1)[0];
  };
  // Project Manager = operational lead / primary responsible person for a project (per the COO) —
  // S.projectManagerName, shared with Implementation Tracker and Reports so all three agree.
  const projectManagerFor = (p:any) => S.projectManagerName(p, admin) || '—';

  const risksOpenCount = openRisks.length;
  const issuesOpen = issues.filter((i:any)=>i.status==='Open'||i.status==='In Progress');
  const changesPending = changes.filter((c:any)=>c.status==='Pending');
  const extNeeded = projects.filter(S.needsExtension);
  const activeProjectsList = projects.filter((p:any)=>p.status==='In Progress');
  const activeProjects = activeProjectsList.length;

  // ---- approval bottlenecks — who's actually sitting on a pending decision, and for how long
  // (via reviewSince, stamped the moment an item first queues for review). ----
  // Shared with Approvals.tsx and shared.tsx's totalPendingApprovals (S.daysPending) so "how long
  // has this been stuck" agrees everywhere in the app.
  const daysPending = (item:any) => S.daysPending(item);
  const approverFor = (entry:any) => {
    const p = projects.find((pp:any)=>pp.name===entry.project);
    if (!p) return { name:'—', level:'' };
    const kind = entry.level==='Milestone' ? 'milestone' : 'subtask';
    const level = S.approverLevelFor(kind, p);
    const roster = S.buildRoster(p, admin);
    const name = roster.find((r:any)=>r.level===level)?.name || `Anyone at ${level}`;
    return { name, level };
  };
  const allBottlenecks = [...pendingReviewEntries]
    .map(e=>({ ...e, days:daysPending(e.item), approver:approverFor(e) }))
    .sort((a,b)=>(b.days??-1)-(a.days??-1));
  const bottlenecks = allBottlenecks.slice(0,5);
  const oldestPending = bottlenecks[0];
  // Clicking a bottleneck jumps straight to that item in Phase Management — same project, phase and
  // milestone selected there, sub task detail modal opened too if that's the level that's stuck.
  const goToBottleneck = (b:any) => { setOpenKpi(null); navigate('/phases', { state:{ projectId:b.projectId, phaseId:b.phaseId, msId:b.msId, stId:b.level==='Sub Task'?b.stId:undefined } }); };

  // ---- collections aging — combines BOTH places an outstanding collection can live: Billing
  // Tracker invoices (dueDate/amount/status) AND Project Master Payment Receipts that are due but not
  // (fully) received (see S.outstandingCollections) — an unconfirmed receipt never produces an
  // invoice row, so reading invoices alone missed every payment that was simply overdue and never
  // ticked (e.g. a One Time/Phase Wise project like this whose receipt sat unconfirmed past its due
  // date). Aging starts the day after the due date — day 1 overdue already lands in the 1–30 bucket,
  // no grace period. ----
  const openReceivables = S.outstandingCollections(projects, invoices);
  const overdueDaysOf = (i:any) => -S.daysLeft(i.dueDate);
  const aging = { notDue:0, d30:0, d60:0, d90:0 };
  openReceivables.forEach((i:any)=>{
    const d = overdueDaysOf(i); const amt = Number(i.amount)||0;
    if (d<=0) aging.notDue+=amt; else if (d<=30) aging.d30+=amt; else if (d<=60) aging.d60+=amt; else aging.d90+=amt;
  });
  const totalOverdue = aging.d30+aging.d60+aging.d90;
  const overdueInvoices = openReceivables.filter((i:any)=>overdueDaysOf(i)>0)
    .sort((a:any,b:any)=>overdueDaysOf(b)-overdueDaysOf(a)).slice(0,5);
  const projectOf = (invProjectId:string) => projects.find((p:any)=>p.id===invProjectId);

  // ---- immediate project capacity — one open "slot" per Project Manager below their ideal load
  // of 2 concurrent projects. A PM currently on zero projects (e.g. someone freshly onboarded, never
  // tagged to a project team) has 2 open slots even though they'd never show up scanning project
  // team lists — so this starts from the master Project Manager roster (Administration -> Users,
  // designation === 'Project Manager'), not from who happens to already be on a project. A Premium-
  // tier project (S.isPremiumProject, same Category Master lookup Team Productivity already uses)
  // counts double — S.projectWeight — so a single Premium engagement fills both of a PM's slots on
  // its own, the same as two Normal-tier projects would. "Within 30/60 days" additionally treats a
  // PM's own project as no longer occupying weight once it's ≥70% complete and closes in that window.
  const IDEAL_PM_LOAD = 2;
  const projectManagers = (admin.users||[]).filter((u:any)=>u.type!=='Client' && u.status==='Active' && u.designation==='Project Manager');
  const pmActiveProjects = (name:string) => activeProjectsList.filter((p:any)=>(p.team||[]).some((t:any)=>t.name===name));
  const pmLoad = (days:number) => projectManagers.map((u:any)=>{
    const projs = pmActiveProjects(u.name);
    const weightOf = (p:any) => S.projectWeight(p, settings.categories);
    const totalWeight = projs.reduce((s:number,p:any)=>s+weightOf(p),0);
    const closingWeight = projs.filter((p:any)=> p.end && S.daysLeft(p.end)<=days && projCompletionPct(p)>=70).reduce((s:number,p:any)=>s+weightOf(p),0);
    const current = days===0 ? totalWeight : Math.max(0, totalWeight-closingWeight);
    return { name:u.name, projects: projs.map((p:any)=>`${p.name}${weightOf(p)>1?' (Premium ×2)':''}`), count: totalWeight, slots: Math.max(0, IDEAL_PM_LOAD-current) };
  });
  const pmLoadNow = pmLoad(0);
  const slotsNow = pmLoadNow.reduce((s,p)=>s+p.slots,0);
  const slots30 = pmLoad(30).reduce((s,p)=>s+p.slots,0);
  const slots60 = pmLoad(60).reduce((s,p)=>s+p.slots,0);

  // ---- risk register snapshot — highest severity first (probability + impact score) ----
  const sevScore = (v:string) => v==='High'?2:v==='Medium'?1:0;
  // Issue Register card: per client (project), how many issues a client contact raised -- open and total.
  const clientIssueRows = projects.map((p:any)=>{
    const names = new Set((p.clients||[]).map((c:any)=>c.name));
    const mine = (issues||[]).filter((i:any)=>i.project===p.name && names.has(i.raisedBy));
    return { name: p.name, total: mine.length, open: mine.filter((i:any)=>i.status!=='Resolved' && i.status!=='Closed').length };
  }).filter((r:any)=>r.total>0).sort((a:any,b:any)=>b.open-a.open || b.total-a.total || a.name.localeCompare(b.name));
  const issuesBySeverity = { High:0, Medium:0, Low:0 };
  issuesOpen.forEach((i:any)=>{ if((issuesBySeverity as any)[i.severity]!==undefined) (issuesBySeverity as any)[i.severity]++; });

  // A few more insights layered on top of S.computeInsights, specific to panels only this page
  // shows (capacity, collections aging, approver/overload correlation) — same {icon,tone,text} shape.
  const extraInsights: any[] = [];
  if (bottlenecks.length) {
    const overApprover = bottlenecks.find(b=>team.some((m:any)=>m.name===b.approver.name && m.util>=100));
    if (overApprover) extraInsights.push({ icon:'flame', tone:'amber', text:`${overApprover.approver.name} is both the approver on a stuck decision and running at or above 100% utilization — the bottleneck and the overload are the same person.` });
  }
  const idlePMs = pmLoadNow.filter(p=>p.count===0);
  if (idlePMs.length) {
    extraInsights.push({ icon:'rocket', tone:'blue', text:`${idlePMs.map(p=>p.name).join(', ')} ${idlePMs.length===1?'has':'have'} no active projects right now — full capacity available to staff on new work immediately.` });
  }
  if (overdueInvoices.length) {
    const inv = overdueInvoices[0]; const proj = projectOf(inv.project);
    extraInsights.push({ icon:'financials', tone:'rose', text:`${proj?proj.name:'An'} outstanding payment of ${S.inLakh(Number(inv.amount)||0)} is ${overdueDaysOf(inv)} days overdue — the single largest collections risk in the portfolio right now.` });
  }
  const allInsights = [...extraInsights, ...insights];

  const kpis = [
    { label:'Active Projects', value:activeProjects, sub:`of ${projects.length} total`, tone:'text-blue-600' },
    { label:'Portfolio Health', value:`${healthCounts.green}/${healthCounts.amber}/${healthCounts.red}`, sub:'green / amber / red', tone:'text-slate-700' },
    { label:'Revenue Collected', value: (()=>{ const t=projects.reduce((a:number,p:any)=>a+S.projTargetRevenue(p),0); const ach=projects.reduce((a:number,p:any)=>a+S.projInvoicedRevenue(p,invoices),0); return t? `${Math.round(100*ach/t)}%` : '—'; })(), sub:'invoiced to date', tone:'text-emerald-600' },
    { label:'On-Time Delivery', value: onTimeRate!==null ? `${onTimeRate}%` : '—', sub:`${doneWithDeadline.length} completed w/ deadline`, tone:'text-blue-600' },
    { label:'Utilization', value:`${avgUtil}%`, sub:`${overloaded} overloaded`, tone:'text-amber-600' },
    { label:'High-Impact Risks', value:highImpactOpenRisks.length, sub:`${unassignedHighRisks.length} unassigned`, tone:'text-red-600' },
    { label:'Risk Coverage', value:`${riskCoverage}%`, sub:`${openRisks.filter((r:any)=>r.supportBy).length} of ${openRisks.length} open risks`, tone:'text-purple-600' },
    { label:'Approvals Pending', value:pendingReviewEntries.length, sub: oldestPending && oldestPending.days!==null ? `oldest ${oldestPending.days}d` : 'awaiting review', tone:'text-amber-600' },
  ];

  return (
    <div>
      <S.SectionTitle sub="Executive view of complete organizational delivery performance, live from Project Master, Phase Management, Billing, Risk Management and Team Management">Executive Dashboard</S.SectionTitle>

      {/* My Pending Approvals — personalized to the signed-in account, not the org-wide COO widgets
          further down. Only renders when something is actually waiting on this specific person. */}
      {myApprovals.length>0 && (
        <S.Card className="mb-4 overflow-hidden border-l-4 border-l-brand-400 dash-rise" style={ri(0)}>
          <div className="px-4 py-3 bg-brand-50/40 flex items-center gap-2 flex-wrap">
            <S.Icon name="approvals" className="w-4 h-4 text-brand-500"/>
            <span className="font-semibold text-slate-800">My Pending Approvals</span>
            <S.Badge cls="bg-brand-100 text-brand-700">{myApprovals.length}</S.Badge>
            <Link to="/phases" className="text-xs text-brand-600 hover:text-brand-700 ml-auto whitespace-nowrap">Open Phase Management →</Link>
          </div>
          <div className="px-4 pb-3 divide-y divide-slate-100">
            {myApprovals.slice(0,8).map((a:any,i:number)=>(
              <div key={i} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{a.label}</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">{a.project}</span>
              </div>
            ))}
            {myApprovals.length>8 && <div className="text-xs text-slate-400 pt-2">+{myApprovals.length-8} more — open Phase Management to see all.</div>}
          </div>
        </S.Card>
      )}

      {/* Decisions needed — the handful of things that actually need a COO call right now, each
          pointing at the item and where to act on it. Everything here is a real live query, not a
          separate tracked list. */}
      {(unassignedHighRisks.length>0 || oldestPending || overdueInvoices.length>0 || extNeeded.length>0 || changesPending.length>0) && (
        <S.Card className="mb-4 overflow-hidden border-l-4 border-l-red-400 dash-rise" style={ri(1)}>
          <div className="px-4 py-3 bg-red-50/40 flex items-center gap-2">
            <S.Icon name="alert" className="w-4 h-4 text-red-500 pulse-soft"/>
            <span className="font-semibold text-slate-800">Decisions Needed</span>
          </div>
          <div className="px-4 pb-3 divide-y divide-slate-100">
            {unassignedHighRisks.length>0 && (
              <div className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{unassignedHighRisks.length} high-impact risk{unassignedHighRisks.length===1?'':'s'} with no one tagged Supporting By</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">Risk Management</span>
              </div>
            )}
            {oldestPending && oldestPending.days!==null && oldestPending.days>=S.STUCK_APPROVAL_DAYS && (
              <button type="button" onClick={()=>goToBottleneck(oldestPending)} className="w-full flex flex-wrap justify-between gap-2 py-2 text-sm text-left hover:bg-red-50/60 rounded-lg px-1 -mx-1 transition-colors">
                <span className="text-slate-700">Approval stuck {oldestPending.days}d on {oldestPending.approver.name} ({oldestPending.approver.level}) — {(oldestPending.item as any).name}, {oldestPending.project}</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">Phase Management →</span>
              </button>
            )}
            {totalOverdue>0 && (
              <div className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{S.inLakh(totalOverdue)} in overdue collections{aging.d90>0?`, ${S.inLakh(aging.d90)} aged past 60 days`:''}</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">Collections Aging</span>
              </div>
            )}
            {extNeeded.length>0 && (
              <div className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{extNeeded.length} project{extNeeded.length===1?'':'s'} past end date, extension not yet confirmed</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">Project Master</span>
              </div>
            )}
            {changesPending.length>0 && (
              <div className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span className="text-slate-700">{changesPending.length} change request{changesPending.length===1?'':'s'} awaiting a decision</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">Change Requests</span>
              </div>
            )}
          </div>
        </S.Card>
      )}

      {dueBillings.length>0 && (
        <S.Card className="mb-4 overflow-hidden border-l-4 border-l-amber-400 dash-rise" style={ri(2)}>
          <button onClick={()=>setBillingDuesOpen(o=>!o)} className="w-full flex items-center gap-2 px-4 py-3 text-left bg-amber-50/40">
            <span className="text-slate-400 text-xs w-3 shrink-0">{billingDuesOpen?'▼':'▶'}</span>
            <S.Icon name="financials" className="w-4 h-4 text-amber-500"/>
            <span className="font-semibold text-slate-800">Upcoming Billing Dues</span>
            <S.Badge cls="bg-amber-100 text-amber-700">{dueBillings.length}</S.Badge>
            <span className="text-xs text-slate-400 ml-auto">Due within 7 days</span>
          </button>
          {billingDuesOpen && (
            <div className="px-4 pb-4 space-y-1.5 pop-fade">
              {dueBillings.map((p:any)=>{ const due = S.nextBillingDueDate(p); const d = S.daysLeft(due!); return (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm bg-white rounded-lg px-3 py-2 border border-amber-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-medium text-slate-700 truncate">{p.name}</span>
                    <span className="text-xs text-slate-400 truncate">{p.client}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs whitespace-nowrap">
                    <span className="text-slate-500">PM: <b className="text-slate-700">{S.projectManagerName(p, admin)||'—'}</b></span>
                    <span className="text-slate-400">Due {due}{p.billing==='Monthly' && <span className="text-slate-300"> (monthly, day {due?.slice(8,10)})</span>}</span>
                    <span className={`font-medium ${d<0?'text-red-600':'text-amber-600'}`}>{d<0?`${Math.abs(d)}d overdue`:d===0?'Due today':`in ${d}d`}</span>
                  </div>
                </div>
              );})}
            </div>
          )}
        </S.Card>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {kpis.map((k,idx)=>(
          <S.Card key={k.label} className="p-4 cursor-pointer hover:border-brand-300 kpi-card dash-rise" style={ri(3+idx)} onClick={()=>setOpenKpi(k.label)}>
            <div className="text-xs text-slate-500">{k.label}</div>
            <div className={`text-2xl font-bold mt-1 tabular-nums ${k.tone}`}><CountUp value={k.value}/></div>
            <div className="text-xs text-slate-400 mt-1">{k.sub}</div>
          </S.Card>
        ))}
      </div>

      {/* KPI detail pop-up — every tile above opens the live list of records behind its number, so
          a stat is never a dead end. Content is picked per label from data already computed above. */}
      {openKpi && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4 pop-fade" onClick={()=>setOpenKpi(null)}>
          <div className="bg-white rounded-xl max-w-lg w-full max-h-[80vh] overflow-auto p-6 pop-scale" onClick={e=>e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <div className="font-semibold text-slate-800">{openKpi}</div>
              <button className="text-slate-400 hover:text-slate-600" onClick={()=>setOpenKpi(null)} title="Close" aria-label="Close">✕</button>
            </div>
            <div className="space-y-1.5">
              {openKpi==='Active Projects' && (activeProjectsList.length ? activeProjectsList.map((p:any)=>(
                <div key={p.id} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-700 truncate">{p.name}</span>
                  <span className="text-xs text-slate-500 whitespace-nowrap">{projectManagerFor(p)} · {projCompletionPct(p)}% complete</span>
                </div>
              )) : <div className="text-sm text-slate-400">No active projects.</div>)}

              {openKpi==='Portfolio Health' && ([...trackedProjects].sort((a:any,b:any)=>{ const order:any={red:0,amber:1,green:2}; return order[projectHealth(a)]-order[projectHealth(b)]; }).map((p:any)=>{
                const h = projectHealth(p);
                const dot = h==='red'?'text-red-600':h==='amber'?'text-amber-600':'text-emerald-600';
                return (
                  <div key={p.id} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                    <span className="text-slate-700 truncate">{p.name}</span>
                    <span className={`text-xs whitespace-nowrap capitalize ${dot}`}>● {h}</span>
                  </div>
                );
              }))}
              {openKpi==='Portfolio Health' && trackedProjects.length===0 && <div className="text-sm text-slate-400">No tracked projects.</div>}

              {openKpi==='Revenue Collected' && projects.length>0 && (() => {
                // This Month's totals, summed across every project below -- gives the one number
                // the per-project rows can't: how this specific month is tracking overall, not just
                // each project's lifetime-to-date progress.
                let monthTargetSum = 0, monthCollectedSum = 0;
                projects.forEach((p:any)=>{ monthTargetSum += S.projMonthTarget(p); monthCollectedSum += S.projMonthCollection(p, invoices); });
                const monthPctSum = monthTargetSum ? Math.round(100*monthCollectedSum/monthTargetSum) : (monthCollectedSum>0 ? 100 : 0);
                const toneFor = (pct:number) => pct>=100 ? 'text-emerald-600' : pct>=50 ? 'text-amber-600' : 'text-red-600';
                return (
                <>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">Overall (contract life to date)</div>
                  <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 gap-y-1.5 items-center">
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100">Project</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">Target</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">Achievement</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">% Achieved</div>
                    {projects.map((p:any)=>{
                      // Target is the project's full contract value (Total Value = months x Monthly
                      // Fee, S.projTargetRevenue -- same figure Project Master labels "Total Value
                      // (months x fee)"), not a prorated/elapsed-to-date figure. Achievement is actual
                      // revenue received to date (S.projInvoicedRevenue, Received payment receipts only).
                      const target = S.projTargetRevenue(p), achieved = S.projInvoicedRevenue(p,invoices);
                      const pct = target ? Math.round(100*achieved/target) : 0;
                      return (
                        <React.Fragment key={p.id}>
                          <span className="text-sm text-slate-700 truncate">{p.name}</span>
                          <span className="text-xs text-slate-600 text-right whitespace-nowrap">{S.inLakh(target)}</span>
                          <span className="text-xs text-slate-600 text-right whitespace-nowrap">{S.inLakh(achieved)}</span>
                          <span className={`text-xs font-semibold text-right whitespace-nowrap ${toneFor(pct)}`}>{pct}%</span>
                        </React.Fragment>
                      );
                    })}
                  </div>

                  <div className="text-[11px] font-semibold text-slate-500 mt-4 mb-1.5">This Month — {S.CURRENT_MONTH_LABEL}</div>
                  <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-4 gap-y-1.5 items-center">
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100">Project</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">Target</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">Collected</div>
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide pb-1.5 border-b border-slate-100 text-right">% Achieved</div>
                    {projects.map((p:any)=>{
                      // This month's expected billing (flat Monthly Fee, 0 if the project isn't
                      // active this calendar month at all) vs. what's actually been confirmed
                      // received with a receivedDate in this same calendar month.
                      const mTarget = S.projMonthTarget(p), mCollected = S.projMonthCollection(p, invoices);
                      const mPct = mTarget ? Math.round(100*mCollected/mTarget) : (mCollected>0 ? 100 : 0);
                      return (
                        <React.Fragment key={p.id}>
                          <span className="text-sm text-slate-700 truncate">{p.name}</span>
                          <span className="text-xs text-slate-600 text-right whitespace-nowrap">{mTarget ? S.inLakh(mTarget) : '—'}</span>
                          <span className="text-xs text-slate-600 text-right whitespace-nowrap">{S.inLakh(mCollected)}</span>
                          <span className={`text-xs font-semibold text-right whitespace-nowrap ${(mTarget||mCollected) ? toneFor(mPct) : 'text-slate-300'}`}>{(mTarget||mCollected) ? `${mPct}%` : '—'}</span>
                        </React.Fragment>
                      );
                    })}
                    {/* Total row -- the one number that answers "how is this month actually going",
                        which no single project's row can show on its own. */}
                    <span className="text-sm font-semibold text-slate-800 pt-1.5 border-t border-slate-100">Total</span>
                    <span className="text-xs font-semibold text-slate-800 text-right whitespace-nowrap pt-1.5 border-t border-slate-100">{S.inLakh(monthTargetSum)}</span>
                    <span className="text-xs font-semibold text-slate-800 text-right whitespace-nowrap pt-1.5 border-t border-slate-100">{S.inLakh(monthCollectedSum)}</span>
                    <span className={`text-xs font-bold text-right whitespace-nowrap pt-1.5 border-t border-slate-100 ${toneFor(monthPctSum)}`}>{monthPctSum}%</span>
                  </div>
                </>
                );
              })()}
              {openKpi==='Revenue Collected' && projects.length===0 && <div className="text-sm text-slate-400">No projects yet.</div>}

              {openKpi==='On-Time Delivery' && (doneWithDeadline.length ? doneWithDeadline.map((e,i)=>{
                const onTime = e.item.actualDate<=e.item.deadline;
                return (
                  <div key={i} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                    <span className="text-slate-700 truncate">{e.item.name} <span className="text-slate-400">— {e.project}</span></span>
                    <span className={`text-xs whitespace-nowrap ${onTime?'text-emerald-600':'text-red-600'}`}>{onTime?'On time':'Late'} · {e.item.actualDate}</span>
                  </div>
                );
              }) : <div className="text-sm text-slate-400">Nothing completed with a deadline yet.</div>)}

              {openKpi==='Utilization' && ([...team].sort((a:any,b:any)=>b.util-a.util).map((m:any)=>(
                <div key={m.name} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-700 truncate">{m.name} <span className="text-slate-400">— {m.dept||'—'}</span></span>
                  <span className={`text-xs whitespace-nowrap font-medium ${m.util>=100?'text-red-600':m.util>80?'text-amber-600':'text-emerald-600'}`}>{m.util}%</span>
                </div>
              )))}
              {openKpi==='Utilization' && team.length===0 && <div className="text-sm text-slate-400">No team members yet.</div>}

              {openKpi==='High-Impact Risks' && (highImpactOpenRisks.length ? highImpactOpenRisks.map((r:any)=>(
                <div key={r.id} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-700 truncate">{r.desc} <span className="text-slate-400">— {r.project}</span></span>
                  <span className={`text-xs whitespace-nowrap ${r.supportBy?'text-slate-500':'text-red-600 font-medium'}`}>{r.supportBy||'Unassigned'}</span>
                </div>
              )) : <div className="text-sm text-slate-400">No open High-impact risks.</div>)}

              {openKpi==='Risk Coverage' && (openRisks.length ? openRisks.map((r:any)=>(
                <div key={r.id} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                  <span className="text-slate-700 truncate">{r.desc} <span className="text-slate-400">— {r.project}</span></span>
                  <span className={`text-xs whitespace-nowrap ${r.supportBy?'text-slate-500':'text-red-600 font-medium'}`}>{r.supportBy||'Unassigned'}</span>
                </div>
              )) : <div className="text-sm text-slate-400">No open risks.</div>)}

              {openKpi==='Approvals Pending' && (allBottlenecks.length ? allBottlenecks.map((b,i)=>(
                <button key={i} type="button" onClick={()=>goToBottleneck(b)} title="Open in Phase Management" className="w-full flex justify-between items-center text-sm bg-slate-50 hover:bg-brand-50 hover:ring-1 hover:ring-brand-200 rounded-lg px-3 py-2 text-left transition-colors">
                  <span className="text-slate-700 truncate">{(b.item as any).name} <span className="text-slate-400">— {b.project}</span></span>
                  <span className="text-xs text-slate-500 whitespace-nowrap">{b.approver.name} · {b.days!==null?`${b.days}d`:'pending'}</span>
                </button>
              )) : <div className="text-sm text-slate-400">No approvals waiting right now.</div>)}
            </div>
          </div>
        </div>
      )}

      {/* Project health matrix — every active/on-hold project scannable in one table: who leads it,
          how healthy it is, how far along, how much is collected, and what's due next. */}
      <S.Card className="p-4 mb-4 overflow-hidden dash-rise" style={ri(11)}>
        <div className="font-semibold text-slate-800 mb-3">Project Health Matrix</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Project</S.Th><S.Th>Project Manager</S.Th><S.Th>Pending Approvals</S.Th><S.Th>Health</S.Th><S.Th>Complete</S.Th><S.Th>Collected</S.Th><S.Th>Risk</S.Th><S.Th>Team</S.Th><S.Th>Next Milestone</S.Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {[...trackedProjects].sort((a:any,b:any)=>{ const order:any={red:0,amber:1,green:2}; return order[projectHealth(a)]-order[projectHealth(b)]; }).map((p:any,rowIdx:number)=>{
                const health = projectHealth(p);
                const healthDot = health==='red' ? 'text-red-600' : health==='amber' ? 'text-amber-600' : 'text-emerald-600';
                const target = S.projTargetRevenue(p), achieved = S.projInvoicedRevenue(p,invoices);
                const collectedPct = target ? Math.round(100*achieved/target) : 0;
                const openR = projectOpenRisks(p);
                const worstRisk = openR.some((r:any)=>r.impact==='High') ? 'High' : openR.some((r:any)=>r.impact==='Medium') ? 'Medium' : openR.length ? 'Low' : 'None';
                const nm = nextMilestoneFor(p);
                const nmOverdue = nm && S.isOverdue(nm);
                const pendingCount = pendingReviewEntries.filter(e=>e.project===p.name).length;
                const nmLabel = nm ? `${nm.name} — ${nm.deadline}${nmOverdue?' (overdue)':''}` : '—';
                return (
                  <tr key={p.id} className="hover:bg-slate-50 whitespace-nowrap row-in" style={ri(rowIdx)}>
                    <S.Td className="font-medium max-w-[160px] truncate" title={p.name}>{p.name}</S.Td>
                    <S.Td className="max-w-[130px] truncate" title={projectManagerFor(p)}>{projectManagerFor(p)}</S.Td>
                    <S.Td>{pendingCount>0 ? <span className="text-amber-600 font-medium">{pendingCount}</span> : <span className="text-slate-400">0</span>}</S.Td>
                    <S.Td><span className={healthDot+(health==='red'?' pulse-soft':'')}>●</span> <span className="capitalize">{health}</span></S.Td>
                    <S.Td>{projCompletionPct(p)}%</S.Td>
                    <S.Td>{collectedPct}%</S.Td>
                    <S.Td><span className={S.priorityColor(worstRisk==='None'?'':worstRisk)}>{worstRisk}</span></S.Td>
                    <S.Td>{(p.team||[]).length}</S.Td>
                    <S.Td className={`max-w-[220px] truncate ${nmOverdue?'text-red-600':''}`} title={nmLabel}>{nmLabel}</S.Td>
                  </tr>
                );
              })}
              {trackedProjects.length===0 && <tr><td colSpan={9} className="text-center text-sm text-slate-400 py-8">No active projects.</td></tr>}
            </tbody>
          </table>
        </div>
      </S.Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
        <S.Card className="p-4 overflow-hidden dash-rise" style={ri(12)}>
          <div className="font-semibold text-slate-800 mb-3">Milestones — Next 14 Days</div>
          <div className="space-y-1.5 max-h-72 overflow-auto">
            {[...allEntries].filter(e=>e.level==='Milestone' && !S.isApproved(e.item) && e.item.deadline && e.item.deadline<=S.addDays(S.TODAY_ISO,14))
              .sort((a,b)=>a.item.deadline<b.item.deadline?-1:1).map((e,i)=>{
                const overdue = S.isOverdue(e.item);
                return (
                  <div key={i} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                    <span className="text-slate-700 truncate">{e.item.name} <span className="text-slate-400">— {e.project}</span></span>
                    <span className={`text-xs whitespace-nowrap ${overdue?'text-red-600 font-medium':'text-slate-500'}`}>{e.item.deadline}{overdue?' · overdue':''}</span>
                  </div>
                );
              })}
            {allEntries.filter(e=>e.level==='Milestone' && !S.isApproved(e.item) && e.item.deadline && e.item.deadline<=S.addDays(S.TODAY_ISO,14)).length===0 && <div className="text-sm text-slate-400">Nothing due in the next 14 days.</div>}
          </div>
        </S.Card>
        <S.Card className="p-4 dash-rise" style={ri(13)}>
          <div className="font-semibold text-slate-800 mb-3">Approval Bottlenecks</div>
          <div className="space-y-1.5">
            {bottlenecks.map((b,i)=>(
              <button key={i} type="button" onClick={()=>goToBottleneck(b)} title="Open in Phase Management" className="w-full flex justify-between items-center text-sm bg-slate-50 hover:bg-brand-50 hover:ring-1 hover:ring-brand-200 rounded-lg px-3 py-2 text-left transition-colors">
                <span className="text-slate-700 truncate">{(b.item as any).name} <span className="text-slate-400">— {b.project}</span></span>
                <span className="text-xs text-slate-500 whitespace-nowrap">{b.approver.name} · {b.days!==null?`${b.days}d`:'pending'}</span>
              </button>
            ))}
            {bottlenecks.length===0 && <div className="text-sm text-slate-400">No approvals waiting right now.</div>}
          </div>
        </S.Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-4">
        <S.Card className="p-4 lg:col-span-2 dash-rise" style={ri(14)}>
          {(() => {
            const maxTarget = Math.max(1, ...projects.map(S.projTargetRevenue));
            const totalTarget = projects.reduce((a:number,p:any)=>a+S.projTargetRevenue(p),0);
            const totalAchieved = projects.reduce((a:number,p:any)=>a+S.projInvoicedRevenue(p,invoices),0);
            return (<>
              <div className="flex justify-between items-center mb-3">
                <div className="font-semibold text-slate-800">Revenue — Target vs Achievement</div>
                <div className="text-xs text-slate-500">Achieved <span className="font-semibold text-emerald-600">{S.inLakh(totalAchieved)}</span> of <span className="font-semibold text-slate-700">{S.inLakh(totalTarget)}</span> ({totalTarget?Math.round(totalAchieved/totalTarget*100):0}%)</div>
              </div>
              <div className="space-y-2.5">
                {projects.map((p:any)=>{
                  const target = S.projTargetRevenue(p), achieved = S.projInvoicedRevenue(p,invoices);
                  const pct = target ? Math.round(achieved/target*100) : 0;
                  return (
                    <div key={p.id} className="flex items-center gap-3">
                      <div className="w-36 text-sm text-slate-600 truncate" title={p.name}>{p.name}</div>
                      <div className="flex-1 h-5 bg-slate-100 rounded relative" title={`Target ${S.inLakh(target)}`} style={{width:'100%'}}>
                        <div className="absolute inset-y-0 left-0 bg-slate-200 rounded bar-wipe" style={{width:Math.round(target/maxTarget*100)+'%'}}></div>
                        <div className="absolute inset-y-0 left-0 bg-brand-500 rounded text-[10px] text-white px-2 flex items-center bar-wipe bar-wipe-2" style={{width:Math.round(achieved/maxTarget*100)+'%'}}>{S.inLakh(achieved)}</div>
                      </div>
                      <div className="w-28 text-right text-xs text-slate-400 whitespace-nowrap">/ {S.inLakh(target)} · {pct}%</div>
                    </div>
                  );
                })}
              </div>
              <div className="flex gap-4 mt-3 text-xs text-slate-500">
                <span className="flex items-center gap-1"><span className="w-3 h-3 bg-brand-500 rounded-sm inline-block"></span>Achieved (invoiced to date, from Billing Tracker)</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 bg-slate-200 rounded-sm inline-block"></span>Target (total months × fee)</span>
              </div>
            </>);
          })()}
        </S.Card>
        <S.Card className="p-4 dash-rise" style={ri(15)}>
          <div className="font-semibold text-slate-800 mb-3">Collections Aging</div>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="bg-emerald-50 rounded-lg p-2"><div className="text-[11px] text-emerald-700">Not yet due</div><div className="text-sm font-bold text-emerald-700">{S.inLakh(aging.notDue)}</div></div>
            <div className="bg-amber-50 rounded-lg p-2"><div className="text-[11px] text-amber-700">1–30 days</div><div className="text-sm font-bold text-amber-700">{S.inLakh(aging.d30)}</div></div>
            <div className="bg-orange-50 rounded-lg p-2"><div className="text-[11px] text-orange-700">31–60 days</div><div className="text-sm font-bold text-orange-700">{S.inLakh(aging.d60)}</div></div>
            <div className="bg-red-50 rounded-lg p-2"><div className="text-[11px] text-red-700">60+ days</div><div className="text-sm font-bold text-red-700">{S.inLakh(aging.d90)}</div></div>
          </div>
          <div className="space-y-1">
            {overdueInvoices.map((inv:any)=>{ const proj = projectOf(inv.project); return (
              <div key={inv.id} className="flex justify-between text-xs bg-slate-50 rounded px-2 py-1.5">
                <span className="text-slate-600 truncate">{proj?proj.name:'—'}</span>
                <span className="text-slate-500 whitespace-nowrap">{S.inLakh(Number(inv.amount)||0)} · {overdueDaysOf(inv)}d</span>
              </div>
            );})}
            {overdueInvoices.length===0 && <div className="text-xs text-slate-400">No overdue collections.</div>}
          </div>
        </S.Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
        <S.Card className="p-4 dash-rise" style={ri(16)}>
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold text-slate-800">Team Performance <span className="text-xs font-normal text-slate-400">· PMS department</span></div>
            <Link to="/team" className="text-xs text-brand-600 hover:text-brand-700">Team Management →</Link>
          </div>
          {pmsPerf.length===0 ? <div className="text-sm text-slate-400">No active PMS team members yet.</div> : (
            <div className="space-y-2">
              <div className="grid grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] gap-2 text-[10px] uppercase tracking-wide text-slate-400 px-2">
                <span>Member</span><span>On-time delivery</span><span>Projects at a time</span><span>On-time sign-off</span>
              </div>
              {pmsPerf.map((r:any)=>(
                <div key={r.m.id||r.m.name} className="grid grid-cols-[minmax(0,1.2fr)_repeat(3,minmax(0,1fr))] gap-2 items-center bg-slate-50 rounded-lg px-2 py-2">
                  <div className="min-w-0"><div className="text-sm text-slate-700 truncate">{r.m.name}</div><div className="text-[10px] text-slate-400 truncate">{[r.m.level, r.m.role].filter(Boolean).join(' · ')}</div></div>
                  <PerfCell actual={r.p.onTimeDelivery.actual} benchmark={r.p.onTimeDelivery.benchmark} pct/>
                  <PerfCell actual={r.p.concurrentProjects.actual} benchmark={r.p.concurrentProjects.benchmark} lowerIsBetter/>
                  <PerfCell actual={r.p.onTimeClientSignoff.actual} benchmark={r.p.onTimeClientSignoff.benchmark} pct/>
                </div>
              ))}
            </div>
          )}
        </S.Card>
        <S.Card className="p-4 dash-rise" style={ri(17)}>
          <div className="font-semibold text-slate-800 mb-3">Issue Register</div>
          {/* Issues raised by a client contact of the project, grouped per client (project). Open = not Resolved/Closed. */}
          <div className="flex justify-between text-[11px] uppercase tracking-wide text-slate-400 px-3 mb-1.5">
            <span>Client</span><span className="flex gap-6"><span className="w-20 text-right">Open Issues</span><span className="w-20 text-right">Total Issues</span></span>
          </div>
          <div className="space-y-1.5">
            {clientIssueRows.map((r:any)=>(
              <div key={r.name} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
                <span className="text-slate-700 truncate">{r.name}</span>
                <span className="flex gap-6 text-xs whitespace-nowrap">
                  <span className={`w-20 text-right ${r.open>0?'text-red-600 font-semibold':'text-slate-400'}`}>{r.open}</span>
                  <span className="w-20 text-right text-slate-600">{r.total}</span>
                </span>
              </div>
            ))}
            {clientIssueRows.length===0 && <div className="text-sm text-slate-400">No issues raised by clients yet.</div>}
          </div>
        </S.Card>
      </div>

      {/* Immediate project capacity — one open slot per Project Manager below their ideal load of 2
          concurrent projects, so a PM with zero projects (never tagged to any project team, and so
          otherwise invisible anywhere in this data) still shows up with open capacity. */}
      <S.Card className="p-4 mb-4 dash-rise" style={ri(18)}>
        <div className="font-semibold text-slate-800 mb-3">Immediate Project Capacity</div>
        <div className="grid grid-cols-3 gap-3 mb-3">
          <div className="bg-brand-50 rounded-lg p-3"><div className="text-xs text-brand-700">Slots now</div><div className="text-xl font-bold text-brand-800">{slotsNow}</div><div className="text-[11px] text-brand-600 mt-0.5">{projectManagers.length} PM(s), ideal load {IDEAL_PM_LOAD}/PM</div></div>
          <div className="bg-brand-50 rounded-lg p-3"><div className="text-xs text-brand-700">Within 30 days</div><div className="text-xl font-bold text-brand-800">{slots30}</div><div className="text-[11px] text-brand-600 mt-0.5">as PM projects ≥70% complete close</div></div>
          <div className="bg-brand-50 rounded-lg p-3"><div className="text-xs text-brand-700">Within 60 days</div><div className="text-xl font-bold text-brand-800">{slots60}</div><div className="text-[11px] text-brand-600 mt-0.5">as PM projects ≥70% complete close</div></div>
        </div>
        <div className="text-xs text-slate-400 mb-1.5 uppercase tracking-wide">By Project Manager</div>
        <div className="space-y-1">
          {pmLoadNow.map((p:any)=>(
            <div key={p.name} className="flex justify-between items-center text-sm bg-slate-50 rounded-lg px-3 py-2">
              <span className="text-slate-700">{p.name} <span className="text-slate-400">{p.projects.length ? `— ${p.projects.join(', ')}` : '— no active projects'}</span></span>
              <span className={`text-xs whitespace-nowrap font-medium ${p.slots>0?'text-emerald-600':'text-slate-400'}`}>{p.count}/{IDEAL_PM_LOAD} projects · {p.slots} slot{p.slots===1?'':'s'} open</span>
            </div>
          ))}
          {pmLoadNow.length===0 && <div className="text-sm text-slate-400">No one holds the Project Manager designation yet — set it in Administration → Users.</div>}
        </div>
      </S.Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        <S.Card className="p-4 text-center dash-rise" style={ri(19)}><div className="text-xs text-slate-500 mb-1">Consultants Overloaded</div><div className="text-lg font-semibold text-slate-700">{overloaded} ≥ 100% util</div></S.Card>
        <S.Card className="p-4 text-center dash-rise" style={ri(20)}><div className="text-xs text-slate-500 mb-1">Open Issues</div><div className="text-lg font-semibold text-slate-700">{issuesBySeverity.High}H / {issuesBySeverity.Medium}M / {issuesBySeverity.Low}L</div></S.Card>
        <S.Card className="p-4 text-center dash-rise" style={ri(21)}><div className="text-xs text-slate-500 mb-1">Avg Resource Availability</div><div className="text-lg font-semibold text-slate-700">{avgAvail}%</div></S.Card>
        <S.Card className="p-4 text-center dash-rise" style={ri(22)}><div className="text-xs text-slate-500 mb-1">Implemented This Month</div><div className="text-lg font-semibold text-slate-700">{implementedThisMonth.length}</div></S.Card>
      </div>

      {/* AI Insights — a short, prioritized list of observations computed live from the same tree/
          governance/team data as everything above. Shared with the Reports page, plus a few extra
          observations specific to this page's panels. */}
      <S.Card className="p-4 bg-gradient-to-br from-violet-50/60 to-white border border-violet-100 dash-rise" style={ri(23)}>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center sparkle-glow"><S.Icon name="sparkle" className="w-4 h-4 text-violet-500"/></span>
          <span className="font-semibold text-slate-800">AI Insights</span>
          <span className="text-xs text-slate-400">Auto-generated from live delivery data</span>
        </div>
        <S.AIInsightsList insights={allInsights}/>
      </S.Card>
    </div>
  );
}
