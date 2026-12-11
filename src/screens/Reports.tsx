import React, { useState, useMemo, useEffect, useContext, useRef } from 'react';
import * as S from '../shared';
import * as Charts from '../chartWidgets';

export default function Reports(){
  const { tree } = React.useContext(S.PhaseDataContext);
  const { risks, issues, changes } = React.useContext(S.GovernanceDataContext);
  const { projects: allScopedProjects } = React.useContext(S.ProjectsDataContext);
  // Terminated projects are closed out: dropped from this screen's project list, figures and team load.
  const projects = React.useMemo(() => S.liveProjects(allScopedProjects), [allScopedProjects]);
  // A Suspended/deactivated account is never shown or counted in these reports -- same rule Team
  // Management (Team.tsx) and the Dashboard already apply to themselves.
  const { team: rawTeam } = React.useContext(S.TeamDataContext);
  const team = rawTeam.filter(S.isPerfTracked); // performance figures: active PMS members only, never L1
  const { deliverables } = React.useContext(S.DeliverablesDataContext);
  const { invoices } = React.useContext(S.InvoicesDataContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { role } = React.useContext(S.RoleContext);
  const { profile: myProfile } = React.useContext(S.CurrentUserContext);
  const myName = myProfile?.name;
  // Same restriction Issues.tsx enforces -- only whoever raised/is assigned/is tagged (plus
  // Admin/L1) sees an issue's content, so it can't leak into this portfolio table for anyone else.
  const visibleIssues = issues.filter((i: any) => S.issueVisibleTo(i, projects.find((p: any) => p.name === i.project), role, myName));
  const [openGroup, setOpenGroup] = useState(Object.keys(S.REPORT_CATALOG)[0]);
  const [selectedReport, setSelectedReport] = useState('portfolio');

  // One flatten pass feeds every report below — same pattern used on the Dashboard.
  const allEntries = [];
  projects.forEach(p=>{
    (tree[p.id]||[]).forEach(ph=>{
      ph.milestones.forEach(ms=>{
        allEntries.push({ item:ms, project:p.name, projectObj:p, level:'Milestone' });
        (ms.subtasks||[]).forEach(s=> allEntries.push({ item:s, project:p.name, projectObj:p, level:'Sub Task' }));
      });
    });
  });
  const msOnly = allEntries.filter(e=>e.level==='Milestone');

  const perProjectCompletion = projects.map(p=>{
    const ms = msOnly.filter(e=>e.project===p.name);
    const pct = ms.length ? Math.round(100*ms.filter(e=>S.isApproved(e.item)).length/ms.length) : 0;
    return { p, pct, total: ms.length, approved: ms.filter(e=>S.isApproved(e.item)).length };
  });

  const statusCounts: any = {};
  allEntries.forEach(e=>{ const s=e.item.status||'Not Started'; statusCounts[s]=(statusCounts[s]||0)+1; });

  const overdueEntries = allEntries.filter(e=>S.isOverdue(e.item)).sort((a,b)=>(a.item.deadline||'').localeCompare(b.item.deadline||''));

  // `review` is a generic 'Pending Review' sentinel now (level-based approval, not a fixed role name)
  // — e.level ('Sub Task'/'Milestone') is what tells these two apart.
  const pmPending = allEntries.filter(e=>e.item.review==='Pending Review' && e.level==='Sub Task');
  const headPending = allEntries.filter(e=>e.item.review==='Pending Review' && e.level==='Milestone');
  const clientPending = allEntries.filter(e=>e.item.review==='Implemented Review' && e.item.headApprovedImpl && !e.item.clientApprovedImpl);

  const approvedEntries = allEntries.filter(e=>S.isApproved(e.item));
  const implementedEntries = allEntries.filter(e=>e.item.status==='Implemented');
  const monthKey = S.CURRENT_MONTH_END.slice(0,7);
  const implementedThisMonth = implementedEntries.filter(e=>e.item.clientAcceptedDate && e.item.clientAcceptedDate.slice(0,7)===monthKey);

  // "Management" is excluded from department utilization -- that department isn't billable/delivery
  // headcount whose utilization is meaningful to track this way, per direct request.
  const deptGroups: any = {};
  team.forEach(m=>{ if (m.dept==='Management') return; (deptGroups[m.dept]=deptGroups[m.dept]||[]).push(m); });
  const deptStats = Object.entries(deptGroups).map(([d,members]: any) =>({ dept:d, avgUtil: Math.round(members.reduce((a,m)=>a+m.util,0)/members.length), count:members.length })).sort((a,b)=>b.avgUtil-a.avgUtil);

  const insights = S.computeInsights({ tree, risks, issues, changes, projects, team });

  // ---- Extra computed data feeding the additional 5+ reports per section below ----
  const roleGroups: any = {};
  team.forEach(m=>{ (roleGroups[m.role]=roleGroups[m.role]||[]).push(m); });
  const roleStats = Object.entries(roleGroups).map(([r,members]: any) =>({ role:r, count:members.length, avgUtil: Math.round(members.reduce((a,m)=>a+m.util,0)/members.length) })).sort((a,b)=>b.avgUtil-a.avgUtil);
  const capacityRanked = [...team].sort((a,b)=>a.util-b.util===0?0:(100-a.util)-(100-b.util));

  // Project Master's own paymentStatus field was removed (it never got updated once Billing
  // Tracker/Payment Receipts became the real source of truth) — derive the same "Payment" concept
  // live from actual invoices instead, so this and the reports below stay meaningful.
  const projPaymentStatus = (p:any) => {
    const inv = (invoices||[]).filter((i:any)=>i.project===p.id);
    if (!inv.length) return p.billingDueDate ? 'Pending' : '—';
    if (inv.some((i:any)=>i.status==='Delayed')) return 'Delayed';
    if (inv.some((i:any)=>i.status==='On Hold')) return 'On Hold';
    if (inv.every((i:any)=>i.status==='Received')) return 'Received';
    return 'Pending';
  };

  const clientGroups: any = {};
  projects.forEach(p=>{ (clientGroups[p.client]=clientGroups[p.client]||[]).push(p); });
  const clientStats = Object.entries(clientGroups).map(([client,projs]: any) =>({
    client,
    // Rollup label: with one project under this client, show that project's actual name (more
    // meaningful than the client field, which is sometimes mis-entered) -- with multiple projects
    // under one client there's no single project name to show, so fall back to the client field.
    displayName: projs.length===1 ? (projs[0].name || client) : client,
    count: projs.length,
    totalMonthly: projs.reduce((a,p)=>a+(Number(p.monthlyFee)||0),0),
    worstPayment: (['Delayed','On Hold','Pending','Received'].find(s=>projs.some((p:any)=>projPaymentStatus(p)===s)))||'—',
    billingTypes: [...new Set(projs.map(p=>p.billing))].join(', '),
    atRisk: projs.filter(p=>p.risk==='High').length,
    statuses: [...new Set(projs.map(p=>p.status))].join(', '),
    sbus: projs.reduce((a,p)=>a+(Number(p.noOfSbu)||0),0),
    engagements: [...new Set(projs.map(p=>p.engagement))].join(', '),
    industries: [...new Set(projs.map(p=>p.industry))].join(', '),
    tier: [...new Set(projs.map(p=>p.category))].join(', '),
  }));

  const marginRanked = [...projects].sort((a,b)=>S.projMarginPct(a)-S.projMarginPct(b));
  const billingRanked = [...projects].sort((a,b)=>S.daysLeft(S.nextBillingDueDate(a)||a.end)-S.daysLeft(S.nextBillingDueDate(b)||b.end));
  const timelineRanked = [...projects].sort((a,b)=>S.daysLeft(a.end)-S.daysLeft(b.end));

  // ============================================================================================
  // ---- Chart data: every number/bucket the charts below (existing reports + the 9 new ones)
  // read from. Kept as one block, computed unconditionally like everything above -- these are all
  // cheap array passes over data that's already loaded, not worth memoizing separately.
  // ============================================================================================
  const months12 = S.lastNMonths(12);

  // Revenue Trend — actual cash collected per month (Received invoices only, by receivedDate).
  const revenueTrendData = S.sumByMonth(invoices, 'receivedDate', 'amount', months12, (i:any)=>i.status==='Received');
  // Delivery Velocity — milestones/sub tasks that reached a real "done" date (client-accepted, or
  // approved) per month. S.itemDoneDate prefers clientAcceptedDate, falls back to actualDate.
  const velocitySource = allEntries.filter(e=>S.itemDoneDate(e.item)).map(e=>({ date: S.itemDoneDate(e.item) }));
  const velocityData = S.countByMonth(velocitySource, 'date', months12);
  // Risk & Issue Trend — how many of each were raised per month (addedAt).
  const riskMonthly = S.countByMonth(risks, 'addedAt', months12);
  const issueMonthly = S.countByMonth(issues, 'addedAt', months12);
  const riskIssueTrendData = months12.map((m,i)=>({ month:m.label, Risks:riskMonthly[i].count, Issues:issueMonthly[i].count }));

  // Utilization Distribution — headcount bucketed by utilization band.
  const utilBuckets = [
    { label:'Low (<90%)', test:(u:number)=>S.utilBand(u)==='low' },
    { label:'Healthy (90–100%)', test:(u:number)=>S.utilBand(u)==='healthy' },
    { label:'Busy (100–110%)', test:(u:number)=>S.utilBand(u)==='busy' },
    { label:'Overloaded (>110%)', test:(u:number)=>S.utilBand(u)==='overloaded' },
  ];
  const utilDistData = utilBuckets.map(b=>({ bucket:b.label, count: team.filter((m:any)=>b.test(Number(m.util)||0)).length }));
  const utilRanked = [...team].sort((a:any,b:any)=>(b.util||0)-(a.util||0)).map((m:any)=>({ name:m.name, util:m.util||0 }));
  const availRanked = [...team].map((m:any)=>({ name:m.name, avail:Number(String(m.avail).replace('%',''))||0 })).sort((a:any,b:any)=>b.avail-a.avail);
  const headroomRanked = capacityRanked.map((m:any)=>({ name:m.name, headroom: 100-(Number(m.util)||0) })).sort((a:any,b:any)=>a.headroom-b.headroom);

  // Client Revenue Contribution — top 10 clients by total monthly fee across their projects.
  const clientRevenueRanked = [...clientStats].sort((a:any,b:any)=>b.totalMonthly-a.totalMonthly).slice(0,10).map((c:any)=>({ client:c.displayName, revenue:c.totalMonthly }));
  const clientRevenueSorted = [...clientStats].sort((a:any,b:any)=>b.totalMonthly-a.totalMonthly);
  const clientBillingDonutData = (() => {
    const top5 = clientRevenueSorted.slice(0,5).map((c:any)=>({ name:c.displayName, value:c.totalMonthly }));
    const othersSum = clientRevenueSorted.slice(5).reduce((a:number,c:any)=>a+c.totalMonthly,0);
    return othersSum>0 ? [...top5, { name:'Others', value:othersSum, color:'#94a3b8' }] : top5;
  })();
  // Client Risk Heat — at-risk project count per client, worst first.
  const clientRiskRanked = [...clientStats].sort((a:any,b:any)=>b.atRisk-a.atRisk).map((c:any)=>({ client:c.displayName, atRisk:c.atRisk }));
  const clientsAtRiskCount = clientStats.filter((c:any)=>c.atRisk>0).length;
  const clientRiskMixData = [
    { name:'Stable', value: clientStats.length - clientsAtRiskCount, color:'#10b981' },
    { name:'At Risk', value: clientsAtRiskCount, color:'#ef4444' },
  ];

  // Industry / Engagement / Billing Type / Category mixes — all simple "count projects by field".
  const countProjectsBy = (field:string) => {
    const counts: any = {};
    projects.forEach((p:any)=>{ const k=p[field]||'Unspecified'; counts[k]=(counts[k]||0)+1; });
    return Object.entries(counts).map(([name,value]:any)=>({name,value}));
  };
  const industryMixData = countProjectsBy('industry');
  const engagementMixData = countProjectsBy('engagement');
  const billingTypeMixData = countProjectsBy('billing');
  const categoryMixData = countProjectsBy('category');

  // Collections Aging — how much (and how many open items) are overdue-and-unreceived, bucketed.
  // Reads S.outstandingCollections (2026-08-24 fix), same as Dashboard's widget -- this report was
  // still reading `invoices` alone, which only ever gets a row once a Payment Receipt is confirmed
  // Received, so an unconfirmed/partial receipt overdue past its due date was invisible here even
  // after Dashboard's aging was fixed to catch it. See project_trace_pmt_collections_aging memory.
  const agingBucketDefs = ['Not Due Yet','0–30d Overdue','31–60d Overdue','61–90d Overdue','90d+ Overdue'];
  const openReceivables = S.outstandingCollections(projects, invoices);
  const agingData = (() => {
    const amt: any = {}, cnt: any = {};
    agingBucketDefs.forEach(k=>{ amt[k]=0; cnt[k]=0; });
    openReceivables.forEach((i:any)=>{
      const dl = S.daysLeft(i.dueDate||S.TODAY_ISO);
      let key = 'Not Due Yet';
      if (dl<0) { const od=Math.abs(dl); key = od<=30?'0–30d Overdue': od<=60?'31–60d Overdue': od<=90?'61–90d Overdue':'90d+ Overdue'; }
      amt[key]+=(Number(i.amount)||0); cnt[key]+=1;
    });
    return agingBucketDefs.map(k=>({ bucket:k, amount:amt[k], count:cnt[k] }));
  })();

  // Revenue Vs Delivery summary donut (portfolio-wide collected vs remaining target).
  const totalTargetRevenue = projects.reduce((a:number,p:any)=>a+S.projTargetRevenue(p),0);
  const totalAchievedRevenue = projects.reduce((a:number,p:any)=>a+S.projInvoicedRevenue(p,invoices),0);
  const revenueSplitData = [
    { name:'Collected', value: totalAchievedRevenue, color:'#10b981' },
    { name:'Remaining', value: Math.max(0, totalTargetRevenue-totalAchievedRevenue), color:'#e2e8f0' },
  ];
  // Portfolio status mix (project-level status, for the Portfolio Summary report).
  const projStatusData = countProjectsBy('status');
  // Margin health mix (Thin / Watch / Healthy, same thresholds the table's badge already uses).
  const marginHealthData = (() => {
    const c = { Thin:0, Watch:0, Healthy:0 };
    projects.forEach((p:any)=>{ const m=S.projMarginPct(p); if(m<25) c.Thin++; else if(m<35) c.Watch++; else c.Healthy++; });
    return [
      { name:'Thin (<25%)', value:c.Thin, color:'#ef4444' },
      { name:'Watch (25–35%)', value:c.Watch, color:'#f59e0b' },
      { name:'Healthy (35%+)', value:c.Healthy, color:'#10b981' },
    ];
  })();
  // Payment status mix (Received/Pending/Delayed/On Hold across projects, for Billing & Payment Status).
  const paymentStatusMixData = (() => {
    const counts: any = {};
    projects.forEach((p:any)=>{ const k=projPaymentStatus(p); counts[k]=(counts[k]||0)+1; });
    const tone: any = { Received:'#10b981', Pending:'#f59e0b', Delayed:'#ef4444', 'On Hold':'#f97316' };
    return Object.entries(counts).map(([name,value]:any)=>({ name, value, color: tone[name]||'#94a3b8' }));
  })();
  // Risk impact / issue severity mix (for the Risk Dashboard).
  const sevMix = (rows:any[], field:string) => {
    const counts: any = {};
    rows.forEach((r:any)=>{ const k=r[field]||'Unspecified'; counts[k]=(counts[k]||0)+1; });
    const tone: any = { High:'#ef4444', Medium:'#f59e0b', Low:'#10b981' };
    return Object.entries(counts).map(([name,value]:any)=>({ name, value, color: tone[name]||'#94a3b8' }));
  };
  const riskImpactData = sevMix(risks, 'impact');
  const issueSeverityData = sevMix(visibleIssues, 'severity');
  // Completion % per project, ranked worst-first (Phase Completion).
  const completionRanked = [...perProjectCompletion].sort((a:any,b:any)=>a.pct-b.pct).map((x:any)=>({ project:x.p.name, pct:x.pct }));
  // Overdue count by project (Overdue Activities).
  const overdueByProjectData = (() => {
    const counts: any = {};
    overdueEntries.forEach(e=>{ counts[e.project]=(counts[e.project]||0)+1; });
    return Object.entries(counts).sort((a:any,b:any)=>b[1]-a[1]).map(([project,count]:any)=>({project,count}));
  })();
  // Pending approvals by stage (Pending Approvals).
  const approvalsByStageData = [
    { stage:'Sub Task', count: pmPending.length },
    { stage:'Milestone', count: headPending.length },
    { stage:'Client', count: clientPending.length },
  ];
  // Deliverable budget by department (Deliverable Budget & Hours).
  const budgetByDeptData = (() => {
    const sums: any = {};
    deliverables.forEach((d:any)=>{ const k=d.dept||'Unspecified'; sums[k]=(sums[k]||0)+(Number(d.budget)||0); });
    return Object.entries(sums).map(([dept,budget]:any)=>({dept,budget}));
  })();
  // Days-remaining buckets across all projects (Project Timeline).
  const timelineBucketDefs = [
    { label:'Overdue', test:(d:number)=>d<0 },
    { label:'<30d', test:(d:number)=>d>=0&&d<30 },
    { label:'30–90d', test:(d:number)=>d>=30&&d<90 },
    { label:'90d+', test:(d:number)=>d>=90 },
  ];
  const timelineBucketData = timelineBucketDefs.map(b=>({ bucket:b.label, count: projects.filter((p:any)=>b.test(S.daysLeft(p.end))).length }));
  // Approval Tracker summary bars.
  const approvalTrackerData = [
    { cat:'Approved', count: approvedEntries.length },
    { cat:'Implemented', count: implementedEntries.length },
    { cat:'This Month', count: implementedThisMonth.length },
  ];

  const miniTable = (rows, cols) => (
    <table className="w-full text-sm">
      <thead className="bg-slate-50 border-b border-slate-200"><tr>{cols.map(c=><S.Th key={c}>{c}</S.Th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{rows}</tbody>
    </table>
  );

  const renderReportBody = () => {
    switch(selectedReport){
      case 'portfolio':
        return (
          <div>
            <Charts.ChartBlock title="Projects by Status" sub={`${projects.length} project(s) across the portfolio`}>
              <Charts.BarChartMini data={projStatusData.map((d:any)=>({status:d.name, count:d.value}))} xKey="status" bars={[{key:'count', color:'#3b5bdb'}]} height={200}/>
            </Charts.ChartBlock>
            {miniTable(
              perProjectCompletion.map(({p,pct}: any)=>(
                <tr key={p.id}>
                  <S.Td className="font-medium">{p.name}</S.Td>
                  <S.Td>{S.projectManagerName(p, admin)||'—'}</S.Td>
                  <S.Td><S.Badge cls={S.statusColor(p.status)}>{p.status}</S.Badge></S.Td>
                  <S.Td>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-100 rounded-full"><div className="h-2 bg-brand-500 rounded-full" style={{width:pct+'%'}}></div></div>
                      <span className="text-xs text-slate-500">{pct}%</span>
                    </div>
                  </S.Td>
                  <S.Td><S.Badge cls={S.statusColor(p.risk==='High'?'At Risk':'In Progress')}>{p.risk}</S.Badge></S.Td>
                </tr>
              )), ['Project','Project Manager','Status','Milestone Completion','Risk']
            )}
          </div>
        );
      case 'revenue':
        return (
          <div>
            <Charts.ChartBlock title="Portfolio Collections" sub={`₹${S.fmt(totalAchievedRevenue)} collected of a ₹${S.fmt(totalTargetRevenue)} target`}>
              <Charts.DonutChartMini data={revenueSplitData} height={200}/>
            </Charts.ChartBlock>
            <div className="text-xs text-slate-400 mb-2 uppercase tracking-wide">By Project</div>
            <div className="space-y-2.5">
              {projects.map(p=>{
                const target = S.projTargetRevenue(p), achieved = S.projInvoicedRevenue(p,invoices);
                const pct = target ? Math.round(achieved/target*100) : 0;
                return (
                  <div key={p.id} className="flex items-center gap-3">
                    <div className="w-40 text-sm text-slate-600 truncate" title={p.name}>{p.name}</div>
                    <div className="flex-1 h-4 bg-slate-100 rounded"><div className="h-4 bg-brand-500 rounded" style={{width:pct+'%'}}></div></div>
                    <div className="w-44 text-right text-xs text-slate-500 whitespace-nowrap">{S.inLakh(achieved)} / {S.inLakh(target)} · {pct}%</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      case 'revenuetrend':
        return (
          <Charts.ChartBlock title="Collected Revenue by Month" sub="Sum of invoices marked Received, by the date they were received">
            <Charts.BarChartMini data={revenueTrendData} xKey="month" bars={[{key:'amount', color:'#3b5bdb', name:'Collected (₹)'}]} height={300}/>
          </Charts.ChartBlock>
        );
      case 'billingaging':
        return (
          <div>
            <Charts.ChartBlock title="Outstanding Amount by Age" sub="Outstanding payments not yet fully received — Billing Tracker invoices and Project Master Payment Receipts — bucketed by days past due">
              <Charts.BarChartMini data={agingData} xKey="bucket" bars={[{key:'amount', color:'#ef4444', name:'Amount (₹)'}]} height={240}/>
            </Charts.ChartBlock>
            {miniTable(agingData.map((a:any)=>(
              <tr key={a.bucket}>
                <S.Td className="font-medium">{a.bucket}</S.Td>
                <S.Td>{a.count}</S.Td>
                <S.Td>₹{S.fmt(a.amount)}</S.Td>
              </tr>
            )), ['Age Bucket','Open Item Count','Amount Outstanding'])}
          </div>
        );
      case 'portfoliomix':
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Charts.ChartBlock title="By Billing Type"><Charts.DonutChartMini data={billingTypeMixData}/></Charts.ChartBlock>
            <Charts.ChartBlock title="By Category Tier"><Charts.DonutChartMini data={categoryMixData}/></Charts.ChartBlock>
          </div>
        );
      case 'riskdash':
        return (
          <div>
            <div className="grid grid-cols-3 gap-3 mb-4">
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Open Risks</div><div className="text-xl font-bold text-red-600">{risks.filter((r: any)=>r.status==='Open'||r.status==='In Progress').length}</div></S.Card>
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Open Issues</div><div className="text-xl font-bold text-amber-600">{issues.filter(i=>i.status==='Open'||i.status==='In Progress').length}</div></S.Card>
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Pending Change Requests</div><div className="text-xl font-bold text-blue-600">{changes.filter(c=>c.status==='Pending').length}</div></S.Card>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <Charts.ChartBlock title="Risks by Impact"><Charts.DonutChartMini data={riskImpactData} height={190}/></Charts.ChartBlock>
              <Charts.ChartBlock title="Issues by Severity"><Charts.DonutChartMini data={issueSeverityData} height={190}/></Charts.ChartBlock>
            </div>
            <div className="text-xs text-slate-400 mb-1.5 uppercase tracking-wide">Risks</div>
            {miniTable(risks.map(r=>(
              <tr key={r.id}>
                <S.Td className="font-mono text-xs">{r.id}</S.Td><S.Td>{r.project}</S.Td><S.Td>{r.desc}</S.Td>
                <S.Td><S.Badge cls={S.statusColor(r.impact==='High'?'At Risk':'In Progress')}>{r.impact}</S.Badge></S.Td>
                <S.Td>{r.supportBy}</S.Td><S.Td><S.Badge cls={S.statusColor(r.status)}>{r.status}</S.Badge></S.Td>
              </tr>
            )), ['ID','Project','Description','Impact','Supporting By','Status'])}
            <div className="text-xs text-slate-400 mt-4 mb-1.5 uppercase tracking-wide">Issues {role!=='admin' && <span className="normal-case text-slate-300">(only issues you raised, are assigned, or are tagged on)</span>}</div>
            {miniTable(visibleIssues.map(i=>(
              <tr key={i.id}>
                <S.Td className="font-mono text-xs">{i.id}</S.Td><S.Td>{i.project}</S.Td><S.Td>{i.desc}</S.Td>
                <S.Td><S.Badge cls={S.statusColor(i.severity==='High'?'At Risk':'In Progress')}>{i.severity}</S.Badge></S.Td>
                <S.Td>{i.assignee}</S.Td><S.Td><S.Badge cls={S.statusColor(i.pendingStatus?'Pending Sign-off':i.status)}>{i.pendingStatus?`Pending Sign-off (${i.pendingStatus})`:i.status}</S.Badge></S.Td>
              </tr>
            )), ['ID','Project','Description','Severity','Assignee','Status'])}
          </div>
        );
      case 'margin':
        return (
          <div>
            <Charts.ChartBlock title="Margin Health Mix"><Charts.DonutChartMini data={marginHealthData} height={190}/></Charts.ChartBlock>
            {miniTable(
              marginRanked.map(p=>{ const m = S.projMarginPct(p); return (
                <tr key={p.id}>
                  <S.Td className="font-medium">{p.name}</S.Td>
                  <S.Td>{S.inLakh(p.monthlyFee)}/mo</S.Td>
                  <S.Td>₹{S.fmt(p.directCost)}/mo</S.Td>
                  <S.Td>
                    <div className="flex items-center gap-2">
                      <div className="w-24 h-2 bg-slate-100 rounded-full"><div className={`h-2 rounded-full ${m<25?'bg-red-500':m<35?'bg-amber-500':'bg-emerald-500'}`} style={{width:Math.max(0,Math.min(100,m))+'%'}}></div></div>
                      <span className={`text-xs font-medium ${m<25?'text-red-600':m<35?'text-amber-600':'text-emerald-600'}`}>{m}%</span>
                    </div>
                  </S.Td>
                  <S.Td><S.Badge cls={m<25?'bg-red-100 text-red-700':m<35?'bg-amber-100 text-amber-700':'bg-emerald-100 text-emerald-700'}>{m<25?'Thin':m<35?'Watch':'Healthy'}</S.Badge></S.Td>
                </tr>
              );}), ['Project','Monthly Fee','Direct Cost (Monthly)','Margin','Health']
            )}
          </div>
        );
      case 'billingsummary':
        return (
          <div>
            <Charts.ChartBlock title="Payment Status Mix"><Charts.DonutChartMini data={paymentStatusMixData} height={190}/></Charts.ChartBlock>
            {miniTable(
              billingRanked.map(p=>{ const due=S.nextBillingDueDate(p); const d=due?S.daysLeft(due):null; return (
                <tr key={p.id}>
                  <S.Td className="font-medium">{p.name}</S.Td><S.Td>{p.billing}</S.Td>
                  <S.Td>{due||'—'}</S.Td>
                  <S.Td className={d==null?'text-slate-400':d<0?'text-red-600 font-medium':d<=7?'text-amber-600 font-medium':'text-slate-500'}>{d==null?'—':d<0?`${Math.abs(d)}d overdue`:d===0?'Due today':`${d}d left`}</S.Td>
                  <S.Td><S.Badge cls={S.payColor(projPaymentStatus(p))}>{projPaymentStatus(p)}</S.Badge></S.Td>
                </tr>
              );}), ['Project','Billing Type','Due Date','Status','Payment']
            )}
          </div>
        );
      case 'phasecompletion':
        return (
          <div>
            <Charts.ChartBlock title="Milestone Completion by Project" sub="Lowest completion first">
              <Charts.HBarChartMini data={completionRanked} xKey="project" barKey="pct" color="#3b5bdb" name="Completion %"/>
            </Charts.ChartBlock>
            {miniTable(
              perProjectCompletion.map(({p,pct,total,approved}: any)=>(
                <tr key={p.id}>
                  <S.Td className="font-medium">{p.name}</S.Td>
                  <S.Td>{approved} of {total} milestones</S.Td>
                  <S.Td>
                    <div className="flex items-center gap-2">
                      <div className="w-32 h-2 bg-slate-100 rounded-full"><div className="h-2 bg-brand-500 rounded-full" style={{width:pct+'%'}}></div></div>
                      <span className="text-xs text-slate-500">{pct}%</span>
                    </div>
                  </S.Td>
                </tr>
              )), ['Project','Milestones Approved','Completion']
            )}
          </div>
        );
      case 'deliverablestatus': {
        const total = allEntries.length || 1;
        const statusMixData = Object.entries(statusCounts).map(([name,value]:any)=>({name,value}));
        return (
          <div>
            <Charts.ChartBlock title="Milestone / Sub Task Status Mix"><Charts.DonutChartMini data={statusMixData} height={220}/></Charts.ChartBlock>
            {miniTable(
              Object.entries(statusCounts).sort((a:any,b:any)=>b[1]-a[1]).map(([s,c]: any) =>(
                <tr key={s}>
                  <S.Td><S.Badge cls={S.statusColor(s)}>{s}</S.Badge></S.Td>
                  <S.Td>{c}</S.Td>
                  <S.Td>
                    <div className="flex items-center gap-2">
                      <div className="w-32 h-2 bg-slate-100 rounded-full"><div className="h-2 bg-brand-500 rounded-full" style={{width:Math.round(100*c/total)+'%'}}></div></div>
                      <span className="text-xs text-slate-500">{Math.round(100*c/total)}%</span>
                    </div>
                  </S.Td>
                </tr>
              )), ['Status','Count','Share']
            )}
          </div>
        );
      }
      case 'carryforward': {
        const cfEntries = allEntries.filter(e=>e.item.status==='Carry Forwarded' || (e.item.carryForwards||[]).length>0);
        if(cfEntries.length===0) return <div className="text-sm text-slate-400">No milestones or sub tasks have been carried forward.</div>;
        const carriedNow = cfEntries.filter(e=>e.item.status==='Carry Forwarded').length;
        const byProj: any = {}; cfEntries.forEach(e=>{ byProj[e.project]=(byProj[e.project]||0)+1; });
        return (
          <div>
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Items carried forward</div><div className="text-xl font-semibold text-sky-700">{cfEntries.length}</div></div>
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Still carried forward</div><div className="text-xl font-semibold text-slate-800">{carriedNow}</div></div>
              <div className="rounded-xl bg-slate-50 p-3"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">Total carry-forwards</div><div className="text-xl font-semibold text-slate-800">{cfEntries.reduce((a,e)=>a+(e.item.carryForwards||[]).length,0)}</div></div>
            </div>
            <Charts.ChartBlock title="Carry Forwarded Items by Project">
              <Charts.HBarChartMini data={Object.entries(byProj).map(([project,count]:any)=>({project,count}))} xKey="project" barKey="count" color="#0ea5e9" name="Carried forward"/>
            </Charts.ChartBlock>
            {miniTable(cfEntries.map((e,i)=>{ const log = e.item.carryForwards||[]; const last = log[log.length-1]; const first = log[0]; return (
              <tr key={i}>
                <S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td>
                <S.Td>{first?.from||'—'}</S.Td><S.Td>{last?.to||e.item.deadline||'—'}</S.Td>
                <S.Td>{last?.by||'—'}</S.Td><S.Td>{log.length}×</S.Td>
                <S.Td><S.Badge cls={S.statusColor(e.item.status)}>{e.item.status}</S.Badge></S.Td>
                <S.Td>{e.item.carryApproval ? (e.item.carryApproval.state==='Pending' ? 'Awaiting L2/L1' : e.item.carryApproval.state==='Approved' ? `Approved by ${e.item.carryApproval.decidedBy}` : e.item.carryApproval.state==='Rejected' ? `Rejected by ${e.item.carryApproval.decidedBy}` : '—') : 'Not needed'}</S.Td>
              </tr>
            );}), ['Project','Item','Level','Original Date','Current Date','Carried By','Times','Status','Approval'])}
          </div>
        );
      }
      case 'overdue':
        return overdueEntries.length===0
          ? <div className="text-sm text-slate-400">No overdue milestones or sub tasks — everything is on track.</div>
          : (
            <div>
              <Charts.ChartBlock title="Overdue Items by Project">
                <Charts.HBarChartMini data={overdueByProjectData} xKey="project" barKey="count" color="#ef4444" name="Overdue Items"/>
              </Charts.ChartBlock>
              {miniTable(overdueEntries.map((e,i)=>(
                <tr key={i}>
                  <S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td>
                  <S.Td>{e.item.deadline}</S.Td>
                  <S.Td className="text-red-600 font-medium">{Math.abs(S.daysLeft(e.item.deadline))}d overdue</S.Td>
                </tr>
              )), ['Project','Item','Level','Deadline','Overdue By'])}
            </div>
          );
      case 'pendingapprovals':
        return (
          <div className="space-y-5">
            <Charts.ChartBlock title="Pending Approvals by Stage">
              <Charts.BarChartMini data={approvalsByStageData} xKey="stage" bars={[{key:'count', color:'#8b5cf6'}]} height={180}/>
            </Charts.ChartBlock>
            <div>
              <div className="text-xs text-slate-400 mb-1.5 uppercase tracking-wide">Sub Task Approval ({pmPending.length})</div>
              {pmPending.length===0 ? <div className="text-sm text-slate-400">Nothing pending.</div> : miniTable(pmPending.map((e,i)=>(<tr key={i}><S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td></tr>)), ['Project','Item','Level'])}
            </div>
            <div>
              <div className="text-xs text-slate-400 mb-1.5 uppercase tracking-wide">Milestone Approval ({headPending.length})</div>
              {headPending.length===0 ? <div className="text-sm text-slate-400">Nothing pending.</div> : miniTable(headPending.map((e,i)=>(<tr key={i}><S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td></tr>)), ['Project','Item','Level'])}
            </div>
            <div>
              <div className="text-xs text-slate-400 mb-1.5 uppercase tracking-wide">Client Sign-off ({clientPending.length})</div>
              {clientPending.length===0 ? <div className="text-sm text-slate-400">Nothing pending.</div> : miniTable(clientPending.map((e,i)=>(<tr key={i}><S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td></tr>)), ['Project','Item','Level'])}
            </div>
          </div>
        );
      case 'deliverablebudget':
        // Reads the live `deliverables` Supabase table (hours/budget tracking separate from the
        // phase tree's milestones/sub tasks) instead of a hardcoded demo list.
        return deliverables.length===0 ? (
          <div className="text-sm text-slate-400 py-6 text-center">No deliverables recorded yet.</div>
        ) : (
          <div>
            <Charts.ChartBlock title="Budget by Department">
              <Charts.BarChartMini data={budgetByDeptData} xKey="dept" bars={[{key:'budget', color:'#3b5bdb', name:'Budget (₹)'}]} height={220}/>
            </Charts.ChartBlock>
            {miniTable(
              deliverables.map(d=>{
                const proj = projects.find(p=>p.name===d.project);
                return (
                <tr key={d.id}>
                  <S.Td className="font-mono text-xs">{d.id}</S.Td>
                  <S.Td className="font-medium">{d.name}</S.Td>
                  <S.Td>{proj ? proj.name : d.project}</S.Td>
                  <S.Td>{d.dept}</S.Td><S.Td>{d.owner}</S.Td>
                  <S.Td>{d.hours}h</S.Td><S.Td>{S.inLakh(d.budget)}</S.Td>
                  <S.Td><S.Badge cls={S.statusColor(d.status)}>{d.status}</S.Badge></S.Td>
                </tr>
                );
              }), ['ID','Deliverable','Project','Department','Owner','Hours','Budget','Status']
            )}
          </div>
        );
      case 'timeline':
        return (
          <div>
            <Charts.ChartBlock title="Projects by Time Remaining">
              <Charts.BarChartMini data={timelineBucketData} xKey="bucket" bars={[{key:'count', color:'#3b5bdb'}]} height={200}/>
            </Charts.ChartBlock>
            {miniTable(
              timelineRanked.map(p=>{ const d=S.daysLeft(p.end); return (
                <tr key={p.id}>
                  <S.Td className="font-medium">{p.name}</S.Td>
                  <S.Td>{p.start}</S.Td><S.Td>{p.end}</S.Td>
                  <S.Td className={d<0?'text-red-600 font-medium':d<=30?'text-amber-600 font-medium':'text-slate-500'}>{d<0?`${Math.abs(d)}d overdue`:`${d}d left`}</S.Td>
                  <S.Td><S.Badge cls={S.statusColor(p.status)}>{p.status}</S.Badge></S.Td>
                </tr>
              );}), ['Project','Start','End','Time Remaining','Status']
            )}
          </div>
        );
      case 'velocity':
        return (
          <Charts.ChartBlock title="Milestones & Sub Tasks Completed by Month" sub="Counted on client-accepted date, falling back to the internal approval date">
            <Charts.LineChartMini data={velocityData} xKey="month" lines={[{key:'count', color:'#3b5bdb', name:'Completed'}]} height={300}/>
          </Charts.ChartBlock>
        );
      case 'riskissuetrend':
        return (
          <Charts.ChartBlock title="Risks & Issues Raised by Month">
            <Charts.LineChartMini data={riskIssueTrendData} xKey="month" lines={[{key:'Risks', color:'#ef4444'},{key:'Issues', color:'#f59e0b'}]} height={300}/>
          </Charts.ChartBlock>
        );
      case 'utilization':
        return (
          <div>
            <Charts.ChartBlock title="Utilization by Consultant">
              <Charts.HBarChartMini data={utilRanked} xKey="name" barKey="util" color="#3b5bdb" name="Utilization %"/>
            </Charts.ChartBlock>
            {miniTable(team.map(m=>(
              <tr key={m.name}>
                <S.Td className="font-medium">{m.name}</S.Td><S.Td>{m.dept}</S.Td>
                <S.Td>
                  <div className="flex items-center gap-2">
                    <div className="w-28 h-2 bg-slate-100 rounded-full"><div className={`h-2 rounded-full ${S.utilBarClass(m.util)}`} style={{width:Math.min(100,m.util)+'%'}}></div></div>
                    <span className="text-xs text-slate-500">{m.util}%</span>
                  </div>
                </S.Td>
                <S.Td>{m.avail}</S.Td>
              </tr>
            )), ['Name','Department','Utilization','Availability'])}
          </div>
        );
      case 'deptperf':
        return (
          <div>
            <Charts.ChartBlock title="Average Utilization by Department">
              <Charts.BarChartMini data={deptStats} xKey="dept" bars={[{key:'avgUtil', color:'#3b5bdb', name:'Avg Utilization %'}]} height={220}/>
            </Charts.ChartBlock>
            {miniTable(deptStats.map(d=>(
              <tr key={d.dept}>
                <S.Td className="font-medium">{d.dept}</S.Td><S.Td>{d.count}</S.Td>
                <S.Td>
                  <div className="flex items-center gap-2">
                    <div className="w-32 h-2 bg-slate-100 rounded-full"><div className={`h-2 rounded-full ${S.utilBarClass(d.avgUtil)}`} style={{width:Math.min(100,d.avgUtil)+'%'}}></div></div>
                    <span className="text-xs text-slate-500">{d.avgUtil}%</span>
                  </div>
                </S.Td>
              </tr>
            )), ['Department','Consultants','Avg Utilization'])}
          </div>
        );
      case 'availability':
        return (
          <div>
            <Charts.ChartBlock title="Availability by Consultant">
              <Charts.HBarChartMini data={availRanked} xKey="name" barKey="avail" color="#10b981" name="Availability"/>
            </Charts.ChartBlock>
            {miniTable([...team].sort((a,b)=>(Number(String(b.avail).replace('%',''))||0)-(Number(String(a.avail).replace('%',''))||0)).map(m=>(
              <tr key={m.name}><S.Td className="font-medium">{m.name}</S.Td><S.Td>{m.dept}</S.Td><S.Td>{m.avail}</S.Td><S.Td>{m.util}%</S.Td></tr>
            )), ['Name','Department','Availability','Utilization'])}
          </div>
        );
      case 'roleworkload':
        return (
          <div>
            <Charts.ChartBlock title="Average Utilization by Role">
              <Charts.BarChartMini data={roleStats} xKey="role" bars={[{key:'avgUtil', color:'#8b5cf6', name:'Avg Utilization %'}]} height={220}/>
            </Charts.ChartBlock>
            {miniTable(roleStats.map(r=>(
              <tr key={r.role}>
                <S.Td className="font-medium">{r.role}</S.Td><S.Td>{r.count}</S.Td>
                <S.Td>
                  <div className="flex items-center gap-2">
                    <div className="w-32 h-2 bg-slate-100 rounded-full"><div className={`h-2 rounded-full ${S.utilBarClass(r.avgUtil)}`} style={{width:Math.min(100,r.avgUtil)+'%'}}></div></div>
                    <span className="text-xs text-slate-500">{r.avgUtil}%</span>
                  </div>
                </S.Td>
              </tr>
            )), ['Role','Headcount','Avg Utilization'])}
          </div>
        );
      case 'capacityforecast':
        return (
          <div>
            <Charts.ChartBlock title="Headroom by Consultant" sub="Least headroom (most stretched) first">
              <Charts.HBarChartMini data={headroomRanked} xKey="name" barKey="headroom" color="#f59e0b" name="Headroom %"/>
            </Charts.ChartBlock>
            {miniTable(capacityRanked.map(m=>{ const headroom = 100-m.util; return (
              <tr key={m.name}>
                <S.Td className="font-medium">{m.name}</S.Td><S.Td>{m.role}</S.Td><S.Td>{m.capacity}</S.Td>
                <S.Td className={headroom<10?'text-red-600 font-medium':headroom<25?'text-amber-600 font-medium':'text-emerald-600 font-medium'}>{headroom}% headroom</S.Td>
              </tr>
            );}), ['Name','Role','Weekly Capacity','Headroom'])}
          </div>
        );
      case 'utildist':
        return (
          <Charts.ChartBlock title="Consultants by Utilization Band">
            <Charts.BarChartMini data={utilDistData} xKey="bucket" bars={[{key:'count', color:'#3b5bdb'}]} height={260}/>
          </Charts.ChartBlock>
        );
      case 'clientpending':
        return clientPending.length===0
          ? <div className="text-sm text-slate-400">No items awaiting client sign-off right now.</div>
          : miniTable(clientPending.map((e,i)=>(
              <tr key={i}><S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td><S.Td>{e.item.deadline||'—'}</S.Td></tr>
            )), ['Project','Item','Level','Deadline']);
      case 'approvaltracker':
        return (
          <div>
            <div className="grid grid-cols-3 gap-3 mb-4">
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Approved</div><div className="text-xl font-bold text-emerald-600">{approvedEntries.length}</div></S.Card>
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Implemented</div><div className="text-xl font-bold text-blue-600">{implementedEntries.length}</div></S.Card>
              <S.Card className="p-3 text-center"><div className="text-xs text-slate-500">Implemented This Month</div><div className="text-xl font-bold text-violet-600">{implementedThisMonth.length}</div></S.Card>
            </div>
            <Charts.ChartBlock title="Approval Funnel">
              <Charts.BarChartMini data={approvalTrackerData} xKey="cat" bars={[{key:'count', color:'#3b5bdb'}]} height={200}/>
            </Charts.ChartBlock>
            {implementedEntries.length===0 ? <div className="text-sm text-slate-400">No items implemented yet.</div> : miniTable(implementedEntries.map((e,i)=>(
              <tr key={i}><S.Td>{e.project}</S.Td><S.Td className="font-medium">{e.item.name}</S.Td><S.Td>{e.level}</S.Td><S.Td>{e.item.clientAcceptedDate||'—'}</S.Td></tr>
            )), ['Project','Item','Level','Client Accepted'])}
          </div>
        );
      case 'clientbilling':
        return (
          <div>
            <Charts.ChartBlock title="Monthly Fee Share by Client" sub="Top 5 clients, remainder grouped as Others">
              <Charts.DonutChartMini data={clientBillingDonutData}/>
            </Charts.ChartBlock>
            {miniTable(clientStats.map(c=>(
              <tr key={c.client}>
                <S.Td className="font-medium">{c.displayName}</S.Td><S.Td>{c.count}</S.Td>
                <S.Td>{S.inLakh(c.totalMonthly)}/mo</S.Td><S.Td>{c.billingTypes}</S.Td>
                <S.Td><S.Badge cls={S.payColor(c.worstPayment)}>{c.worstPayment}</S.Badge></S.Td>
              </tr>
            )), ['Client','Projects','Total Monthly Fee','Billing Types','Payment Status'])}
          </div>
        );
      case 'clientrisk':
        return (
          <div>
            <Charts.ChartBlock title="Client Health Mix"><Charts.DonutChartMini data={clientRiskMixData} height={190}/></Charts.ChartBlock>
            {miniTable(clientStats.map(c=>(
              <tr key={c.client}>
                <S.Td className="font-medium">{c.displayName}</S.Td><S.Td>{c.count}</S.Td>
                <S.Td>{c.statuses}</S.Td>
                <S.Td>{c.atRisk>0 ? <S.Badge cls="bg-red-100 text-red-700">{c.atRisk} at risk</S.Badge> : <S.Badge cls="bg-emerald-100 text-emerald-700">Stable</S.Badge>}</S.Td>
              </tr>
            )), ['Client','Projects','Status Mix','Risk Flags'])}
          </div>
        );
      case 'clientengagement':
        return (
          <div>
            <Charts.ChartBlock title="Engagement Type Mix"><Charts.DonutChartMini data={engagementMixData} height={190}/></Charts.ChartBlock>
            {miniTable(clientStats.map(c=>(
              <tr key={c.client}>
                <S.Td className="font-medium">{c.displayName}</S.Td><S.Td>{c.tier}</S.Td><S.Td>{c.industries}</S.Td>
                <S.Td>{c.engagements}</S.Td><S.Td>{c.sbus}</S.Td>
              </tr>
            )), ['Client','Category Tier','Industry','Engagement Type','Total SBUs'])}
          </div>
        );
      case 'clientrevenue':
        return (
          <Charts.ChartBlock title="Top Clients by Monthly Fee">
            <Charts.HBarChartMini data={clientRevenueRanked} xKey="client" barKey="revenue" color="#3b5bdb" name="Monthly Fee (₹)"/>
          </Charts.ChartBlock>
        );
      case 'clientriskheat':
        return (
          <Charts.ChartBlock title="At-Risk Projects by Client">
            <Charts.HBarChartMini data={clientRiskRanked} xKey="client" barKey="atRisk" color="#ef4444" name="At-Risk Projects"/>
          </Charts.ChartBlock>
        );
      case 'clientmix':
        return (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Charts.ChartBlock title="By Industry"><Charts.DonutChartMini data={industryMixData}/></Charts.ChartBlock>
            <Charts.ChartBlock title="By Engagement Type"><Charts.DonutChartMini data={engagementMixData}/></Charts.ChartBlock>
          </div>
        );
      default: return null;
    }
  };

  const currentLabel = (Object.values(S.REPORT_CATALOG).flat() as any[]).find((r:any)=>r.key===selectedReport)?.label || '';

  return (
    <div>
      <S.SectionTitle sub="Click a category to expand it, then a report name to view its live details">Reports</S.SectionTitle>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <S.Card className="lg:col-span-1 p-0 overflow-hidden h-fit">
          {Object.entries(S.REPORT_CATALOG).map(([g,reportList]: any) =>(
            <div key={g} className="border-b border-slate-100 last:border-b-0">
              <button onClick={()=>setOpenGroup(o=>o===g?null:g)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50">
                <span className="font-semibold text-slate-800 text-sm">{g}</span>
                <span className="text-slate-400 text-xs">{openGroup===g?'▼':'▶'}</span>
              </button>
              {openGroup===g && (
                <div className="pb-2">
                  {reportList.map(r=>(
                    <button key={r.key} onClick={()=>setSelectedReport(r.key)}
                      className={`w-full text-left px-6 py-2 text-sm transition-colors ${selectedReport===r.key?'bg-brand-50 text-brand-700 font-medium':'text-slate-600 hover:bg-slate-50'}`}>
                      {r.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </S.Card>
        <div className="lg:col-span-3 space-y-4">
          <S.Card className="p-4 overflow-x-auto">
            <div className="font-semibold text-slate-800 mb-3">{currentLabel}</div>
            {renderReportBody()}
          </S.Card>
          <S.Card className="p-4 bg-gradient-to-br from-violet-50/60 to-white border border-violet-100">
            <div className="flex items-center gap-2 mb-3">
              <span className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center"><S.Icon name="sparkle" className="w-4 h-4 text-violet-500"/></span>
              <span className="font-semibold text-slate-800">AI Insights</span>
              <span className="text-xs text-slate-400">Auto-generated from live delivery data</span>
            </div>
            <S.AIInsightsList insights={insights}/>
          </S.Card>
        </div>
      </div>
    </div>
  );
}
