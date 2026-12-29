import React from 'react';
import * as S from '../../shared';
import * as M from '../../marketing';
import { Card } from '../mywork/Charts';

// Marketing results dashboard. Stage 1a shows made-up figures (marketing.sampleData) until Meta is connected.
const PERIODS = [7, 30, 90];
const METRICS: { id: 'followers' | 'reach' | 'engagement' | 'posts'; label: string }[] = [{ id: 'followers', label: 'Followers' }, { id: 'reach', label: 'Reach' }, { id: 'engagement', label: 'Engagement' }, { id: 'posts', label: 'Posts published' }];
const num = (n: number) => n.toLocaleString('en-IN');
const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const brandName = (id: string) => S.BRANDS.find(b => b.id === id)?.name || id;

const Change = ({ v }: { v: number | null }) => v === null ? <span className="text-slate-400">no earlier figure</span>
  : <span className={v > 0 ? 'text-emerald-600' : v < 0 ? 'text-red-600' : 'text-slate-500'}>{v > 0 ? '▲' : v < 0 ? '▼' : '■'} {Math.abs(v)}%</span>;

function Trend({ series, metric }: { series: M.Summary['series']; metric: 'reach' | 'engagement' }) {
  const [at, setAt] = React.useState<number | null>(null);
  const W = 600, H = 180, n = series.length;
  const top = Math.max(1, ...series.flatMap(s => M.CHANNELS.map(c => s[c.id][metric])));
  const x = (i: number) => n > 1 ? i / (n - 1) * W : W / 2, y = (v: number) => H - 6 - v / top * (H - 16);
  const shown = at === null ? series[n - 1] : series[at];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mb-2">
        {M.CHANNELS.map(c => <span key={c.id} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />{c.name} <b className="tabular-nums text-slate-700">{num(shown[c.id][metric])}</b></span>)}
        <span className="ml-auto">{day(shown.date)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-44 touch-none" role="img" aria-label={`Daily ${metric} for Facebook and Instagram`}
        onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / (r.width || 1) * (n - 1))))); }} onPointerLeave={() => setAt(null)}>
        {[0.25, 0.5, 0.75, 1].map(f => <line key={f} x1="0" x2={W} y1={y(top * f)} y2={y(top * f)} stroke="#e2e8f0" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
        {M.CHANNELS.map(c => <polyline key={c.id} fill="none" stroke={c.color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" points={series.map((s, i) => `${x(i)},${y(s[c.id][metric])}`).join(' ')} />)}
        {at !== null && <line x1={x(at)} x2={x(at)} y1="0" y2={H} stroke="#94a3b8" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400"><span>{day(series[0].date)}</span><span>{day(series[n - 1].date)}</span></div>
    </div>);
}

export default function MktDashboard() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const mine = S.mktBrands(email, admin);
  const [brand, setBrand] = React.useState('all');
  const [period, setPeriod] = React.useState(30);
  const [metric, setMetric] = React.useState<'reach' | 'engagement'>('reach');
  const brands = mine.includes(brand) ? [brand] : mine;
  const data = React.useMemo(() => M.sampleData(S.TODAY_ISO), []);
  const s = M.summarize(data, brands, period, S.TODAY_ISO);
  const tab = (on: boolean) => `text-xs px-3 py-1.5 rounded-lg border ${on ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`;

  if (!mine.length) return (
    <Card title="No brand assigned yet"><p className="text-sm text-slate-500">You are in Marketing but no brand is assigned to you. Ask an administrator to tick HSJB or TEEMAR for you under Administration, Roles &amp; Permissions, Marketing, Permissions.</p></Card>);

  const moved = METRICS.filter(m => s.change[m.id] !== null && s.change[m.id] !== 0).sort((a, b) => Math.abs(s.change[b.id]!) - Math.abs(s.change[a.id]!));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold text-slate-800 mr-auto">Marketing results</h1>
        {mine.length > 1 && <div role="group" aria-label="Brand" className="flex gap-1.5">{['all', ...mine].map(id => <button key={id} aria-pressed={brand === id} onClick={() => setBrand(id)} className={tab(brand === id)}>{id === 'all' ? 'Both' : brandName(id)}</button>)}</div>}
        {mine.length === 1 && <span className="text-xs font-medium text-slate-600">{brandName(mine[0])}</span>}
        <div role="group" aria-label="Period" className="flex gap-1.5">{PERIODS.map(p => <button key={p} aria-pressed={period === p} onClick={() => setPeriod(p)} className={tab(period === p)}>{p} days</button>)}</div>
      </div>
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"><b>Sample figures.</b> Meta is not connected yet, so none of the numbers on this page are real.</div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {METRICS.map((m, i) => (
          <div key={m.id} style={{ animationDelay: `${i * 60}ms` }} className="cp-in rounded-2xl border border-slate-200 bg-white px-4 py-3">
            <div className="text-xs text-slate-500">{m.label}</div>
            <div className="text-2xl font-semibold tabular-nums text-slate-800">{num(s.now[m.id])}</div>
            <div className="text-[11px]"><Change v={s.change[m.id]} /></div>
          </div>))}
      </div>
      <Card title="Daily trend" sub={`Last ${period} days`} right={<div className="flex gap-1.5">{(['reach', 'engagement'] as const).map(k => <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)} className={tab(metric === k)}>{k === 'reach' ? 'Reach' : 'Engagement'}</button>)}</div>}>
        <Trend series={s.series} metric={metric} />
      </Card>
      <div className="grid lg:grid-cols-3 gap-3">
        <Card title="Top posts" sub="By engagement" className="lg:col-span-2">
          {s.top.length ? <ul className="divide-y divide-slate-100">{s.top.map((p, i) => (
            <li key={i} className="flex items-center gap-3 py-2 text-xs">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: M.CHANNELS.find(c => c.id === p.channel)!.color }} title={p.channel} />
              <span className="min-w-0 flex-1"><span className="block truncate text-slate-700 font-medium">{p.title}</span><span className="text-slate-400">{brandName(p.brand)} · {M.CHANNELS.find(c => c.id === p.channel)!.name} · {day(p.date)}</span></span>
              <span className="text-right tabular-nums"><b className="block text-slate-700">{num(p.engagement)}</b><span className="text-slate-400">{num(p.reach)} reach</span></span>
            </li>))}</ul> : <p className="text-xs text-slate-400">No posts in this period.</p>}
        </Card>
        <Card title="What changed" sub={`Against the ${period} days before`}>
          {moved.length ? <ul className="space-y-2">{moved.map(m => (
            <li key={m.id} className="text-xs text-slate-600"><b className="text-slate-800">{m.label}</b> <Change v={s.change[m.id]} /><div className="text-slate-400 tabular-nums">{num(s.prev[m.id])} to {num(s.now[m.id])}</div></li>))}</ul>
            : <p className="text-xs text-slate-400">No change to report.</p>}
        </Card>
      </div>
    </div>);
}
