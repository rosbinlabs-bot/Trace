import React from 'react';
import * as W from '../../myWork';
import { Count } from '../portal/PortalKit';
import { Card, Donut, Legend, Bars, Funnel, ItemRow, priParts, DEPT_HEX, type Item } from './Charts';

export type Stuck = { key: string; dept: string; title: string; sub: string; open: () => void; remind?: () => void; reminded?: boolean };
type Props = {
  greeting: string; items: Item[]; approvals: number; overdue: number; depts: string[]; stuck: Stuck[]; onRemindAll?: () => void; go: (tab: string) => void;
  team: { pms?: ReturnType<typeof W.pmsTeam>; staffing?: ReturnType<typeof W.staffingPulse>; crm?: ReturnType<typeof W.crmPulse> };
};
const inr = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');

const Fact = ({ l, v, tone = 'text-slate-800' }: any) => <div className="rounded-xl bg-slate-50 px-2 py-1.5 text-center"><div className={`text-base font-semibold tabular-nums ${tone}`}>{v}</div><div className="text-[10px] text-slate-500 leading-tight">{l}</div></div>;

export const StuckCard = ({ stuck, onRemindAll, i = 0 }: { stuck: Stuck[]; onRemindAll?: () => void; i?: number }) => (
  <Card i={i} title="Stuck with others" sub="Yours, but waiting on someone else." right={onRemindAll && <button type="button" onClick={onRemindAll} className="text-xs text-brand-600 hover:underline">Remind all</button>}>
    {!stuck.length && <p className="text-xs text-slate-400 py-2">Nothing of yours is stuck.</p>}
    <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">{stuck.map(s => (
      <li key={s.key} className="py-2 flex items-center gap-2">
        <span className="w-1.5 h-8 rounded-full shrink-0" style={{ background: DEPT_HEX[s.dept] }} />
        <button type="button" onClick={s.open} className="flex-1 min-w-0 text-left"><span className="block text-xs text-slate-800 truncate">{s.title}</span><span className="block text-[11px] text-slate-400 truncate">{s.sub}</span></button>
        {s.remind && <button type="button" disabled={s.reminded} onClick={s.remind} className="text-[11px] px-2 py-1 rounded-md border border-slate-200 text-slate-600 hover:border-brand-300 disabled:opacity-50">{s.reminded ? 'Sent' : 'Remind'}</button>}
      </li>))}</ul>
  </Card>);

