// Building blocks of the Client Portal look (animations live in index.css under "Client Portal").
import React from 'react';
import * as S from '../../shared';
import * as C from '../../clientPortal';
import { Ico, fmtDate } from '../staffing/StaffKit';
import { StatusPill, Pill } from './Tickets';

const still = () => typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A number that counts up when it appears.
export function Count({ to }: { to: number }) {
  const [n, setN] = React.useState(() => still() ? to : 0);
  React.useEffect(() => {
    if (still()) { setN(to); return; }
    let raf = 0, start = -1; // timed from the first frame, so it cannot depend on which clock the frames use
    const step = (now: number) => { if (start < 0) start = now; const p = Math.min(1, (now - start) / 800); setN(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    const done = setTimeout(() => { cancelAnimationFrame(raf); setN(to); }, 1000); // frames stop in background tabs; the true number must still show
    return () => { cancelAnimationFrame(raf); clearTimeout(done); };
  }, [to]);
  return <>{n}</>;
}

export function Ring({ pct, value, label, onClick }: { pct: number; value: string; label: string; onClick: () => void }) {
  const len = 2 * Math.PI * 40, shown = Math.max(0, Math.min(100, pct));
  return (
    <button type="button" onClick={onClick} className="cp-btn text-center rounded-2xl" aria-label={`${label}: ${value}`}>
      <span className="relative block w-24 h-24">
        <svg viewBox="0 0 96 96" className="w-24 h-24 -rotate-90" aria-hidden>
          <circle cx="48" cy="48" r="40" fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="9" />
          <circle cx="48" cy="48" r="40" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" className="cp-ring" strokeDasharray={len} strokeDashoffset={len * (1 - shown / 100)} style={{ ['--len' as any]: len }} />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">{value}</span>
      </span>
      <span className="block text-[11px] opacity-90 mt-1">{label}</span>
    </button>
  );
}

export const Card = ({ title, icon, hint, delay = 0, children }: any) => (
  <section className="cp-in rounded-2xl border border-slate-200 bg-white mb-4" style={{ animationDelay: `${delay}ms` }}>
    <header className="flex items-center gap-2.5 px-4 py-3 border-b border-slate-100">
      <span className="w-8 h-8 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center"><Ico n={icon} className="w-4 h-4" /></span>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>{hint && <span className="text-[11px] text-slate-400">{hint}</span>}
    </header>
    <div className="p-4">{children}</div>
  </section>
);
export const Empty = ({ children }: any) => <div className="text-sm text-slate-400 py-6 text-center">{children}</div>;
export const Table = ({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) => rows.length ? (
  <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 border-b border-slate-200"><tr>{head.map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
    <tbody className="divide-y divide-slate-100">{rows.map((r, i) => <tr key={i} className="cp-row align-top hover:bg-slate-50" style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>{r.map((c, j) => <S.Td key={j}>{c}</S.Td>)}</tr>)}</tbody></table></div>
) : <Empty>{empty}</Empty>;
export const Row = ({ l, v }: { l: string; v: any }) => <div className="flex justify-between gap-4 py-2 border-b border-slate-100 text-sm"><span className="text-slate-500">{l}</span><span className="text-slate-800 font-medium text-right">{v || '—'}</span></div>;

// Tab bar with a highlight that slides to the chosen tab.
export function Tabs({ tabs, value, onChange, icons, labels, badge, alert }: any) {
  const box = React.useRef<HTMLDivElement>(null);
  const [mark, setMark] = React.useState<{ x: number; w: number } | null>(null);
  React.useLayoutEffect(() => {
    const place = () => { const el = box.current?.querySelector<HTMLElement>('[aria-selected="true"]'); if (el && el.offsetWidth) { setMark({ x: el.offsetLeft, w: el.offsetWidth }); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } };
    place(); window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [value]);
  return (
    <div ref={box} role="tablist" className="relative flex gap-1 overflow-x-auto mb-4 p-1.5 rounded-2xl bg-white border border-slate-200">
      {mark && <span className="cp-mark absolute top-1.5 bottom-1.5 rounded-xl bg-brand-500" style={{ left: mark.x, width: mark.w }} />}
      {tabs.map((t: string) => { const on = value === t; return (
        <button key={t} type="button" role="tab" aria-selected={on} onClick={() => onChange(t)} className={`relative z-10 flex items-center gap-1.5 text-sm px-3.5 py-2 rounded-xl whitespace-nowrap transition-colors ${on ? `text-white ${mark ? '' : 'bg-brand-500'}` : 'text-slate-600 hover:bg-slate-50'}`}>
          <Ico n={icons[t]} className="w-4 h-4" />{labels[t] || t}
          {badge[t] > 0 && <span className={`text-[11px] px-1.5 rounded-full ${alert ? 'bg-red-500 text-white pulse-soft' : 'bg-slate-100 text-slate-600'}`}>{badge[t]}</span>}
        </button>); })}
    </div>
  );
}

const FILTERS: [string, (t: any) => boolean][] = [['All', () => true], ['Open', t => t.status !== 'Closed' && t.status !== 'Awaiting client'], ['Waiting for you', t => t.status === 'Awaiting client'], ['Closed', t => t.status === 'Closed']];
const STEP_NAMES = ['Raised', 'Being worked on', 'Under review', 'Your confirmation', 'Closed'];

// The client's tickets as cards with a progress line.
export function TicketCards({ list, today, onOpen, onRaise, raiseLabel }: { list: any[]; today: string; onOpen: (id: string) => void; onRaise?: () => void; raiseLabel: string }) {
  const [filter, setFilter] = React.useState('All'); const [q, setQ] = React.useState('');
  const test = FILTERS.find(f => f[0] === filter)![1];
  const shown = list.filter(t => test(t) && `${t.id} ${t.subject} ${t.category}`.toLowerCase().includes(q.trim().toLowerCase())).slice().reverse();
  return (
    <div>
      <div className="flex gap-2 flex-wrap items-center mb-3">
        {FILTERS.map(([name, f]) => <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)} className={`cp-btn text-sm px-3.5 py-1.5 rounded-full border ${filter === name ? 'bg-brand-500 border-brand-500 text-white' : 'bg-white border-slate-200 text-slate-600'}`}>{name} <span className="opacity-70 tabular-nums">{list.filter(f).length}</span></button>)}
        <input aria-label="Search tickets" placeholder="Search tickets" value={q} onChange={e => setQ(e.target.value)} className="ml-auto text-sm rounded-xl border border-slate-200 bg-white px-3 py-1.5 w-full sm:w-56" />
      </div>
      {shown.map((t, i) => { const step = C.ticketStep(t); return (
        <button key={t.id + filter} type="button" onClick={() => onOpen(t.id)} style={{ animationDelay: `${Math.min(i, 10) * 60}ms` }} className={`cp-in cp-lift w-full text-left rounded-2xl bg-white border p-4 mb-3 ${t.status === 'Awaiting client' ? 'border-amber-300' : 'border-slate-200'}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0"><div className="font-semibold text-slate-800">{t.subject}</div><div className="text-xs text-slate-400">{t.id} · {t.category} · raised {fmtDate(t.raisedOn)}</div></div>
            <div className="flex gap-1.5 flex-wrap justify-end"><Pill tone={C.PRIORITY_TONE[t.priority]}>{t.priority}</Pill><StatusPill t={t} side="client" /></div>
          </div>
          <div className="flex gap-1 mt-3" aria-hidden>{STEP_NAMES.map((n, j) => <span key={n} className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">{j <= step && <span className="cp-bar block h-full w-full bg-brand-500" style={{ animationDelay: `${150 + j * 120}ms` }} />}</span>)}</div>
          <div className="flex justify-between text-[11px] text-slate-500 mt-1"><span>Step {step + 1} of 5 · {STEP_NAMES[step]}</span><span className={C.isOverdue(t, today) ? 'text-red-600 font-semibold' : ''}>Target {fmtDate(t.due)}</span></div>
        </button>); })}
      {!shown.length && <div className="cp-in rounded-2xl border border-dashed border-slate-200 bg-white text-center py-10 px-4">
        <span className="cp-float mx-auto w-14 h-14 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center mb-3"><Ico n="flag" className="w-6 h-6" /></span>
        <div className="text-sm font-medium text-slate-700">{list.length ? 'No tickets match' : 'No tickets yet'}</div>
        {onRaise && <><div className="text-xs text-slate-400 mb-3">Raise one and follow every step here.</div>
        <button type="button" onClick={onRaise} className="cp-btn rounded-xl bg-brand-500 text-white text-sm font-medium px-4 py-2">+ {raiseLabel}</button></>}
      </div>}
    </div>
  );
}
