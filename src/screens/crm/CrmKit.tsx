import React from 'react';
import { createPortal } from 'react-dom';
import * as S from '../../shared';
import * as db from '../../db';
import * as C from '../../crm';

// Shared building blocks for every CRM page, in the same visual language as Project Master / My Work:
// small tiles, search + status chips, bento cards, a right-hand form drawer. Super Admin only (gated in App.tsx).

// This login's rights on one CRM section (see S.crmRight): view / edit (add + change) / del (delete).
export function useCrmCap(section: string) {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const rank = S.CRM_RIGHT_RANK[S.crmRight(email, admin, section)] || 0;
  return { view: rank >= 1, edit: rank >= 2, del: rank >= 3 };
}
// May this login push a won deal to onboarding? Needs the switch plus Edit on Opportunities, Clients and Contacts.
export function useCrmCanPush(): boolean {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  return S.crmCanPush(email, admin) && ['opps', 'clients', 'contacts'].every(x => S.crmCan(email, admin, x, 'Edit'));
}

export function useStore(key: string) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const canEdit = useCrmCap(S.crmSectionOfKey(key)).edit;
  const list: any[] = Array.isArray(admin?.[key]) ? admin[key] : [];
  const set = (u: (l: any[]) => any[]) => { if (!canEdit) return; patchAdmin(key, (v: any) => u(Array.isArray(v) ? v : [])); };
  const upsert = (rec: any) => set(l => l.some(x => x.id === rec.id) ? l.map(x => x.id === rec.id ? rec : x) : [...l, rec]);
  const remove = (id: string) => set(l => l.filter(x => x.id !== id));
  return { list, set, upsert, remove };
}

export const fmtMoney = (n: any) => { const v = Number(n) || 0; return v >= 100000 ? `₹${(v / 100000).toFixed(v >= 1e7 ? 1 : 2)}L` : `₹${v.toLocaleString('en-IN')}`; };
export const fmtDate = (iso?: string) => iso ? iso.split('-').reverse().join('/') : '—';

export const inputCls = 'w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-800 outline-none focus:border-brand-400 disabled:bg-slate-50';

export function MiniTiles({ tiles }: { tiles: { l: string; v: string; bar: string; sub?: string }[] }) {
  return (
    <div className={`grid grid-cols-2 ${tiles.length >= 6 ? 'lg:grid-cols-6' : tiles.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-2 mb-3`}>
      {tiles.map((t, i) => (
        <div key={t.l} title={t.sub} style={{ animation: `dash-rise .5s ${i * 70}ms both cubic-bezier(.2,.8,.2,1)` }}
          className="bento bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center gap-2.5 hover:shadow-md transition-all duration-200">
          <span className={`w-1 self-stretch rounded-full ${t.bar}`} />
          <div className="min-w-0"><div className="text-lg font-semibold text-slate-900 tabular-nums leading-tight truncate">{t.v}</div><div className="text-[11px] text-slate-500 truncate">{t.l}</div></div>
        </div>
      ))}
    </div>
  );
}

export function Toolbar({ search, setSearch, chips, chip, setChip, counts, right }: any) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…" className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 w-64 bg-white outline-none focus:border-brand-400" />
      {chips && ['All', ...chips].map((c: string) => (
        <button key={c} onClick={() => setChip(c)} className={`text-xs px-3 py-1.5 rounded-full border transition-all ${chip === c ? 'bg-brand-500 text-white border-brand-500 shadow' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'}`}>
          {c} <span className={chip === c ? 'text-white/80' : 'text-slate-400'}>{counts?.[c] ?? 0}</span>
        </button>
      ))}
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
  );
}

