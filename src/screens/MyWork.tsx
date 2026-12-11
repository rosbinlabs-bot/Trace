import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../shared';

// "My Work": everything waiting on the signed-in person, in one place.
// Reads only data the app already loads (nothing new is stored).
export default function MyWork() {
  const navigate = useNavigate();
  const { tree } = React.useContext(S.PhaseDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const projects = React.useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const { admin } = React.useContext(S.AdminDataContext);
  const { profile: me } = React.useContext(S.CurrentUserContext);

  const approvals = S.myPendingApprovals(projects, tree, me, admin);
  const myName = me?.name;

  // Sub tasks and milestones where I am tagged and the work is not finished yet.
  const mine: any[] = [];
  projects.forEach((p: any) => (tree[p.id] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
    const push = (item: any, kind: string, stId?: string) => {
      if (!(item.assignees || []).includes(myName)) return;
      if (S.isApproved(item) || item.status === 'Completed' || item.status === 'Implemented') return;
      const dl = item.deadline || '';
      mine.push({ item, kind, project: p.name, projectId: p.id, phaseId: ph.id, msId: ms.id, stId, deadline: dl, overdue: !!dl && dl < S.TODAY_ISO, days: dl ? S.daysLeft(dl) : null });
    };
    push(ms, 'Milestone');
    (ms.subtasks || []).forEach((st: any) => push(st, 'Sub Task', st.id));
  })));
  mine.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
  const overdue = mine.filter(m => m.overdue);
  const week = mine.filter(m => !m.overdue && m.days !== null && m.days <= 7);
  const later = mine.filter(m => !m.overdue && !(m.days !== null && m.days <= 7));

  const go = (x: any) => navigate('/phases', { state: { projectId: x.projectId, phaseId: x.phaseId, msId: x.msId, stId: x.stId } });
  const Row = ({ x }: any) => (
    <button onClick={() => go(x)} className="w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0">
      <span className={`text-[10px] px-1.5 py-0.5 rounded ${x.kind === 'Milestone' ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'}`}>{x.kind}</span>
      <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800 truncate">{x.item.name}</span><span className="block text-xs text-slate-400 truncate">{x.project}</span></span>
      <span className={`text-xs whitespace-nowrap ${x.overdue ? 'text-red-600 font-medium' : 'text-slate-500'}`}>{x.deadline ? (x.overdue ? `${-x.days}d overdue` : x.days === 0 ? 'Due today' : `Due in ${x.days}d`) : 'No deadline'}</span>
    </button>
  );
  const Card = ({ title, count, tone, children, empty }: any) => (
    <div className="bento bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        <span className={`text-xs px-2 py-0.5 rounded-full ${count ? tone : 'bg-slate-100 text-slate-400'}`}>{count}</span>
      </div>
      {count ? children : <div className="px-4 py-6 text-sm text-slate-400 text-center">{empty}</div>}
    </div>
  );

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">My Work</h1>
        <p className="text-sm text-slate-500">Everything waiting on you, in one place{myName ? `, ${myName.split(' ')[0]}` : ''}.</p>
      </div>
      <Card title="Waiting for my approval" count={approvals.length} tone="bg-amber-100 text-amber-700" empty="Nothing is waiting for your approval.">
        {approvals.map((a: any, i: number) => (
          <button key={i} onClick={() => go(a)} className="w-full text-left flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0">
            <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800 truncate">{a.label}</span><span className="block text-xs text-slate-400 truncate">{a.project}</span></span>
            {a.escalated && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">Escalated</span>}
            {a.days !== null && a.days !== undefined && <span className={`text-xs ${a.days >= S.STUCK_APPROVAL_DAYS ? 'text-red-600 font-medium' : 'text-slate-500'}`}>{a.days}d waiting</span>}
          </button>
        ))}
      </Card>
      <Card title="Overdue" count={overdue.length} tone="bg-red-100 text-red-700" empty="Nothing overdue. Well done.">{overdue.map((x, i) => <Row key={i} x={x} />)}</Card>
      <Card title="Due in the next 7 days" count={week.length} tone="bg-blue-100 text-blue-700" empty="Nothing due this week.">{week.map((x, i) => <Row key={i} x={x} />)}</Card>
      <Card title="Later / no deadline" count={later.length} tone="bg-slate-200 text-slate-700" empty="Nothing else assigned to you.">{later.map((x, i) => <Row key={i} x={x} />)}</Card>
      <div className="flex gap-3 text-sm">
        <button onClick={() => navigate('/onsites')} className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">Check my onsites</button>
        <button onClick={() => navigate('/monthlyplan')} className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">Monthly plan</button>
      </div>
    </div>
  );
}
