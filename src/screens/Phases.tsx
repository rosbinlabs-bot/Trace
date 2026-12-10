import React, { useState, useMemo, useEffect, useContext, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import * as S from '../shared';
import * as CR from '../clientRemarks';
import * as db from '../db';

export default function Phases(){
  const location = useLocation();
  const { tree, setTree, addNotification, notifications } = React.useContext(S.PhaseDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { projects: allScopedProjects } = React.useContext(S.ProjectsDataContext);
  // Terminated projects stay listed here for reference (read-only, frozen) -- live projects first so the
  // default tab is never a closed-out one. They generate no notifications (see App.tsx addNotification).
  const projects = React.useMemo(() => [...S.liveProjects(allScopedProjects), ...(allScopedProjects||[]).filter((p:any)=>S.isProjectTerminated(p))], [allScopedProjects]);
  const { role } = React.useContext(S.RoleContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { risks } = React.useContext(S.GovernanceDataContext);
  const { email: myEmail, profile: myProfile } = React.useContext(S.CurrentUserContext);
  // Optional chaining: a project-scoped restricted account (see S.staffVisibleProjects) can have
  // zero visible projects, so projects[0] may be undefined -- projects[0].id would crash the screen.
  const [activeProj, setActiveProj] = useState(projects[0]?.id);
  const projMeta = projects.find(p=>p.id===activeProj) || {};
  // Per-PROJECT, not per-account: someone can be a full level-based team member on one project and
  // only a Guest Teammate (Project Master -> Guest Teammates, project.guests) on another they aren't
  // otherwise on — so whether this screen is editable depends on the currently selected project, not
  // just who's signed in. Admin/Super Admin always gets full edit rights everywhere; everyone else
  // needs to actually be on THIS project's Team to edit anything here — a Guest (or anyone not tagged
  // at all, which shouldn't normally be reachable since staffVisibleProjects already filters the
  // project tabs) can view and download attachments only.
  const isTerminatedProj = S.isProjectTerminated(projMeta);
  const readOnly = (role!=='admin' && !S.isOnProjectTeam(projMeta, myProfile?.name)) || S.isProjectFrozen(projMeta) || isTerminatedProj;
  // "Acting as" is scoped to THIS project's actual team now — only the hierarchy levels really
  // present in Project Master's team list show up as tabs, instead of a fixed global list of four
  // (see S.projectLevelNumsPresent). It's derived from the signed-in account's own level on this
  // project's team (falling back to their Administration -> Users hierarchy level / designation
  // default if they're not on this project's team at all) and locked there for everyone except
  // Admin/Super Admin (role==='admin'), who legitimately need to review the board from every tier
  // actually on this project.
  const presentLevels = S.projectLevelNumsPresent(projMeta).map(n=>`L${n}`); // ascending seniority, L1 first
  const myTeamEntry = (projMeta.team||[]).find((t:any)=>t.name===myProfile?.name);
  const myActorLevel = myTeamEntry?.level || myProfile?.level || S.designationHierarchyLevel(myProfile?.designation, admin) || 'L9';
  const canSwitchActor = role==='admin';
  const [actor, setActorState] = useState(myActorLevel); // e.g. 'L1' .. 'L9'
  const setActor = (a) => { if(canSwitchActor) setActorState(a); }; // no-op for anyone locked to their own tier
  // Keep a locked (non-admin) account's actor level in sync with their own real level, and reset an
  // admin's preview level whenever it switches to a project where that tier isn't actually present.
  React.useEffect(() => { if(!canSwitchActor) setActorState(myActorLevel); }, [myActorLevel, canSwitchActor]);
  React.useEffect(() => { if(canSwitchActor && presentLevels.length && !presentLevels.includes(actor)) setActorState(presentLevels[0]); }, [activeProj]); // eslint-disable-line react-hooks/exhaustive-deps
  // Only Admin/Super Admin may delete a phase, milestone or sub task -- every other actor tier used
  // to be able to click these buttons with no check at all (the Associate-deletes-a-phase bug).
  const canDelete = role==='admin' && !readOnly;
  // Once a deadline has been entered on a phase, milestone or sub task, only Admin/Super Admin
  // (role==='admin') may change it -- otherwise any tagged team member could quietly slide a
  // date after the fact, which is exactly the mismanagement risk this guards against. Setting a
  // deadline for the first time (still empty) stays open to whoever could already edit that field.
  const deadlineLocked = (val?: string) => !!val && role!=='admin';
  // Corrected 2026-08-31: the rule is a backdating limit, not a forward lead time -- non-Admin/
  // Super Admin accounts can't pick (or type) a start date or deadline older than 7 days AGO,
  // anywhere in Phase Management (prevents quietly backdating a phase/milestone/sub task well into
  // the past). Today and every future date remain freely selectable for everyone. Admin/Super Admin
  // are exempt (e.g. to backdate a correction further than that). Native `min` on the date input
  // blocks picker selection; minSelectableDate is undefined (no restriction) for role==='admin'.
  const minSelectableDate = role==='admin' ? undefined : S.addDays(S.TODAY_ISO, -7);

  // 'Carry Forwarded' is a built-in status: a saved status list from before it existed still gets it.
  const ITEM_STATUS_OPTS = (() => { const l = (settings.itemStatuses && settings.itemStatuses.length) ? settings.itemStatuses : S.DEFAULT_PROJECT_SETTINGS.itemStatuses; return l.includes('Carry Forwarded') ? l : [...l, 'Carry Forwarded']; })();

  const phases = tree[activeProj] || [];
  const setPhases = (updater) => setTree(t => ({...t, [activeProj]: typeof updater==='function'? updater(t[activeProj]||[]) : updater}));

  // Project Insights panel data -- same computed-from-live-data pattern as the Dashboard's AI
  // Insights widget, just scoped to this one project (S.computeProjectInsights).
  const projectInsights = S.computeProjectInsights(projMeta, phases, risks);

  // Roster limited to THIS project's team — only they can be tagged as assignees
  const roster = S.buildRoster(projMeta, admin);
  const notifyProject = (payload) => addNotification({ projectId:activeProj, project:projMeta.name, tags: roster.map(r=>r.name), priority:'high', ...payload });
  // User Login Log Book "Changes Made" feed (S.ActivityLogContext) -- every real mutation below logs
  // one entry here, separate from notifyProject's project-team notifications above: this is a
  // Super-Admin-only audit trail of who did what, not a heads-up to the people it affects.
  const logPhase = (action: string) => logActivity({ module:'Phase Management', action, project: projMeta.name });

  // ---- mutation helpers ----
  const mutPhase = (phId, fn) => setPhases(ps => ps.map(ph => ph.id===phId ? fn({...ph}) : ph));
  const mutMs = (phId, msId, fn) => mutPhase(phId, ph => ({...ph, milestones: ph.milestones.map(m => m.id===msId ? fn({...m}) : m)}));
  const mutSt = (phId, msId, stId, fn) => mutMs(phId, msId, m => ({...m, subtasks: (m.subtasks||[]).map(s => s.id===stId ? fn({...s}) : s)}));

  // Owner isn't something a user needs to fill in — it defaults to this project's most senior (L1) team member.
  const l1Name = (projMeta.team||[]).find((t:any)=>t.level==='L1')?.name || '';
  const addPhase = () => { if(readOnly) return; setPhases(ps => [...ps, { id:S.uid('PH'), name:'New Phase', owner:l1Name, start:'', end:'', dependsOn:null, onHold:false, headConfirmedComplete:false, milestones:[] }]); logPhase('Added a new phase'); };
  // Removing any of these three is permanent (no trash/undo) and, for a phase or milestone, takes
  // everything nested under it -- milestones/sub tasks, their assignees, remarks and attachments --
  // down with it. A single misclick used to do that with no warning at all; now each asks first,
  // scoped to what that specific level actually destroys.
  const removePhase = (id) => {
    if(!canDelete) return;
    const ph = phases.find((p:any)=>p.id===id);
    const msCount = ph?.milestones?.length || 0;
    const stCount = (ph?.milestones||[]).reduce((n:number,m:any)=>n+(m.subtasks?.length||0),0);
    const detail = msCount ? ` along with its ${msCount} milestone${msCount===1?'':'s'}${stCount?` and ${stCount} sub task${stCount===1?'':'s'}`:''} (assignees, remarks and attachments included)` : '';
    if (!window.confirm(`Remove phase "${ph?.name||''}"${detail}?\n\nThis cannot be undone.`)) return;
    setPhases(ps => ps.filter(p=>p.id!==id));
    logPhase(`Removed phase "${ph?.name||''}"`);
  };
  const addMs = (phId) => { if(readOnly) return; mutPhase(phId, ph => ({...ph, milestones:[...ph.milestones, {...S.newItem('New Milestone'), open:true, subtasks:[]}]})); const ph=phases.find((p:any)=>p.id===phId); logPhase(`Added a new milestone in phase "${ph?.name||''}"`); };
  const removeMs = (phId, msId) => {
    if(!canDelete) return;
    const ph = phases.find((p:any)=>p.id===phId);
    const ms = ph?.milestones?.find((m:any)=>m.id===msId);
    const stCount = ms?.subtasks?.length || 0;
    const detail = stCount ? ` along with its ${stCount} sub task${stCount===1?'':'s'} (assignees, remarks and attachments included)` : '';
    if (!window.confirm(`Remove milestone "${ms?.name||''}"${detail}?\n\nThis cannot be undone.`)) return;
    mutPhase(phId, ph => ({...ph, milestones: ph.milestones.filter(m=>m.id!==msId)}));
    logPhase(`Removed milestone "${ms?.name||''}" from phase "${ph?.name||''}"`);
  };
  const addSt = (phId, msId) => { if(readOnly) return; mutMs(phId, msId, m => ({...m, subtasks:[...(m.subtasks||[]), S.newItem('New Sub Task')]})); const ph=phases.find((p:any)=>p.id===phId); const ms=ph?.milestones?.find((m:any)=>m.id===msId); logPhase(`Added a new sub task under milestone "${ms?.name||''}"`); };
  const removeSt = (phId, msId, stId) => {
    if(!canDelete) return;
    const ph = phases.find((p:any)=>p.id===phId);
    const st = ph?.milestones?.find((m:any)=>m.id===msId)?.subtasks?.find((s:any)=>s.id===stId);
    if (!window.confirm(`Remove sub task "${st?.name||''}" (assignees, remarks and attachments included)?\n\nThis cannot be undone.`)) return;
    mutMs(phId, msId, m => ({...m, subtasks: (m.subtasks||[]).filter(s=>s.id!==stId)}));
    logPhase(`Removed sub task "${st?.name||''}"`);
  };

  // ---- status changes: Not Started / In Progress / On Hold apply immediately; Completed queues review ----
  // Every Completed transition now raises a notification either way: an immediate-finalize notice
  // when the actor's own level already qualifies (S.actorQualifies), or a "Pending Review" heads-up
  // naming the approver level (S.approverLevelFor) when it queues instead — previously Sub Tasks
  // raised no notification at all, and Milestones only notified on immediate finalize, so a reviewer
  // had no way to know something was waiting on them short of opening Phase Management themselves.
  // Non-Completed transitions (Not Started / In Progress / On Hold) also notify the project's
  // concerned members now, but only when a senior actor (L1/L2/L3) is the one making the change —
  // matches how the rest of the app treats L1/L2/L3 as the levels whose calls the whole team needs
  // to hear about, without spamming a notification for every junior contributor's routine edit.
  const isSeniorActor = () => S.levelNum(actor) <= 3;
  const setMsStatus = (phId, msId, val) => {
    if(val==='Carry Forwarded'){ openCarry('milestone', phId, msId); return; }
    mutMs(phId, msId, m => ({...S.applyStatus(m, val, 'milestone', actor), statusAlert: (val==='On Hold' && isSeniorActor()) ? {status:'On Hold', by:actor, at:new Date().toISOString()} : null}));
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId);
    if(!ph || !ms) return;
    logPhase(`Changed milestone "${ms.name}" status to "${val}"`);
    if(val==='Completed'){
      if(S.actorQualifies('milestone', actor)){
        notifyProject({ level:'milestone', itemName:ms.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, type:'Milestone Completed',
          message:`Milestone "${ms.name}" in phase "${ph.name}" was marked Completed by ${actor}.` });
      } else {
        const approverLvl = S.approverLevelFor('milestone', projMeta);
        notifyProject({ level:'milestone', itemName:ms.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, type:'Pending Review',
          message:`Milestone "${ms.name}" in phase "${ph.name}" was marked Completed by ${actor} and is awaiting ${approverLvl} review.` });
      }
    } else if(isSeniorActor()){
      notifyProject({ level:'milestone', itemName:ms.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, type:'Status Update', priority:'normal',
        message:`Milestone "${ms.name}" in phase "${ph.name}" status changed to "${val}" by ${actor}.` });
    }
  };
  const setStStatus = (phId, msId, stId, val) => {
    if(val==='Carry Forwarded'){ openCarry('subtask', phId, msId, stId); return; }
    mutSt(phId, msId, stId, s => ({...S.applyStatus(s, val, 'subtask', actor), statusAlert: (val==='On Hold' && isSeniorActor()) ? {status:'On Hold', by:actor, at:new Date().toISOString()} : null}));
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId);
    const st = ms && (ms.subtasks||[]).find(s=>s.id===stId);
    if(!ph || !ms || !st) return;
    logPhase(`Changed sub task "${st.name}" status to "${val}"`);
    if(val==='Completed'){
      if(S.actorQualifies('subtask', actor)){
        notifyProject({ level:'subtask', itemName:st.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:st.id, type:'Sub Task Completed',
          message:`Sub Task "${st.name}" in phase "${ph.name}" was marked Completed by ${actor}.` });
      } else {
        const approverLvl = S.approverLevelFor('subtask', projMeta);
        notifyProject({ level:'subtask', itemName:st.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:st.id, type:'Pending Review',
          message:`Sub Task "${st.name}" in phase "${ph.name}" was marked Completed by ${actor} and is awaiting ${approverLvl} review.` });
      }
    } else if(isSeniorActor()){
      notifyProject({ level:'subtask', itemName:st.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:st.id, type:'Status Update', priority:'normal',
        message:`Sub Task "${st.name}" in phase "${ph.name}" status changed to "${val}" by ${actor}.` });
    }
  };

  // ---- review decisions: up to L2 decides Sub Tasks, L1 decides Milestones (S.approverLevelFor) ----
  const decideMs = (ph, ms, decision) => {
    mutMs(ph.id, ms.id, m => decision==='Approved'
      ? ({...m, status:'Completed', review:'', approved:true, actualDate:m.actualDate||S.TODAY_ISO, reviewSince:'', statusAlert:null})
      : ({...m, status:'In Progress', review:'', approved:false, reviewSince:'', statusAlert: isSeniorActor() ? {status:decision, by:actor, at:new Date().toISOString()} : null}));
    logPhase(`${decision==='Approved'?'Approved':'Sent back'} milestone "${ms.name}"`);
    if(decision==='Approved') notifyProject({ level:'milestone', itemName:ms.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, type:'Milestone Completed',
      message:`Milestone "${ms.name}" in phase "${ph.name}" was approved as Completed by ${actor}.` });
  };
  const decideSt = (phId, msId, stId, decision) => {
    mutSt(phId, msId, stId, s => decision==='Approved'
      ? ({...s, status:'Completed', review:'', approved:true, actualDate:s.actualDate||S.TODAY_ISO, reviewSince:'', statusAlert:null})
      : ({...s, status:'In Progress', review:'', approved:false, reviewSince:'', statusAlert: isSeniorActor() ? {status:decision, by:actor, at:new Date().toISOString()} : null}));
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId);
    const st = ms && (ms.subtasks||[]).find(s=>s.id===stId);
    if(st) logPhase(`${decision==='Approved'?'Approved':'Sent back'} sub task "${st.name}"`);
    if(decision==='Approved' && ph && ms && st) notifyProject({ level:'subtask', itemName:st.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:st.id, type:'Sub Task Completed',
      message:`Sub Task "${st.name}" in phase "${ph.name}" was approved as Completed by ${actor}.` });
  };

  // ---- "Implemented" escalation: sequential chain from whoever marked it up to L1 (S.implementChainFor
  // walks every level actually present on this project's team, skipping any that are missing), then the
  // Client Owner signs off in the Client Portal once the internal chain is fully approved. ----
  // reviewSince stamps the day the Implemented escalation first queued too (same as the ordinary
  // Completed -> Pending Review path in S.applyStatus) -- preserved with ||, never overwritten, so
  // the sidebar/Approvals "stuck >= S.STUCK_APPROVAL_DAYS days" logic measures from when it actually
  // started, not from whichever chain hop happens to be current.
  const markImplementedMs = (phId, msId) => { mutMs(phId, msId, m => { const chain = S.implementChainFor(projMeta, actor); return {...m, review:'Implemented Review', implChain:chain, implApprovals:[], headApprovedImpl:chain.length===0, clientApprovedImpl:false, reviewSince:m.reviewSince||S.TODAY_ISO}; }); const ph=phases.find(p=>p.id===phId); const ms=ph?.milestones?.find(m=>m.id===msId); logPhase(`Started Implemented escalation for milestone "${ms?.name||''}"`); };
  const markImplementedSt = (phId, msId, stId) => { mutSt(phId, msId, stId, s => { const chain = S.implementChainFor(projMeta, actor); return {...s, review:'Implemented Review', implChain:chain, implApprovals:[], headApprovedImpl:chain.length===0, clientApprovedImpl:false, reviewSince:s.reviewSince||S.TODAY_ISO}; }); const ph=phases.find(p=>p.id===phId); const st=ph?.milestones?.find(m=>m.id===msId)?.subtasks?.find(s=>s.id===stId); logPhase(`Started Implemented escalation for sub task "${st?.name||''}"`); };
  const chainApproveMs = (phId, msId) => { mutMs(phId, msId, m => { const rest=(m.implChain||[]).slice(1); return {...m, implChain:rest, implApprovals:[...(m.implApprovals||[]), {level:actor, by:myProfile?.name||myEmail, at:new Date().toISOString()}], headApprovedImpl:rest.length===0}; }); const ph=phases.find(p=>p.id===phId); const ms=ph?.milestones?.find(m=>m.id===msId); logPhase(`Approved Implemented step for milestone "${ms?.name||''}"`); };
  const chainApproveSt = (phId, msId, stId) => { mutSt(phId, msId, stId, s => { const rest=(s.implChain||[]).slice(1); return {...s, implChain:rest, implApprovals:[...(s.implApprovals||[]), {level:actor, by:myProfile?.name||myEmail, at:new Date().toISOString()}], headApprovedImpl:rest.length===0}; }); const ph=phases.find(p=>p.id===phId); const st=ph?.milestones?.find(m=>m.id===msId)?.subtasks?.find(s=>s.id===stId); logPhase(`Approved Implemented step for sub task "${st?.name||''}"`); };
  const cancelImplMs = (phId, msId) => mutMs(phId, msId, m => ({...m, review:'', implChain:[], headApprovedImpl:false}));
  const cancelImplSt = (phId, msId, stId) => mutSt(phId, msId, stId, s => ({...s, review:'', implChain:[], headApprovedImpl:false}));

  // ---- assignees ----
  const addMsAssignee = (phId, msId, name) => mutMs(phId, msId, m => ({...m, assignees:[...(m.assignees||[]), name]}));
  const removeMsAssignee = (phId, msId, name) => mutMs(phId, msId, m => ({...m, assignees:(m.assignees||[]).filter(x=>x!==name)}));
  const addStAssignee = (phId, msId, stId, name) => mutSt(phId, msId, stId, s => ({...s, assignees:[...(s.assignees||[]), name]}));
  const removeStAssignee = (phId, msId, stId, name) => mutSt(phId, msId, stId, s => ({...s, assignees:(s.assignees||[]).filter(x=>x!==name)}));

  // ---- documents: real Supabase Storage uploads (db.uploadPhaseDoc), same private/tenant-scoped
  // bucket pattern as Document Library. docUploading/docErr surface progress and failures inline near
  // wherever the attach control is rendered, since the upload is now a real network call, not just an
  // instant in-memory push. downloadingDocId drives the little spinner swap in S.DocsChips.
  const [docUploading, setDocUploading] = useState(false);
  const [docErr, setDocErr] = useState('');
  const [downloadingDocId, setDownloadingDocId] = useState<string|null>(null);
  const attachMsDocs = async (phId, msId, files) => {
    setDocErr(''); setDocUploading(true);
    try {
      const uploaded = [];
      for (const f of Array.from(files) as File[]) { uploaded.push(await db.uploadPhaseDoc(S.uid('DOC'), f)); }
      mutMs(phId, msId, m => ({...m, docs:[...(m.docs||[]), ...uploaded.map(u=>({id:u.id, n:u.name, path:u.path, size:u.size, uploadedAt:new Date().toISOString(), uploadedBy:myEmail}))]}));
      const ph=phases.find(p=>p.id===phId); const ms=ph?.milestones?.find(m=>m.id===msId); logPhase(`Attached ${uploaded.length} document${uploaded.length===1?'':'s'} to milestone "${ms?.name||''}"`);
    } catch(e:any) { setDocErr(e.message || 'Could not upload that file.'); }
    setDocUploading(false);
  };
  const removeMsDoc = (phId, msId, i) => {
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId);
    const d = ms && (ms.docs||[])[i];
    mutMs(phId, msId, m => ({...m, docs:(m.docs||[]).filter((_,j)=>j!==i)}));
    if(d?.path) db.deletePhaseDocFile(d.path).catch((e)=>console.error('Storage cleanup failed:', e));
  };
  const attachStDocs = async (phId, msId, stId, files) => {
    setDocErr(''); setDocUploading(true);
    try {
      const uploaded = [];
      for (const f of Array.from(files) as File[]) { uploaded.push(await db.uploadPhaseDoc(S.uid('DOC'), f)); }
      mutSt(phId, msId, stId, s => ({...s, docs:[...(s.docs||[]), ...uploaded.map(u=>({id:u.id, n:u.name, path:u.path, size:u.size, uploadedAt:new Date().toISOString(), uploadedBy:myEmail}))]}));
      const ph=phases.find(p=>p.id===phId); const st=ph?.milestones?.find(m=>m.id===msId)?.subtasks?.find(s=>s.id===stId); logPhase(`Attached ${uploaded.length} document${uploaded.length===1?'':'s'} to sub task "${st?.name||''}"`);
    } catch(e:any) { setDocErr(e.message || 'Could not upload that file.'); }
    setDocUploading(false);
  };
  const removeStDoc = (phId, msId, stId, i) => {
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId);
    const s = ms && (ms.subtasks||[]).find(x=>x.id===stId);
    const d = s && (s.docs||[])[i];
    mutSt(phId, msId, stId, s => ({...s, docs:(s.docs||[]).filter((_,j)=>j!==i)}));
    if(d?.path) db.deletePhaseDocFile(d.path).catch((e)=>console.error('Storage cleanup failed:', e));
  };
  const downloadDoc = async (d:any) => {
    if(!d.path) return;
    setDocErr(''); setDownloadingDocId(d.id||d.path);
    try { window.open(await db.getPhaseDocDownloadUrl(d.path, d.n), '_blank', 'noopener,noreferrer'); logActivity({ module: 'Phase Management', action: `Downloaded document "${d.n}"` }); }
    catch(e:any) { setDocErr(e.message || 'Could not generate a download link.'); }
    setDownloadingDocId(null);
  };

  // ---- remarks: a running comment log on a milestone or sub task, added from the detail panel/modal.
  // Posting one also raises a project notification and sets item.remarkAlert ({by, at} | null) -- a
  // persistent red message-beacon (see RemarkAlertIcon below) so a tagged teammate who missed the
  // notification still sees it on the item itself. Unlike statusAlert this never auto-clears -- a
  // remark isn't superseded by any later action the way a status is -- so it's dismissed only by
  // clicking it (same manual-dismiss-only rule Portal.tsx's postRemark follows for a client remark). ----
  const addMsRemark = (phId, msId, text) => {
    if(!text.trim()) return;
    const by = myProfile?.name||myEmail; const at = new Date().toISOString();
    mutMs(phId, msId, m => ({...m, remarks:[...(m.remarks||[]), { id:S.uid('RMK'), text:text.trim(), by, at }], remarkAlert:{by, at}}));
    const ph=phases.find(p=>p.id===phId); const ms=ph?.milestones?.find(m=>m.id===msId);
    logPhase(`Added a remark on milestone "${ms?.name||''}"`);
    if(ph && ms) notifyProject({ level:'milestone', itemName:ms.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, type:'Remark Added', priority:'normal',
      message:`${by} added a remark on milestone "${ms.name}" (${ph.name}): "${text.trim()}"` });
  };
  const addStRemark = (phId, msId, stId, text) => {
    if(!text.trim()) return;
    const by = myProfile?.name||myEmail; const at = new Date().toISOString();
    mutSt(phId, msId, stId, s => ({...s, remarks:[...(s.remarks||[]), { id:S.uid('RMK'), text:text.trim(), by, at }], remarkAlert:{by, at}}));
    const ph=phases.find(p=>p.id===phId); const ms=ph?.milestones?.find(m=>m.id===msId); const st=ms?.subtasks?.find(s=>s.id===stId);
    logPhase(`Added a remark on sub task "${st?.name||''}"`);
    if(ph && ms && st) notifyProject({ level:'subtask', itemName:st.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:st.id, type:'Remark Added', priority:'normal',
      message:`${by} added a remark on sub task "${st.name}" (${ph.name}): "${text.trim()}"` });
  };

  // ---- phase-level: start-date lock, On Hold toggle, completion confirmation ----
  // Once a phase has a start date, only L2-or-more-senior can change it (was "Project Head or
  // Strategic Lead" — generalized the same way as everything else in this file).
  const startEditableBy = (ph) => !readOnly && (!ph.start || S.levelNum(actor)<=2);
  // On Hold / Resume is itself a phase-level status change — the UI already restricts this button to
  // L1/L2 (see the "Put on hold"/"Resume" button below), so it always qualifies as a senior-actor
  // change, but isSeniorActor() is still checked here so the notification stays correct even if this
  // function is ever called from somewhere with looser gating.
  const toggleHold = (phId) => {
    if(readOnly) return;
    const ph = phases.find(p=>p.id===phId);
    const goingOnHold = !!(ph && !ph.onHold);
    mutPhase(phId, x => ({...x, onHold:!x.onHold, statusAlert: (goingOnHold && isSeniorActor()) ? {status:'On Hold', by:actor, at:new Date().toISOString()} : null}));
    if(ph) logPhase(`Changed phase "${ph.name}" status to "${ph.onHold ? 'In Progress' : 'On Hold'}"`);
    if(ph && isSeniorActor()){
      notifyProject({ level:'phase', itemName:ph.name, phaseName:ph.name, phaseId:ph.id, type:'Status Update', priority:'normal',
        message:`Phase "${ph.name}" status changed to "${ph.onHold ? 'In Progress' : 'On Hold'}" by ${actor}.` });
    }
  };
  const phaseApproverLevel = S.approverLevelFor('phase', projMeta);
  const confirmPhaseComplete = (ph) => {
    mutPhase(ph.id, x => ({...x, headConfirmedComplete:true}));
    logPhase(`Confirmed phase "${ph.name}" Completed`);
    notifyProject({ level:'phase', itemName:ph.name, phaseName:ph.name, phaseId:ph.id, type:'Phase Completed',
      message:`Phase "${ph.name}" has been confirmed Completed by ${actor}.` });
  };

  // ---- Carry Forwarded: the item is pushed to a new date, picked by whoever is carrying it forward ----
  const [cf, setCf] = useState<any>(null); // { level, phId, msId, stId?, date, reason }
  const openCarry = (level, phId, msId, stId?) => setCf({ level, phId, msId, stId, date:'', reason:'' });
  const cfItem = (() => { if(!cf) return null; const ph = phases.find(p=>p.id===cf.phId); const ms = ph && ph.milestones.find(m=>m.id===cf.msId); const it = cf.stId ? (ms && (ms.subtasks||[]).find(x=>x.id===cf.stId)) : ms; return it ? { ph, ms, it } : null; })();
  const confirmCarry = () => {
    if(!cf || !cfItem || !cf.date || cf.date < S.TODAY_ISO) return;
    const { ph, ms, it } = cfItem; const who = myProfile?.name || myEmail; const at = new Date().toISOString();
    const needsApproval = !(actor==='L1' || actor==='L2');
    const apply = (x) => ({ ...S.applyStatus(x, 'Carry Forwarded', cf.level, actor), deadline: cf.date, statusAlert: null,
      carryApproval: needsApproval ? { state:'Pending', by:who, byLevel:actor, at, from:x.deadline||'', to:cf.date, prevStatus:x.status||'In Progress', reason:(cf.reason||'').trim() } : null,
      carryForwards:[...(x.carryForwards||[]), { from:x.deadline||'', to:cf.date, by:who, at, reason:(cf.reason||'').trim() }],
      remarks:[...(x.remarks||[]), { id:S.uid('RMK'), text:`Carried forward from ${x.deadline||'no date'} to ${cf.date}${(cf.reason||'').trim() ? ` — ${(cf.reason||'').trim()}` : ''}`, by:who, at }] });
    if(cf.stId) mutSt(cf.phId, cf.msId, cf.stId, apply); else mutMs(cf.phId, cf.msId, apply);
    const label = cf.level==='subtask' ? 'Sub Task' : 'Milestone';
    logPhase(`Carried forward ${label.toLowerCase()} "${it.name}" from ${it.deadline||'no date'} to ${cf.date}`);
    notifyProject({ level:cf.level, itemName:it.name, phaseName:ph.name, phaseId:ph.id, msId:ms.id, stId:cf.stId, type:'Carry Forwarded', priority:'normal',
      message:`${label} "${it.name}" in phase "${ph.name}" was carried forward by ${who} from ${it.deadline||'no date'} to ${cf.date}${(cf.reason||'').trim() ? ` — ${(cf.reason||'').trim()}` : ''}.${needsApproval ? ' Awaiting L2/L1 approval.' : ''}` });
    setCf(null);
  };
  // L1/L2 decision on a carry-forward made by someone below them. Approve keeps the new date; Reject puts the
  // item back to its previous status and date.
  const canDecideCarry = !readOnly && (actor==='L1' || actor==='L2');
  // "No" needs a reason: it is saved as a remark on the task and shown as a red notice on the item.
  const [cfReject, setCfReject] = useState<any>(null); // { id, text }
  const decideCarry = (level, phId, msId, stId, ok: boolean, note = '') => {
    const ph = phases.find(p=>p.id===phId); const ms = ph && ph.milestones.find(m=>m.id===msId); const it = stId ? (ms && (ms.subtasks||[]).find(x=>x.id===stId)) : ms;
    if(!it || !S.carryNeedsApproval(it, roster)) return;
    if(!ok && !note.trim()) return;
    const who = myProfile?.name || myEmail; const at = new Date().toISOString(); const ca = S.carryRequest(it); const why = note.trim();
    const fn = (x) => {
      const done = { ...ca, state: ok?'Approved':'Rejected', decidedBy:who, decidedLevel:actor, decidedAt:at, note:why };
      if(ok) return { ...x, carryApproval:done, remarks:[...(x.remarks||[]), { id:S.uid('RMK'), text:`Carry forward to ${ca.to} approved by ${who} (${actor})`, by:who, at }] };
      const back = ['Completed','Implemented','Carry Forwarded'].includes(ca.prevStatus) ? 'In Progress' : ca.prevStatus;
      return { ...S.applyStatus(x, back, level, actor), deadline: ca.from || x.deadline, statusAlert:null, carryApproval:done,
        carryForwards:(x.carryForwards||[]).slice(0,-1),
        remarks:[...(x.remarks||[]), { id:S.uid('RMK'), text:`Carry forward to ${ca.to} NOT approved by ${who} (${actor}) — ${why}. Back to ${back}, deadline ${ca.from||'unchanged'}.`, by:who, at }] };
    };
    if(stId) mutSt(phId, msId, stId, fn); else mutMs(phId, msId, fn);
    setCfReject(null);
    const label = level==='subtask' ? 'Sub Task' : 'Milestone';
    logPhase(`${ok?'Approved':'Rejected'} carry forward of ${label.toLowerCase()} "${it.name}" to ${ca.to}${ok?'':` — ${why}`}`);
    notifyProject({ level, itemName:it.name, phaseName:ph.name, phaseId:ph.id, msId, stId, type:'Carry Forwarded', priority:'normal',
      message:`Carry forward of ${label.toLowerCase()} "${it.name}" to ${ca.to} was ${ok?'approved':'NOT approved'} by ${who} (${actor})${ok?'':` — ${why}`}.` });
  };
  const dismissCarryNotice = (phId, msId, stId) => { const fn = (x) => ({...x, carryApproval:null}); if(stId) mutSt(phId, msId, stId, fn); else mutMs(phId, msId, fn); };
  // Plain function (not a component) so the reason box keeps focus while typing.
  const carryBar = (item, level, phId, msId, stId?) => {
    const rejected = item.carryApproval?.state==='Rejected' && item.status!=='Carry Forwarded';
    if(rejected){
      const ca = item.carryApproval;
      return (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 w-full">
          <span className="text-red-700"><b>Carry forward not approved</b> — {ca.decidedBy}{ca.decidedLevel?` (${ca.decidedLevel})`:''} did not approve the move to {ca.to}{ca.note?`: “${ca.note}”`:''}. Deadline stays {ca.from||'as before'}.</span>
          {!readOnly && <button onClick={()=>dismissCarryNotice(phId,msId,stId)} className="px-2 py-0.5 rounded bg-white border border-red-200 text-red-600 hover:bg-red-100">Dismiss</button>}
        </div>
      );
    }
    if(!S.carryNeedsApproval(item, roster)) return null;
    const ca = S.carryRequest(item); const key = item.id;
    return (
      <div className="flex items-center gap-2 flex-wrap text-xs bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5 w-full">
        <span className="text-sky-800">Carry forward {ca.from?`from ${ca.from} `:''}to <b>{ca.to}</b> by {ca.by||'a teammate'}{ca.byLevel?` (${ca.byLevel})`:''} — approve?</span>
        {canDecideCarry && (cfReject?.id===key ? (
          <>
            <input autoFocus value={cfReject.text} onChange={e=>setCfReject({id:key,text:e.target.value})} placeholder="Reason for No (saved as a remark)" className="flex-1 min-w-[180px] border border-red-200 rounded px-2 py-1 text-xs focus:outline-none"/>
            <button disabled={!cfReject.text.trim()} onClick={()=>decideCarry(level,phId,msId,stId,false,cfReject.text)} className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white disabled:opacity-40">Confirm No</button>
            <button onClick={()=>setCfReject(null)} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600">Back</button>
          </>
        ) : (
          <>
            <button onClick={()=>decideCarry(level,phId,msId,stId,true)} className="px-3 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-medium">Yes</button>
            <button onClick={()=>setCfReject({id:key,text:''})} className="px-3 py-0.5 rounded bg-white border border-red-300 text-red-600 hover:bg-red-50 font-medium">No</button>
          </>
        ))}
      </div>
    );
  };

  const isTagged = (item, level) => (item.assignees||[]).some(nm=>{ const r=roster.find((x:any)=>x.name===nm); return r && r.level===level; });

  const inpFor = (lvl) => `border border-slate-200 rounded px-2 py-1 text-xs focus:outline-none ${S.LEVEL[lvl].focus}`;
  const pickableStatuses = (level, ms) => {
    // "Implemented" is reached only via the dedicated escalation button below, never picked here.
    let opts = ITEM_STATUS_OPTS.filter(o=>o!=='Implemented');
    if(level==='milestone' && !S.subtasksReady(ms)) opts = opts.filter(o=>o!=='Completed');
    return opts;
  };

  // Reporting-officer status-change alert: a blinking triangle shown on a Phase/Milestone/Sub Task
  // whenever an L1/L2/L3 member puts it On Hold, or sends it back as Rework/Rejected during review
  // -- the rest of the team needs a persistent, at-a-glance cue that something needs attention, not
  // just a one-off notification-bell entry they may have missed. Stored as item.statusAlert
  // ({status, by, at} | null) directly on the phase/milestone/sub task object, so it rides along in
  // the same phase_trees jsonb blob as everything else here -- no schema change needed. It auto-
  // clears the moment that item's status changes again by anyone (every status-setting function
  // below either re-sets it or explicitly nulls it out), or can be dismissed early by clicking it.
  const StatusAlertIcon = ({item, onClear}: any) => {
    if(!item.statusAlert) return null;
    return (
      <span onClick={e=>{e.stopPropagation(); onClear();}} title={`Reporting officer changed status to "${item.statusAlert.status}" — click to dismiss`} className="relative inline-flex items-center justify-center shrink-0 cursor-pointer w-3.5 h-3.5">
        <span className="absolute inset-0 rounded-full bg-red-400 opacity-75 animate-ping"></span>
        <S.Icon name="info" className="relative w-3.5 h-3.5 text-red-600"/>
      </span>
    );
  };
  const clearPhaseAlert = (phId) => mutPhase(phId, x => ({...x, statusAlert:null}));
  const clearMsAlert = (phId, msId) => mutMs(phId, msId, m => ({...m, statusAlert:null}));
  const clearStAlert = (phId, msId, stId) => mutSt(phId, msId, stId, s => ({...s, statusAlert:null}));

  // Remark alert: a red message-bubble beacon on a Milestone/Sub Task whenever anyone -- a teammate
  // here in Phase Management, or a client posting from the Client Portal -- adds a remark. Same
  // item.remarkAlert-riding-the-jsonb-blob pattern as statusAlert above, but always manual-dismiss
  // only (see addMsRemark/addStRemark above and Portal.tsx's postRemark -- none of them ever auto-clear it).
  const RemarkAlertIcon = ({item, onClear}: any) => {
    if(!item.remarkAlert) return null;
    return (
      <span onClick={e=>{e.stopPropagation(); onClear();}} title={`${item.remarkAlert.by} added a remark — click to dismiss`} className="relative inline-flex items-center justify-center shrink-0 cursor-pointer w-3.5 h-3.5">
        <span className="absolute inset-0 rounded-full bg-red-400 opacity-75 animate-ping"></span>
        <S.Icon name="message" className="relative w-3.5 h-3.5 text-red-600"/>
      </span>
    );
  };
  const clearMsRemarkAlert = (phId, msId) => mutMs(phId, msId, m => ({...m, remarkAlert:null}));
  const clearStRemarkAlert = (phId, msId, stId) => mutSt(phId, msId, stId, s => ({...s, remarkAlert:null}));

  // Reusable status control for a milestone/sub task row
  const StatusControl = ({item, onChange, level, ms}: any) => {
    // Read-only badges show the milestone's derived status (auto "In Progress" once any sub task is
    // active) — the editable dropdown below still shows/edits the real stored value.
    const displayStatus = level==='milestone' ? S.derivedMilestoneStatus(item) : item.status;
    if(item.review) return <S.Badge cls={S.statusColor(item.status)}>{item.status}</S.Badge>;
    const locked = S.isApproved(item);
    // Sub tasks: anyone can mark progress/completion — who does it decides whether it still needs
    // review (see S.applyStatus). Milestones stay restricted to tagged assignees, same as before.
    // A read-only Guest teammate never gets an editable control, regardless of tagging.
    const canEdit = !readOnly && ((locked || item.status==='Implemented') ? actor==='L1' : (level==='subtask' ? true : isTagged(item, actor)));
    if(!canEdit) return <S.Badge cls={S.statusColor(displayStatus)}>{displayStatus}</S.Badge>;
    // An Implemented item must show as Implemented (it isn't a normally-pickable status, so add it for display); only
    // L1 can move it to something else.
    const opts = item.status==='Implemented' ? ['Implemented', ...pickableStatuses(level, ms)] : pickableStatuses(level, ms);
    return (
      <select className={inpFor(level)} value={item.status} onChange={e=>onChange(e.target.value)}>
        {opts.map(o=><option key={o}>{o}</option>)}
      </select>
    );
  };
  // ---- selection state for the split-view layout: a phase rail on the left, that phase's
  // milestones in the middle, and a detail panel on the right. Selecting a phase clears the
  // milestone selection (so the right panel falls back to showing the phase's own details);
  // selecting a milestone shows that milestone's detail + sub task checklist instead. ----
  const [selectedPhaseId, setSelectedPhaseId] = useState(null);
  const [selectedMsId, setSelectedMsId] = useState(null);
  const selPhase = phases.find(p=>p.id===selectedPhaseId) || phases[0] || null;
  const selMs = selPhase ? (selPhase.milestones||[]).find(m=>m.id===selectedMsId) || null : null;
  const selectPhase = (ph) => { setSelectedPhaseId(ph.id); setSelectedMsId(null); };
  // Sub task detail modal — {phId, msId, stId} of whichever sub task was clicked to expand, or null
  // when closed. Re-looked-up from `phases` on every render (not a stale snapshot) so live edits
  // made elsewhere (or via realtime sync from another user) show up immediately while it's open.
  const [detailStIds, setDetailStIds] = useState<{phId:string, msId:string, stId:string}|null>(null);
  const detailPh = detailStIds ? phases.find(p=>p.id===detailStIds.phId) : null;
  const detailMs = detailPh ? (detailPh.milestones||[]).find(m=>m.id===detailStIds!.msId) : null;
  const detailSt = detailMs ? (detailMs.subtasks||[]).find(s=>s.id===detailStIds!.stId) : null;
  const [remarkDraft, setRemarkDraft] = useState('');
  React.useEffect(() => { setRemarkDraft(''); }, [detailStIds]);
  const [msRemarkDraft, setMsRemarkDraft] = useState('');
  React.useEffect(() => { setMsRemarkDraft(''); }, [selectedMsId]);

  // Deep link from the Dashboard's Approval Bottlenecks widget (and its KPI/Decisions-Needed
  // echoes) — router state carries which project/phase/milestone/sub task was clicked, so it opens
  // straight to that item instead of dropping the user on whatever project happened to load first.
  // Keyed on location.key (not just mount) so clicking a second bottleneck while already on this
  // screen re-jumps instead of being a no-op.
  React.useEffect(() => {
    const deepLink: any = location.state;
    if (!deepLink || !deepLink.projectId) return;
    setActiveProj(deepLink.projectId);
    setSelectedPhaseId(deepLink.phaseId || null);
    setSelectedMsId(deepLink.msId || null);
    if (deepLink.stId && deepLink.phaseId && deepLink.msId) {
      setDetailStIds({ phId: deepLink.phaseId, msId: deepLink.msId, stId: deepLink.stId });
    } else {
      setDetailStIds(null);
    }
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const dotColor = (s) => ({
    'Not Started':'bg-slate-300','Yet to Start':'bg-slate-300','In Progress':'bg-brand-500','On Hold':'bg-amber-400',
    'Completed':'bg-emerald-500','Implemented':'bg-violet-500','Dropped':'bg-red-400','Terminated':'bg-red-500'
  }[s] || 'bg-slate-300');
  const ringColor = (s) => ({
    'Not Started':'bg-slate-100 text-slate-400','Yet to Start':'bg-slate-100 text-slate-400','In Progress':'bg-brand-100 text-brand-700','On Hold':'bg-amber-100 text-amber-700',
    'Completed':'bg-emerald-100 text-emerald-700','Implemented':'bg-violet-100 text-violet-700','Dropped':'bg-red-100 text-red-700','Terminated':'bg-red-100 text-red-700'
  }[s] || 'bg-slate-100 text-slate-400');
  // Hex twin of dotColor, for the conic-gradient progress ring around each phase number (CSS can't read a Tailwind class name).
  const ringHex = (s) => ({
    'Not Started':'#cbd5e1','Yet to Start':'#cbd5e1','In Progress':'#3b5bdb','On Hold':'#fbbf24',
    'Completed':'#10b981','Implemented':'#8b5cf6','Dropped':'#f87171','Terminated':'#ef4444'
  }[s] || '#94a3b8');

  // "Needs your action" — only phase/milestone/sub task items the CURRENT actor can act on AND that
  // are actually urgent (overdue, or due within the next 2 days). Previously this listed every
  // untouched/awaiting-review item regardless of deadline, which buried the handful that actually
  // needed attention today under everything due next month too.
  const daysUntil = (d) => d ? Math.floor((new Date(d).getTime() - new Date(S.TODAY_ISO).getTime())/86400000) : null;
  const isUrgent = (d) => { const n = daysUntil(d); return n!==null && n<=3; }; // overdue (negative) or due within 3 days
  const msApproverLevel = S.approverLevelFor('milestone', projMeta);
  const stApproverLevel = S.approverLevelFor('subtask', projMeta);
  // Previously this whole block was skipped for actor==='L1', which meant L1 (the usual required
  // approver for milestones/phases — see S.approverLevelFor) never saw their own pending approvals
  // or Implemented sign-offs surface here, even though S.myPendingApprovals (Dashboard's equivalent
  // cross-project queue) never had that restriction. L1 can act on everything any other level can —
  // dropping the exclusion just lets L1's own approvals show up like everyone else's.
  const myActionItems = [];
  if(!readOnly){
    phases.forEach(ph=>{
      ph.milestones.forEach(ms=>{
        if(!S.isApproved(ms) && !ms.review && isTagged(ms, actor) && isUrgent(ms.deadline)) myActionItems.push({ ph, ms, label:`Update status — ${ms.name}` });
        if(actor===msApproverLevel && ms.review && ms.review!=='Implemented Review' && isUrgent(ms.deadline)) myActionItems.push({ ph, ms, label:`Approve milestone — ${ms.name}` });
        if(ms.review==='Implemented Review' && !ms.headApprovedImpl && (ms.implChain||[])[0]===actor && isUrgent(ms.deadline)) myActionItems.push({ ph, ms, label:`Approve Implemented — ${ms.name}` });
        if(canDecideCarry && S.carryNeedsApproval(ms, roster)) myActionItems.push({ ph, ms, label:`Approve carry forward — ${ms.name}` });
        (ms.subtasks||[]).forEach(s=>{
          if(canDecideCarry && S.carryNeedsApproval(s, roster)) myActionItems.push({ ph, ms, st:s, carry:true, label:`Approve carry forward — ${s.name}` });
          if(!S.isApproved(s) && !s.review && isTagged(s, actor) && isUrgent(s.deadline)) myActionItems.push({ ph, ms, st:s, label:`Update status — ${s.name}` });
          if(actor===stApproverLevel && s.review && s.review!=='Implemented Review' && isUrgent(s.deadline)) myActionItems.push({ ph, ms, st:s, label:`Approve sub task — ${s.name}` });
          if(s.review==='Implemented Review' && !s.headApprovedImpl && (s.implChain||[])[0]===actor && isUrgent(s.deadline)) myActionItems.push({ ph, ms, st:s, label:`Approve Implemented — ${s.name}` });
        });
      });
      if(actor===phaseApproverLevel && S.phaseMilestonesReady(ph) && !ph.headConfirmedComplete && !ph.onHold && isUrgent(ph.end)) myActionItems.push({ ph, label:`Confirm phase complete — ${ph.name}` });
    });
  }
  const jumpTo = (a) => { setSelectedPhaseId(a.ph.id); setSelectedMsId(a.ms ? a.ms.id : null); setActionOpen(false); if(a.carry && a.st) setDetailStIds({ phId:a.ph.id, msId:a.ms.id, stId:a.st.id }); };
  const [actionOpen, setActionOpen] = useState(false);

  // ---- Client Remarks: every un-dismissed remark the client has posted on this project ----
  const remarksOf = (item, phId, msId, stId?) => CR.mergeRemarks(item, notifications, activeProj, phId, msId, stId);
  const clientRemarkRows = CR.openClientRemarks(phases, notifications, activeProj);
  const [remarksOpen, setRemarksOpen] = useState(false);
  const dismissClientRemark = (r) => {
    const add = (x) => ({...x, crDismissed:[...(x.crDismissed||[]), r.id]});
    if(r.st) mutSt(r.phase.id, r.ms.id, r.st.id, add); else mutMs(r.phase.id, r.ms.id, add);
    logPhase(`Dismissed a client remark on ${r.level.toLowerCase()} "${r.itemName}"`);
  };
  const openClientRemark = (r) => {
    setSelectedPhaseId(r.phase.id); setSelectedMsId(r.ms.id); setRemarksOpen(false);
    if(r.st) setDetailStIds({ phId:r.phase.id, msId:r.ms.id, stId:r.st.id });
  };

  return (
    <div>
      {docErr && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{docErr}</div>}
      {isTerminatedProj && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3 flex items-center gap-1.5">
          <S.Icon name="lock" className="w-3.5 h-3.5"/>
          This project is Terminated — kept here for reference only. Everything is frozen and it no longer sends notifications.
        </div>
      )}
      {S.isProjectFrozen(projMeta) && (
        <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3 flex items-center gap-1.5">
          <S.Icon name="lock" className="w-3.5 h-3.5"/>
          This project is On Hold — Phase Management is frozen. Only a Super Admin can resume the project (Project Master) to re-enable editing.
        </div>
      )}
      <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
        <S.SectionTitle sub="Per-project phases → milestones → sub tasks. Sub Tasks are approved up to L2, Milestones & Phases need L1, and the Implemented escalation walks every level on this project's team up to L1 before the Client Owner signs off in the Client Portal.">Phase Management</S.SectionTitle>
        {!readOnly && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Acting as:</span>
          {canSwitchActor ? (
            <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 text-xs">
              {presentLevels.length===0 && <span className="px-2.5 py-1 text-slate-400">No leveled team on this project yet</span>}
              {presentLevels.map(a=>{
                const desig = S.designationForLevel(a, admin);
                return (
                  <button key={a} onClick={()=>setActor(a)} className={`relative px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${actor===a?'bg-white text-brand-700 shadow-sm':'text-slate-500'}`}>
                    {a}{desig?` · ${desig}`:''}
                  </button>
                );
              })}
            </div>
          ) : (
            // Locked to the signed-in account's real level on this project -- no switcher, so there's
            // no way to act with a higher tier's approval rights than the account actually holds.
            <span className="relative text-xs font-medium text-brand-700 bg-brand-50 border border-brand-200 rounded-lg px-2.5 py-1 whitespace-nowrap">
              {actor}{S.designationForLevel(actor, admin) ? ` · ${S.designationForLevel(actor, admin)}` : ''}
            </span>
          )}
        </div>
        )}
      </div>

      {/* Needs your action — collapsed by default; click to expand the list. Replaces a stack of
          separate banners with one compact, on-demand summary. */}
      <S.Card className={`dash-rise mb-4 overflow-hidden ${myActionItems.length>0?'border-amber-200':''}`}>
        <button onClick={()=>setActionOpen(o=>!o)} className={`w-full flex items-center gap-2 px-4 py-3 text-left ${myActionItems.length>0?'bg-amber-50/40':''}`}>
          <span className={`text-slate-400 text-xs w-3 shrink-0 inline-block transition-transform duration-200 ${actionOpen?'rotate-90':''}`}>▶</span>
          <span className="font-semibold text-slate-800">Needs your action</span>
          {myActionItems.length>0 && <S.Badge key={myActionItems.length} cls="bg-amber-100 text-amber-700 badge-pop">{myActionItems.length}</S.Badge>}
          {!actionOpen && (
            <span className="text-xs text-slate-400 truncate ml-1">
              {myActionItems.length===0 ? '— nothing waiting on you' : `— ${myActionItems[0].label}${myActionItems.length>1?` +${myActionItems.length-1} more`:''}`}
            </span>
          )}
        </button>
        {actionOpen && (
          <div className="px-4 pb-4 feed-swap">
            {myActionItems.length===0 ? (
              <div className="text-sm text-slate-400">{actor==='L1' ? 'Nothing needs your action — you can still re-open any approved item if needed.' : 'Nothing is waiting on you right now.'}</div>
            ) : (
              <div className="space-y-1.5">
                {myActionItems.map((a,i)=>(
                  <button key={i} onClick={()=>jumpTo(a)} style={{['--i' as any]: i}} className="msg-in w-full flex items-center justify-between gap-2 text-sm bg-white hover:bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-left">
                    <span className="text-slate-700 truncate">{a.label}</span>
                    <span className="text-xs text-amber-600 whitespace-nowrap">Go →</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </S.Card>

      {/* Client Remarks — same model as "Needs your action": collapsed summary, click to expand. Each remark the
          client has posted on this project stays here until someone dismisses it (Dismiss hides it from this list
          only -- the remark itself stays in the task's own Remarks log). */}
      <S.Card className={`dash-rise mb-4 overflow-hidden ${clientRemarkRows.length>0?'border-blue-200':''}`}>
        <button onClick={()=>setRemarksOpen(o=>!o)} className={`w-full flex items-center gap-2 px-4 py-3 text-left ${clientRemarkRows.length>0?'bg-blue-50/40':''}`}>
          <span className={`text-slate-400 text-xs w-3 shrink-0 inline-block transition-transform duration-200 ${remarksOpen?'rotate-90':''}`}>▶</span>
          <span className="font-semibold text-slate-800">Client Remarks</span>
          {clientRemarkRows.length>0 && <S.Badge key={clientRemarkRows.length} cls="bg-blue-100 text-blue-700 badge-pop">{clientRemarkRows.length}</S.Badge>}
          {!remarksOpen && (
            <span className="text-xs text-slate-400 truncate ml-1">
              {clientRemarkRows.length===0 ? '— no open client remarks' : `— ${clientRemarkRows[0].itemName}: “${clientRemarkRows[0].text}”${clientRemarkRows.length>1?` +${clientRemarkRows.length-1} more`:''}`}
            </span>
          )}
        </button>
        {remarksOpen && (
          <div className="px-4 pb-4 feed-swap">
            {clientRemarkRows.length===0 ? (
              <div className="text-sm text-slate-400">No open client remarks on this project.</div>
            ) : (
              <div className="space-y-1.5">
                {clientRemarkRows.map((r,i)=>(
                  <div key={r.key} style={{['--i' as any]: i}} className="msg-in flex items-start gap-3 bg-white border border-blue-200 rounded-lg px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-600">{r.kind==='change-request'?'Requested changes':'Client remark'}</span>
                        <span className="text-xs text-slate-500 truncate">{r.level} · {r.itemName} · {r.phase.name}</span>
                      </div>
                      <div className="text-sm text-slate-700 whitespace-pre-wrap break-words mt-0.5">{r.text}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{r.by}{r.at ? ` · ${new Date(r.at).toLocaleString('en-US',{dateStyle:'medium', timeStyle:'short'})}` : ''}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <button onClick={()=>openClientRemark(r)} className="text-xs text-blue-600 hover:text-blue-700 whitespace-nowrap">Open →</button>
                      {!readOnly && <button onClick={()=>dismissClientRemark(r)} className="text-xs text-slate-400 hover:text-red-500 whitespace-nowrap">Dismiss</button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </S.Card>

      {/* Project tabs */}
      <div className="flex gap-1 border-b border-slate-200 mb-3 overflow-x-auto">
        {projects.map(p=>(
          <button key={p.id} onClick={()=>setActiveProj(p.id)}
            className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${activeProj===p.id?'border-violet-500 text-violet-700 font-medium':'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {p.name}{S.isProjectTerminated(p) && <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">Terminated</span>}
          </button>
        ))}
      </div>

      {/* Project team — only these people can be tagged as assignees below */}
      <div className="mb-4 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mr-1">Project Team</span>
        {roster.map(r=>(
          <span key={r.name+r.level} className="text-[11px] rounded-full px-2 py-0.5 bg-slate-200 text-slate-600">
            {r.name} <span className="opacity-70">· {r.label}</span>
          </span>
        ))}
      </div>

      <div className="flex justify-between items-center mb-3">
        <div className="text-xs text-slate-400">{phases.length} phase(s) · {phases.reduce((a,p)=>a+p.milestones.length,0)} milestone(s)</div>
        {!readOnly && <button onClick={addPhase} className={`${S.LEVEL.phase.solid} text-white text-sm px-3 py-1.5 rounded-lg`}>+ Add Phase</button>}
      </div>

      {phases.length===0 ? (
        <S.Card className="p-8 text-center text-sm text-slate-400">No phases for this project yet. Click “+ Add Phase”.</S.Card>
      ) : (
      <div className="flex gap-3 overflow-x-auto pb-1" style={{alignItems:'flex-start'}}>
        {/* Phase rail — timeline of numbered phase cards; click a phase to browse its milestones */}
        <S.Card className="dash-rise p-2.5 w-64 shrink-0 space-y-1.5">
          {phases.map((ph, pi)=>{
            const status = S.derivedPhaseStatus(ph);
            const msDone = ph.milestones.filter(S.isApproved).length;
            const pct = ph.milestones.length ? Math.round(msDone/ph.milestones.length*100) : 0;
            const isSel = selPhase && selPhase.id===ph.id;
            return (
              <button key={ph.id} onClick={()=>selectPhase(ph)} style={{['--i' as any]: pi}}
                className={`row-slide lift w-full flex items-start gap-2.5 text-left px-2.5 py-2.5 rounded-xl border ${isSel?'border-brand-300 bg-brand-50':'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
                <span className="prog-ring w-9 h-9 rounded-full p-[3px] shrink-0" style={{['--p' as any]: pct, ['--c' as any]: ringHex(status), ['--i' as any]: pi}}><span className={`w-full h-full rounded-full flex items-center justify-center text-[11px] font-semibold ${ringColor(status)}`}>{pi+1}</span></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className={`block text-sm truncate ${isSel?'font-medium text-brand-700':'text-slate-700'}`}>{ph.name || 'Untitled phase'}</span>
                    {ph.onHold && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor('On Hold')}`}></span>}
                    <StatusAlertIcon item={ph} onClear={()=>clearPhaseAlert(ph.id)}/>
                  </span>
                  <span className="block text-[11px] text-slate-400 truncate mt-0.5">{msDone}/{ph.milestones.length} milestones done{ph.onHold?' · on hold':''}</span>
                  <span className="block h-1 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                    <span className={`block h-full bar-grow transition-[width] duration-700 ${pct>0&&pct<100?'bar-sheen':''} ${dotColor(status)}`} style={{width:`${pct}%`, ['--i' as any]: pi}}></span>
                  </span>
                </span>
              </button>
            );
          })}
        </S.Card>

        {/* Milestone list — scoped to the selected phase only */}
        <S.Card style={{['--i' as any]: 1}} className="dash-rise p-3 w-72 shrink-0">
          {selPhase ? (<>
            <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-slate-100">
              <span className="text-xs font-semibold text-brand-700 uppercase tracking-wide truncate">{selPhase.name}</span>
              {/* A completed/locked phase still allows new milestones to be added at any time — only
                  deletion is restricted (to Admin/Super Admin, see canDelete above). The lock icon is
                  informational (this phase was marked complete), it no longer disables adding. */}
              <span className="flex items-center gap-2 shrink-0">
                {selPhase.headConfirmedComplete && <span className="text-[10px] text-emerald-600 whitespace-nowrap inline-flex items-center gap-1"><S.Icon name="lock" className="w-3 h-3"/> locked</span>}
                {!readOnly && <button onClick={()=>addMs(selPhase.id)} className="text-xs text-brand-600 hover:text-brand-700 whitespace-nowrap font-medium">+ Add</button>}
              </span>
            </div>
            <div key={selPhase.id} className="space-y-1.5">
              {selPhase.milestones.map((ms, mi)=>{
                const msOverdue = S.isOverdue(ms);
                const subReady = S.subtasksReady(ms);
                const isSel = selMs && selMs.id===ms.id;
                const msStatus = ms.review || S.derivedMilestoneStatus(ms);
                return (
                  <button key={ms.id} onClick={()=>setSelectedMsId(ms.id)} style={{['--i' as any]: mi}}
                    className={`row-slide lift w-full text-left px-3 py-2.5 rounded-xl border-l-[3px] border ${isSel?'border-l-brand-500 border-brand-200 bg-brand-50':`border-l-transparent border-slate-200 hover:bg-slate-50`} ${msOverdue?'bg-red-50/40':''}`}>
                    <div className={`flex items-center gap-1.5 text-sm truncate ${isSel?'font-medium text-brand-700':'text-slate-700'}`}><span className="truncate">{ms.name || 'Untitled milestone'}</span><StatusAlertIcon item={ms} onClear={()=>clearMsAlert(selPhase.id,ms.id)}/><RemarkAlertIcon item={ms} onClear={()=>clearMsRemarkAlert(selPhase.id,ms.id)}/></div>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className={`text-[11px] whitespace-nowrap inline-flex items-center gap-1 ${msOverdue?'text-red-500 font-medium':'text-slate-400'}`}>{msOverdue && <S.Icon name="alert" className="w-3 h-3"/>}{msOverdue?'overdue':`due ${ms.deadline||'—'}`}</span>
                      <S.Badge key={msStatus} cls={`${S.statusColor(msStatus)} badge-pop`}>{msStatus}</S.Badge>
                    </div>
                    {ms.subtasks.length>0 && <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5"><span className="flex-1 h-[3px] bg-slate-100 rounded-full overflow-hidden max-w-[60px]"><span className="block h-full bg-brand-400 bar-grow transition-[width] duration-700" style={{width:`${Math.round(ms.subtasks.filter(S.isApproved).length/ms.subtasks.length*100)}%`}}></span></span>{ms.subtasks.filter(S.isApproved).length}/{ms.subtasks.length}{!subReady?' · pending':''}</div>}
                  </button>
                );
              })}
              {selPhase.milestones.length===0 && <div className="text-xs text-slate-400 py-1">No milestones yet — add one.</div>}
            </div>
          </>) : <div className="text-xs text-slate-400">Select a phase to see its milestones.</div>}
        </S.Card>

        {/* Detail panel — shows the selected milestone, or the phase itself if none is selected */}
        <S.Card key={selMs?selMs.id:(selPhase?selPhase.id:'none')} className="feed-swap p-4 flex-1 min-w-[300px]">
          {selMs ? (() => {
            const ms = selMs, ph = selPhase;
            const msLocked = S.isApproved(ms); const msDis = readOnly || (msLocked && actor!=='L1'); const msOverdue = S.isOverdue(ms); const subReady = S.subtasksReady(ms);
            return (
              <div>
                <button onClick={()=>setSelectedMsId(null)} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-brand-600 mb-3">← {ph.name}</button>
                <div className="rounded-xl bg-amber-50/60 border border-amber-100 p-3 mb-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1 min-w-[180px]">
                      <label className="text-[10px] text-slate-400">Milestone name</label>
                      <div className="flex items-center gap-1.5">
                        <input className={inpFor('milestone')+" font-medium"} value={ms.name} disabled={msDis} onChange={e=>mutMs(ph.id,ms.id,m=>({...m,name:e.target.value}))} placeholder="Milestone"/>
                        <StatusAlertIcon item={ms} onClear={()=>clearMsAlert(ph.id,ms.id)}/>
                        <RemarkAlertIcon item={ms} onClear={()=>clearMsRemarkAlert(ph.id,ms.id)}/>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Deadline {deadlineLocked(ms.deadline) && <span title="Locked — only Admin/Super Admin can change a deadline once set" className="inline-flex align-text-bottom"><S.Icon name="lock" className="w-2.5 h-2.5"/></span>}</label>
                      <input type="date" min={minSelectableDate} className={inpFor('milestone')+(msOverdue?" border-red-400 text-red-600":"")} value={ms.deadline} disabled={msDis || deadlineLocked(ms.deadline)} onChange={e=>mutMs(ph.id,ms.id,m=>({...m,deadline:e.target.value}))}/>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Actual date</label>
                      <span className="text-xs text-slate-600 py-1.5 inline-block">{S.itemDoneDate(ms) || '—'}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Documents</label>
                      <S.DocsChips docs={ms.docs} disabled={msDis} onAttach={files=>attachMsDocs(ph.id,ms.id,files)} onRemove={i=>removeMsDoc(ph.id,ms.id,i)} onDownload={downloadDoc} downloadingId={downloadingDocId}/>
                    </div>
                    {canDelete && <button onClick={()=>removeMs(ph.id,ms.id)} disabled={msDis} className={`text-xs whitespace-nowrap ml-auto ${msDis?'text-slate-300':'text-red-400 hover:text-red-600'}`}>✕ Remove</button>}
                  </div>
                  <div className="mt-2.5">
                    <label className="text-[10px] text-slate-400 block mb-1">Assignees</label>
                    <S.AssigneeChips assignees={ms.assignees} roster={roster} disabled={msDis} accent={S.LEVEL.milestone}
                      onAdd={nm=>addMsAssignee(ph.id,ms.id,nm)} onRemove={nm=>removeMsAssignee(ph.id,ms.id,nm)}/>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap mb-4 pb-4 border-b border-slate-100">
                  <StatusControl item={ms} level="milestone" ms={ms} onChange={val=>setMsStatus(ph.id,ms.id,val)}/>
                  {carryBar(ms,"milestone",ph.id,ms.id)}
                  <S.ApprovalFlow item={ms} actorLevel={readOnly?null:actor} kind="milestone" project={projMeta} admin={admin}
                    onDecide={d=>decideMs(ph,ms,d)}
                    onMarkImplemented={()=>markImplementedMs(ph.id,ms.id)}
                    onChainApprove={()=>chainApproveMs(ph.id,ms.id)}
                    onCancelImpl={()=>cancelImplMs(ph.id,ms.id)}/>
                  {!subReady && !ms.review && !msLocked && <span className="text-[11px] text-amber-600">Complete all sub tasks first</span>}
                </div>

                <div className="mb-4 pb-4 border-b border-slate-100">
                  <label className="text-[10px] text-slate-400 block mb-1.5">Remarks</label>
                  <div className="space-y-2 mb-2 max-h-32 overflow-auto">
                    {remarksOf(ms,ph.id,ms.id).length===0 && <div className="text-xs text-slate-300">No remarks yet.</div>}
                    {remarksOf(ms,ph.id,ms.id).map((r:any)=>(
                      <div key={r.id} className={`rounded-lg px-2.5 py-1.5 ${r.kind==='change-request'?'bg-amber-50 border border-amber-200':'bg-slate-50'}`}>
                        {r.kind==='change-request' && <div className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mb-0.5">Client requested changes</div>}
                        {r.kind==='client' && <div className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide mb-0.5">Client</div>}
                        <div className="text-xs text-slate-700 whitespace-pre-wrap break-words">{r.text}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{r.by} · {new Date(r.at).toLocaleString('en-US',{dateStyle:'medium', timeStyle:'short'})}</div>
                      </div>
                    ))}
                  </div>
                  {!readOnly && (
                    <div className="flex gap-1.5">
                      <input value={msRemarkDraft} onChange={e=>setMsRemarkDraft(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter' && msRemarkDraft.trim()){ addMsRemark(ph.id,ms.id,msRemarkDraft); setMsRemarkDraft(''); } }}
                        placeholder="Add a remark…" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                      <button onClick={()=>{ if(msRemarkDraft.trim()){ addMsRemark(ph.id,ms.id,msRemarkDraft); setMsRemarkDraft(''); } }} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">Add</button>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-semibold text-blue-700 bg-blue-50 rounded-full px-2.5 py-1 uppercase tracking-wide">Sub tasks</span>
                  {/* Adding a sub task is never blocked, even once the milestone is approved/locked —
                      only deletion is restricted (canDelete, Admin/Super Admin only). */}
                  {!readOnly && <button onClick={()=>addSt(ph.id,ms.id)} className="text-xs text-blue-600 hover:text-blue-700 font-medium">+ Add sub task</button>}
                </div>
                <div className={`rounded-xl border border-blue-100 ${S.LEVEL.subtask.tint} divide-y divide-blue-100`}>
                  {S.sortSubtasks(ms.subtasks).map((s, si)=>{ const stLock=S.isApproved(s); const genDis=readOnly||(stLock&&actor!=='L1'); const overdue=S.isOverdue(s); return (
                    <div key={s.id} id={`st-${s.id}`} style={{['--i' as any]: si}} className={`msg-in flex flex-wrap items-center gap-2 px-2 py-2 ${overdue?'bg-red-50':''}`}>
                      {overdue && <span title="Deadline exceeded — not completed" className="text-red-500"><S.Icon name="alert" className="w-3.5 h-3.5"/></span>}
                      <StatusAlertIcon item={s} onClear={()=>clearStAlert(ph.id,ms.id,s.id)}/>
                      <RemarkAlertIcon item={s} onClear={()=>clearStRemarkAlert(ph.id,ms.id,s.id)}/>
                      {/* Opens the full detail modal — view everything, download/upload attachments,
                          add remarks — without disturbing the quick inline fields alongside it. */}
                      <button onClick={()=>setDetailStIds({phId:ph.id, msId:ms.id, stId:s.id})} title="View details" aria-label={`View details for ${s.name || 'sub task'}`} className="text-slate-300 hover:text-brand-600 shrink-0">
                        <S.Icon name="search" className="w-3.5 h-3.5"/>
                      </button>
                      <input className={inpFor('subtask')+" flex-1 min-w-[140px]"+(overdue?" border-red-300":"")} value={s.name} disabled={genDis} onChange={e=>mutSt(ph.id,ms.id,s.id,x=>({...x,name:e.target.value}))} placeholder="Sub task"/>
                      <S.AssigneeChips assignees={s.assignees} roster={roster} disabled={genDis} accent={S.LEVEL.subtask} onAdd={nm=>addStAssignee(ph.id,ms.id,s.id,nm)} onRemove={nm=>removeStAssignee(ph.id,ms.id,s.id,nm)}/>
                      <input type="date" min={minSelectableDate} title={deadlineLocked(s.deadline) ? "Locked — only Admin/Super Admin can change a deadline once set" : undefined} className={inpFor('subtask')+(overdue?" border-red-400 text-red-600":"")} value={s.deadline} disabled={genDis || deadlineLocked(s.deadline)} onChange={e=>mutSt(ph.id,ms.id,s.id,x=>({...x,deadline:e.target.value}))}/>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">done {S.itemDoneDate(s) || '—'}</span>
                      <StatusControl item={s} level="subtask" onChange={val=>setStStatus(ph.id,ms.id,s.id,val)}/>
                      <S.ApprovalFlow item={s} actorLevel={readOnly?null:actor} kind="subtask" project={projMeta} admin={admin}
                        onDecide={d=>decideSt(ph.id,ms.id,s.id,d)}
                        onMarkImplemented={()=>markImplementedSt(ph.id,ms.id,s.id)}
                        onChainApprove={()=>chainApproveSt(ph.id,ms.id,s.id)}
                        onCancelImpl={()=>cancelImplSt(ph.id,ms.id,s.id)}/>
                      <S.DocsChips docs={s.docs} disabled={genDis} onAttach={files=>attachStDocs(ph.id,ms.id,s.id,files)} onRemove={i=>removeStDoc(ph.id,ms.id,s.id,i)} onDownload={downloadDoc} downloadingId={downloadingDocId}/>
                      {canDelete && <button onClick={()=>removeSt(ph.id,ms.id,s.id)} disabled={genDis} className={`${genDis?'text-slate-300':'text-red-400 hover:text-red-600'}`}>✕</button>}
                    </div>
                  );})}
                  {(!ms.subtasks||ms.subtasks.length===0) && <div className="text-xs text-slate-400 px-2 py-2">No sub tasks yet.</div>}
                </div>
              </div>
            );
          })() : selPhase ? (() => {
            const ph = selPhase;
            const status = S.derivedPhaseStatus(ph);
            const ready = S.phaseMilestonesReady(ph);
            const actualEnd = S.phaseActualEnd(ph);
            const duration = S.phaseDurationDays(ph);
            const startLocked = !startEditableBy(ph);
            return (
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-8 h-8 rounded-lg bg-sky-100 text-sky-600 flex items-center justify-center"><S.Icon name="phases" className="w-4 h-4"/></span>
                  <span className="text-sm font-medium text-slate-800">Phase details</span>
                  <S.Badge cls={S.statusColor(status)}>{status}</S.Badge>
                </div>
                <div className="rounded-xl bg-sky-50/50 border border-sky-100 p-3 mb-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1 col-span-2 sm:col-span-1">
                      <label className="text-[10px] text-slate-400">Phase name</label>
                      <input className={inpFor('phase')+" font-medium"} value={ph.name} disabled={readOnly} onChange={e=>mutPhase(ph.id, x=>({...x,name:e.target.value}))} placeholder="Phase name"/>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Owner</label>
                      <span className="text-xs text-slate-600 py-1.5 inline-block" title="Defaults to this project's most senior (L1) team member">{ph.owner || l1Name || '—'}</span>
                    </div>
                    {(() => {
                      // Only earlier phases are offered here, on purpose: it keeps a dependency from
                      // ever pointing forward, which is what lets Gantt.tsx (S.ganttEstimates/
                      // ganttCriticalPath) resolve every phase's schedule in one left-to-right pass
                      // with no cycle checking needed. Left unset (the default for every existing
                      // phase), it implicitly falls back to "the previous phase in this list" -- the
                      // same plain sequential order the Gantt already assumed before this existed.
                      const myIdx = phases.findIndex(p=>p.id===ph.id);
                      if (myIdx<=0) return null;
                      return (
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-slate-400">Depends on</label>
                          <select className={inpFor('phase')} disabled={readOnly}
                            value={ph.dependsOn || ''}
                            onChange={e=>mutPhase(ph.id, x=>({...x, dependsOn: e.target.value || null}))}>
                            <option value="">Previous phase ({phases[myIdx-1].name})</option>
                            {phases.slice(0, myIdx).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                          </select>
                        </div>
                      );
                    })()}
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Start date {startLocked && <span title="Locked — only L2-or-more-senior can change a start date once set" className="inline-flex align-text-bottom"><S.Icon name="lock" className="w-2.5 h-2.5"/></span>}</label>
                      <input type="date" min={minSelectableDate} className={inpFor('phase')} value={ph.start} disabled={readOnly || startLocked} onChange={e=>mutPhase(ph.id, x=>({...x,start:e.target.value}))}/>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Deadline {deadlineLocked(ph.end) && <span title="Locked — only Admin/Super Admin can change a deadline once set" className="inline-flex align-text-bottom"><S.Icon name="lock" className="w-2.5 h-2.5"/></span>}</label>
                      <input type="date" min={minSelectableDate} className={inpFor('phase')} value={ph.end} disabled={readOnly || deadlineLocked(ph.end)} onChange={e=>mutPhase(ph.id, x=>({...x,end:e.target.value}))}/>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Actual completed</label>
                      <span className="text-xs text-slate-600 py-1.5 inline-block">{actualEnd || '—'}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] text-slate-400">Duration</label>
                      <span className="text-xs text-slate-600 py-1.5 inline-block">{duration!=null ? `${duration}d` : '—'}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {!readOnly && S.levelNum(actor)<=2 && !ph.headConfirmedComplete && (
                    <button onClick={()=>toggleHold(ph.id)} className={`text-xs px-2.5 py-1.5 rounded-lg border whitespace-nowrap ${ph.onHold?'border-emerald-300 text-emerald-600 hover:bg-emerald-50':'border-amber-300 text-amber-600 hover:bg-amber-50'}`}>
                      {ph.onHold ? 'Resume' : 'Put on hold'}
                    </button>
                  )}
                  {ready && !ph.headConfirmedComplete && !ph.onHold && (
                    (!readOnly && actor===phaseApproverLevel)
                      ? <button onClick={()=>confirmPhaseComplete(ph)} className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white whitespace-nowrap">Confirm completion</button>
                      : <span className="text-xs text-amber-600 whitespace-nowrap py-1.5">Awaiting {phaseApproverLevel} confirmation</span>
                  )}
                  {canDelete && <button onClick={()=>removePhase(ph.id)} className="text-xs text-red-500 hover:text-red-700 whitespace-nowrap ml-auto">✕ Remove phase</button>}
                </div>
                {ph.headConfirmedComplete && <div className="text-[11px] text-emerald-600 mt-2 flex items-center gap-1"><S.Icon name="lock" className="w-3 h-3"/> Phase complete — milestones locked</div>}
              </div>
            );
          })() : (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 text-slate-300">
              <S.Icon name="phases" className="w-8 h-8 mb-2"/>
              <div className="text-xs text-slate-400">Select a phase from the left to see its details.</div>
            </div>
          )}
        </S.Card>
      </div>
      )}
      {/* Project Insights -- replaces the old static approval-workflow rules blurb (still available
          just below, collapsed, in "How approvals work") with a short, prioritized list computed
          live from THIS project's own phase tree + risks (S.computeProjectInsights). Same
          deterministic rules-engine pattern and card styling as the Dashboard/Reports "AI Insights"
          widget (S.computeInsights/S.AIInsightsList) -- no external AI call, no API key, instant. */}
      <S.Card className="mt-4 p-4 bg-gradient-to-br from-violet-50/60 to-white border border-violet-100">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center"><S.Icon name="sparkle" className="w-4 h-4 text-violet-500"/></span>
          <span className="font-semibold text-slate-800 text-sm">Project Insights</span>
          <span className="text-xs text-slate-400">Computed live from this project's phases, approvals and risks</span>
        </div>
        <S.AIInsightsList insights={projectInsights}/>
      </S.Card>
      <details className="mt-2 text-xs text-slate-500 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
        <summary className="cursor-pointer select-none font-medium text-slate-600">How approvals work</summary>
        <div className="mt-2 space-y-1.5">
          <div>Sub tasks are approved by up to <b className="text-brand-700">L2</b>; once all of a milestone's sub tasks are approved, <b className="text-brand-700">L1</b> approves the milestone; once every milestone is approved, <b className="text-brand-700">L1</b> confirms the phase. (If a level isn't on this project's team, approval simply skips to the next level up.)</div>
          <div><b className="text-brand-700">Implemented</b> — the most important status — walks every level on this project's team from whoever marked it up to <b className="text-brand-700">L1</b>, one approval at a time, then the <b className="text-brand-700">Client Owner</b>'s sign-off in the Client Portal. Approved items lock; only <b className="text-brand-700">L1</b> can re-open them, and only <b className="text-brand-700">L2</b>-or-more-senior can change a phase's start date once it's set.</div>
          <div>Once a deadline is set on a phase, milestone or sub task, only <b className="text-brand-700">Admin</b> or <b className="text-brand-700">Super Admin</b> can change it — anyone else can only set it the first time.</div>
          <div>Anyone other than <b className="text-brand-700">Admin</b>/<b className="text-brand-700">Super Admin</b> can only pick a start date or deadline that is no more than 7 days in the past, on a phase, milestone or sub task.</div>
        </div>
      </details>

      {/* Sub task detail modal — full view + real attachment download/upload + remarks, opened via the
          search-icon button on a sub task row. Reuses the same StatusControl/ApprovalFlow/AssigneeChips/
          DocsChips as the inline row, just laid out with room to breathe and a remarks log underneath. */}
      {detailSt && detailMs && detailPh && (() => {
        const ph = detailPh, ms = detailMs, s = detailSt;
        const stLocked = S.isApproved(s); const stDis = readOnly || (stLocked && actor!=='L1'); const overdue = S.isOverdue(s);
        return (
          <div className="pop-fade fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4" onClick={()=>setDetailStIds(null)}>
            <div className="pop-scale bg-white rounded-xl max-w-lg w-full max-h-[88vh] overflow-auto p-6" onClick={e=>e.stopPropagation()}>
              <div className="flex justify-between items-start mb-1">
                <div className="text-[11px] text-slate-400">{ph.name} → {ms.name}</div>
                <button className="text-slate-400 hover:text-slate-600" onClick={()=>setDetailStIds(null)}>✕</button>
              </div>
              <div className="flex items-center gap-1.5 mb-3">
                <input className={inpFor('subtask')+" font-medium text-sm flex-1"+(overdue?" border-red-300":"")} value={s.name} disabled={stDis} onChange={e=>mutSt(ph.id,ms.id,s.id,x=>({...x,name:e.target.value}))} placeholder="Sub task"/>
                <StatusAlertIcon item={s} onClear={()=>clearStAlert(ph.id,ms.id,s.id)}/>
                <RemarkAlertIcon item={s} onClear={()=>clearStRemarkAlert(ph.id,ms.id,s.id)}/>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-slate-400">Deadline {overdue && <span className="text-red-500">— overdue</span>} {deadlineLocked(s.deadline) && <span title="Locked — only Admin/Super Admin can change a deadline once set" className="inline-flex align-text-bottom"><S.Icon name="lock" className="w-2.5 h-2.5"/></span>}</label>
                  <input type="date" min={minSelectableDate} className={inpFor('subtask')+(overdue?" border-red-400 text-red-600":"")} value={s.deadline} disabled={stDis || deadlineLocked(s.deadline)} onChange={e=>mutSt(ph.id,ms.id,s.id,x=>({...x,deadline:e.target.value}))}/>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-slate-400">Actual date</label>
                  <span className="text-xs text-slate-600 py-1.5 inline-block">{S.itemDoneDate(s) || '—'}</span>
                </div>
              </div>

              <div className="mb-3">
                <label className="text-[10px] text-slate-400 block mb-1">Assignees</label>
                <S.AssigneeChips assignees={s.assignees} roster={roster} disabled={stDis} accent={S.LEVEL.subtask} onAdd={nm=>addStAssignee(ph.id,ms.id,s.id,nm)} onRemove={nm=>removeStAssignee(ph.id,ms.id,s.id,nm)}/>
              </div>

              <div className="flex items-center gap-2 flex-wrap mb-4 pb-4 border-b border-slate-100">
                <StatusControl item={s} level="subtask" onChange={val=>setStStatus(ph.id,ms.id,s.id,val)}/>
                {carryBar(s,"subtask",ph.id,ms.id,s.id)}
                <S.ApprovalFlow item={s} actorLevel={readOnly?null:actor} kind="subtask" project={projMeta} admin={admin}
                  onDecide={d=>decideSt(ph.id,ms.id,s.id,d)}
                  onMarkImplemented={()=>markImplementedSt(ph.id,ms.id,s.id)}
                  onChainApprove={()=>chainApproveSt(ph.id,ms.id,s.id)}
                  onCancelImpl={()=>cancelImplSt(ph.id,ms.id,s.id)}/>
              </div>

              <div className="mb-4">
                <label className="text-[10px] text-slate-400 block mb-1.5">Attachments {docUploading && <span className="text-brand-500">— uploading…</span>}</label>
                {(s.docs||[]).length===0 && <div className="text-xs text-slate-300 mb-1.5">No attachments yet.</div>}
                <div className="space-y-1">
                  {(s.docs||[]).map((d:any,i:number)=>(
                    <div key={d.id||i} className="flex items-center gap-2 bg-slate-50 rounded-lg px-2.5 py-1.5 text-xs">
                      <S.Icon name={downloadingDocId===(d.id||d.path) ? 'refresh' : S.docIcon(d.n)} className={`w-3.5 h-3.5 shrink-0 ${downloadingDocId===(d.id||d.path) ? 'text-brand-500' : S.docIconTone(d.n)}`}/>
                      {d.path ? (
                        <button onClick={()=>downloadDoc(d)} className="flex-1 min-w-0 truncate text-left hover:underline hover:text-brand-700" title="Download">{d.n}</button>
                      ) : (
                        <span className="flex-1 min-w-0 truncate text-slate-400" title="No file on record">{d.n}</span>
                      )}
                      {d.size && <span className="text-[10px] text-slate-400 whitespace-nowrap">{(d.size/1024).toFixed(0)} KB</span>}
                      {d.uploadedAt && <span className="text-[10px] text-slate-400 whitespace-nowrap" title="Upload date">{new Date(d.uploadedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>}
                      {!stDis && <button onClick={()=>removeStDoc(ph.id,ms.id,s.id,i)} className="text-red-400 hover:text-red-600">✕</button>}
                    </div>
                  ))}
                </div>
                {!stDis && (
                  <label className="mt-2 inline-block cursor-pointer text-xs text-brand-600 hover:text-brand-700 border border-dashed border-brand-300 rounded-lg px-2.5 py-1.5">+ Upload attachment
                    <input type="file" multiple accept={S.DOC_ACCEPT} className="hidden" onChange={e=>{attachStDocs(ph.id,ms.id,s.id,e.target.files); e.target.value='';}}/>
                  </label>
                )}
              </div>

              <div>
                <label className="text-[10px] text-slate-400 block mb-1.5">Remarks</label>
                <div className="space-y-2 mb-2 max-h-40 overflow-auto">
                  {remarksOf(s,ph.id,ms.id,s.id).length===0 && <div className="text-xs text-slate-300">No remarks yet.</div>}
                  {remarksOf(s,ph.id,ms.id,s.id).map((r:any)=>(
                    <div key={r.id} className={`rounded-lg px-2.5 py-1.5 ${r.kind==='change-request'?'bg-amber-50 border border-amber-200':'bg-slate-50'}`}>
                      {r.kind==='change-request' && <div className="text-[10px] font-semibold text-amber-700 uppercase tracking-wide mb-0.5">Client requested changes</div>}
                      {r.kind==='client' && <div className="text-[10px] font-semibold text-blue-600 uppercase tracking-wide mb-0.5">Client</div>}
                      <div className="text-xs text-slate-700 whitespace-pre-wrap break-words">{r.text}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">{r.by} · {new Date(r.at).toLocaleString('en-US',{dateStyle:'medium', timeStyle:'short'})}</div>
                    </div>
                  ))}
                </div>
                {!readOnly && (
                  <div className="flex gap-1.5">
                    <input value={remarkDraft} onChange={e=>setRemarkDraft(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter' && remarkDraft.trim()){ addStRemark(ph.id,ms.id,s.id,remarkDraft); setRemarkDraft(''); } }}
                      placeholder="Add a remark…" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                    <button onClick={()=>{ if(remarkDraft.trim()){ addStRemark(ph.id,ms.id,s.id,remarkDraft); setRemarkDraft(''); } }} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">Add</button>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center mt-5 pt-4 border-t border-slate-100">
                {canDelete ? <button onClick={()=>{removeSt(ph.id,ms.id,s.id); setDetailStIds(null);}} disabled={stDis} className={`text-sm ${stDis?'text-slate-300':'text-red-500 hover:text-red-700'}`}>✕ Remove sub task</button> : <span/>}
                <button onClick={()=>setDetailStIds(null)} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Close</button>
              </div>
            </div>
          </div>
        );
      })()}
      {cf && cfItem && (
        <div className="pop-fade fixed inset-0 bg-black/30 flex items-center justify-center z-[60] p-4" onClick={()=>setCf(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-5" onClick={e=>e.stopPropagation()}>
            <div className="flex items-center justify-between mb-1"><div className="font-semibold text-slate-800">Carry forward</div><button className="text-slate-400 hover:text-slate-600" onClick={()=>setCf(null)}>✕</button></div>
            <div className="text-sm text-slate-600">{cf.level==='subtask'?'Sub task':'Milestone'} <b>{cfItem.it.name}</b>{cfItem.it.deadline ? <> is currently due <b>{cfItem.it.deadline}</b>.</> : '.'} Pick the new date it is carried forward to.</div>
            <label className="text-[11px] text-slate-400 block mt-3 mb-1">New date</label>
            <input type="date" min={S.TODAY_ISO} value={cf.date} onChange={e=>setCf({...cf, date:e.target.value})} className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
            <label className="text-[11px] text-slate-400 block mt-3 mb-1">Reason (optional)</label>
            <input value={cf.reason} onChange={e=>setCf({...cf, reason:e.target.value})} placeholder="e.g. Waiting on client data" className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={()=>setCf(null)} className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Cancel</button>
              <button onClick={confirmCarry} disabled={!cf.date || cf.date < S.TODAY_ISO} className="text-sm px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white disabled:opacity-40">Carry forward</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Deliverables here means every Milestone and Sub Task from Phase Management that's due by the
// end of the current month, counting cumulatively from the project's start date — this page is a
// read-only report over that same shared tree, so it inherits the exact same statuses, approval
// rules and "who approved it" facts as Phase Management. Nothing is edited from here.
