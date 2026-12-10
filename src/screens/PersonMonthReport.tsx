import React, { useMemo, useState } from 'react';
import * as S from '../shared';

// "Monthly Work Report" for one teammate (Team Management -> Directory, under the person's snapshot).
// Everything is derived live from Phase Management -- nothing is typed in:
//   - an item (milestone / sub task) is THEIRS when their name is in its assignees[]
//   - Completed  = approved, with its completion date (itemDoneDate) inside the chosen month
//   - Implemented = client-accepted (status 'Implemented' / clientApprovedImpl) with clientAcceptedDate in the month
//   - Phase      = a phase confirmed complete in the month in which they own at least one milestone/sub task
//   - Documents  = files uploaded by their login (uploadedBy = email) with uploadedAt in the month
//   - Overdue    = THEIR items, past deadline and not approved -- as of today, whatever month is selected
// Scoped for free: it only walks the projects this account is allowed to see.

const ymOf = (iso?: string) => (iso || '').slice(0, 7);
const monthLabel = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' }); };
const shiftMonth = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); const dt = new Date(y, m - 1 + d, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; };
const shortDate = (iso?: string) => { try { return new Date(iso as string).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return ''; } };
const daysBetween = (a: string, b: string) => Math.round((+new Date(b) - +new Date(a)) / 864e5);

type Entry = { kind: 'Phase' | 'Milestone' | 'Sub Task' | 'Document' | 'Implemented' | 'Overdue'; name: string; where: string; date?: string; note?: string };

