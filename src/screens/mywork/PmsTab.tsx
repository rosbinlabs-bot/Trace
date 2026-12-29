import React from 'react';
import * as W from '../../myWork';
import { Card, Donut, Legend, Bars, ItemRow, Stat, priParts, PRIS, PRI_HEX, DEPT_HEX, type Item } from './Charts';
import { StuckCard, type Stuck } from './Overview';

export type PmsItem = Item & { type: string; action?: string; waitingApproval: boolean };

export default function PmsTab({ items, stuck, onRemindAll, team, go }: { items: PmsItem[]; stuck: Stuck[]; onRemindAll?: () => void; team?: ReturnType<typeof W.pmsTeam>; go: (to: string) => void }) {
  const [project, setProject] = React.useState(''); const [type, setType] = React.useState(''); const [pri, setPri] = React.useState('');
  const [bucket, setBucket] = React.useState<number | null>(null);
  const [open, setOpen] = React.useState<Record<string, boolean>>({});

  const pending = items.filter(i => i.waitingApproval);
  const tasks = items.filter(i => i.type === 'Task');
  const late = tasks.filter(i => i.days != null);
  const shown = items.filter(i => (!project || i.client === project) && (!type || i.type === type) && (!pri || i.pri === pri)
    && (bucket === null || (i.waitingApproval && i.days! >= W.AGE_BUCKETS[bucket][1] && i.days! <= W.AGE_BUCKETS[bucket][2])));
  const filtering = !!(project || type || pri || bucket !== null);
  const clear = () => { setProject(''); setType(''); setPri(''); setBucket(null); };
  const projects = Array.from(new Set(items.map(i => i.client!)));
  const total = (b: { segments: { value: number }[] }) => b.segments.reduce((a, s) => a + s.value, 0);
  const projectRows = projects.map(p => ({ key: p, label: p, segments: PRIS.map(x => ({ value: items.filter(i => i.client === p && i.pri === x).length, color: PRI_HEX[x], label: x })) })).sort((a, b) => total(b) - total(a));
  const groups = projects.map(p => ({ p, list: shown.filter(i => i.client === p) })).filter(g => g.list.length)
    .sort((a, b) => Math.min(...a.list.map(i => PRIS.indexOf(i.pri))) - Math.min(...b.list.map(i => PRIS.indexOf(i.pri))) || b.list.length - a.list.length);
  const age = W.ageing(pending);
  const oldest = pending.length ? Math.max(...pending.map(i => i.days!)) : 0;
  const sel = 'text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 outline-none focus:border-brand-400';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat i={0} label="To approve" value={pending.length} sub="waiting for your decision" />
        <Stat i={1} label="My open tasks" value={tasks.length} sub={`${tasks.length - late.length} on time`} />
        <Stat i={2} label="Overdue" value={late.length} tone={late.length ? 'text-red-600' : 'text-emerald-600'} sub="past their deadline" />
        <Stat i={3} label="Oldest wait" value={oldest} unit="d" tone={oldest >= 30 ? 'text-red-600' : oldest >= 14 ? 'text-amber-600' : 'text-slate-800'} sub="among your approvals" />
      </div>

      {items.length > 0 && <div className="grid gap-4 md:grid-cols-3">
        <Card i={1} title="By urgency" sub="Tap to filter.">
          <div className="flex items-center gap-3">
            <Donut size={112} parts={priParts(items)} picked={pri} onPick={p => setPri(pri === p ? '' : p)} centre={items.length} caption="items" />
            <Legend parts={priParts(items)} picked={pri} onPick={(p: string) => setPri(pri === p ? '' : p)} />
          </div>
        </Card>
        <Card i={2} title="Approvals by waiting time" sub="Tap a bar to filter.">
          <Bars picked={bucket === null ? undefined : String(bucket)} onPick={k => setBucket(bucket === Number(k) ? null : Number(k))}
            rows={age.buckets.map((b, i) => ({ key: String(i), label: b.label, segments: [{ value: b.total, color: i >= 4 ? PRI_HEX.Critical : i >= 2 ? PRI_HEX.High : PRI_HEX.Normal, label: 'Approvals' }] }))} />
        </Card>
        <Card i={3} title="By project" sub="Coloured by urgency. Tap to filter.">
          <div className="max-h-44 overflow-y-auto"><Bars rows={projectRows} picked={project} onPick={p => setProject(project === p ? '' : p)} /></div>
        </Card>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Project" className={sel} value={project} onChange={e => setProject(e.target.value)}><option value="">All projects</option>{[...projects].sort().map(p => <option key={p}>{p}</option>)}</select>
        <select aria-label="Type" className={sel} value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{['Approval', 'Carry forward', 'Task', 'Monthly plan'].map(t => <option key={t}>{t}</option>)}</select>
        {bucket !== null && <span className="text-xs px-2.5 py-1.5 rounded-lg bg-brand-50 text-brand-700">Waiting {W.AGE_BUCKETS[bucket][0]}</span>}
        {filtering && <button type="button" onClick={clear} className="text-xs text-slate-500 underline">Clear filters</button>}
        <span className="ml-auto text-xs text-slate-400">{shown.length} of {items.length} items</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        <div className="space-y-3 min-w-0">
          {!groups.length && <Card><p className="text-sm text-slate-400 py-6 text-center">{filtering ? 'Nothing matches. Try clearing the filters.' : 'You are all caught up.'}</p></Card>}
          {groups.map(({ p, list }, gi) => {
            const isOpen = open[p] ?? (gi === 0 || filtering);
            return (
              <section key={p} className="cp-in rounded-2xl border border-slate-200 bg-white overflow-hidden" style={{ animationDelay: `${Math.min(gi, 8) * 60}ms` }}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(o => ({ ...o, [p]: !isOpen }))} className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50">
                  <span className={`text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}>›</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm font-semibold text-slate-800 truncate">{p}</span><span className="block text-xs text-slate-400">{list.filter(i => i.waitingApproval).length} to approve · {list.filter(i => i.type === 'Task').length} task{list.filter(i => i.type === 'Task').length === 1 ? '' : 's'}</span></span>
                  <span className="hidden sm:flex w-32 h-2 rounded-full overflow-hidden bg-slate-100">{PRIS.map(x => { const n = list.filter(i => i.pri === x).length; return n ? <span key={x} className="cp-bar h-full" style={{ width: `${n / list.length * 100}%`, background: PRI_HEX[x] }} /> : null; })}</span>
                </button>
                {isOpen && <div className="border-t border-slate-100 px-2">{list.map(it => <ItemRow key={it.key} it={it} hint={it.action} />)}</div>}
              </section>);
          })}
        </div>

        <div className="space-y-4">
          <StuckCard stuck={stuck} onRemindAll={onRemindAll} i={2} />
          {team && <Card i={3} title="Team health" sub="Open work across your projects.">
            <div className="flex items-center gap-3 mb-3">
              <Donut size={96} parts={[{ label: 'On track', value: team.open - team.overdue, color: '#10b981' }, { label: 'Overdue', value: team.overdue, color: PRI_HEX.Critical }]} centre={`${team.onTrack}%`} caption="on track" />
              <div className="text-xs text-slate-500 space-y-0.5"><div><b className="text-slate-800">{team.open}</b> open</div><div><b className="text-red-600">{team.overdue}</b> overdue</div><div><b className="text-slate-800">{team.inReview}</b> in review</div></div>
            </div>
            <Bars empty="No open work." rows={team.byProject.slice(0, 8).map(r => ({ key: r.id, label: r.name, segments: [{ value: r.overdue, color: PRI_HEX.Critical, label: 'Overdue' }, { value: r.open - r.overdue, color: DEPT_HEX.PMS, label: 'On track' }] }))} />
          </Card>}
          <Card i={4} title="Other places">
            <div className="flex flex-wrap gap-2 text-xs">{[['/onsites', 'Check my onsites'], ['/monthlyplan', 'Monthly plan'], ['/approvals', 'Client approvals']].map(([to, l]) => <button key={to} type="button" onClick={() => go(to)} className="cp-btn px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:border-brand-300">{l}</button>)}</div>
          </Card>
        </div>
      </div>
    </div>
  );
}
