import React from 'react';
import * as S from '../../shared';
import * as db from '../../db';
import * as T from '../../staffing';
import { createPortal } from 'react-dom';
import { openFile } from '../crm/CrmKit';

export { MiniTiles, Toolbar, fmtDate, openFile } from '../crm/CrmKit';

// ---- Staffing form look (shared by every Staffing form) ----
export const inputCls = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder-slate-300 shadow-sm shadow-slate-100 transition focus:outline-none focus:ring-2 focus:ring-brand-200 focus:border-brand-400 disabled:bg-slate-50 disabled:text-slate-500';
export { inputCls as cls };

// This login's rights on one Staffing page (see S.staffRight): view / edit (add + change) / del (delete).
export function useStaffCap(section: string) {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const rank = S.CRM_RIGHT_RANK[S.staffRight(email, admin, section)] || 0;
  return { view: rank >= 1, edit: rank >= 2, del: rank >= 3 };
}

// Clients this login may see: null = all, otherwise the clients they are assigned to (Site Supervisor / Key Accounts Officer rows).
export function useStaffScope(): string[] | null {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  return S.staffClientIds(email, admin);
}
export function useStaffStore(key: string) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const canEdit = useStaffCap(S.staffSectionOfKey(key)).edit;
  const scope = useStaffScope();
  const all: any[] = Array.isArray(admin?.[key]) ? admin[key] : [];
  const byId = key === T.STAFF_KEYS.clients || key === T.STAFF_KEYS.onboarding;
  const list = scope === null ? all : all.filter(x => byId ? scope.includes(x.id) : x.clientId ? scope.includes(x.clientId) : true);
  const set = (u: (l: any[]) => any[]) => { if (!canEdit) return; patchAdmin(key, (v: any) => u(Array.isArray(v) ? v : [])); };
  const upsert = (rec: any) => set(l => l.some(x => x.id === rec.id) ? l.map(x => x.id === rec.id ? rec : x) : [...l, rec]);
  const remove = (id: string) => set(l => l.filter(x => x.id !== id));
  return { list, set, upsert, remove };
}

// Month filter shown on the right of a page header: this month by default, with back / forward arrows.
export function MonthNav({ month, setMonth, label }: { month: string; setMonth: (m: string) => void; label?: string }) {
  const now = T.monthOf(S.TODAY_ISO);
  return (
    <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-1.5 py-1 shadow-sm shadow-slate-100">
      {label && <span className="text-[11px] text-slate-400 pl-1.5">{label}</span>}
      <button type="button" aria-label="Previous month" onClick={() => setMonth(T.addMonth(month, -1))} className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100">‹</button>
      <div className="relative"><span className="block w-28 text-center text-sm font-medium text-slate-800">{T.monthLabel(month)}</span></div>
      <button type="button" aria-label="Next month" onClick={() => setMonth(T.addMonth(month, 1))} className="w-7 h-7 rounded-lg text-slate-500 hover:bg-slate-100">›</button>
      {month !== now && <button type="button" onClick={() => setMonth(now)} className="text-[11px] font-medium text-brand-600 hover:bg-brand-50 rounded-lg px-2 py-1">This month</button>}
    </div>
  );
}

// The default onboarding checklist (Super Admin / Full on Onboarding can change it), or the built-in one.
export const useDefaultSteps = (): T.StepDef[] => {
  const { admin } = React.useContext(S.AdminDataContext);
  const v = admin?.[T.STAFF_KEYS.config];
  return Array.isArray(v?.steps) && v.steps.length ? v.steps : T.DEFAULT_ONBOARDING_STEPS;
};

export async function uploadStaffFile(file: File) {
  const r = await db.uploadLibraryDoc('staff-' + S.uid('F'), file);
  return { path: r.filePath, name: r.fileName, size: r.fileSize, on: S.TODAY_ISO };
}