export default function Overview({ greeting, items, approvals, overdue, depts, stuck, onRemindAll, go, team }: Props) {
  const [all, setAll] = React.useState(false);
  const [bucket, setBucket] = React.useState<number | null>(null);
  const sc = W.score(items);
  const critical = items.filter(i => i.pri === 'Critical').length;
  const age = W.ageing(items);
  const listed = bucket === null ? items : items.filter(i => i.days != null && i.days >= W.AGE_BUCKETS[bucket][1] && i.days <= W.AGE_BUCKETS[bucket][2]);
  const shown = all ? listed : listed.slice(0, 7);

  return (
    <div className="space-y-4">
      <header className="cp-hero cp-in rounded-3xl p-5 text-white relative overflow-hidden">
        <span className="cp-blob w-48 h-48 -top-20 -right-8" /><span className="cp-blob w-32 h-32 -bottom-16 left-1/3" style={{ animationDelay: '-6s' }} />
        <div className="relative flex items-center gap-5 flex-wrap">
          <div className="relative w-24 h-24 shrink-0">
            <svg viewBox="0 0 64 64" className="-rotate-90 w-full h-full" aria-hidden><circle cx="32" cy="32" r="27" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="6" /><circle className="cp-ring" cx="32" cy="32" r="27" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray={169.6} strokeDashoffset={169.6 * (1 - sc.value / 100)} style={{ '--len': '169.6' } as any} /></svg>
            <div className="absolute inset-0 flex items-center justify-center text-2xl font-semibold"><Count to={sc.value} /></div>
          </div>
          <div className="flex-1 min-w-[12rem]">
            <div className="text-sm opacity-85">{greeting}</div>
            <h2 className="text-2xl font-semibold">{items.length ? `${items.length} thing${items.length === 1 ? '' : 's'} need you` : 'You are all caught up'}</h2>
            <p className="text-xs opacity-85 mt-1" title="100 means nothing waiting. Each critical item counts 6, high 3 and normal 1.">My score: {sc.band}. It falls as urgent items pile up.</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            {[['Critical', critical], ['To approve', approvals], ['Overdue tasks', overdue]].map(([l, v]) => <div key={String(l)} className="rounded-2xl bg-white/15 px-4 py-2 text-center min-w-[5.5rem]"><div className="text-2xl font-semibold tabular-nums"><Count to={v as number} /></div><div className="text-[11px] opacity-85">{l}</div></div>)}
          </div>
        </div>
      </header>

      <div className={`grid gap-4 ${depts.length >= 3 ? 'lg:grid-cols-3' : depts.length === 2 ? 'md:grid-cols-2' : ''}`}>
        {depts.map((d, i) => {
          const mine = items.filter(x => x.dept === d), parts = priParts(mine);
          const areas = Array.from(new Set(mine.map(x => x.area))).map(a => ({ key: a, label: a, segments: [{ value: mine.filter(x => x.area === a).length, color: DEPT_HEX[d], label: a }] })).sort((a, b) => b.segments[0].value - a.segments[0].value).slice(0, 4);
          return (
            <Card key={d} i={i + 1} title={<span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: DEPT_HEX[d] }} />{d}</span>}
              right={<button type="button" onClick={() => go(d.toLowerCase())} className="text-xs text-brand-600 hover:underline whitespace-nowrap">Open {d} →</button>}>
              <div className="flex items-center gap-3 mb-3">
                <Donut size={104} parts={parts} centre={<Count to={mine.length} />} caption="for you" />
                {parts.length ? <Legend parts={parts} /> : <p className="text-xs text-slate-400">Nothing waiting on you here.</p>}
              </div>
              <Bars rows={areas} empty="" />
              {d === 'PMS' && team.pms && <div className="mt-3 pt-3 border-t border-slate-100"><div className="text-[11px] font-semibold text-slate-500 mb-1.5">Team health</div>
                <div className="grid grid-cols-3 gap-1.5"><Fact l="on track" v={`${team.pms.onTrack}%`} tone={team.pms.onTrack >= 80 ? 'text-emerald-600' : 'text-amber-600'} /><Fact l="overdue" v={team.pms.overdue} tone={team.pms.overdue ? 'text-red-600' : 'text-slate-800'} /><Fact l="in review" v={team.pms.inReview} /></div></div>}
              {d === 'Staffing' && team.staffing && <div className="mt-3 pt-3 border-t border-slate-100"><div className="text-[11px] font-semibold text-slate-500 mb-1.5">Team health</div>
                <div className="grid grid-cols-3 gap-1.5"><Fact l="staffed" v={`${team.staffing.fill}%`} tone={team.staffing.fill >= 95 ? 'text-emerald-600' : 'text-amber-600'} /><Fact l="open complaints" v={team.staffing.openTickets} tone={team.staffing.lateTickets ? 'text-red-600' : 'text-slate-800'} /><Fact l="contracts ending" v={team.staffing.expiring} /></div>
                {!!team.staffing.overdueAmount && <p className="text-xs text-red-600 mt-1.5">{inr(team.staffing.overdueAmount)} in invoices is overdue</p>}</div>}
              {d === 'CRM' && team.crm && <div className="mt-3 pt-3 border-t border-slate-100"><div className="text-[11px] font-semibold text-slate-500 mb-1.5">Team pipeline</div><Funnel rows={team.crm.funnel} color={DEPT_HEX.CRM} /></div>}
            </Card>);
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
        <Card i={4} title="Do these first" sub={bucket === null ? 'Most urgent first, across your departments.' : `Waiting ${W.AGE_BUCKETS[bucket][0]}`}
          right={bucket !== null && <button type="button" onClick={() => setBucket(null)} className="text-xs text-slate-500 underline">Show all</button>}>
          {!listed.length && <p className="text-sm text-slate-400 py-6 text-center">Nothing needs you right now.</p>}
          {shown.map((it, i) => <ItemRow key={it.key} it={it} n={i + 1} showDept={depts.length > 1} />)}
          {listed.length > 7 && <button type="button" onClick={() => setAll(v => !v)} className="w-full pt-2 text-xs text-brand-600 hover:underline">{all ? 'Show fewer' : `Show all ${listed.length}`}</button>}
        </Card>

        <div className="space-y-4">
          <Card i={5} title="How long things wait" sub="Tap a bar to filter the list.">
            <Bars picked={bucket === null ? undefined : String(bucket)} onPick={k => setBucket(bucket === Number(k) ? null : Number(k))}
              rows={age.buckets.map((b, i) => ({ key: String(i), label: b.label, segments: depts.map(d => ({ value: b.by[d] || 0, color: DEPT_HEX[d], label: d })) }))} />
            {age.undated > 0 && <p className="text-[11px] text-slate-400 mt-2">{age.undated} item{age.undated === 1 ? ' has' : 's have'} no waiting date and {age.undated === 1 ? 'is' : 'are'} not in these bars.</p>}
          </Card>

          <StuckCard stuck={stuck} onRemindAll={onRemindAll} i={6} />
        </div>
      </div>
    </div>
  );
}
