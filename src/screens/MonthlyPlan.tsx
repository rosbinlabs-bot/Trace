import React, { useState } from 'react';
import * as S from '../shared';
import * as PW from '../planWindow';
// jsPDF + jspdf-autotable (~445KB together) are dynamically imported inside exportPdf() below,
// not statically here -- a static import made this screen's own chunk 445KB even for the vast
// majority of visits that never click Export PDF. Deferring the fetch to the moment it's actually
// needed keeps navigating to Monthly Plan itself fast; the PDF libraries only load on export.

// Visual model matches a real client-facing monthly plan document (confirmed via mockup, see
// project memory): a printed-page look with two tables --
//   1. Major Objectives -- a short strategic summary for the month, with report due dates
//      in-house and at the client site. Entered by hand; not derived from anything.
//   2. A day-by-day table (Date / Day / Activity / Onsite-Offsite / Status) covering every
//      calendar day of the month, weekends blocked out unless the team explicitly logs something
//      on one. Once the plan is Final (see confirm/approve flow below), no-content days drop out
//      entirely so the document reads as a clean finished deliverable, not a work-in-progress grid.
const cellBase: React.CSSProperties = { border: '1px solid #000', padding: '6px 8px', verticalAlign: 'top', fontSize: 12 };
const headOrange: React.CSSProperties = { ...cellBase, background: '#ED7D31', fontWeight: 'bold', textAlign: 'center' };
const headBlue: React.CSSProperties = { ...cellBase, background: '#BDD7EE', fontWeight: 'bold', textAlign: 'center' };
const plainField: React.CSSProperties = { border: 'none', borderBottom: '1px dotted #bbb', background: 'transparent', fontFamily: 'inherit', fontSize: 12, width: '100%', outline: 'none', padding: 0, color: 'inherit' };

