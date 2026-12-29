import React from 'react';
import * as S from '../../shared';
import * as M from '../../marketing';

// Charts and tables for the Marketing screens. Plain SVG; colours follow the channel everywhere.
export const num = (n: number) => n.toLocaleString('en-IN');
export const short = (n: number) => n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
export const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const brandName = (id: string) => S.BRANDS.find(b => b.id === id)?.name || id;
export const channel = (id: string) => M.CHANNELS.find(c => c.id === id)!;
const ACCENT = '#4f46e5';

export const Panel = ({ title, sub, right, children, className = '', i = 0 }: any) => (
  <section style={{ animationDelay: `${i * 60}ms` }} className={`cp-in min-w-0 rounded-2xl border border-slate-200/70 bg-white p-4 sm:p-5 shadow-sm ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
      <div><h3 className="text-sm font-semibold text-slate-800">{title}</h3>{sub && <p className="text-xs text-slate-400">{sub}</p>}</div>{right}
    </div>
    {children}
  </section>);

export function Segments({ label, options, value, onChange, dark }: { label: string; options: { id: any; name: string }[]; value: any; onChange: (v: any) => void; dark?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-xl p-1 ${dark ? 'bg-white/10' : 'bg-slate-100'}`}>
      {options.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
        className={`text-xs font-medium px-3 py-1.5 rounded-lg transition ${value === o.id ? 'bg-white text-slate-900 shadow-sm' : dark ? 'text-white/70 hover:text-white' : 'text-slate-500 hover:text-slate-800'}`}>{o.name}</button>)}
    </div>);
}

export const Change = ({ v }: { v: number | null }) => v === null ? <span className="text-[11px] text-slate-400">new</span>
  : <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${v > 0 ? 'bg-emerald-50 text-emerald-700' : v < 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-500'}`}>{v > 0 ? '▲' : v < 0 ? '▼' : '■'} {Math.abs(v)}%</span>;

export function Spark({ values, color = ACCENT, className = 'h-10 w-full' }: { values: number[]; color?: string; className?: string }) {
  const id = React.useId().replace(/:/g, '');
  const lo = Math.min(...values), hi = Math.max(...values), span = hi - lo || 1;
  const pts = values.map((v, i) => `${values.length > 1 ? i / (values.length - 1) * 100 : 50},${28 - (v - lo) / span * 24}`);
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".22" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <polygon fill={`url(#${id})`} points={`0,30 ${pts.join(' ')} 100,30`} />
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={pts.join(' ')} />
    </svg>);
}

export function AreaChart({ series, metric }: { series: M.Summary['series']; metric: 'reach' | 'engagement' }) {
  const [at, setAt] = React.useState<number | null>(null);
  const W = 600, H = 200, n = series.length;
  const raw = Math.max(1, ...series.flatMap(s => M.CHANNELS.map(c => s[c.id][metric])));
  const step = Math.pow(10, Math.floor(Math.log10(raw))) / 2, top = Math.ceil(raw / step) * step; // round scale
  const x = (i: number) => n > 1 ? i / (n - 1) * W : W / 2, y = (v: number) => H - v / top * H;
  const hit = at === null ? null : series[at];
  return (
    <div>
      <div className="flex gap-4 text-xs text-slate-500 mb-3">{M.CHANNELS.map(c => <span key={c.id} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />{c.name}</span>)}</div>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between h-52 text-[10px] text-slate-400 tabular-nums text-right w-8">{[1, .75, .5, .25, 0].map(f => <span key={f} className="leading-none">{short(top * f)}</span>)}</div>
        <div className="relative flex-1 min-w-0 h-52">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-full overflow-visible touch-none" role="img" aria-label={`Daily ${metric} for Facebook and Instagram`}
            onPointerMove={e => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / (r.width || 1) * (n - 1))))); }} onPointerLeave={() => setAt(null)}>
            {[0, .25, .5, .75, 1].map(f => <line key={f} x1="0" x2={W} y1={y(top * f)} y2={y(top * f)} stroke="#eef2f7" vectorEffect="non-scaling-stroke" />)}
            {M.CHANNELS.map(c => { const pts = series.map((s, i) => `${x(i)},${y(s[c.id][metric])}`).join(' '); return (<g key={c.id}>
              <polygon fill={c.color} opacity=".08" points={`0,${H} ${pts} ${W},${H}`} />
              <polyline fill="none" stroke={c.color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={pts} /></g>); })}
            {at !== null && <line x1={x(at)} x2={x(at)} y1="0" y2={H} stroke="#94a3b8" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
          </svg>
          {hit && <div className="pointer-events-none absolute top-0 rounded-xl bg-slate-900 text-white text-xs px-3 py-2 shadow-lg whitespace-nowrap" style={{ left: `${at! / Math.max(1, n - 1) * 100}%`, transform: `translateX(${at! > n / 2 ? '-108%' : '8%'})` }}>
            <div className="text-white/60 mb-1">{day(hit.date)}</div>
            {M.CHANNELS.map(c => <div key={c.id} className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: c.color }} />{c.name}<b className="ml-auto pl-3 tabular-nums">{num(hit[c.id][metric])}</b></div>)}
          </div>}
        </div>
      </div>
      <div className="flex justify-between pl-10 mt-1.5 text-[10px] text-slate-400"><span>{day(series[0].date)}</span><span>{day(series[Math.floor((n - 1) / 2)].date)}</span><span>{day(series[n - 1].date)}</span></div>
    </div>);
}