export function FileBox({ value, onChange, disabled }: { value: any; onChange: (f: any) => void; disabled?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const pick = async (f?: File) => {
    if (!f) return; setBusy(true);
    try { onChange(await uploadStaffFile(f)); } catch (e: any) { window.alert(e?.message || 'Upload failed.'); }
    setBusy(false);
  };
  return (
    <div className="flex items-center gap-2 flex-wrap">
      {value?.path && <button type="button" onClick={() => openFile(value)} className="text-sm text-brand-600 hover:underline truncate max-w-[16rem]">{value.name}</button>}
      {!disabled && <input type="file" disabled={busy} onChange={e => pick(e.target.files?.[0])} className="text-xs text-slate-500" />}
      {busy && <span className="text-xs text-slate-400">Uploading…</span>}
      {!value?.path && disabled && <span className="text-xs text-slate-400">—</span>}
    </div>
  );
}

export const StatusPill = ({ v }: { v: string }) => v ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${T.STAFF_STATUS_TONE[v] || 'bg-slate-100 text-slate-600'}`}>{v}</span> : <span className="text-slate-300">—</span>;

const ICONS: Record<string, string> = {
  building: '<path d="M4 21V5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v16"/><path d="M14 9h5a1 1 0 0 1 1 1v11"/><path d="M8 8h2M8 12h2M8 16h2M17 13h1M17 17h1"/><path d="M3 21h18"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.3"/><path d="M17 14.2c2.3.3 4 2.3 4 4.8"/>',
  money: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9v.01M18 15v.01"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  clipboard: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  pin: '<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  note: '<path d="M5 4h14v12l-4 4H5z"/><path d="M15 20v-4h4M8 9h8M8 13h4"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  swap: '<path d="M7 7h12l-3-3M17 17H5l3 3"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-5M12 16V8M16 16v-3"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><path d="M4 6h.01M4 12h.01M4 18h.01"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
export const Ico = ({ n, className = 'w-4 h-4' }: { n: string; className?: string }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[n] || ICONS.doc }} />;

const TONES: Record<string, string> = { brand: 'from-brand-50 via-white to-white text-brand-600 bg-brand-500', emerald: 'from-emerald-50 via-white to-white text-emerald-600 bg-emerald-500', amber: 'from-amber-50 via-white to-white text-amber-600 bg-amber-500', violet: 'from-violet-50 via-white to-white text-violet-600 bg-violet-500', rose: 'from-rose-50 via-white to-white text-rose-600 bg-rose-500' };
const Head = ({ title, sub, icon, tone = 'brand', onClose }: any) => {
  const t = TONES[tone] || TONES.brand; const [grad, , badge] = [t.split(' ').slice(0, 3).join(' '), '', t.split(' ')[4]];
  return (
    <div className={`px-5 py-4 border-b border-slate-100 bg-gradient-to-br ${grad} flex items-start gap-3`}>
      {icon && <span className={`w-10 h-10 rounded-xl ${badge} text-white flex items-center justify-center shadow-sm shrink-0`}><Ico n={icon} className="w-5 h-5" /></span>}
      <div className="min-w-0 flex-1"><h3 className="text-base font-semibold text-slate-800 truncate">{title}</h3>{sub && <div className="text-xs text-slate-500 mt-0.5">{sub}</div>}</div>
      {onClose && <button onClick={onClose} aria-label="Close" className="w-8 h-8 -mr-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-xl leading-none">×</button>}
    </div>
  );
};
const Foot = ({ children, end }: any) => <div className={`px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center gap-2 flex-wrap ${end ? 'justify-end' : ''}`}>{children}</div>;

export function Drawer({ title, sub, onClose, children, footer, wide, icon, tone }: any) {
  return createPortal(
    <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px] z-[110] flex justify-end" onClick={onClose}>
      <div className={`panel-in bg-slate-50 h-full w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} shadow-2xl flex flex-col`} onClick={e => e.stopPropagation()}>
        <Head title={title} sub={sub} icon={icon} tone={tone} onClose={onClose} />
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <Foot>{footer}</Foot>}
      </div>
    </div>, document.body);
}
export function Modal({ title, sub, onClose, children, footer, icon, tone, wide }: any) {
  return createPortal(
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] z-[110] flex items-center justify-center p-4" onClick={onClose}>
      <div className={`pop-scale bg-slate-50 rounded-2xl w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} max-h-[90vh] overflow-hidden flex flex-col shadow-2xl`} onClick={e => e.stopPropagation()}>
        <Head title={title} sub={sub} icon={icon} tone={tone} />
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <Foot end>{footer}</Foot>}
      </div>
    </div>, document.body);
}
export const Btn = ({ children, onClick, kind = 'primary', disabled, className = '' }: any) => (
  <button type="button" onClick={onClick} disabled={disabled}
    className={`text-sm px-4 py-2 rounded-xl font-medium transition disabled:opacity-50 disabled:cursor-not-allowed ${kind === 'primary' ? 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm shadow-brand-200' : kind === 'danger' ? 'text-red-600 hover:bg-red-50 border border-red-200 bg-white' : 'border border-slate-200 text-slate-700 hover:bg-white bg-white/60'} ${className}`}>{children}</button>
);
export const ErrChip = ({ children }: any) => children ? <span className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-2.5 py-1">{children}</span> : null;

