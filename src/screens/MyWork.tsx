import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../shared';

// "My Work": everything waiting on the signed-in person, in one place.
// Reads only data the app already loads (nothing new is stored).

// Number that counts up from 0 when it first appears.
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

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function Stat({ label, value, tone, active, onClick, delay }: any) {
  const n = useCountUp(value);
  return (
    <button onClick={onClick} style={{ animation: `dash-rise .5s ${delay}ms both cubic-bezier(.2,.8,.2,1)` }}
      className={`bento text-left bg-white rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${active ? 'border-brand-400 ring-2 ring-brand-200' : 'border-slate-200'}`}>
      <div className={`w-8 h-1.5 rounded-full mb-3 ${tone}`} />
      <div className="text-3xl font-semibold text-slate-900 tabular-nums leading-none">{n}</div>
      <div className="text-xs text-slate-500 mt-1.5">{label}</div>
    </button>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 34, c = 2 * Math.PI * r;
  const [p, setP] = React.useState(0);
  React.useEffect(() => { const t = setTimeout(() => setP(pct), 150); return () => clearTimeout(t); }, [pct]);
  return (
    <svg viewBox="0 0 80 80" className="w-20 h-20 -rotate-90">
      <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="7" />
      <circle cx="40" cy="40" r={r} fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - p / 100)} style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(.2,.8,.2,1)' }} />
    </svg>
  );
}