export function WeekBars({ rows }: { rows: { day: string; posts: number; average: number }[] }) {
  const top = Math.max(1, ...rows.map(r => r.average));
  const best = rows.find(r => r.posts && r.average === top);
  return (
    <div>
      <div className="flex items-end gap-2 h-36">{rows.map(r => (
        <div key={r.day} className="flex-1 flex flex-col items-center justify-end h-full" title={r.posts ? `${r.day}: ${num(r.average)} average engagement from ${r.posts} posts` : `${r.day}: no posts`}>
          {r === best && <span className="text-[11px] font-semibold text-slate-700 mb-1 tabular-nums">{num(r.average)}</span>}
          <div className="w-full max-w-8 rounded-t-md" style={{ height: `${r.average / top * 80}%`, minHeight: 3, background: r === best ? ACCENT : '#c7d2fe' }} />
        </div>))}</div>
      <div className="flex gap-2 mt-1.5">{rows.map(r => <span key={r.day} className={`flex-1 text-center text-[11px] ${r === best ? 'font-semibold text-slate-800' : 'text-slate-400'}`}>{r.day}</span>)}</div>
      <p className="text-xs text-slate-500 mt-3">{best ? <>Posts on <b>{best.day}</b> did best in this period.</> : 'No posts in this period.'}</p>
    </div>);
}

export type Col<T> = { key: string; label: string; value: (r: T) => number | string; show: (r: T) => React.ReactNode; right?: boolean };
export function SortTable<T>({ cols, rows, start, rowKey, limit, empty = 'Nothing in this period.' }: { cols: Col<T>[]; rows: T[]; start: string; rowKey: (r: T, i: number) => string; limit?: number; empty?: string }) {
  const [sort, setSort] = React.useState({ key: start, down: true });
  const [all, setAll] = React.useState(false);
  const col = cols.find(c => c.key === sort.key) || cols[0];
  const sorted = [...rows].sort((a, b) => { const x = col.value(a), y = col.value(b); return (x < y ? -1 : x > y ? 1 : 0) * (sort.down ? -1 : 1); });
  const shown = limit && !all ? sorted.slice(0, limit) : sorted;
  if (!rows.length) return <p className="text-xs text-slate-400">{empty}</p>;
  return (
    <div>
      <div className="overflow-x-auto -mx-4 sm:-mx-5">
        <table className="w-full text-xs min-w-[640px]">
          <thead><tr className="border-y border-slate-100 bg-slate-50/70">{cols.map(c => (
            <th key={c.key} aria-sort={sort.key === c.key ? (sort.down ? 'descending' : 'ascending') : 'none'} className={`px-4 py-2 font-medium text-slate-500 whitespace-nowrap ${c.right ? 'text-right' : 'text-left'}`}>
              <button type="button" onClick={() => setSort(s => ({ key: c.key, down: s.key === c.key ? !s.down : true }))} className="hover:text-slate-800">{c.label}<span className="inline-block w-3 text-indigo-600">{sort.key === c.key ? (sort.down ? '↓' : '↑') : ''}</span></button></th>))}</tr></thead>
          <tbody className="divide-y divide-slate-100">{shown.map((r, i) => (
            <tr key={rowKey(r, i)} className="hover:bg-indigo-50/40 transition">{cols.map(c => <td key={c.key} className={`px-4 py-2.5 whitespace-nowrap text-slate-700 ${c.right ? 'text-right tabular-nums' : ''}`}>{c.show(r)}</td>)}</tr>))}</tbody>
        </table>
      </div>
      {!!limit && rows.length > limit && <button type="button" onClick={() => setAll(!all)} className="mt-3 text-xs font-medium text-indigo-600 hover:underline">{all ? 'Show fewer' : `Show all ${rows.length}`}</button>}
    </div>);
}