// A titled card inside a form.
export const Section = ({ title, icon, hint, right, children, tone }: any) => (
  <section className="rounded-2xl border border-slate-200 bg-white shadow-sm shadow-slate-100 mb-4">
    <header className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100">
      {icon && <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${tone === 'amber' ? 'bg-amber-100 text-amber-600' : tone === 'emerald' ? 'bg-emerald-100 text-emerald-600' : 'bg-brand-100 text-brand-600'}`}><Ico n={icon} className="w-3.5 h-3.5" /></span>}
      <h4 className="text-sm font-semibold text-slate-700">{title}</h4>{hint && <span className="text-[11px] text-slate-400 hidden sm:inline">{hint}</span>}
      {right && <div className="ml-auto">{right}</div>}
    </header>
    <div className="p-4">{children}</div>
  </section>
);
export const Grid = ({ children, cols = 2 }: any) => <div className={`grid gap-3 ${cols === 3 ? 'grid-cols-3' : cols === 4 ? 'grid-cols-4' : 'grid-cols-2'}`}>{children}</div>;

export const L = ({ t, children, span, hint }: any) => (
  <label className={span ? 'col-span-full block' : 'block'}>
    <span className="block text-[12px] font-medium text-slate-600 mb-1">{typeof t === 'string' && t.endsWith(' *') ? <>{t.slice(0, -2)} <span className="text-red-500">*</span></> : t}</span>
    {children}{hint && <span className="block text-[11px] text-slate-400 mt-1 leading-snug">{hint}</span>}
  </label>
);
export const H = ({ children }: any) => <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mt-5 mb-2 flex items-center gap-2"><span className="w-1 h-3 rounded-full bg-brand-300" />{children}</div>;

export const Money = ({ value, onChange, disabled, ...rest }: any) => (
  <div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">₹</span>
    <input type="number" min={0} disabled={disabled} className={inputCls + ' pl-7 tabular-nums'} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))} {...rest} /></div>
);
export const Seg = ({ options, value, onChange, tones }: { options: string[]; value: string; onChange: (v: string) => void; tones?: Record<string, string> }) => (
  <div className="inline-flex w-full bg-slate-100 rounded-xl p-0.5 gap-0.5">{options.map(o => <button type="button" key={o} onClick={() => onChange(o)} className={`flex-1 text-sm py-1.5 px-2 rounded-[10px] transition ${value === o ? (tones?.[o] || 'bg-white text-brand-700 shadow-sm') + ' font-medium' : 'text-slate-500 hover:text-slate-700'}`}>{o}</button>)}</div>
);
export const Callout = ({ tone = 'info', children }: any) => <div className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${tone === 'warn' ? 'bg-amber-50 border-amber-200 text-amber-800' : tone === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : tone === 'bad' ? 'bg-red-50 border-red-200 text-red-700' : 'bg-brand-50/60 border-brand-100 text-slate-600'}`}>{children}</div>;
export const Facts = ({ items }: { items: { l: string; v: any; tone?: string }[] }) => (
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">{items.map(i => <div key={i.l} className="rounded-xl bg-white border border-slate-200 px-3 py-2"><div className={`text-base font-semibold tabular-nums ${i.tone || 'text-slate-800'}`}>{i.v}</div><div className="text-[11px] text-slate-400">{i.l}</div></div>)}</div>
);
export const AddLink = ({ onClick, children }: any) => <button type="button" onClick={onClick} className="mt-1 text-xs font-medium text-brand-600 hover:text-brand-700 inline-flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-brand-100 flex items-center justify-center leading-none">+</span>{children}</button>;
export const XBtn = ({ onClick }: any) => <button type="button" title="Remove" onClick={onClick} className="w-7 h-7 shrink-0 rounded-lg text-slate-300 hover:text-red-500 hover:bg-red-50 transition">×</button>;

// Every person dropdown in Staffing (visitor, owner, process flow, hiring owner...) lists only Staffing people:
// tagged to the Staffing department (when the mapping is on) AND able to open at least one Staffing page. Nobody from another department.
export const useActiveUsers = () => {
  const { admin } = React.useContext(S.AdminDataContext);
  return ((admin?.users || []) as any[]).filter(u => u.status === 'Active' && u.type !== 'Client' && S.inDept(u.email, admin, 'staffing') && S.staffAnyAccess(u.email, admin));
};
export const userName = (admin: any, email: string) => ((admin?.users || []) as any[]).find(u => (u.email || '').toLowerCase() === (email || '').toLowerCase())?.name || email || '';