export default function MyWork() {
  const navigate = useNavigate();
  const { tree } = React.useContext(S.PhaseDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const projects = React.useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const { admin } = React.useContext(S.AdminDataContext);
  const { profile: me } = React.useContext(S.CurrentUserContext);
  const myName = me?.name;
  const [tab, setTab] = React.useState<'all' | 'approvals' | 'overdue' | 'week' | 'later'>('all');

  const approvals = S.myPendingApprovals(projects, tree, me, admin);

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
  const onTrack = mine.length ? Math.round(((mine.length - overdue.length) / mine.length) * 100) : 100;
  const urgent = approvals.length + overdue.length;

  const go = (x: any) => navigate('/phases', { state: { projectId: x.projectId, phaseId: x.phaseId, msId: x.msId, stId: x.stId } });
  const show = (k: string) => tab === 'all' || tab === k;

  const dueChip = (x: any) => x.deadline
    ? (x.overdue ? { t: `${-x.days}d overdue`, c: 'bg-red-100 text-red-700' } : x.days === 0 ? { t: 'Due today', c: 'bg-amber-100 text-amber-700' } : x.days <= 7 ? { t: `${x.days}d left`, c: 'bg-blue-100 text-blue-700' } : { t: `${x.days}d left`, c: 'bg-slate-100 text-slate-600' })
    : { t: 'No deadline', c: 'bg-slate-100 text-slate-500' };

  const Section = ({ title, count, accent, children, empty, order }: any) => (
    <section style={{ animation: `dash-rise .55s ${300 + order * 90}ms both cubic-bezier(.2,.8,.2,1)` }}>
      <div className="flex items-center gap-2 mb-2 px-1">
        <span className={`w-1.5 h-4 rounded-full ${accent}`} />
        <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
        <span className="text-xs text-slate-400">{count}</span>
      </div>
      <div className="bento bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {count ? children : <div className="px-4 py-7 text-sm text-slate-400 text-center">{empty}</div>}
      </div>
    </section>
  );

  const Row = ({ i, children, onClick, edge }: any) => (
    <button onClick={onClick} style={{ animation: `dash-row .4s ${Math.min(i, 12) * 45 + 450}ms both ease-out` }}
      className={`group w-full text-left flex items-center gap-3 pl-3 pr-4 py-3 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors border-l-4 ${edge}`}>
      {children}
      <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all">›</span>
    </button>
  );

  const taskRow = (x: any, i: number) => {
    const d = dueChip(x);
    return (
      <Row key={`${x.msId}-${x.stId || ''}`} i={i} onClick={() => go(x)} edge={x.overdue ? 'border-l-red-400' : 'border-l-transparent'}>
        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${x.kind === 'Milestone' ? 'bg-violet-100 text-violet-700' : 'bg-blue-100 text-blue-700'}`}>{x.kind}</span>
        <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800 truncate">{x.item.name}</span><span className="block text-xs text-slate-400 truncate">{x.project}</span></span>
        <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${d.c}`}>{d.t}</span>
      </Row>
    );
  };

  const tabs: [string, string, number][] = [['all', 'All', approvals.length + mine.length], ['approvals', 'Approvals', approvals.length], ['overdue', 'Overdue', overdue.length], ['week', 'This week', week.length], ['later', 'Later', later.length]];

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl p-6 text-white shadow-lg" style={{ background: 'linear-gradient(135deg,#3b5bdb 0%,#7048e8 100%)', animation: 'pop-scale .5s both cubic-bezier(.2,.8,.2,1)' }}>
        <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/10" />
        <div className="absolute right-24 -bottom-16 w-40 h-40 rounded-full bg-white/10" />
        <div className="relative flex items-center justify-between gap-4">
          <div>
            <div className="text-sm text-white/80">{greeting()}{myName ? `, ${myName.split(' ')[0]}` : ''}</div>
            <h1 className="text-2xl font-semibold mt-0.5">My Work</h1>
            <p className="text-sm text-white/85 mt-2">{urgent ? <>You have <b>{urgent}</b> thing{urgent === 1 ? '' : 's'} that need{urgent === 1 ? 's' : ''} attention first.</> : 'You are all caught up. Nothing urgent right now.'}</p>
          </div>
          <div className="relative shrink-0 hidden sm:block">
            <Ring pct={onTrack} />
            <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-lg font-semibold leading-none">{onTrack}%</span><span className="text-[10px] text-white/80 mt-0.5">on track</span></div>
          </div>
        </div>
      </div>

      {/* Stat tiles (click to filter) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Waiting for my approval" value={approvals.length} tone="bg-amber-400" active={tab === 'approvals'} onClick={() => setTab(tab === 'approvals' ? 'all' : 'approvals')} delay={80} />
        <Stat label="Overdue" value={overdue.length} tone="bg-red-400" active={tab === 'overdue'} onClick={() => setTab(tab === 'overdue' ? 'all' : 'overdue')} delay={150} />
        <Stat label="Due in 7 days" value={week.length} tone="bg-blue-400" active={tab === 'week'} onClick={() => setTab(tab === 'week' ? 'all' : 'week')} delay={220} />
        <Stat label="Later" value={later.length} tone="bg-slate-300" active={tab === 'later'} onClick={() => setTab(tab === 'later' ? 'all' : 'later')} delay={290} />
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap gap-2" style={{ animation: 'pop-fade .6s .35s both' }}>
        {tabs.map(([k, l, n]) => (
          <button key={k} onClick={() => setTab(k as any)}
            className={`text-xs px-3 py-1.5 rounded-full border transition-all ${tab === k ? 'bg-brand-500 text-white border-brand-500 shadow' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'}`}>
            {l} <span className={tab === k ? 'text-white/80' : 'text-slate-400'}>{n}</span>
          </button>
        ))}
      </div>

      <div key={tab} className="space-y-6">
        {show('approvals') && (
          <Section title="Waiting for my approval" count={approvals.length} accent="bg-amber-400" empty="Nothing is waiting for your approval." order={0}>
            {approvals.map((a: any, i: number) => (
              <Row key={i} i={i} onClick={() => go(a)} edge={a.escalated ? 'border-l-red-400' : a.days >= S.STUCK_APPROVAL_DAYS ? 'border-l-amber-400' : 'border-l-transparent'}>
                <span className="flex-1 min-w-0"><span className="block text-sm text-slate-800 truncate">{a.label}</span><span className="block text-xs text-slate-400 truncate">{a.project}</span></span>
                {a.escalated && <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700" style={{ animation: 'badge-pop .5s .6s both' }}>Escalated</span>}
                {a.days !== null && a.days !== undefined && <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${a.days >= S.STUCK_APPROVAL_DAYS ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{a.days}d waiting</span>}
              </Row>
            ))}
          </Section>
        )}
        {show('overdue') && <Section title="Overdue" count={overdue.length} accent="bg-red-400" empty="Nothing overdue. Well done." order={1}>{overdue.map(taskRow)}</Section>}
        {show('week') && <Section title="Due in the next 7 days" count={week.length} accent="bg-blue-400" empty="Nothing due this week." order={2}>{week.map(taskRow)}</Section>}
        {show('later') && <Section title="Later / no deadline" count={later.length} accent="bg-slate-300" empty="Nothing else assigned to you." order={3}>{later.map(taskRow)}</Section>}
      </div>

      <div className="flex flex-wrap gap-3 text-sm" style={{ animation: 'pop-fade .6s .8s both' }}>
        <button onClick={() => navigate('/onsites')} className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:border-brand-300 hover:shadow transition-all text-slate-700">Check my onsites</button>
        <button onClick={() => navigate('/monthlyplan')} className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:border-brand-300 hover:shadow transition-all text-slate-700">Monthly plan</button>
      </div>
    </div>
  );
}
