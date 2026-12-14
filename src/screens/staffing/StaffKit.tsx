import React from 'react';
import * as S from '../../shared';
import * as db from '../../db';
import * as T from '../../staffing';
import { openFile, inputCls } from '../crm/CrmKit';

export { Drawer, Modal, Btn, MiniTiles, Toolbar, inputCls, fmtDate, openFile } from '../crm/CrmKit';

// This login's rights on one Staffing page (see S.staffRight): view / edit (add + change) / del (delete).
export function useStaffCap(section: string) {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const rank = S.CRM_RIGHT_RANK[S.staffRight(email, admin, section)] || 0;
  return { view: rank >= 1, edit: rank >= 2, del: rank >= 3 };
}

export function useStaffStore(key: string) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const canEdit = useStaffCap(S.staffSectionOfKey(key)).edit;
  const list: any[] = Array.isArray(admin?.[key]) ? admin[key] : [];
  const set = (u: (l: any[]) => any[]) => { if (!canEdit) return; patchAdmin(key, (v: any) => u(Array.isArray(v) ? v : [])); };
  const upsert = (rec: any) => set(l => l.some(x => x.id === rec.id) ? l.map(x => x.id === rec.id ? rec : x) : [...l, rec]);
  const remove = (id: string) => set(l => l.filter(x => x.id !== id));
  return { list, set, upsert, remove };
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

export const L = ({ t, children, span, hint }: any) => (
  <label className={span ? 'col-span-2' : ''}><span className="block text-xs text-slate-500 mb-1">{t}</span>{children}{hint && <span className="block text-[11px] text-slate-400 mt-0.5">{hint}</span>}</label>
);
export const H = ({ children }: any) => <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mt-5 mb-2">{children}</div>;
export { inputCls as cls };

export const useActiveUsers = () => {
  const { admin } = React.useContext(S.AdminDataContext);
  return ((admin?.users || []) as any[]).filter(u => u.status === 'Active' && u.type !== 'Client');
};
export const userName = (admin: any, email: string) => ((admin?.users || []) as any[]).find(u => (u.email || '').toLowerCase() === (email || '').toLowerCase())?.name || email || '';