export function Drawer({ title, sub, onClose, children, footer, wide }: any) {
  return createPortal(
    <div className="fixed inset-0 bg-black/30 z-[110] flex justify-end" onClick={onClose}>
      <div className={`panel-in bg-white h-full w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} shadow-2xl flex flex-col`} onClick={e => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0"><h3 className="text-base font-semibold text-slate-800 truncate">{title}</h3>{sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}</div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-xl leading-none px-1">×</button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Modal({ title, sub, onClose, children, footer }: any) {
  return createPortal(
    <div className="fixed inset-0 bg-black/40 z-[110] flex items-center justify-center p-4" onClick={onClose}>
      <div className="pop-scale bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-base font-semibold text-slate-800">{title}</h3>{sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}</div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export const Btn = ({ children, onClick, kind = 'primary', disabled, className = '' }: any) => (
  <button onClick={onClick} disabled={disabled}
    className={`text-sm px-4 py-2 rounded-lg transition-colors disabled:opacity-50 ${kind === 'primary' ? 'bg-brand-500 hover:bg-brand-600 text-white' : kind === 'danger' ? 'text-red-600 hover:bg-red-50 border border-red-200' : 'border border-slate-200 text-slate-700 hover:bg-slate-50 bg-white'} ${className}`}>{children}</button>
);

export const Pill = ({ v }: { v: string }) => v ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${C.STAGE_TONE[v] || 'bg-slate-100 text-slate-600'}`}>{v}</span> : <span className="text-slate-300">—</span>;

// Pill that is also a dropdown: click it to change the value in place (used for the status columns).
export function StagePicker({ value, options, onChange }: { value: string; options: string[]; onChange: (v: string) => void }) {
  const canEdit = useCrmCap('leads').edit;
  return (
    <span className="relative inline-block" onClick={e => e.stopPropagation()}>
      <select value={value || ''} disabled={!canEdit} onChange={e => onChange(e.target.value)} title={canEdit ? 'Click to change' : 'View only'}
        className={`appearance-none cursor-pointer pl-2.5 pr-6 py-0.5 rounded-full text-xs font-medium border-0 outline-none focus:ring-2 focus:ring-brand-300 ${C.STAGE_TONE[value] || 'bg-slate-100 text-slate-600'}`}>
        {!value && <option value="">—</option>}{options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] opacity-60">▼</span>
    </span>
  );
}

export async function uploadCrmFile(file: File) {
  const r = await db.uploadLibraryDoc('crm-' + S.uid('F'), file);
  return { path: r.filePath, name: r.fileName, size: r.fileSize } as C.DocFile;
}

// Every lead marked Qualified gets a Discovery opportunity (and a contact) automatically, once.
export function useLeadSync() {
  const cl = useCrmCap('leads'), co = useCrmCap('opps'), cc = useCrmCap('contacts');
  const canEdit = cl.edit && co.edit && cc.edit;
  const leads = useStore(C.CRM_KEYS.leads), opps = useStore(C.CRM_KEYS.opps), contacts = useStore(C.CRM_KEYS.contacts);
  const { admin: adm } = React.useContext(S.AdminDataContext);
  const productsList: any[] = Array.isArray(adm?.products) ? adm.products : [];
  const done = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    if (!canEdit) return;
    const todo = leads.list.filter(l => l.stage === 'Qualified' && !l.oppId && !done.current.has(l.id));
    if (!todo.length) return;
    const newOpps: any[] = [], newContacts: any[] = [], patch: Record<string, any> = {};
    for (const l of todo) {
      done.current.add(l.id);
      const have = opps.list.find(o => o.leadId === l.id);
      if (have) { patch[l.id] = { oppId: have.id }; continue; }
      const r = C.oppFromLead(l, S.TODAY_ISO, S.uid, l.productId ? productsList.find((x: any) => x.id === l.productId) : undefined);
      newOpps.push(r.opp); if (r.contact) newContacts.push(r.contact);
      patch[l.id] = { oppId: r.opp.id, contactId: r.contactId };
    }
    if (newContacts.length) contacts.set(l => [...l, ...newContacts]);
    if (newOpps.length) opps.set(l => [...l, ...newOpps]);
    leads.set(l => l.map(x => patch[x.id] ? { ...x, ...patch[x.id] } : x));
  }, [leads.list]); // eslint-disable-line

  // A deal that is Won gets its client record (from the lead's details) on the Clients page, with no extra step.
  const clients = useStore(C.CRM_KEYS.clients);
  const canClients = useCrmCap('clients').edit && co.edit;
  const wonDone = React.useRef<Set<string>>(new Set());
  React.useEffect(() => {
    if (!canClients) return;
    const todo = opps.list.filter(o => o.stage === 'Won' && !o.clientId && !wonDone.current.has(o.id));
    if (!todo.length) return;
    const nm = (x: any) => String(x ?? '').trim().toLowerCase();
    const newClients: any[] = []; const oppPatch: Record<string, string> = {}; const leadPatch: Record<string, string> = {}; const contactPatch: Record<string, string> = {};
    const known = [...clients.list];
    const ownerEmailOf = (n: any) => String(((adm?.users || []) as any[]).find(u => String(u.name || '').trim().toLowerCase() === String(n || '').trim().toLowerCase())?.email || '').toLowerCase();
    for (const o of todo) {
      wonDone.current.add(o.id);
      const lead = leads.list.find(l => l.id === o.leadId);
      const name = String(lead?.name || o.company || '').trim(); if (!name) continue;
      let cl = known.find(c => c.id === lead?.clientId) || known.find(c => nm(c.name) === nm(name));
      if (!cl) {
        const contactId = lead?.contactId || (o.contactIds || [])[0] || '';
        cl = { id: S.uid('CLI'), createdAt: S.TODAY_ISO, updatedAt: S.TODAY_ISO, status: 'Active', software: [], name, leadId: lead?.id || o.leadId || '',
          industry: lead?.industry || o.industry || '', companySize: lead?.companySize || '', location: lead?.location || '', website: lead?.website || '',
          phone: lead?.phone || '', email: lead?.email || '', contactName: lead?.contactName || '', designation: lead?.designation || '', ownerContactId: contactId, notes: lead?.notes || '',
          clientType: o.clientType || '', wonOn: o.wonOn || S.TODAY_ISO, owner: lead?.owner || o.owner || '', ownerEmail: lead?.createdByEmail || ownerEmailOf(lead?.owner || o.owner), addedByEmail: lead?.createdByEmail || ownerEmailOf(lead?.owner || o.owner), deliveryStatus: '', keyAccount: '' };
        newClients.push(cl); known.push(cl);
      }
      if (known.includes(cl) && !newClients.includes(cl) && (!cl.wonOn || !cl.clientType)) clients.set(l => l.map(x => x.id === cl.id ? { ...x, wonOn: x.wonOn || o.wonOn || S.TODAY_ISO, clientType: x.clientType || o.clientType || '' } : x));
      oppPatch[o.id] = cl.id; if (lead) leadPatch[lead.id] = cl.id; if (lead?.contactId) contactPatch[lead.contactId] = cl.id;
    }
    if (newClients.length) clients.set(l => [...l, ...newClients]);
    if (Object.keys(oppPatch).length) opps.set(l => l.map(x => oppPatch[x.id] ? { ...x, clientId: oppPatch[x.id] } : x));
    if (Object.keys(leadPatch).length) leads.set(l => l.map(x => leadPatch[x.id] ? { ...x, clientId: leadPatch[x.id] } : x));
    if (Object.keys(contactPatch).length) contacts.set(l => l.map(x => contactPatch[x.id] ? { ...x, clientId: contactPatch[x.id], company: x.company } : x));
  }, [opps.list, leads.list, clients.list]); // eslint-disable-line
}

export async function openFile(f: any) {
  if (!f?.path) return;
  try { window.open(await db.getLibraryDocDownloadUrl(f.path, f.name), '_blank', 'noopener,noreferrer'); } catch (e: any) { window.alert(e?.message || 'Could not open the file.'); }
}

export type Field = {
  k: string; label: string; type?: 'text' | 'email' | 'tel' | 'number' | 'date' | 'select' | 'textarea' | 'file' | 'list';
  options?: string[] | ((ctx: any) => { v: string; l: string }[]); required?: boolean; span?: 2; placeholder?: string; show?: (rec: any) => boolean; hint?: string;
};

export function FormFields({ fields, rec, setRec, ctx }: { fields: Field[]; rec: any; setRec: (p: any) => void; ctx: any }) {
  const [busy, setBusy] = React.useState('');
  const upload = async (k: string, file?: File) => {
    if (!file) return;
    setBusy(k);
    try { const r = await db.uploadLibraryDoc('crm-' + S.uid('F'), file); setRec({ [k]: { path: r.filePath, name: r.fileName, size: r.fileSize, on: S.TODAY_ISO } }); }
    catch (e: any) { window.alert(e?.message || 'Upload failed.'); }
    setBusy('');
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      {fields.filter(f => !f.show || f.show(rec)).map(f => (
        <label key={f.k} className={f.span === 2 || f.type === 'textarea' || f.type === 'file' ? 'col-span-2' : ''}>
          <span className="block text-xs text-slate-500 mb-1">{f.label}{f.required && <span className="text-red-500"> *</span>}</span>
          {f.type === 'textarea' ? <textarea rows={3} className={inputCls} value={rec[f.k] || ''} onChange={e => setRec({ [f.k]: e.target.value })} placeholder={f.placeholder} />
            : f.type === 'select' ? (() => {
              const opts = typeof f.options === 'function' ? f.options(ctx) : (f.options || []).map(o => ({ v: o, l: o }));
              return <select className={inputCls} value={rec[f.k] || ''} onChange={e => setRec({ [f.k]: e.target.value })}><option value="">—</option>{rec[f.k] && !opts.some(o => o.v === rec[f.k]) && <option value={rec[f.k]}>{rec[f.k]}</option>}{opts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}</select>;
            })()
            : f.type === 'file' ? (
              <div className="flex items-center gap-2">
                {rec[f.k]?.path && <button type="button" onClick={() => openFile(rec[f.k])} className="text-sm text-brand-600 hover:underline truncate max-w-[60%]">{rec[f.k].name}</button>}
                <input type="file" disabled={busy === f.k} onChange={e => upload(f.k, e.target.files?.[0])} className="text-xs text-slate-500" />
                {busy === f.k && <span className="text-xs text-slate-400">Uploading…</span>}
              </div>)
            : f.type === 'list' ? <input className={inputCls} value={(rec[f.k] || []).join(', ')} onChange={e => setRec({ [f.k]: e.target.value.split(',').map(x => x.trim()).filter(Boolean) })} placeholder={f.placeholder || 'Separate with commas'} />
            : <input type={f.type || 'text'} className={inputCls} value={rec[f.k] ?? ''} onChange={e => setRec({ [f.k]: f.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })} placeholder={f.placeholder} />}
          {f.hint && <span className="block text-[11px] text-slate-400 mt-0.5">{f.hint}</span>}
        </label>
      ))}
    </div>
  );
}

export type Col = { h: string; render: (r: any, ctx: any) => React.ReactNode; cls?: string };

// One list page: tiles, search + status chips, table, form drawer. Pages only describe their data.
export function CrmList(p: {
  title: string; sub: string; storeKey: string; prefix: string; addLabel: string; noun: string;
  fields: Field[]; cols: Col[]; blank: () => any; label: (r: any) => string; searchText: (r: any) => string;
  statusKey?: string; statuses?: string[]; tiles: (list: any[], ctx: any) => any[];
  extra?: (rec: any, api: { setRec: (p: any) => void; close: () => void; ctx: any; save: (r?: any) => void }) => React.ReactNode;
  beforeSave?: (rec: any, isNew: boolean, ctx: any) => string | void; afterSave?: (rec: any, isNew: boolean, ctx: any) => void;
  sort?: (a: any, b: any) => number; headerRight?: React.ReactNode; renderBody?: (list: any[], api: any) => React.ReactNode | null; wide?: boolean;
  openId?: string | null; viewToggle?: React.ReactNode; monthFilter?: boolean; tilesAllMonths?: boolean; noAdd?: boolean; canDelete?: (rec: any) => boolean; deleteGuard?: (rec: any) => { block?: string; extra?: string; after?: () => void }; renderForm?: (rec: any, setRec: (p: any) => void, ctx: any, isNew: boolean) => React.ReactNode;
}) {
  const store = useStore(p.storeKey);
  const cap = useCrmCap(S.crmSectionOfKey(p.storeKey));
  const canEdit = cap.edit;
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { team } = React.useContext(S.TeamDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const ctx = { admin, patchAdmin, settings, team, email: myEmail, isL1: S.isL1(myEmail, admin) };
  const [search, setSearch] = React.useState('');
  const [chip, setChip] = React.useState('All');
  const [month, setMonth] = React.useState<string>(S.TODAY_ISO.slice(0, 7)); // 'YYYY-MM' or 'all'
  const [rec, setRecState] = React.useState<any>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [err, setErr] = React.useState('');
  const setRec = (patch: any) => setRecState((r: any) => ({ ...r, ...patch }));
  const openNew = () => { setRecState(p.blank()); setIsNew(true); setErr(''); };
  const openRow = (r: any) => { setRecState({ ...r }); setIsNew(false); setErr(''); };
  const close = () => { setRecState(null); setErr(''); };
  React.useEffect(() => { if (p.openId) { const r = store.list.find(x => x.id === p.openId); if (r) openRow(r); } }, [p.openId]); // eslint-disable-line

  const save = (override?: any) => {
    const r = override || rec;
    const missing = p.fields.filter(f => f.required && (!f.show || f.show(r)) && !String(r[f.k] ?? '').trim());
    if (missing.length) { setErr(`Please fill in: ${missing.map(m => m.label).join(', ')}.`); return; }
    const bad = p.beforeSave?.(r, isNew, ctx);
    if (bad) { setErr(bad); return; }
    const out = { ...r, updatedAt: S.TODAY_ISO };
    store.upsert(out);
    logActivity({ module: 'CRM', action: `${isNew ? 'Added' : 'Updated'} ${p.noun} "${p.label(out)}"` });
    p.afterSave?.(out, isNew, ctx);
    close();
  };
  const del = () => {
    const g = p.deleteGuard?.(rec) || {};
    if (g.block) { window.alert(g.block); return; }
    if (!window.confirm(`Delete this ${p.noun}? ${g.extra ? g.extra + ' ' : ''}This cannot be undone.`)) return;
    store.remove(rec.id); g.after?.(); logActivity({ module: 'CRM', action: `Deleted ${p.noun} "${p.label(rec)}"` }); close();
  };

  const q = search.trim().toLowerCase();
  const everything = [...store.list].sort(p.sort || ((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))));
  // Month filter (Proposals, MoU, Clients): by the month the record was added. Starts on the current month.
  const recMonth = (r: any) => String(r.createdAt || '').slice(0, 7);
  const months = React.useMemo(() => Array.from(new Set([S.TODAY_ISO.slice(0, 7), ...everything.map(recMonth).filter(Boolean)])).sort().reverse(), [everything.length]); // eslint-disable-line
  const all = p.monthFilter && month !== 'all' ? everything.filter(r => recMonth(r) === month) : everything;
  const monthLabel = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const stepMonth = (d: number) => { const base = month === 'all' ? S.TODAY_ISO.slice(0, 7) : month; const n = new Date(Number(base.slice(0, 4)), Number(base.slice(5, 7)) - 1 + d, 1); setMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`); };
  const monthBox = p.monthFilter ? (
    <div className="flex items-center gap-1 mr-1">
      <button type="button" onClick={() => stepMonth(-1)} className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-brand-300" title="Previous month">‹</button>
      <select value={month} onChange={e => setMonth(e.target.value)} className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700 outline-none focus:border-brand-400">
        <option value="all">All months ({everything.length})</option>
        {(months.includes(month) || month === 'all' ? months : [month, ...months]).map(m => <option key={m} value={m}>{monthLabel(m)}{m === S.TODAY_ISO.slice(0, 7) ? ' (this month)' : ''} ({everything.filter(r => recMonth(r) === m).length})</option>)}
      </select>
      <button type="button" onClick={() => stepMonth(1)} className="w-7 h-7 rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-brand-300" title="Next month">›</button>
      {month !== S.TODAY_ISO.slice(0, 7) && <button type="button" onClick={() => setMonth(S.TODAY_ISO.slice(0, 7))} className="text-xs text-brand-600 hover:underline ml-1">This month</button>}
    </div>) : null;
  const shown = all.filter(r => (chip === 'All' || !p.statusKey || r[p.statusKey] === chip) && (!q || p.searchText(r).toLowerCase().includes(q)));
  const counts: any = { All: all.length };
  (p.statuses || []).forEach(s => { counts[s] = all.filter(r => r[p.statusKey!] === s).length; });
  const api = { setRec, close, ctx, save, openRow, openNew, store, isNew };

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub={p.sub}>{p.title}</S.SectionTitle>
        <div className="flex items-center gap-2">{!canEdit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{canEdit && p.headerRight}{canEdit && !p.noAdd && <Btn onClick={openNew}>{p.addLabel}</Btn>}</div>
      </div>
      <MiniTiles tiles={p.tiles(p.tilesAllMonths ? everything : all, ctx)} />
      <Toolbar search={search} setSearch={setSearch} chips={p.statuses} chip={chip} setChip={setChip} counts={counts} right={<>{monthBox}{p.viewToggle}</>} />
      {p.renderBody?.(shown, api) ?? (
        <S.Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200"><tr>{p.cols.map(c => <S.Th key={c.h}>{c.h}</S.Th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((r, i) => (
                  <tr key={r.id} onClick={() => openRow(r)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-top">
                    {p.cols.map(c => <S.Td key={c.h} className={c.cls}>{c.render(r, ctx)}</S.Td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <div className="px-4 py-10 text-center text-sm text-slate-400">{all.length ? 'Nothing matches these filters.' : p.monthFilter && everything.length && month !== 'all' ? `No ${p.noun}s in ${monthLabel(month)}. Pick another month or “All months”.` : `No ${p.noun}s yet. Use “${p.addLabel}” to add the first one.`}</div>}
          </div>
        </S.Card>
      )}
      {rec && (
        <Drawer title={isNew ? p.addLabel.replace(/^\+\s*/, '') : p.label(rec) || p.noun} sub={isNew ? undefined : `Added ${fmtDate(rec.createdAt)}${rec.updatedAt && rec.updatedAt !== rec.createdAt ? ` · updated ${fmtDate(rec.updatedAt)}` : ''}`} onClose={close} wide={p.wide}
          footer={canEdit ? <>
            <Btn onClick={() => save()}>{isNew ? 'Add' : 'Save changes'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn>
            {err && <span className="text-xs text-red-600 ml-2">{err}</span>}
            {!isNew && cap.del && (!p.canDelete || p.canDelete(rec)) && <Btn kind="danger" className="ml-auto" onClick={del}>Delete</Btn>}
          </> : <><Btn kind="ghost" onClick={close}>Close</Btn><span className="text-xs text-slate-400 ml-2">View only</span></>}>
          <fieldset disabled={!canEdit} className="min-w-0 border-0 p-0 m-0">
          {p.renderForm ? p.renderForm(rec, setRec, ctx, isNew) : <FormFields fields={p.fields} rec={rec} setRec={setRec} ctx={ctx} />}
          {!isNew && p.extra?.(rec, api)}
          </fieldset>
        </Drawer>
      )}
    </div>
  );
}
