import React from 'react';
import { Count } from '../portal/PortalKit';

// Small SVG/CSS charts for My Work. Animations reuse the cp-* classes, which switch off for reduced motion.
export const PRI_HEX: Record<string, string> = { Critical: '#ef4444', High: '#f59e0b', Normal: '#3b82f6', Low: '#cbd5e1' };
export const PRI_PILL: Record<string, string> = { Critical: 'bg-red-100 text-red-700', High: 'bg-amber-100 text-amber-700', Normal: 'bg-blue-100 text-blue-700', Low: 'bg-slate-100 text-slate-600' };
export const PRIS = ['Critical', 'High', 'Normal', 'Low'];
export const DEPT_HEX: Record<string, string> = { PMS: '#3b5bdb', Staffing: '#7c3aed', CRM: '#0284c7' };
export type Item = { key: string; dept: string; pri: string; title: string; sub: string; area: string; client?: string; days?: number; score: number; open: () => void };

export const Card = ({ title, sub, right, children, i = 0, className = '' }: any) => (
  <section style={{ animationDelay: `${i * 70}ms` }} className={`cp-in rounded-2xl border border-slate-200 bg-white p-4 min-w-0 ${className}`}>
    {(title || right) && <div className="flex items-start justify-between gap-2 mb-3">
      <div className="min-w-0"><h3 className="text-sm font-semibold text-slate-800">{title}</h3>{sub && <p className="text-xs text-slate-400">{sub}</p>}</div>{right}
    </div>}
    {children}
  </section>);

export const Stat = ({ label, value, unit = '', tone = 'text-slate-800', sub, i = 0, onClick }: any) => (
  <button type="button" onClick={onClick} disabled={!onClick} style={{ animationDelay: `${i * 60}ms` }} className={`cp-in text-left rounded-2xl border border-slate-200 bg-white px-4 py-3 ${onClick ? 'cp-lift' : 'cursor-default'}`}>
    <div className="text-xs text-slate-500">{label}</div>
    <div className={`text-2xl font-semibold tabular-nums ${tone}`}>{typeof value === 'number' ? <Count to={value} /> : value}{unit}</div>
    {sub && <div className="text-[11px] text-slate-400">{sub}</div>}
  </button>);

export function Donut({ parts, centre, caption, size = 128, picked, onPick }: { parts: { label: string; value: number; color: string }[]; centre: React.ReactNode; caption?: string; size?: number; picked?: string; onPick?: (l: string) => void }) {
  const total = parts.reduce((a, p) => a + p.value, 0), r = 42, len = 2 * Math.PI * r;
  let at = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="-rotate-90 w-full h-full" role="img" aria-label={parts.map(p => `${p.label} ${p.value}`).join(', ') || 'Nothing'}>
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e2e8f0" strokeWidth="11" />
        {parts.filter(p => p.value).map(p => { const part = p.value / total * len, offset = -at; at += part; return (
          <circle key={p.label} className="cp-ring" cx="50" cy="50" r={r} fill="none" stroke={p.color} strokeWidth={picked === p.label ? 15 : 11}
            strokeDasharray={`${Math.max(0, part - 1)} ${len}`} strokeDashoffset={offset} style={{ '--len': `${part + offset}`, cursor: onPick ? 'pointer' : undefined } as any}
            onClick={onPick ? () => onPick(p.label) : undefined}><title>{`${p.label}: ${p.value}`}</title></circle>); })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="text-2xl font-semibold text-slate-800 tabular-nums leading-none">{centre}</div>
        {caption && <div className="text-[10px] text-slate-400 mt-1">{caption}</div>}
      </div>
    </div>);
}

export const Legend = ({ parts, picked, onPick }: any) => (
  <ul className="space-y-1 min-w-0 flex-1">{parts.map((p: any) => (
    <li key={p.label}><button type="button" disabled={!onPick} onClick={() => onPick(p.label)} className={`w-full flex items-center gap-2 text-xs rounded-md px-1.5 py-0.5 ${picked === p.label ? 'bg-slate-100 font-semibold' : onPick ? 'hover:bg-slate-50' : ''}`}>
      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} /><span className="text-slate-600 truncate flex-1 text-left">{p.label}</span><span className="tabular-nums text-slate-800">{p.value}</span>
    </button></li>))}</ul>);