export const Hero = ({ title, note, badge, children }: { title: string; note: React.ReactNode; badge?: React.ReactNode; children?: React.ReactNode }) => (
  <div className="cp-in relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-800 text-white p-5 sm:p-6">
    <div aria-hidden className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
    <div className="relative flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-xl sm:text-2xl font-semibold">{title}</h1><p className="text-sm text-white/70 mt-1">{note}</p>{badge}</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  </div>);

export const Stat = ({ label, value, change, i = 0, children }: { label: string; value: React.ReactNode; change?: React.ReactNode; i?: number; children?: React.ReactNode }) => (
  <div style={{ animationDelay: `${i * 60}ms` }} className="cp-in rounded-2xl border border-slate-200/70 bg-white shadow-sm overflow-hidden">
    <div className="px-4 py-3"><div className="flex items-center justify-between gap-2"><span className="text-xs text-slate-500">{label}</span>{change}</div>
      <div className="text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-slate-900 mt-1">{value}</div></div>
    {children}
  </div>);

export const Problem = ({ children }: { children: React.ReactNode }) => <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{children}</div>;
export const Nothing = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="py-10 text-center"><p className="text-sm font-semibold text-slate-700">{title}</p><p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">{children}</p></div>);

export const NoBrand = () => <Panel title="No brand assigned yet"><p className="text-sm text-slate-500">You are in Marketing but no brand is assigned to you. Ask an administrator to tick HSJB or TEEMAR for you under Administration, Roles &amp; Permissions, Marketing, Permissions.</p></Panel>;

export function BrandPick({ mine, value, onChange }: { mine: string[]; value: string; onChange: (v: string) => void }) {
  return mine.length > 1 ? <Segments dark label="Brand" value={value} onChange={onChange} options={[{ id: 'all', name: 'Both' }, ...mine.map(id => ({ id, name: brandName(id) }))]} />
    : <span className="self-center text-sm font-medium">{brandName(mine[0])}</span>;
}

// The signed-in person's brands and rights on a Marketing page.
export function useMkt(section: string) {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  return { mine: S.mktBrands(email, admin), edit: S.mktCan(email, admin, section, 'Edit'), full: S.mktCan(email, admin, section, 'Full') };
}

// One value per day. Separate charts for separate units, never two scales on one.
export function DayBars({ rows, color, format }: { rows: { date: string; value: number }[]; color: string; format: (n: number) => string }) {
  const top = Math.max(1, ...rows.map(r => r.value));
  const [at, setAt] = React.useState<number | null>(null);
  const hit = at === null ? null : rows[at];
  return (
    <div>
      <p className="text-xs text-slate-500 h-4 mb-2 tabular-nums">{hit ? <>{day(hit.date)}: <b className="text-slate-800">{format(hit.value)}</b></> : <>Highest day: {format(Math.max(0, ...rows.map(r => r.value)))}</>}</p>
      <div className="flex items-end gap-px h-32 border-b border-slate-200" onPointerLeave={() => setAt(null)}>{rows.map((r, i) => (
        <div key={r.date} onPointerEnter={() => setAt(i)} className="flex-1 h-full flex items-end">
          <div className="w-full rounded-t" style={{ height: `${r.value / top * 100}%`, minHeight: r.value ? 2 : 0, background: color, opacity: at === null || at === i ? 1 : .45 }} />
        </div>))}</div>
      <div className="flex justify-between mt-1.5 text-[10px] text-slate-400"><span>{day(rows[0].date)}</span><span>{day(rows[rows.length - 1].date)}</span></div>
    </div>);
}