export default function PersonMonthReport({ person, projects, tree, admin }: { person: any; projects: any[]; tree: any; admin: any }) {
  const thisMonth = S.TODAY_ISO.slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [openProj, setOpenProj] = useState<string | null>(null);

  const email = useMemo(() => {
    const u = (admin?.users || []).find((x: any) => (person.id && x.id === person.id) || x.name === person.name);
    return (u?.email || '').toLowerCase();
  }, [admin, person]);

  const data = useMemo(() => {
    const name = person.name;
    const today = S.TODAY_ISO;
    const mine = (it: any) => (it.assignees || []).includes(name);
    const perProject: any[] = [];
    // trend: items completed per month for the last 6 months (ending at the selected month)
    const trendMonths = Array.from({ length: 6 }, (_, i) => shiftMonth(month, i - 5));
    const trend: Record<string, number> = Object.fromEntries(trendMonths.map((m) => [m, 0]));
    let dueInMonth = 0, dueInMonthDone = 0, lateDone = 0, onTimeDone = 0, openAssigned = 0;
    const delays: number[] = [];

    projects.forEach((p: any) => {
      const row: any = { id: p.id, name: p.name, client: p.client, ms: 0, st: 0, impl: 0, phases: 0, docs: 0, overdue: 0, open: 0, entries: [] as Entry[] };
      (tree[p.id] || []).forEach((ph: any) => {
        let involved = false;
        const visit = (it: any, kind: 'Milestone' | 'Sub Task', parentName: string) => {
          const where = `${ph.name} › ${parentName}`;
          // documents they uploaded on this item
          (it.docs || []).forEach((d: any) => {
            if (email && (d.uploadedBy || '').toLowerCase() === email && ymOf(d.uploadedAt) === month) {
              row.docs++; row.entries.push({ kind: 'Document', name: d.n, where: `${where}${kind === 'Sub Task' ? '' : ''}`, date: d.uploadedAt } as Entry);
            }
          });
          if (!mine(it)) return;
          involved = true;
          const done = S.itemDoneDate(it);
          if (S.isApproved(it)) {
            const completedYm = ymOf(it.actualDate || done);
            if (trend[completedYm] !== undefined) trend[completedYm]++;
            if (completedYm === month) {
              kind === 'Milestone' ? row.ms++ : row.st++;
              row.entries.push({ kind, name: it.name, where, date: it.actualDate || done, note: it.deadline && (it.actualDate || done) > it.deadline ? `${daysBetween(it.deadline, it.actualDate || done)}d late` : 'on time' } as Entry);
              if (it.deadline && it.actualDate) { it.actualDate <= it.deadline ? onTimeDone++ : lateDone++; }
            }
          } else {
            row.open++; openAssigned++;
          }
          if ((it.status === 'Implemented' || it.clientApprovedImpl) && ymOf(it.clientAcceptedDate) === month) {
            row.impl++; row.entries.push({ kind: 'Implemented', name: it.name, where, date: it.clientAcceptedDate } as Entry);
          }
          if (it.deadline && ymOf(it.deadline) === month) { dueInMonth++; if (S.isApproved(it) && (it.actualDate || done) && ymOf(it.actualDate || done) <= month) dueInMonthDone++; }
          if (S.isOverdue(it) && it.status !== 'Implemented') {
            const d = daysBetween(it.deadline, today);
            row.overdue++; delays.push(d);
            row.entries.push({ kind: 'Overdue', name: it.name, where, date: it.deadline, note: `${d}d overdue` } as Entry);
          }
        };
        (ph.milestones || []).forEach((ms: any) => {
          visit(ms, 'Milestone', ms.name);
          (ms.subtasks || []).forEach((st: any) => visit(st, 'Sub Task', ms.name));
        });
        if (involved && ph.headConfirmedComplete && ymOf(S.phaseActualEnd(ph)) === month) {
          row.phases++; row.entries.push({ kind: 'Phase', name: ph.name, where: p.name, date: S.phaseActualEnd(ph) } as Entry);
        }
      });
      if (row.ms + row.st + row.impl + row.phases + row.docs + row.overdue + row.open > 0) perProject.push(row);
    });

    perProject.sort((a, b) => (b.overdue - a.overdue) || ((b.ms + b.st + b.impl + b.phases + b.docs) - (a.ms + a.st + a.impl + a.phases + a.docs)));
    const sum = (k: string) => perProject.reduce((a, r) => a + r[k], 0);
    const completed = sum('ms') + sum('st');
    const judged = onTimeDone + lateDone;
    const onTimePct = judged ? Math.round(onTimeDone / judged * 100) : null;
    const deliveryRate = dueInMonth ? Math.round(dueInMonthDone / dueInMonth * 100) : null;
    const overdue = sum('overdue');
    const avgDelay = delays.length ? Math.round(delays.reduce((a, b) => a + b, 0) / delays.length) : 0;
    let verdict: { label: string; cls: string; text: string };
    if (overdue >= 3 || (onTimePct !== null && onTimePct < 60)) verdict = { label: 'Needs attention', cls: 'bg-red-100 text-red-700', text: `${overdue} item${overdue === 1 ? ' is' : 's are'} overdue${onTimePct !== null ? ` and ${onTimePct}% of this month's completions were on time` : ''}.` };
    else if (completed > 0 && overdue === 0 && (onTimePct === null || onTimePct >= 85)) verdict = { label: 'Strong', cls: 'bg-emerald-100 text-emerald-700', text: `${completed} item${completed === 1 ? '' : 's'} completed, nothing overdue${onTimePct !== null ? `, ${onTimePct}% on time` : ''}.` };
    else verdict = { label: 'On track', cls: 'bg-blue-100 text-blue-700', text: completed ? `${completed} item${completed === 1 ? '' : 's'} completed${overdue ? `, ${overdue} overdue` : ''}.` : (openAssigned ? `No completions logged this month yet; ${openAssigned} item${openAssigned === 1 ? '' : 's'} open.` : 'No assigned work recorded for this month.') };
    return { perProject, completed, impl: sum('impl'), phases: sum('phases'), docs: sum('docs'), overdue, openAssigned, onTimePct, deliveryRate, avgDelay, trend: trendMonths.map((m) => ({ m, n: trend[m] })), verdict, clients: new Set(perProject.filter((r) => r.ms + r.st + r.impl + r.phases + r.docs > 0).map((r) => r.name)).size };
  }, [person, projects, tree, month, email]);

  const maxTrend = Math.max(1, ...data.trend.map((t) => t.n));
  const tile = (label: string, value: React.ReactNode, tone = 'text-slate-800', sub?: string) => (
    <S.Card className="p-3.5">
      <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">{label}</div>
      <div className={`text-xl font-semibold mt-0.5 ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
    </S.Card>
  );
  const kindCls: Record<string, string> = { Phase: 'bg-violet-100 text-violet-700', Milestone: 'bg-emerald-100 text-emerald-700', 'Sub Task': 'bg-sky-100 text-sky-700', Implemented: 'bg-violet-600 text-white', Document: 'bg-amber-100 text-amber-700', Overdue: 'bg-red-100 text-red-700' };

  return (
    <div className="mt-6 pt-5 border-t border-slate-100">
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <div>
          <div className="text-sm font-semibold text-slate-800">Monthly Work Report</div>
          <div className="text-[11px] text-slate-400">Project-wise work by {person.name} — completed, implemented, documents, overdue</div>
        </div>
        <div className="ml-auto flex items-center gap-1 bg-slate-100 rounded-lg p-0.5">
          <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" className="px-2 py-1 rounded-md text-slate-500 hover:bg-white">‹</button>
          <span className="px-2 text-xs font-medium text-slate-700 min-w-[110px] text-center">{monthLabel(month)}</span>
          <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Next month" className="px-2 py-1 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 disabled:hover:bg-transparent">›</button>
        </div>
      </div>

      <div className="flex items-center gap-2 mb-3 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2">
        <S.Badge cls={data.verdict.cls}>{data.verdict.label}</S.Badge>
        <span className="text-xs text-slate-600">{data.verdict.text}</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-4">
        {tile('Completed', data.completed, 'text-emerald-600', 'MS + sub tasks')}
        {tile('Implemented', data.impl, 'text-violet-600', 'client accepted')}
        {tile('Phases', data.phases, 'text-slate-800', 'closed')}
        {tile('Documents', data.docs, 'text-amber-600', 'uploaded')}
        {tile('On-time', data.onTimePct === null ? '—' : `${data.onTimePct}%`, data.onTimePct === null ? 'text-slate-300' : data.onTimePct >= 85 ? 'text-emerald-600' : data.onTimePct >= 60 ? 'text-amber-600' : 'text-red-600', data.deliveryRate === null ? 'of completions' : `${data.deliveryRate}% of due done`)}
        {tile('Overdue now', data.overdue, data.overdue ? 'text-red-600' : 'text-slate-800', data.overdue ? `avg ${data.avgDelay}d late` : `${data.openAssigned} open item${data.openAssigned === 1 ? '' : 's'}`)}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4 items-start">
        <div className="border border-slate-200 rounded-xl overflow-hidden">
          <div className="grid grid-cols-[1fr_repeat(5,3.2rem)] gap-1 px-3 py-2 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-400 font-semibold">
            <span>Project</span><span className="text-center" title="Milestones completed">MS</span><span className="text-center" title="Sub tasks completed">ST</span><span className="text-center" title="Implemented">Impl</span><span className="text-center" title="Documents uploaded">Docs</span><span className="text-center" title="Overdue now">Late</span>
          </div>
          {data.perProject.length === 0 && <div className="text-center text-xs text-slate-400 py-8">No work recorded for {person.name} in {monthLabel(month)}.</div>}
          {data.perProject.map((r: any) => {
            const open = openProj === r.id;
            return (
              <div key={r.id} className="border-t border-slate-100">
                <button type="button" onClick={() => setOpenProj(open ? null : r.id)} aria-expanded={open}
                  className="w-full grid grid-cols-[1fr_repeat(5,3.2rem)] gap-1 items-center px-3 py-2.5 text-left hover:bg-slate-50 transition-colors">
                  <span className="min-w-0 flex items-center gap-1.5">
                    <svg viewBox="0 0 24 24" className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
                    <span className="min-w-0 text-sm font-medium text-slate-800 truncate" title={r.name}>{r.name}</span>
                  </span>
                  {[r.ms, r.st, r.impl, r.docs].map((v: number, i: number) => <span key={i} className={`text-center text-sm ${v ? 'font-semibold text-slate-700' : 'text-slate-300'}`}>{v}</span>)}
                  <span className={`text-center text-sm ${r.overdue ? 'font-semibold text-red-600' : 'text-slate-300'}`}>{r.overdue}</span>
                </button>
                {open && (
                  <div className="px-3 pb-3 pt-1 bg-slate-50/60 space-y-1.5 feed-swap">
                    {r.phases > 0 && <div className="text-[11px] text-violet-700">{r.phases} phase{r.phases === 1 ? '' : 's'} closed this month with their work</div>}
                    {r.entries.length === 0 && <div className="text-xs text-slate-400 py-1">Nothing completed, uploaded or overdue — {r.open} open item{r.open === 1 ? '' : 's'} assigned.</div>}
                    {r.entries.map((e: Entry, i: number) => (
                      <div key={i} className="flex items-start gap-2 text-xs">
                        <span className={`shrink-0 mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium ${kindCls[e.kind]}`}>{e.kind}</span>
                        <span className="min-w-0 flex-1"><span className="text-slate-800 break-words">{e.name}</span><span className="block text-[11px] text-slate-400 truncate">{e.where}</span></span>
                        <span className={`shrink-0 text-[11px] whitespace-nowrap ${e.kind === 'Overdue' ? 'text-red-600 font-medium' : 'text-slate-400'}`}>{e.note ? `${e.note} · ` : ''}{shortDate(e.date)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="border border-slate-200 rounded-xl p-4">
          <div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold mb-3">Completed per month</div>
          <div className="flex items-end gap-2 h-[6.5rem] border-b border-slate-200">
            {data.trend.map((t) => (
              <div key={t.m} className="flex-1 min-w-0 flex flex-col items-center justify-end gap-1 h-full" title={`${monthLabel(t.m)}: ${t.n} completed`}>
                <span className={`text-[10px] leading-none ${t.n ? 'text-slate-600 font-medium' : 'text-slate-300'}`}>{t.n}</span>
                <div className={`w-full max-w-[1.75rem] rounded-t ${t.m === month ? 'bg-violet-500' : 'bg-slate-300'} bar-up`} style={{ height: `${t.n ? 6 + Math.round(t.n / maxTrend * 62) : 3}px` }}></div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            {data.trend.map((t) => (
              <span key={t.m} className={`flex-1 min-w-0 text-center text-[10px] ${t.m === month ? 'text-violet-600 font-semibold' : 'text-slate-400'}`}>{new Date(+t.m.slice(0, 4), +t.m.slice(5) - 1, 1).toLocaleString('en-US', { month: 'short' })}</span>
            ))}
          </div>
          <div className="text-[11px] text-slate-400 mt-3 leading-snug">Across {data.clients} project{data.clients === 1 ? '' : 's'} this month. “On-time” compares completion date with deadline; “Late” counts items still open past their deadline.</div>
        </div>
      </div>
    </div>
  );
}