export type BarRow = { key: string; label: string; segments: { value: number; color: string; label: string }[]; note?: React.ReactNode };
// Horizontal stacked bars. `max` fixes the scale (for percentages); otherwise the longest row fills the width.
export function Bars({ rows, max, picked, onPick, wide, empty = 'Nothing to show.' }: { rows: BarRow[]; max?: number; picked?: string; onPick?: (key: string) => void; wide?: boolean; empty?: string }) {
  const sum = (r: BarRow) => r.segments.reduce((a, s) => a + s.value, 0);
  const top = max || Math.max(1, ...rows.map(sum));
  if (!rows.length) return <p className="text-xs text-slate-400 py-2">{empty}</p>;
  return (
    <ul className="space-y-1.5">{rows.map((r, i) => (
      <li key={r.key}><button type="button" disabled={!onPick} onClick={() => onPick!(r.key)} aria-pressed={onPick ? picked === r.key : undefined} className={`w-full flex items-center gap-2 rounded-lg px-1 py-0.5 ${picked === r.key ? 'bg-brand-50' : onPick ? 'hover:bg-slate-50' : 'cursor-default'}`}>
        <span className={`${wide ? 'w-32' : 'w-24'} shrink-0 text-xs text-left text-slate-500 truncate`} title={r.label}>{r.label}</span>
        <span className="flex-1 h-4 rounded-md bg-slate-100 overflow-hidden flex">{r.segments.filter(s => s.value).map(s => (
          <span key={s.label} className="cp-bar block h-full" title={`${s.label}: ${s.value}`} style={{ width: `${Math.min(100, s.value / top * 100)}%`, background: s.color, animationDelay: `${120 + i * 60}ms` }} />))}</span>
        <span className="min-w-[2.25rem] text-xs text-right text-slate-700 tabular-nums">{r.note ?? sum(r)}</span>
      </button></li>))}</ul>);
}

export function Funnel({ rows, color }: { rows: { l: string; n: number }[]; color: string }) {
  const top = Math.max(1, ...rows.map(r => r.n));
  return (
    <ul className="space-y-1">{rows.map((r, i) => (
      <li key={r.l} className="flex items-center gap-2">
        <span className="w-20 shrink-0 text-xs text-slate-500">{r.l}</span>
        <span className="flex-1 flex justify-center h-5">{r.n > 0 && <span className="cp-bar block h-full rounded-md" style={{ width: `${Math.max(6, r.n / top * 100)}%`, background: color, opacity: 1 - i * 0.14, transformOrigin: 'center', animationDelay: `${i * 80}ms` }} />}</span>
        <span className="w-6 text-xs text-right text-slate-700 tabular-nums">{r.n}</span>
      </li>))}</ul>);
}

export const ItemRow = ({ it, n, showDept, hint }: { it: Item; n?: number; showDept?: boolean; hint?: string }) => (
  <button type="button" onClick={it.open} className="group w-full text-left flex items-start gap-3 px-2 py-2.5 border-b border-slate-100 last:border-0 rounded-lg hover:bg-slate-50 transition-colors">
    {n !== undefined && <span className="w-6 h-6 shrink-0 rounded-full text-xs font-semibold flex items-center justify-center text-white" style={{ background: PRI_HEX[it.pri] === PRI_HEX.Low ? '#94a3b8' : PRI_HEX[it.pri] }}>{n}</span>}
    <span className="flex-1 min-w-0">
      <span className="block text-sm text-slate-800">{it.title}</span>
      <span className="block text-xs text-slate-400 truncate">{it.sub}</span>
      {hint && <span className="block text-xs text-brand-600">→ {hint}</span>}
    </span>
    <span className={`mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap ${PRI_PILL[it.pri]}`}>{it.pri}</span>
    {showDept && <span className="mt-0.5 text-[10px] px-2 py-0.5 rounded-full font-medium text-white whitespace-nowrap" style={{ background: DEPT_HEX[it.dept] }}>{it.dept}</span>}
    <span className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-0.5 transition-all">›</span>
  </button>);

export const priParts = (items: { pri: string }[]) => PRIS.map(p => ({ label: p, value: items.filter(i => i.pri === p).length, color: PRI_HEX[p] })).filter(p => p.value);