export default function MonthlyPlan(){
  const { projects: allScopedProjects } = React.useContext(S.ProjectsDataContext);
  // Terminated projects are closed out: dropped from this screen's project list, figures and team load.
  const projects = React.useMemo(() => S.liveProjects(allScopedProjects), [allScopedProjects]);
  const { tree } = React.useContext(S.PhaseDataContext);
  const { plan, setPlan } = React.useContext(S.MonthlyPlanDataContext);
  const { role } = React.useContext(S.RoleContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email: myEmail, profile: myProfile } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  // Administration -> Company Settings, not a hardcoded string -- Legal Name first (what the
  // reference-style footer/branding line traditionally shows), falling back to Display Name.
  const companyName = admin?.company?.legalName || admin?.company?.displayName || '';

  // Optional chaining: a project-scoped restricted account (see S.staffVisibleProjects) can have
  // zero visible projects, so projects[0] may be undefined -- projects[0].id would crash the screen.
  const [activeProj, setActiveProj] = useState(projects[0]?.id);
  const projMeta = projects.find((p: any) => p.id === activeProj) || {};
  const [monthKey, setMonthKey] = useState(S.monthKeyOf());
  // Only a Super Admin can reopen a Final (frozen) plan -- see unfreezePlan below.
  const iAmSuperAdmin = S.isSuperAdmin(myEmail, admin);
  const [confirmUnfreeze, setConfirmUnfreeze] = useState(false);
  React.useEffect(() => { setConfirmUnfreeze(false); }, [activeProj, monthKey]);

  const hasPlan = !!(plan[activeProj] && plan[activeProj][monthKey]);
  const planData = (plan[activeProj] && plan[activeProj][monthKey]) || { objectives: [], activities: [] };
  const objectives: any[] = planData.objectives || [];
  const activities: any[] = planData.activities || [];
  const confirmStatus: string = planData.confirmStatus || 'Draft';
  const isPending = confirmStatus === 'Pending Approval';
  const isFinal = confirmStatus === 'Final';
  const setPlanData = (updater: any) => setPlan((pl: any) => {
    const forProj = pl[activeProj] || {};
    const prev = forProj[monthKey] || { objectives: [], activities: [] };
    const next = typeof updater === 'function' ? updater(prev) : updater;
    return { ...pl, [activeProj]: { ...forProj, [monthKey]: next } };
  });

  // Who's signed in, as far as THIS project's team is concerned -- same lookup Phases.tsx uses.
  // Approval target is fixed at L2 -- the same convention Sub Task review in Phase Management uses
  // (S.approverLevelFor) -- rather than "whoever's one level above the confirmer," which used to be
  // able to walk all the way up to L1 when an L2-level person did the confirming. If L2 is present on
  // this project's team, L2 approval is enough to finalize; someone already at L1 or L2 (or an
  // Admin/Super Admin) confirming it themselves finalizes it directly, no separate approval step.
  const myTeamEntry = (projMeta.team || []).find((t: any) => t.name === myProfile?.name);
  const myLevel: string | null = myTeamEntry?.level || (role === 'admin' ? 'L1' : null);
  const myLevelNum = myLevel ? S.levelNum(myLevel) : null;
  const planApproverLevel = S.approverLevelFor('subtask', projMeta); // targets L2, falls back sensibly if L2 isn't staffed
  const iQualifyToFinalize = role === 'admin' || (myLevelNum != null && myLevelNum <= 2);
  const pendingLevel: string | undefined = planData.pendingLevel;
  const pendingApproverName = pendingLevel ? (projMeta.team || []).find((t: any) => t.level === pendingLevel)?.name : '';
  const iAmApprover = isPending && (role === 'admin' || myLevel === pendingLevel);

  // Same edit gate Phase Management uses when the plan is still a draft (Phases.tsx's `readOnly`):
  // Admin/Super Admin always gets full rights; everyone else needs to be on THIS project's team AND
  // hold Edit+ on the 'Monthly Plan' capability-matrix module (Administration -> Roles & Permissions
  // -> Capability Matrix), which used to just piggyback on 'Phase Management' -- now configurable on
  // its own. Once sent for approval, only the approver (or Admin/Super Admin) can still touch it --
  // and once Final, editing is restricted to Admin/Super Admin only, exactly as requested.
  const monthlyPlanCap = S.capabilityFor('Monthly Plan', myEmail, admin);
  const draftEdit = role === 'admin' || (S.capAtLeast(monthlyPlanCap, 'Edit') && S.isOnProjectTeam(projMeta, myProfile?.name));
  const canEdit = isFinal ? role === 'admin' : isPending ? iAmApprover : draftEdit;
  const readOnly = !canEdit;

  // Monthly status window: a Final plan reopens for STATUS updates only, from the 1st to the 3rd of the next month.
  // Same people who can edit the plan today; everything else stays frozen. After the 3rd it locks again by itself.
  const win = PW.statusWindow(monthKey, S.TODAY_ISO);
  const canStatus = isFinal && win.open && draftEdit;
  const statusMissed = isFinal && PW.statusMissed(monthKey, S.TODAY_ISO, planData.statusUpdatedAt, activities);

  const phases = tree[activeProj] || [];

  // Pull every Milestone/Sub Task across this project's Phase Management tree whose deadline falls
  // in the viewed month -- the "major deliverables for the month" -- and add one activity per item
  // not already on the plan (tracked by sourceId). A re-sync never duplicates or overwrites an
  // activity already here, so an edit made after syncing sticks even after syncing again.
  // Allowed in every state (Draft, Pending Approval and Final): sync only ever APPENDS activities for items
  // that aren't on the plan yet, so a milestone/sub task added in Phase Management after the plan was confirmed
  // or finalized still gets picked up. Existing rows -- and the plan's status -- are never touched.
  const [syncMsg, setSyncMsg] = useState('');
  const syncFromPhases = () => {
    if (!draftEdit) return;
    const found: any[] = [];
    phases.forEach((ph: any) => {
      (ph.milestones || []).forEach((ms: any) => {
        if (ms.deadline && S.monthKeyOf(ms.deadline) === monthKey) {
          found.push({ sourceId: ms.id, sourceType: 'Milestone', phase: ph.name, date: ms.deadline, activity: ms.name, done: S.isApproved(ms) });
        }
        (ms.subtasks || []).forEach((s: any) => {
          if (s.deadline && S.monthKeyOf(s.deadline) === monthKey) {
            found.push({ sourceId: s.id, sourceType: 'Sub Task', phase: ph.name, date: s.deadline, activity: s.name, done: S.isApproved(s) });
          }
        });
      });
    });
    const haveNow = new Set(activities.map((r: any) => r.sourceId).filter(Boolean));
    const addedCount = found.filter((f) => !haveNow.has(f.sourceId)).length;
    setSyncMsg(addedCount ? `Added ${addedCount} new ${addedCount > 1 ? 'activities' : 'activity'} from Phase Management.` : 'Already in sync — nothing new in Phase Management for this month.');
    if (addedCount && (isFinal || isPending)) logActivity({ module: 'Monthly Plan', action: `Synced ${addedCount} new item${addedCount > 1 ? 's' : ''} from Phase Management into the ${confirmStatus} plan for ${monthKey}`, project: projMeta.name });
    setPlanData((pd: any) => {
      const acts = pd.activities || [];
      const have = new Set(acts.map((r: any) => r.sourceId).filter(Boolean));
      const fresh = found.filter((f) => !have.has(f.sourceId)).map((f) => ({
        id: S.uid('MP'), date: f.date, activity: f.activity, phase: f.phase,
        sourceId: f.sourceId, sourceType: f.sourceType, onsite: 'Offsite',
        status: f.done ? 'Done' : 'Pending',
      }));
      return fresh.length ? { ...pd, activities: [...acts, ...fresh] } : pd;
    });
  };

  // Carry Forward in Phase Management moves an item's deadline to a new date. Keep the Monthly Plan in step,
  // without ever deleting a row: (1) in the month it was carried FROM, a still-Pending row for that item
  // becomes C/F; (2) in the month it was carried TO, the item is added if it is not on that plan yet.
  // Only items that were actually carried forward are touched here; ordinary new items still need Sync.
  React.useEffect(() => {
    if (!draftEdit || !activeProj) return;
    const src = new Map<string, any>();
    const carried: any[] = [];
    const isCarried = (it: any) => it.status === 'Carry Forwarded' || (it.carryForwards || []).length > 0;
    phases.forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
      src.set(ms.id, ms);
      if (ms.deadline && S.monthKeyOf(ms.deadline) === monthKey && isCarried(ms)) carried.push({ it: ms, type: 'Milestone', phase: ph.name });
      (ms.subtasks || []).forEach((st: any) => {
        src.set(st.id, st);
        if (st.deadline && S.monthKeyOf(st.deadline) === monthKey && isCarried(st)) carried.push({ it: st, type: 'Sub Task', phase: ph.name });
      });
    }));
    const needsCF = (r: any) => {
      const it = r.sourceId && src.get(r.sourceId);
      return !!(it && r.status === 'Pending' && isCarried(it) && !S.isApproved(it) && it.deadline && S.monthKeyOf(it.deadline) !== monthKey);
    };
    const have = new Set(activities.map((r: any) => r.sourceId).filter(Boolean));
    const toAdd = carried.filter((c) => !have.has(c.it.id));
    if (!toAdd.length && !activities.some(needsCF)) return;
    setPlanData((pd: any) => {
      const acts = (pd.activities || []).map((r: any) => needsCF(r) ? { ...r, status: 'C/F' } : r);
      const haveIds = new Set(acts.map((r: any) => r.sourceId).filter(Boolean));
      const fresh = toAdd.filter((c) => !haveIds.has(c.it.id)).map((c) => ({
        id: S.uid('MP'), date: c.it.deadline, activity: c.it.name, phase: c.phase,
        sourceId: c.it.id, sourceType: c.type, onsite: 'Offsite', status: S.isApproved(c.it) ? 'Done' : 'Pending',
      }));
      return { ...pd, activities: [...acts, ...fresh] };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases, activeProj, monthKey, draftEdit, activities.length, hasPlan]);

  // Auto-fill: the first time this project/month combination is opened (no plan record for it
  // yet), seed its activities straight from Phase Management -- matches "automatically filled from
  // the phases" in the original request. Major Objectives are never auto-filled -- there's nothing
  // in Phase Management that corresponds to a strategic monthly objective, that's entered by hand.
  React.useEffect(() => {
    if (draftEdit && !hasPlan && activeProj) syncFromPhases();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProj, monthKey, hasPlan]);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonthKey(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  const addRef = React.useRef<HTMLInputElement>(null);
  const [newDate, setNewDate] = useState(monthKey === S.monthKeyOf() ? S.TODAY_ISO : `${monthKey}-01`);
  const [newActivity, setNewActivity] = useState('');
  const [newOnsite, setNewOnsite] = useState('Offsite');
  React.useEffect(() => { setNewDate(monthKey === S.monthKeyOf() ? S.TODAY_ISO : `${monthKey}-01`); }, [monthKey]);

  const jumpToAdd = (dateIso: string) => {
    if (!canEdit || isFinal) return;
    setNewDate(dateIso);
    requestAnimationFrame(() => addRef.current?.focus());
  };
  const addActivity = () => {
    if (!canEdit || isFinal || !newActivity.trim() || !newDate) return;
    setPlanData((pd: any) => ({ ...pd, activities: [...(pd.activities || []), {
      id: S.uid('MP'), date: newDate, activity: newActivity.trim(), onsite: newOnsite,
      status: 'Pending', sourceId: null, sourceType: 'Custom', phase: '',
    }] }));
    logActivity({ module: 'Monthly Plan', action: `Added activity "${newActivity.trim()}" on ${newDate}`, project: projMeta.name });
    setNewActivity('');
  };
  const removeActivity = (id: string) => { if (canEdit) { const r = activities.find((x: any) => x.id === id); setPlanData((pd: any) => ({ ...pd, activities: (pd.activities || []).filter((r: any) => r.id !== id) })); logActivity({ module: 'Monthly Plan', action: `Removed activity "${r?.activity || id}"`, project: projMeta.name }); } };
  const patchStatus = (id: string, status: string) => {
    if (!canEdit && !canStatus) return;
    const r = activities.find((x: any) => x.id === id);
    setPlanData((pd: any) => ({ ...pd, statusUpdatedAt: S.TODAY_ISO, statusUpdatedBy: myProfile?.name || myEmail, activities: (pd.activities || []).map((x: any) => x.id === id ? { ...x, status } : x) }));
    if (canStatus && !canEdit) logActivity({ module: 'Monthly Plan', action: `Updated status of "${r?.activity || id}" to ${status} in the ${S.monthLabel(monthKey)} plan`, project: projMeta.name });
  };
  const patchActivity = (id: string, patch: any) => { if (canEdit) setPlanData((pd: any) => ({ ...pd, activities: (pd.activities || []).map((r: any) => r.id === id ? { ...r, ...patch } : r) })); };

  const addObjective = () => { if (canEdit && !isFinal) { setPlanData((pd: any) => ({ ...pd, objectives: [...(pd.objectives || []), { id: S.uid('OBJ'), text: '', dueInHouse: '', dueClient: '' }] })); logActivity({ module: 'Monthly Plan', action: 'Added a major objective', project: projMeta.name }); } };
  const removeObjective = (id: string) => { if (canEdit) { setPlanData((pd: any) => ({ ...pd, objectives: (pd.objectives || []).filter((o: any) => o.id !== id) })); logActivity({ module: 'Monthly Plan', action: 'Removed a major objective', project: projMeta.name }); } };
  const patchObjective = (id: string, patch: any) => { if (canEdit) setPlanData((pd: any) => ({ ...pd, objectives: (pd.objectives || []).map((o: any) => o.id === id ? { ...o, ...patch } : o) })); };

  // ---- confirm / approve / finalize ----
  const finalizePlan = () => {
    setPlanData((pd: any) => {
      const acts = (pd.activities || []).filter((r: any) => (r.activity || '').trim());
      return { ...pd, activities: acts, confirmStatus: 'Final', approvedBy: myProfile?.name || myEmail, approvedAt: S.TODAY_ISO };
    });
    logActivity({ module: 'Monthly Plan', action: `Finalized the ${S.monthLabel(monthKey)} plan`, project: projMeta.name });
  };
  const confirmPlan = () => {
    if (!draftEdit || confirmStatus !== 'Draft') return;
    if (iQualifyToFinalize) {
      finalizePlan();
    } else {
      setPlanData((pd: any) => ({ ...pd, confirmStatus: 'Pending Approval', pendingLevel: planApproverLevel, confirmedBy: myProfile?.name || myEmail, confirmedAt: S.TODAY_ISO }));
      logActivity({ module: 'Monthly Plan', action: `Confirmed the ${S.monthLabel(monthKey)} plan and sent it for approval`, project: projMeta.name });
    }
  };
  const approvePlan = () => { if (iAmApprover) finalizePlan(); };
  // Super Admin only: reopen a Final plan as an editable Draft. Clears the approval stamp (so it has to be
  // confirmed/approved again to freeze it) and leaves an audit trail on the plan plus in the activity log.
  const unfreezePlan = () => {
    if (!iAmSuperAdmin || !isFinal) return;
    setPlanData((pd: any) => ({ ...pd, confirmStatus: 'Draft', pendingLevel: undefined, approvedBy: '', approvedAt: '', autoFrozen: false, unfrozenBy: myProfile?.name || myEmail, unfrozenAt: S.TODAY_ISO }));
    logActivity({ module: 'Monthly Plan', action: `Unfroze the ${S.monthLabel(monthKey)} plan (reopened for editing)`, project: projMeta.name });
    setConfirmUnfreeze(false);
  };

  const fmtDDMY = (iso: string) => {
    if (!iso) return '—';
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return '—';
    return `${d}-${m}-${String(y).slice(2)}`;
  };

  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const isWeekend = (day: number) => { const dow = new Date(y, m - 1, day).getDay(); return dow === 0 || dow === 6; };
  const dayName = (day: number) => new Date(y, m - 1, day).toLocaleDateString('en-US', { weekday: 'long' });

  const total = activities.length;
  // Deliverables = activities that come from a Milestone / Sub Task in Phase Management (the rest are added by hand).
  const deliverableCount = activities.filter((r: any) => !!r.sourceId).length;
  // Onsites = number of different dates in the month that have at least one activity marked Onsite.
  const onsiteDays = new Set(activities.filter((r: any) => r.onsite === 'Onsite' && r.date).map((r: any) => r.date)).size;
  const doneCount = activities.filter((r: any) => r.status === 'Done').length;
  const pendingCount = activities.filter((r: any) => r.status === 'Pending').length;

  const [exporting, setExporting] = useState(false);
  const exportPdf = async () => {
    setExporting(true);
    try {
      const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      await buildAndSavePdf(jsPDF, autoTable);
    } finally {
      setExporting(false);
    }
  };
  const buildAndSavePdf = async (jsPDF: any, autoTable: any) => {
    const doc: any = new jsPDF();
    doc.setFontSize(14);
    doc.text(`Monthly Plan — ${projMeta.name || ''}`, 14, 15);
    doc.setFontSize(10);
    doc.setTextColor(110);
    doc.text(`${S.monthLabel(monthKey)}${projMeta.client ? ' · ' + projMeta.client : ''}`, 14, 21);

    let nextY = 27;
    if (objectives.length) {
      autoTable(doc, {
        startY: nextY,
        head: [['Sl. No', 'Major objectives', 'Report submitted in-house', 'Report submitted at client site']],
        body: objectives.map((o: any, i: number) => [i + 1, o.text, fmtDDMY(o.dueInHouse), fmtDDMY(o.dueClient)]),
        styles: { fontSize: 9, cellPadding: 2.5 },
        headStyles: { fillColor: [237, 125, 49], textColor: 0 },
      });
      nextY = doc.lastAutoTable.finalY + 8;
    }

    const dayBody: any[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = `${monthKey}-${String(day).padStart(2, '0')}`;
      const lines = activities.filter((r: any) => r.date === dateIso);
      if (isFinal) { if (!lines.length) continue; }
      else if (isWeekend(day) && !lines.length) { dayBody.push([day, dayName(day), '', '', '']); continue; }
      if (!lines.length) { dayBody.push([day, dayName(day), '', '', '']); continue; }
      lines.forEach((r: any, i: number) => dayBody.push([i === 0 ? day : '', i === 0 ? dayName(day) : '', r.activity, r.onsite, r.status]));
    }
    autoTable(doc, {
      startY: nextY,
      head: [['Date', 'Day', 'Activity', 'Onsite / Offsite', 'Status']],
      body: dayBody,
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [189, 215, 238], textColor: 0 },
      columnStyles: { 0: { cellWidth: 14 }, 1: { cellWidth: 24 } },
    });

    if (companyName) {
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setFontSize(9);
      doc.setTextColor(150);
      doc.text(companyName, pageWidth / 2, pageHeight - 10, { align: 'center' });
    }

    doc.save(`Monthly-Plan-${(projMeta.name || 'project').replace(/[^a-z0-9]+/gi, '-')}-${monthKey}.pdf`);
  };

  // ---- day-by-day table rows ----
  const dayRows: React.ReactNode[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dateIso = `${monthKey}-${String(day).padStart(2, '0')}`;
    const lines = activities.filter((r: any) => r.date === dateIso);
    const weekend = isWeekend(day);
    // Once Final, dates with nothing on them are dropped entirely -- the finished document only
    // lists real content, not a full blank calendar grid.
    if (isFinal && !lines.length) continue;
    if (!isFinal && weekend && !lines.length) {
      dayRows.push(
        <tr key={dateIso} style={{ background: '#ED7D31' }}>
          <td style={{ ...cellBase, textAlign: 'center' }}>{day}</td>
          <td style={cellBase}>{dayName(day)}</td>
          <td style={cellBase} colSpan={3}></td>
        </tr>
      );
      continue;
    }
    const lineCount = Math.max(lines.length, 1);
    for (let i = 0; i < lineCount; i++) {
      const r = lines[i];
      dayRows.push(
        <tr key={dateIso + '-' + i}>
          {i === 0 && <td rowSpan={lineCount} style={{ ...cellBase, textAlign: 'center' }}>{day}</td>}
          {i === 0 && <td rowSpan={lineCount} style={cellBase}>{dayName(day)}</td>}
          {r ? (
            <>
              <td style={cellBase}>{canEdit ? <textarea aria-label={`Activity for ${dateIso}`} rows={2} style={{ ...plainField, resize: 'vertical' }} value={r.activity} onChange={(e) => patchActivity(r.id, { activity: e.target.value })} /> : r.activity}</td>
              <td style={{ ...cellBase, textAlign: 'center', color: r.onsite === 'Onsite' ? '#C55A11' : '#888' }}>
                {canEdit ? (
                  <select aria-label={`Onsite/offsite for ${dateIso}`} style={{ ...plainField, textAlign: 'center', color: r.onsite === 'Onsite' ? '#C55A11' : '#888' }} value={r.onsite} onChange={(e) => patchActivity(r.id, { onsite: e.target.value })}>
                    {S.ONSITE_STATUS_OPTS.map((o) => <option key={o}>{o}</option>)}
                  </select>
                ) : r.onsite}
              </td>
              <td style={{ ...cellBase, textAlign: 'center' }}>
                {(canEdit || canStatus) ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}>
                    <select aria-label={`Status for ${dateIso}`} className={S.deliveryStatusColor(r.status)} style={{ ...plainField, width: 'auto', textAlign: 'center', borderRadius: 4, padding: '1px 4px' }} value={r.status} onChange={(e) => patchStatus(r.id, e.target.value)}>
                      {S.DELIVERY_STATUS_OPTS.map((o) => <option key={o}>{o}</option>)}
                    </select>
                    {canEdit && <button onClick={() => removeActivity(r.id)} title="Remove" aria-label={`Remove activity for ${dateIso}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#999', fontSize: 12, lineHeight: 1 }}>×</button>}
                  </span>
                ) : <S.Badge cls={S.deliveryStatusColor(r.status)}>{r.status}</S.Badge>}
              </td>
            </>
          ) : (
            <>
              <td style={{ ...cellBase, color: '#bbb', fontStyle: 'italic', cursor: canEdit ? 'pointer' : 'default' }} onClick={() => jumpToAdd(dateIso)}>{canEdit ? 'Click to add…' : '—'}</td>
              <td style={cellBase}></td>
              <td style={cellBase}></td>
            </>
          )}
        </tr>
      );
    }
  }

  return (
    <div>
      <S.SectionTitle sub="A client-ready monthly engagement plan per project — major objectives plus a day-by-day activity table, auto-filled from Phase Management and editable by the team until confirmed.">Monthly Plan</S.SectionTitle>

      <div className="flex gap-1 border-b border-slate-200 mb-3 overflow-x-auto">
        {projects.map((p: any) => (
          <button key={p.id} onClick={() => setActiveProj(p.id)}
            className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${activeProj === p.id ? 'border-violet-500 text-violet-700 font-medium' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            {p.name}
          </button>
        ))}
      </div>
      {!projects.length && <div className="text-sm text-slate-400 py-10 text-center">No projects visible on your account yet.</div>}

      {!!projects.length && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <button onClick={() => shiftMonth(-1)} className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">‹</button>
              <div className="text-sm font-medium text-slate-700 w-40 text-center">{S.monthLabel(monthKey)}</div>
              <button onClick={() => shiftMonth(1)} className="w-7 h-7 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">›</button>
              {monthKey !== S.monthKeyOf() && <button onClick={() => setMonthKey(S.monthKeyOf())} className="text-xs text-brand-600 hover:text-brand-700 ml-1">This Month</button>}
              {isFinal && planData.autoFrozen && <S.Badge cls="bg-slate-100 text-slate-600">Frozen by system</S.Badge>}
              {statusMissed && <S.Badge cls="bg-amber-100 text-amber-700">Status not updated</S.Badge>}
              {confirmStatus !== 'Draft' && (
                <S.Badge cls={isFinal ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}>
                  {isFinal ? 'Final' : `Pending approval · ${pendingApproverName || S.designationForLevel(pendingLevel || '', admin) || pendingLevel}`}
                </S.Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              {iAmSuperAdmin && isFinal && (confirmUnfreeze ? (
                <span className="flex items-center gap-1.5 text-xs bg-amber-50 border border-amber-200 rounded-lg pl-3 pr-1.5 py-1 pop-scale">
                  <span className="text-amber-800">Reopen this plan for editing?</span>
                  <button onClick={unfreezePlan} className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-medium">Yes, unfreeze</button>
                  <button onClick={() => setConfirmUnfreeze(false)} className="px-2 py-1 rounded-md text-slate-500 hover:bg-white">Cancel</button>
                </span>
              ) : (
                <button onClick={() => setConfirmUnfreeze(true)} title="Super Admin only: reopen this finalized plan for editing" className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100"><S.Icon name="lock" className="w-3.5 h-3.5" />Unfreeze plan</button>
              ))}
              {draftEdit && <button onClick={syncFromPhases} title="Adds milestones / sub tasks due this month that aren't on the plan yet -- works even after the plan is confirmed or final" className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"><S.Icon name="refresh" className="w-3.5 h-3.5" />Sync from Phases</button>}
              {syncMsg && <span className="text-xs text-slate-500">{syncMsg}</span>}
              <button onClick={exportPdf} onMouseEnter={() => { import('jspdf'); import('jspdf-autotable'); }} disabled={exporting || (!activities.length && !objectives.length)} className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed text-white"><S.Icon name="filepdf" className="w-3.5 h-3.5" />{exporting ? 'Preparing…' : 'Export PDF'}</button>
            </div>
          </div>

          {isFinal && win.open && (
            <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              <b>Open for status update until {fmtDDMY(win.closesOn)}.</b> {canStatus ? 'Update the status of each activity. Nothing else in this plan can be changed.' : 'The project team can update the status of each activity. Nothing else can be changed.'} It locks again on its own after that.
            </div>
          )}
          <S.Card className="p-5 mb-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div><div className="text-xs text-slate-400">Activities This Month</div><div className="font-medium">{total}</div></div>
              <div><div className="text-xs text-slate-400">Deliverables</div><div className="font-medium">{deliverableCount} of {total}</div></div>
              <div><div className="text-xs text-slate-400">Onsites</div><div className="font-medium">{onsiteDays} {onsiteDays === 1 ? 'day' : 'days'}</div></div>
              <div><div className="text-xs text-slate-400">Done</div><S.Badge cls={S.deliveryStatusColor('Done')}>{doneCount} of {total}</S.Badge></div>
              <div><div className="text-xs text-slate-400">Pending</div><S.Badge cls={S.deliveryStatusColor('Pending')}>{pendingCount} of {total}</S.Badge></div>
            </div>
          </S.Card>

          {canEdit && !isFinal && (
            <div className="flex flex-wrap items-center gap-2 mb-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
              <input aria-label="New activity date" ref={addRef} type="date" className={S.gInp + ' w-auto'} value={newDate} onChange={(e) => setNewDate(e.target.value)} />
              <input aria-label="New activity description" placeholder="Activity description" className={S.gInp + ' flex-1 min-w-[180px]'} value={newActivity}
                onChange={(e) => setNewActivity(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addActivity(); }} />
              <select aria-label="New activity onsite/offsite" className={S.gInp + ' w-auto'} value={newOnsite} onChange={(e) => setNewOnsite(e.target.value)}>
                {S.ONSITE_STATUS_OPTS.map((o) => <option key={o}>{o}</option>)}
              </select>
              <button onClick={addActivity} disabled={!newActivity.trim()} className="bg-brand-500 hover:bg-brand-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap">+ Add Activity</button>
            </div>
          )}

          <div style={{ background: '#fff', color: '#1a1a1a', border: '1px solid #d0d0d0', borderRadius: 2, padding: '28px 32px', fontFamily: "Georgia, 'Times New Roman', serif", maxWidth: 900, margin: '0 auto' }}>
            <div style={{ fontSize: 14, fontWeight: 'bold', textAlign: 'center', marginBottom: 16 }}>
              Monthly Plan — {projMeta.name || 'Project'} — {S.monthLabel(monthKey)}
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 22 }}>
              <thead>
                <tr>
                  <th style={{ ...headOrange, width: 44 }}>Sl. No</th>
                  <th style={{ ...headOrange, textAlign: 'left' }}>Major objectives</th>
                  <th style={{ ...headOrange, width: 120 }}>Report submitted in-house</th>
                  <th style={{ ...headOrange, width: 120 }}>Report submitted at client site</th>
                  {canEdit && !isFinal && <th style={{ ...headOrange, width: 24 }}></th>}
                </tr>
              </thead>
              <tbody>
                {objectives.map((o: any, i: number) => (
                  <tr key={o.id}>
                    <td style={{ ...cellBase, textAlign: 'center' }}>{i + 1}</td>
                    <td style={cellBase}>{canEdit ? <input aria-label={`Objective ${i + 1}`} style={plainField} placeholder="Objective" value={o.text} onChange={(e) => patchObjective(o.id, { text: e.target.value })} /> : o.text}</td>
                    <td style={{ ...cellBase, textAlign: 'center' }}>{canEdit ? <input aria-label={`Report submitted in-house date for objective ${i + 1}`} type="date" style={{ ...plainField, textAlign: 'center' }} value={o.dueInHouse || ''} onChange={(e) => patchObjective(o.id, { dueInHouse: e.target.value })} /> : fmtDDMY(o.dueInHouse)}</td>
                    <td style={{ ...cellBase, textAlign: 'center' }}>{canEdit ? <input aria-label={`Report submitted at client site date for objective ${i + 1}`} type="date" style={{ ...plainField, textAlign: 'center' }} value={o.dueClient || ''} onChange={(e) => patchObjective(o.id, { dueClient: e.target.value })} /> : fmtDDMY(o.dueClient)}</td>
                    {canEdit && !isFinal && <td style={{ ...cellBase, textAlign: 'center' }}><button onClick={() => removeObjective(o.id)} title="Remove objective" aria-label={`Remove objective ${i + 1}`} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#999' }}>×</button></td>}
                  </tr>
                ))}
                {!objectives.length && <tr><td colSpan={canEdit && !isFinal ? 5 : 4} style={{ ...cellBase, textAlign: 'center', color: '#999', fontStyle: 'italic' }}>No major objectives added yet.</td></tr>}
              </tbody>
            </table>
            {canEdit && !isFinal && <button onClick={addObjective} style={{ fontSize: 12, color: '#C55A11', background: 'none', border: 'none', cursor: 'pointer', marginBottom: 22, padding: 0 }}>+ Add objective</button>}

            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...headBlue, width: 34 }}>Date</th>
                  <th style={{ ...headBlue, width: 90 }}>Day</th>
                  <th style={{ ...headBlue, textAlign: 'left' }}>Activity</th>
                  <th style={{ ...headBlue, width: 110 }}>Onsite / Offsite</th>
                  <th style={{ ...headBlue, width: 130 }}>Status</th>
                </tr>
              </thead>
              <tbody>{dayRows}</tbody>
            </table>

            <div style={{ borderTop: '1px solid #ddd', marginTop: 24, paddingTop: 16 }}>
              {confirmStatus === 'Draft' && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 12, color: '#666', fontFamily: 'inherit' }}>
                    {draftEdit
                      ? (iQualifyToFinalize
                          ? 'Confirming finalizes this plan directly — your level already meets the required L2 approval.'
                          : `Confirming sends this plan to ${S.designationForLevel(planApproverLevel, admin) || planApproverLevel} for approval.`)
                      : 'Awaiting confirmation from the project team.'}
                  </div>
                  {draftEdit && (
                    <button onClick={confirmPlan} disabled={!objectives.length && !activities.length}
                      style={{ fontFamily: "'Helvetica Neue', Arial, sans-serif", background: '#3b5bdb', color: '#fff', border: 'none', borderRadius: 6, padding: '8px 16px', fontSize: 13, cursor: 'pointer', opacity: (!objectives.length && !activities.length) ? 0.4 : 1 }}>
                      {iQualifyToFinalize ? 'Confirm & finalize' : 'Confirm & send for approval'}
                    </button>
                  )}
                </div>
              )}
              {isPending && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ fontSize: 12, color: '#666', fontFamily: 'inherit' }}>
                    Confirmed by {planData.confirmedBy} on {fmtDDMY(planData.confirmedAt)} — pending approval from {pendingApproverName ? `${pendingApproverName} (${S.designationForLevel(pendingLevel || '', admin) || pendingLevel})` : (S.designationForLevel(pendingLevel || '', admin) || pendingLevel)}.
                  </div>
                  {iAmApprover && (
                    <button onClick={approvePlan}
                      style={{ fontFamily: "'Helvetica Neue', Arial, sans-serif", background: '#0f6e56', color: '#fff', border: 'none', borderRadius: 6, padding: '8px 16px', fontSize: 13, cursor: 'pointer' }}>
                      Approve & finalize
                    </button>
                  )}
                </div>
              )}
              {isFinal && (
                <div style={{ fontSize: 12, color: '#666', fontFamily: 'inherit' }}>
                  Confirmed by {planData.confirmedBy || '—'}{planData.confirmedAt ? ` on ${fmtDDMY(planData.confirmedAt)}` : ''}, approved and finalized by {planData.approvedBy || '—'}{planData.approvedAt ? ` on ${fmtDDMY(planData.approvedAt)}` : ''}. Only Admin/Super Admin can edit this plan now.
                </div>
              )}
            </div>

            {companyName && (
              <div style={{ textAlign: 'center', fontSize: 11, color: '#999', marginTop: 24, paddingTop: 12, borderTop: '1px solid #eee', fontFamily: 'inherit' }}>
                {companyName}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
