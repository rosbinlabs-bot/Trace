import React, { useState, useMemo, useEffect, useContext, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as S from '../shared';
import * as db from '../db';

export default function Portal(){
  const location = useLocation();
  const { tree, setTree, addNotification, notifications } = React.useContext(S.PhaseDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { projects: allScopedProjects } = React.useContext(S.ProjectsDataContext);
  // Terminated projects never show in the Client Portal.
  const projects = React.useMemo(() => S.liveProjects(allScopedProjects), [allScopedProjects]);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile: myProfile } = React.useContext(S.CurrentUserContext);
  // Issue Management: a client can raise an issue on their own project the same way a teammate can
  // (see screens/Issues.tsx) -- and see only the issues they raised or were tagged on, same
  // visibility rule Issues.tsx enforces for staff.
  const { issues, setIssues } = React.useContext(S.GovernanceDataContext);
  // Same Client Portal capability whether this is a Client-type login or a staff account previewing
  // the portal (both reach this screen only once App.tsx's route Gate confirms capability >= View) --
  // Edit or above unlocks the sign-off actions below; exactly View means read-only: the timeline is
  // visible but Approve/Request Changes/Remark are hidden, since the account can only look, not act.
  const [activeProj, setActiveProj] = useState(projects[0]?.id);
  const [openPhase, setOpenPhase] = useState({});
  const [openMs, setOpenMs] = useState({});
  const [remarkDraft, setRemarkDraft] = useState({});
  const [expandedApproval, setExpandedApproval] = useState(null);
  // Upcoming Events & Activities is its own collapsible card (not per-row like Pending Approval
  // above) -- defaults open since it's meant to be seen at a glance, same as every other Portal card.
  const [upcomingOpen, setUpcomingOpen] = useState(true);
  // Attachment downloads on a pending item -- same private/tenant-scoped Supabase Storage bucket
  // (db.getPhaseDocDownloadUrl) Phase Management uses, so a client sees and can pull the exact same
  // files the project team attached to the milestone/sub task they're being asked to sign off on.
  const [downloadingDocId, setDownloadingDocId] = useState<string|null>(null);
  const [docErr, setDocErr] = useState('');
  // A client can only download attachments once the item they belong to is Completed or Implemented -- work still
  // in progress / not started stays private to the project team. Applies to everyone viewing the portal, staff
  // previewing it included (staff download from Phase Management / Documents instead).
  const docsOpen = (it:any) => it?.status==='Completed' || it?.status==='Implemented';
  const lockedNote = (n:number) => (
    <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-50 rounded-lg px-2.5 py-1.5">
      <S.Icon name="lock" className="w-3.5 h-3.5 shrink-0"/>
      {n} attachment{n>1?'s':''} — available to download once this is marked Completed or Implemented.
    </div>
  );
  const downloadDoc = async (d:any, owner?:any) => {
    if(!d.path) return;
    if(owner && !docsOpen(owner)) { setDocErr('Attachments become available once this item is Completed or Implemented.'); return; }
    setDocErr(''); setDownloadingDocId(d.id||d.path);
    try { window.open(await db.getPhaseDocDownloadUrl(d.path, d.n), '_blank', 'noopener,noreferrer'); logActivity({ module: 'Client Portal', action: `Downloaded document "${d.n}"` }); }
    catch(e:any) { setDocErr(e.message || 'Could not generate a download link.'); }
    setDownloadingDocId(null);
  };
  // Declared here (not below, alongside the rest of the issue-raising logic) so it's called
  // unconditionally on every render, same as every other useState above -- the early "no projects"
  // return right below this would otherwise skip it on some renders and violate the Rules of Hooks.
  const [issueDraft, setIssueDraft] = useState({ desc:'', severity:'Medium' });
  const [raisingIssue, setRaisingIssue] = useState(false);

  // Deep link from a notification click (see shared.tsx's notificationTarget) — jumps straight to the
  // project/phase/milestone the notification was about instead of leaving the client to hunt through
  // the timeline. Also called unconditionally, above the "no projects" early return, same reasoning
  // as issueDraft/raisingIssue above.
  React.useEffect(() => {
    const deepLink: any = location.state;
    if (!deepLink) return;
    if (deepLink.projectId) setActiveProj(deepLink.projectId);
    if (deepLink.phaseId) setOpenPhase((o:any) => ({ ...o, [deepLink.phaseId]: true }));
    if (deepLink.msId) setOpenMs((o:any) => ({ ...o, [deepLink.msId]: true }));
    if (deepLink.stId || deepLink.msId) setExpandedApproval(deepLink.stId || deepLink.msId);
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reached with no projects when a Client-type account's tagged project has since been removed (or
  // was never set) -- ProjectsDataContext is filtered to just their one project for that role (see
  // App.tsx), so an empty list here specifically means "nothing assigned", not "no projects exist".
  if (projects.length === 0) {
    return (
      <div>
        <S.SectionTitle sub="Client-facing view — approvals pending your sign-off, plus a simple phase / milestone / sub task timeline">Client Portal</S.SectionTitle>
        <S.Card className="p-8 text-center text-sm text-slate-400">No project has been assigned to this account yet — contact your project team.</S.Card>
      </div>
    );
  }

  const phases = tree[activeProj] || [];
  const projMeta = projects.find(p=>p.id===activeProj) || {};
  const roster = S.buildRoster(projMeta, admin);
  const clientOwner = (projMeta.clients||[]).find(c=>c.owner);
  const notifyProject = (payload) => addNotification({ projectId:activeProj, project:projMeta.name, tags: roster.map(r=>r.name), priority:'high', ...payload });
  // On Hold projects are frozen everywhere in the app (dashboard, notifications, approvals) --
  // the Client Portal freezes the same way: sign-off actions turn off and a paused notice shows,
  // same as a View-only account, until the project is resumed.
  const frozen = S.isProjectFrozen(projMeta);
  // Sign-off (Approve / Request Changes / Remark) is restricted to the Client, Super Admin, or the
  // project's L1 approver (S.approverLevelFor('milestone') -- L1, or the most senior level present if
  // L1 isn't staffed). A plain Admin, or any other teammate, can view the portal but not sign off,
  // even though the Client Portal matrix gives Admin Edit.
  const meUser = (admin?.users||[]).find((x:any)=>(x.email||'').toLowerCase()===(email||'').toLowerCase());
  const isClientUser = meUser?.type==='Client';
  const myTeamLevel = ((projMeta.team||[]).find((t:any)=>t.name===myProfile?.name)||{}).level;
  const isProjectL1 = !!myTeamLevel && myTeamLevel===S.approverLevelFor('milestone', projMeta);
  const canSignOff = isClientUser || S.isSuperAdmin(email, admin) || isProjectL1;
  const canAct = S.capAtLeast(S.capabilityFor('Client Portal', email, admin), 'Edit') && !frozen && canSignOff;

  // Recent Activity — the same shared notification feed the header bell reads (PhaseDataContext),
  // scoped down to just this active project. The header bell itself stays org-wide/role-scoped as
  // before (it's shared chrome across every screen); this is the client-facing, project-scoped view
  // so a client -- or a staff account previewing the portal -- only ever sees updates about the one
  // engagement shown here, never another client's activity. Matches on projectId where a notification
  // set it (the vast majority do); falls back to the project name for the few paths that only ever
  // recorded that (e.g. Calendar reminders).
  const projectNotifications = (notifications||[]).filter((n:any) => n.projectId===activeProj || (!n.projectId && n.project===projMeta.name));

  // ---- Project Health — the first thing a client should see: is this project on track, and if
  // not, exactly what's late. Milestones (not sub tasks) are the client-meaningful unit of progress
  // here, same granularity the sign-off flow above already uses. ----
  const msOnly = phases.flatMap((ph:any)=>ph.milestones||[]);
  const stOnly = msOnly.flatMap((ms:any)=>ms.subtasks||[]);
  const msDone = msOnly.filter(S.isApproved).length;
  const stDone = stOnly.filter(S.isApproved).length;
  const msPct = msOnly.length ? Math.round(100*msDone/msOnly.length) : 0;

  // Everything actually late right now: an unapproved milestone/sub task past its deadline, or a
  // phase past its end date that isn't Completed or deliberately On Hold. Each keeps its parent
  // phase name and how many days overdue, feeding both the health card's callout below and the red
  // "overdue" badges in Project Timeline further down — one source of truth for "what's delayed" so
  // the two never disagree.
  const delayedItems: any[] = [];
  phases.forEach((ph:any)=>{
    if(ph.end && ph.end<S.TODAY_ISO && S.derivedPhaseStatus(ph)!=='Completed' && !ph.onHold){
      delayedItems.push({ label:`Phase: ${ph.name}`, phaseName:ph.name, daysOverdue:-S.daysLeft(ph.end) });
    }
    (ph.milestones||[]).forEach((ms:any)=>{
      if(S.isOverdue(ms)) delayedItems.push({ label:ms.name, phaseName:ph.name, daysOverdue:-S.daysLeft(ms.deadline) });
      (ms.subtasks||[]).forEach((s:any)=>{
        if(S.isOverdue(s)) delayedItems.push({ label:s.name, phaseName:ph.name, daysOverdue:-S.daysLeft(s.deadline) });
      });
    });
  });
  delayedItems.sort((a,b)=>b.daysOverdue-a.daysOverdue);

  const nextMilestone = (()=>{
    const mss = msOnly.filter((m:any)=>!S.isApproved(m) && m.deadline);
    if(!mss.length) return null;
    return [...mss].sort((a:any,b:any)=>a.deadline<b.deadline?-1:1)[0];
  })();

  // Pace check: what share of the project's planned calendar has elapsed vs. what share of
  // milestones are actually done — the gap is a plain-language answer to "are we behind" even before
  // anything is formally overdue (e.g. deadlines further out, but work isn't keeping pace).
  const totalPlannedDays = S.daysBetween(projMeta.start, projMeta.end);
  const elapsedDaysRaw = projMeta.start ? S.daysBetween(projMeta.start, S.TODAY_ISO) : null;
  const timeElapsedPct = (totalPlannedDays && elapsedDaysRaw!==null) ? Math.min(100, Math.round(100*elapsedDaysRaw/totalPlannedDays)) : null;
  const paceTrailing = timeElapsedPct!==null && msOnly.length>0 && (timeElapsedPct - msPct) >= 20;

  // Red = something is actually late, or the project's own end date has lapsed with no extension on
  // file (S.needsExtension — same signal Dashboard's Portfolio Health uses). Amber = nothing overdue
  // yet, but either the next milestone is due within a week or the pace check above is trailing.
  const overallHealth = (delayedItems.length>0 || S.needsExtension(projMeta)) ? 'red'
    : ((nextMilestone && S.daysLeft(nextMilestone.deadline)<=7) || paceTrailing) ? 'amber'
    : 'green';

  // My name as far as the issue register is concerned -- matches how it's recorded in
  // project.clients[] (see Project Master), falling back to the Client Owner label if this login
  // isn't itself a named client contact.
  const myClientName = myProfile?.name || clientOwner?.name || email;
  const myIssues = issues.filter(i => i.project===projMeta.name && (i.raisedBy===myClientName || (i.tags||[]).includes(myClientName)));
  // ID reserved atomically in the database (db.nextSeqId) so two people raising an issue at the
  // same moment can't be handed the same IS-NNN number (see Issues.tsx for the same fix).
  const raiseIssue = async () => {
    if(!canAct || !issueDraft.desc.trim() || raisingIssue) return;
    setRaisingIssue(true);
    try {
      const id = await db.nextSeqId('IS');
      const fresh = {
        id, project: projMeta.name, desc: issueDraft.desc.trim(), raisedBy: myClientName, assignee: '', tags: [],
        severity: issueDraft.severity, due: '', status: 'Open', pendingStatus: null,
        addedBy: myClientName, addedAt: new Date().toISOString(), remarks: [],
      };
      setIssues((is:any[]) => [...is, fresh]);
      notifyProject({ level:'issue', itemName:fresh.desc, itemId:fresh.id, type:'Issue Raised',
        message:`${myClientName} raised a new issue: "${fresh.desc}" (${id}) in ${projMeta.name}. Assign an owner to get it moving.` });
      logActivity({ module: 'Client Portal', action: `Raised issue "${fresh.desc}" (${id})`, project: projMeta.name });
      setIssueDraft({ desc:'', severity:'Medium' });
    } finally { setRaisingIssue(false); }
  };

  // Pipeline: only items whose internal level-approval chain (Phase Management -> Mark Implemented,
  // see S.implementChainFor) is fully complete show up here —
  // that hand-off is what makes the Client Owner's approval window appear at all.
  const pending = [];
  phases.forEach(ph=>{
    ph.milestones.forEach(ms=>{
      if(ms.review==='Implemented Review' && ms.headApprovedImpl && !ms.clientApprovedImpl) pending.push({level:'Milestone', ph, ms, item:ms});
      (ms.subtasks||[]).forEach(s=>{
        if(s.review==='Implemented Review' && s.headApprovedImpl && !s.clientApprovedImpl) pending.push({level:'Sub Task', ph, ms, item:s});
      });
    });
  });

  const setRemark = (id, v) => setRemarkDraft(d => ({...d, [id]:v}));

  const clientApprove = (entry) => {
    if(!canAct) return;
    const { level, ph, ms, item } = entry;
    if(level==='Milestone'){
      setTree(t => S.mutateMs(t, activeProj, ph.id, ms.id, m => ({...m, status:'Implemented', review:'', clientApprovedImpl:true, clientAcceptedDate:S.TODAY_ISO})));
    } else {
      setTree(t => S.mutateSt(t, activeProj, ph.id, ms.id, item.id, s => ({...s, status:'Implemented', review:'', clientApprovedImpl:true, clientAcceptedDate:S.TODAY_ISO})));
    }
    notifyProject({ level:(level==='Sub Task'?'subtask':level.toLowerCase()), itemName:item.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:level==='Sub Task'?item.id:undefined, type:'Implemented',
      message:`"${item.name}" in phase "${ph.name}" has been marked Implemented after internal approval and Client Owner sign-off.` });
    logActivity({ module: 'Client Portal', action: `Approved "${item.name}" (${ph.name}) as Implemented`, project: projMeta.name });
  };

  // Saves the client's text into the item's own Remarks log (Phase Management reads item.remarks), so the
  // team sees it in full -- not only the truncated notification. kind lets Phases.tsx style it distinctly.
  const withClientRemark = (x:any, text:string, kind:'change-request'|'client') =>
    text ? [...(x.remarks||[]), { id:S.uid('RMK'), text, by:myClientName, at:new Date().toISOString(), kind }] : (x.remarks||[]);

  const requestChanges = (entry) => {
    if(!canAct) return;
    const { level, ph, ms, item } = entry;
    const text = (remarkDraft[item.id]||'').trim();
    if(level==='Milestone'){
      setTree(t => S.mutateMs(t, activeProj, ph.id, ms.id, m => ({...m, review:'', headApprovedImpl:false, remarks:withClientRemark(m, text, 'change-request'), ...(text?{remarkAlert:{by:myClientName, at:new Date().toISOString()}}:{})})));
    } else {
      setTree(t => S.mutateSt(t, activeProj, ph.id, ms.id, item.id, s => ({...s, review:'', headApprovedImpl:false, remarks:withClientRemark(s, text, 'change-request'), ...(text?{remarkAlert:{by:myClientName, at:new Date().toISOString()}}:{})})));
    }
    notifyProject({ level:(level==='Sub Task'?'subtask':level.toLowerCase()), itemName:item.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:level==='Sub Task'?item.id:undefined, type:'Client Requested Changes',
      message:`Client Owner requested changes on "${item.name}" (${ph.name})${text?`: "${text}"`:'.'}` });
    logActivity({ module: 'Client Portal', action: `Requested changes on "${item.name}" (${ph.name})`, project: projMeta.name });
    setRemark(item.id, '');
  };

  const postRemark = (entry) => {
    if(!canAct) return;
    const { level, ph, ms, item } = entry;
    const text = (remarkDraft[item.id]||'').trim();
    if(!text) return;
    const at = new Date().toISOString();
    // Same item.remarkAlert red message-beacon flag Phase Management sets when a teammate posts a
    // remark (see Phases.tsx's addMsRemark/addStRemark) -- the project team needs to notice a client
    // remark on the item itself too, not only via the notification below. Manual-dismiss only, same
    // as the staff-side version -- nothing here ever clears it automatically.
    if(level==='Milestone'){
      setTree(t => S.mutateMs(t, activeProj, ph.id, ms.id, m => ({...m, remarks:withClientRemark(m, text, 'client'), remarkAlert:{by:myClientName, at}})));
    } else {
      setTree(t => S.mutateSt(t, activeProj, ph.id, ms.id, item.id, s => ({...s, remarks:withClientRemark(s, text, 'client'), remarkAlert:{by:myClientName, at}})));
    }
    notifyProject({ level:(level==='Sub Task'?'subtask':level.toLowerCase()), itemName:item.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:level==='Sub Task'?item.id:undefined, type:'Client Remark',
      message:`Client remark on "${item.name}" (${ph.name}): "${text}"` });
    logActivity({ module: 'Client Portal', action: `Posted a remark on "${item.name}" (${ph.name})`, project: projMeta.name });
    setRemark(item.id, '');
  };

  const togglePhase = (id) => setOpenPhase(o => ({...o, [id]: !o[id]}));
  const toggleMs = (id) => setOpenMs(o => ({...o, [id]: !o[id]}));

  // Upcoming Events & Activities -- phase end dates, milestone deadlines and sub task deadlines
  // still due THIS calendar month, pulled straight from the same phase tree the timeline below
  // reads. Deliberately excludes anything already overdue (that already surfaces in the Project
  // Health "what's causing the delay" callout above, no need to duplicate it here) and anything
  // already Approved/Completed -- this is a look-ahead, not a status report.
  const CUR_YM = S.TODAY_ISO.slice(0, 7);
  const upcomingThisMonth: any[] = [];
  phases.forEach((ph:any)=>{
    if (ph.end && ph.end.slice(0,7)===CUR_YM && ph.end>=S.TODAY_ISO && S.derivedPhaseStatus(ph)!=='Completed' && !ph.onHold) {
      upcomingThisMonth.push({ type:'Phase', name:ph.name, phaseName:ph.name, deadline:ph.end, status:S.derivedPhaseStatus(ph) });
    }
    (ph.milestones||[]).forEach((ms:any)=>{
      if (ms.deadline && ms.deadline.slice(0,7)===CUR_YM && ms.deadline>=S.TODAY_ISO && !S.isApproved(ms)) {
        upcomingThisMonth.push({ type:'Milestone', name:ms.name, phaseName:ph.name, deadline:ms.deadline, status:ms.status });
      }
      (ms.subtasks||[]).forEach((s:any)=>{
        if (s.deadline && s.deadline.slice(0,7)===CUR_YM && s.deadline>=S.TODAY_ISO && !S.isApproved(s)) {
          upcomingThisMonth.push({ type:'Sub Task', name:s.name, phaseName:ph.name, deadline:s.deadline, status:s.status });
        }
      });
    });
  });
  upcomingThisMonth.sort((a,b)=> a.deadline<b.deadline ? -1 : 1);

  return (
    <div>
      <S.SectionTitle sub="Client-facing view — project health, approvals pending your sign-off, and a phase / milestone / sub task timeline">Client Portal{projMeta.name?` — ${projMeta.name}`:''}</S.SectionTitle>

      {/* Project tabs (stands in for "logged in as this client's project" in the prototype) */}
      <div className="flex gap-1 border-b border-slate-200 mb-4 overflow-x-auto">
        {projects.map(p=>(
          <button key={p.id} onClick={()=>setActiveProj(p.id)}
            className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${activeProj===p.id?'border-violet-500 text-violet-700 font-medium':'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {p.name}
          </button>
        ))}
      </div>

      {clientOwner && (
        <div className="mb-4 text-xs text-slate-400">Signed in as Client Owner: <span className="font-medium text-slate-600">{clientOwner.name}</span>, {clientOwner.designation}</div>
      )}

      {!canAct && (
        <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
          {frozen
            ? 'This project is currently On Hold — sign-off and remarks are paused until it resumes. Billing details remain up to date.'
            : 'You have view-only access to this portal — sign-off and remarks are turned off for this account.'}
        </div>
      )}

      {/* Project Health — on track / delayed at a glance, plus exactly what's late if anything is,
          before the client has to go digging through the timeline for it. */}
      <S.Card style={{['--i' as any]: 0}} className={`dash-rise p-4 mb-5 border-l-4 ${overallHealth==='red'?'border-l-red-400':overallHealth==='amber'?'border-l-amber-400':'border-l-emerald-400'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <S.Icon name={overallHealth==='red'?'alert':overallHealth==='amber'?'clock':'checkcircle'} className={`badge-pop ${overallHealth==='red'?'pulse-soft':''} w-5 h-5 ${overallHealth==='red'?'text-red-500':overallHealth==='amber'?'text-amber-500':'text-emerald-500'}`}/>
            <span className={`font-semibold ${overallHealth==='red'?'text-red-700':overallHealth==='amber'?'text-amber-700':'text-emerald-700'}`}>
              {overallHealth==='red' ? 'Delayed' : overallHealth==='amber' ? 'On Track — keep an eye on this' : 'On Track'}
            </span>
          </div>
          <span className="text-xs text-slate-400 whitespace-nowrap">{projMeta.start||'—'} → {projMeta.end||'—'}</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <div className="text-xs text-slate-400 mb-1">Milestones Completed</div>
            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 bg-slate-100 rounded-full"><div className="h-2 rounded-full bg-brand-500 bar-grow" style={{width:`${msPct}%`}}></div></div>
              <span className="text-xs font-medium text-slate-600 whitespace-nowrap">{msDone}/{msOnly.length}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">{stDone}/{stOnly.length} sub tasks done</div>
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">Time Elapsed</div>
            {timeElapsedPct!==null ? (<>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 bg-slate-100 rounded-full"><div className={`h-2 rounded-full bar-grow ${paceTrailing?'bg-amber-500':'bg-slate-400'}`} style={{width:`${timeElapsedPct}%`, ['--i' as any]: 1}}></div></div>
                <span className="text-xs font-medium text-slate-600 whitespace-nowrap">{timeElapsedPct}%</span>
              </div>
              <div className={`text-[11px] mt-1 ${paceTrailing?'text-amber-600':'text-slate-400'}`}>{paceTrailing?'Work is trailing the schedule':'Pace looks healthy'}</div>
            </>) : <div className="text-sm text-slate-400">No project dates set.</div>}
          </div>
          <div>
            <div className="text-xs text-slate-400 mb-1">Next Milestone</div>
            {nextMilestone ? (<>
              <div className="text-sm font-medium text-slate-700 truncate">{nextMilestone.name}</div>
              <div className={`text-[11px] mt-0.5 ${S.isOverdue(nextMilestone)?'text-red-600 font-medium':'text-slate-400'}`}>
                {nextMilestone.deadline}{S.isOverdue(nextMilestone) ? ` · ${-S.daysLeft(nextMilestone.deadline)}d overdue` : ` · in ${S.daysLeft(nextMilestone.deadline)}d`}
              </div>
            </>) : <div className="text-sm text-slate-400">Nothing upcoming.</div>}
          </div>
        </div>

        {(delayedItems.length>0 || S.needsExtension(projMeta)) && (
          <div className="border-t border-slate-100 mt-4 pt-3">
            <div className="text-xs font-medium text-red-600 mb-1.5">What's causing the delay</div>
            <div className="space-y-1">
              {S.needsExtension(projMeta) && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5">
                  The project's planned end date ({projMeta.end}) has passed and no extension has been confirmed yet.
                </div>
              )}
              {delayedItems.slice(0,5).map((d,i)=>(
                <div key={i} className="flex justify-between items-center gap-2 text-xs bg-red-50 border border-red-100 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-700 truncate">{d.label} <span className="text-slate-400">— {d.phaseName}</span></span>
                  <span className="text-red-600 font-medium whitespace-nowrap">{d.daysOverdue}d overdue</span>
                </div>
              ))}
              {delayedItems.length>5 && <div className="text-[11px] text-slate-400">+{delayedItems.length-5} more overdue — see Project Timeline below.</div>}
            </div>
          </div>
        )}
      </S.Card>

      {/* Pending Your Approval — phase-wise, expandable */}
      <S.Card style={{['--i' as any]: 1}} className="dash-rise p-4 mb-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="font-semibold text-slate-800">Pending Your Approval</span>
          {pending.length>0 && <S.Badge cls="bg-violet-100 text-violet-700 badge-pop">{pending.length}</S.Badge>}
        </div>
        {pending.length===0 ? (
          <div className="text-sm text-slate-400">Nothing is waiting on you right now.</div>
        ) : (
          <div className="space-y-2">
            {pending.map((entry, ei)=>{ const { level, ph, item } = entry; const open = expandedApproval===item.id; return (
              <div key={item.id} style={{['--i' as any]: ei}} className="msg-in border border-violet-200 rounded-lg overflow-hidden">
                <button onClick={()=>setExpandedApproval(open?null:item.id)} className="w-full flex flex-wrap items-center gap-3 px-3 py-2.5 bg-violet-50/60 text-left">
                  <span className="text-slate-400 text-xs w-4">{open?'▼':'▶'}</span>
                  <S.Badge cls="bg-sky-100 text-sky-700">{ph.name}</S.Badge>
                  <S.Badge cls={S.LEVEL[level==='Milestone'?'milestone':'subtask'].badge}>{level}</S.Badge>
                  <span className="font-medium text-slate-800">{item.name}</span>
                  <span className="text-xs text-slate-400 ml-auto whitespace-nowrap">Deadline {item.deadline || '—'}</span>
                  <S.Badge cls={S.statusColor('Client Review')}>Awaiting your sign-off</S.Badge>
                </button>
                {open && (
                  <div className="px-4 py-3 border-t border-violet-100 bg-white space-y-3">
                    <div className="text-xs text-slate-500">Approved internally by the project team — your sign-off marks this <b>Implemented</b>, the most important status in the project.</div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1.5">Attachments</label>
                      {(item.docs||[]).length===0 ? (
                        <div className="text-xs text-slate-300">No attachments on this item.</div>
                      ) : !docsOpen(item) ? lockedNote(item.docs.length) : (
                        <div className="space-y-1">
                          {(item.docs||[]).map((d:any,i:number)=>(
                            <div key={d.id||i} className="flex items-center gap-2 bg-slate-50 rounded-lg px-2.5 py-1.5 text-xs">
                              <S.Icon name={downloadingDocId===(d.id||d.path) ? 'refresh' : S.docIcon(d.n)} className={`w-3.5 h-3.5 shrink-0 ${downloadingDocId===(d.id||d.path) ? 'text-brand-500' : S.docIconTone(d.n)}`}/>
                              {d.path ? (
                                <button onClick={()=>downloadDoc(d,item)} className="flex-1 min-w-0 truncate text-left hover:underline hover:text-brand-700" title="Download">{d.n}</button>
                              ) : (
                                <span className="flex-1 min-w-0 truncate text-slate-400" title="No file on record">{d.n}</span>
                              )}
                              {d.size && <span className="text-[10px] text-slate-400 whitespace-nowrap">{(d.size/1024).toFixed(0)} KB</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {docErr && <div className="text-xs text-red-500 mt-1">{docErr}</div>}
                    </div>
                    {canAct ? (
                      <>
                        <div className="flex gap-2">
                          <button onClick={()=>clientApprove(entry)} className="bg-emerald-500 hover:bg-emerald-600 text-white text-xs px-3 py-1.5 rounded-lg flex-1">✓ Approve as Implemented</button>
                          <button onClick={()=>requestChanges(entry)} className="bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs px-3 py-1.5 rounded-lg flex-1">Request Changes</button>
                        </div>
                        <div>
                          <label className="text-xs text-slate-400 block mb-1">Add a remark (sent as high priority to the whole project team)</label>
                          <div className="flex gap-2">
                            <textarea rows={2} value={remarkDraft[item.id]||''} onChange={e=>setRemark(item.id, e.target.value)} placeholder="Type your remark…"
                              className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"></textarea>
                            <button onClick={()=>postRemark(entry)} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 self-end whitespace-nowrap">Post Remark</button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="text-xs text-slate-400">{canSignOff ? 'This account has view-only access — sign-off and remarks are disabled.' : 'Only the Client, the project\'s L1 approver or a Super Admin can approve, request changes or post remarks here.'}</div>
                    )}
                  </div>
                )}
              </div>
            );})}
          </div>
        )}
      </S.Card>

      {/* Upcoming Events & Activities -- everything from the phase tree still due this calendar
          month (phase end dates, milestone & sub task deadlines), so a client can see what's
          coming up without reading the full Project Timeline below. */}
      <S.Card style={{['--i' as any]: 2}} className="dash-rise p-4 mb-5">
        <button onClick={()=>setUpcomingOpen(o=>!o)} className="w-full flex items-center justify-between gap-2 mb-0 text-left" aria-expanded={upcomingOpen}>
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-xs w-4">{upcomingOpen?'▼':'▶'}</span>
            <span className="font-semibold text-slate-800">Upcoming Events &amp; Activities</span>
            {upcomingThisMonth.length>0 && <S.Badge cls="bg-brand-100 text-brand-700">{upcomingThisMonth.length}</S.Badge>}
          </div>
          <span className="text-xs text-slate-400 whitespace-nowrap">{S.CURRENT_MONTH_LABEL}</span>
        </button>
        {upcomingOpen && (
          <div className="mt-3">
            {upcomingThisMonth.length===0 ? (
              <div className="text-sm text-slate-400">Nothing due for the rest of this month.</div>
            ) : (
              <div className="space-y-1.5">
                {upcomingThisMonth.map((u,i)=>(
                  <div key={i} style={{['--i' as any]: i}} className="msg-in flex items-center gap-3 text-sm bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                    <S.Badge cls="bg-sky-100 text-sky-700 shrink-0">{u.type}</S.Badge>
                    <div className="min-w-0 flex-1">
                      <div className="text-slate-700 truncate">{u.name}</div>
                      {u.type!=='Phase' && <div className="text-[10px] text-slate-400 truncate">{u.phaseName}</div>}
                    </div>
                    <span className="text-xs text-slate-400 whitespace-nowrap">{u.deadline} · in {S.daysLeft(u.deadline)}d</span>
                    <S.Badge cls={S.statusColor(u.status)}>{u.status}</S.Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </S.Card>

      {/* Issues -- raise one, and see only the ones you raised or were tagged on (same visibility
          rule Issue Management enforces for staff, see screens/Issues.tsx) */}
      <S.Card style={{['--i' as any]: 3}} className="dash-rise p-4 mb-5">
        <div className="font-semibold text-slate-800 mb-3">Issues</div>
        {canAct ? (
          <div className="flex flex-wrap items-end gap-2 mb-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div className="flex-1 min-w-[200px] flex flex-col gap-1">
              <label className="text-[10px] text-slate-400">Describe the issue</label>
              <input value={issueDraft.desc} onChange={e=>setIssueDraft(d=>({...d,desc:e.target.value}))} placeholder="What's going wrong?"
                className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                onKeyDown={e=>{ if(e.key==='Enter') raiseIssue(); }}/>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] text-slate-400">Severity</label>
              <select value={issueDraft.severity} onChange={e=>setIssueDraft(d=>({...d,severity:e.target.value}))}
                className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                {S.RAG.map(o=><option key={o}>{o}</option>)}
              </select>
            </div>
            <button onClick={raiseIssue} disabled={!issueDraft.desc.trim() || raisingIssue} className="bg-brand-500 hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs px-3 py-2 rounded-lg whitespace-nowrap">{raisingIssue ? 'Raising…' : 'Raise Issue'}</button>
          </div>
        ) : (
          <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">This account has view-only access — raising an issue is disabled.</div>
        )}
        {myIssues.length===0 ? (
          <div className="text-sm text-slate-400">No issues raised or tagged to you yet.</div>
        ) : (
          <div className="space-y-1.5">
            {myIssues.map((i:any)=>(
              <div key={i.id} className="flex items-center justify-between gap-2 text-sm bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                <div className="min-w-0">
                  <div className="font-medium text-slate-700 truncate">{i.desc}</div>
                  <div className="text-[10px] text-slate-400">{i.id} · Raised by {i.raisedBy}{i.assignee?` · Assigned to ${i.assignee}`:''}</div>
                </div>
                <S.Badge cls={S.statusColor(i.pendingStatus ? 'Pending Sign-off' : i.status)}>{i.pendingStatus ? `Pending Sign-off (${i.pendingStatus})` : i.status}</S.Badge>
              </div>
            ))}
          </div>
        )}
      </S.Card>

      {/* Simple timeline: Phase -> Milestone -> Sub Task, deadline & status only */}
      <S.Card style={{['--i' as any]: 4}} className="dash-rise p-4 mb-5">
        <div className="font-semibold text-slate-800 mb-3">Project Timeline</div>
        {docErr && <div className="text-xs text-red-500 mb-2">{docErr}</div>}
        <div className="space-y-2">
          {phases.map((ph, pix)=>{
            const phOpen = !!openPhase[ph.id]; const phStatus = S.derivedPhaseStatus(ph);
            const phDelayed = ph.end && ph.end<S.TODAY_ISO && phStatus!=='Completed' && !ph.onHold;
            const phDone = ph.milestones.filter(S.isApproved).length;
            return (
            <div key={ph.id} style={{['--i' as any]: pix}} className={`msg-in border rounded-lg overflow-hidden ${phDelayed?'border-red-200':'border-slate-200'}`}>
              <button onClick={()=>togglePhase(ph.id)} className={`w-full flex flex-wrap items-center gap-3 px-3 py-2.5 text-left ${phDelayed?'bg-red-50/50':'bg-slate-50'}`}>
                <span className="text-slate-400 text-xs w-4">{phOpen?'▼':'▶'}</span>
                <span className="font-medium text-slate-800">{ph.name}</span>
                <span className="text-xs text-slate-400 whitespace-nowrap">{phDone}/{ph.milestones.length} milestones</span>
                <span className="text-xs text-slate-400 whitespace-nowrap ml-auto">Deadline {ph.end || '—'}</span>
                {phDelayed && <S.Badge cls="bg-red-100 text-red-700">{-S.daysLeft(ph.end)}d overdue</S.Badge>}
                <S.Badge cls={S.statusColor(phStatus)}>{phStatus}</S.Badge>
              </button>
              {phOpen && (
                <div className="divide-y divide-slate-100">
                  {ph.milestones.map(ms=>{ const msOpen = !!openMs[ms.id]; const msDelayed = S.isOverdue(ms); return (
                    <div key={ms.id}>
                      <button onClick={()=>toggleMs(ms.id)} className={`w-full flex flex-wrap items-center gap-3 px-3 py-2 pl-8 text-left hover:bg-slate-50 ${msDelayed?'bg-red-50/30':''}`}>
                        <span className="text-slate-300 text-xs w-4">{(ms.subtasks&&ms.subtasks.length) || (ms.docs&&ms.docs.length) ? (msOpen?'▼':'▶') : '·'}</span>
                        <span className="text-sm text-slate-700 flex-1">{ms.name}</span>
                        {(ms.docs||[]).length>0 && <span title={`${ms.docs.length} attachment${ms.docs.length>1?'s':''}`}><S.Icon name="attachment" className="w-3.5 h-3.5 text-slate-400 shrink-0"/></span>}
                        <span className="text-xs text-slate-400 whitespace-nowrap">Deadline {ms.deadline || '—'}</span>
                        {msDelayed && <S.Badge cls="bg-red-100 text-red-700">{-S.daysLeft(ms.deadline)}d overdue</S.Badge>}
                        <S.Badge cls={S.statusColor(ms.status)}>{ms.status}</S.Badge>
                      </button>
                      {msOpen && (ms.docs||[]).length>0 && (
                        <div className="pl-16 pr-3 py-2 bg-slate-50/60 space-y-1">
                          {!docsOpen(ms) ? lockedNote(ms.docs.length) : ms.docs.map((d:any,i:number)=>(
                            <div key={d.id||i} className="flex items-center gap-2 bg-white border border-slate-100 rounded-lg px-2.5 py-1.5 text-xs">
                              <S.Icon name={downloadingDocId===(d.id||d.path) ? 'refresh' : S.docIcon(d.n)} className={`w-3.5 h-3.5 shrink-0 ${downloadingDocId===(d.id||d.path) ? 'text-brand-500' : S.docIconTone(d.n)}`}/>
                              {d.path ? (
                                <button onClick={()=>downloadDoc(d,ms)} className="flex-1 min-w-0 truncate text-left hover:underline hover:text-brand-700" title="Download">{d.n}</button>
                              ) : (
                                <span className="flex-1 min-w-0 truncate text-slate-400" title="No file on record">{d.n}</span>
                              )}
                              {d.size && <span className="text-[10px] text-slate-400 whitespace-nowrap">{(d.size/1024).toFixed(0)} KB</span>}
                            </div>
                          ))}
                        </div>
                      )}
                      {msOpen && S.sortSubtasks(ms.subtasks).map(s=>{ const stDelayed = S.isOverdue(s); return (
                        <div key={s.id}>
                          <div className={`flex flex-wrap items-center gap-3 px-3 py-2 pl-16 text-left ${stDelayed?'bg-red-50/30':''}`}>
                            <span className="text-sm text-slate-600 flex-1">{s.name}</span>
                            {(s.docs||[]).length>0 && <span title={`${s.docs.length} attachment${s.docs.length>1?'s':''}`}><S.Icon name="attachment" className="w-3.5 h-3.5 text-slate-400 shrink-0"/></span>}
                            <span className="text-xs text-slate-400 whitespace-nowrap">Deadline {s.deadline || '—'}</span>
                            {stDelayed && <S.Badge cls="bg-red-100 text-red-700">{-S.daysLeft(s.deadline)}d overdue</S.Badge>}
                            <S.Badge cls={S.statusColor(s.status)}>{s.status}</S.Badge>
                          </div>
                          {(s.docs||[]).length>0 && (
                            <div className="pl-20 pr-3 pb-2 space-y-1">
                              {!docsOpen(s) ? lockedNote(s.docs.length) : s.docs.map((d:any,i:number)=>(
                                <div key={d.id||i} className="flex items-center gap-2 bg-slate-50 rounded-lg px-2.5 py-1.5 text-xs">
                                  <S.Icon name={downloadingDocId===(d.id||d.path) ? 'refresh' : S.docIcon(d.n)} className={`w-3.5 h-3.5 shrink-0 ${downloadingDocId===(d.id||d.path) ? 'text-brand-500' : S.docIconTone(d.n)}`}/>
                                  {d.path ? (
                                    <button onClick={()=>downloadDoc(d,s)} className="flex-1 min-w-0 truncate text-left hover:underline hover:text-brand-700" title="Download">{d.n}</button>
                                  ) : (
                                    <span className="flex-1 min-w-0 truncate text-slate-400" title="No file on record">{d.n}</span>
                                  )}
                                  {d.size && <span className="text-[10px] text-slate-400 whitespace-nowrap">{(d.size/1024).toFixed(0)} KB</span>}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );})}
                    </div>
                  );})}
                  {ph.milestones.length===0 && <div className="text-xs text-slate-400 px-3 py-2 pl-8">No milestones yet.</div>}
                </div>
              )}
            </div>
          );})}
          {phases.length===0 && <div className="text-sm text-slate-400">No phases for this project yet.</div>}
        </div>
      </S.Card>

      {/* Recent Activity -- reuses the same clickable notification-row component the header bell
          uses, so an entry here jumps straight to what it's about too. Scoped to this project only
          (see projectNotifications above), so it never leaks another client's activity. */}
      <S.Card style={{['--i' as any]: 5}} className="dash-rise p-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="font-semibold text-slate-800">Recent Activity</span>
          {projectNotifications.length>0 && <S.Badge cls="bg-slate-100 text-slate-600">{projectNotifications.length}</S.Badge>}
        </div>
        <div className="max-h-80 overflow-y-auto">
          <S.NotificationFeedList notifications={projectNotifications.slice(0,20)} emptyText="No updates on this project yet."/>
        </div>
      </S.Card>

    </div>
  );
}


// Curated report catalog — each entry is backed by a real computation over live tree/governance/
// team data (see renderReportBody in Reports() below), rather than a stub link. Grouped the same
// way the old static mock was, so the categories stay familiar.
