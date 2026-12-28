import React from 'react';
import * as S from '../../shared';
import * as db from '../../db';
import * as T from '../../staffing';
import { Btn, ErrChip, Callout, inputCls } from './StaffKit';

const newPassword = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; return Array.from(crypto.getRandomValues(new Uint32Array(12)), n => a[n % a.length]).join(''); };

// Client Portal logins for one staffing client. Creating a login needs Administration edit rights.
export default function PortalLogins({ client }: { client: any }) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext) as any;
  const users: any[] = admin?.users || [];
  const mine = users.filter(u => u.type === 'Client' && u.staffClient === client.id);
  const may = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const [f, setF] = React.useState(() => ({ name: '', email: '', password: newPassword(), portalAct: false }));
  const [err, setErr] = React.useState(''); const [busy, setBusy] = React.useState(false); const [made, setMade] = React.useState<any>(null);
  const create = async () => {
    const name = f.name.trim(), mail = f.email.trim().toLowerCase();
    if (!name || !/^\S+@\S+\.\S+$/.test(mail)) return setErr('Enter a name and a valid email.');
    if (f.password.length < 8) return setErr('The password needs 8 or more characters.');
    if (users.some(u => String(u.email || '').toLowerCase() === mail)) return setErr('A user with that email already exists.');
    setBusy(true); setErr('');
    try {
      await db.createUserAccount(mail, f.password, name);
      // No `project` key on purpose: this login must never match any project.
      patchAdmin('users', (us: any[]) => [...us, { id: S.uid('USR'), name, email: mail, type: 'Client', staffClient: client.id, portalAct: f.portalAct, status: 'Active', joined: S.TODAY_ISO }]);
      logActivity({ module: 'Staffing', action: `Added Client Portal login "${name}" (${mail}) for "${client.name}"` });
      setMade({ email: mail, password: f.password }); setF({ name: '', email: '', password: newPassword(), portalAct: false });
    } catch (e: any) { setErr(e.message || 'Could not create the login.'); }
    setBusy(false);
  };
  const setAct = (u: any, on: boolean) => {
    patchAdmin('users', (us: any[]) => us.map(x => x.id === u.id ? { ...x, portalAct: on } : x));
    logActivity({ module: 'Staffing', action: `${on ? 'Allowed' : 'Stopped'} "${u.name}" ${on ? 'to raise and comment on' : 'raising and commenting on'} issues for "${client.name}"` });
  };
  // Saved contacts who have an email but no login yet, to fill the form in one pick.
  const pickable = T.clientContacts(client).filter((c: any) => c.name && c.email && !users.some(u => String(u.email || '').toLowerCase() === String(c.email).trim().toLowerCase()));
  return (
    <div>
      {mine.map(u => <div key={u.id} className="flex items-center gap-2 text-sm py-1"><span className="font-medium text-slate-700">{u.name}</span><span className="text-slate-500">{u.email}</span><label className="ml-auto flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={!!u.portalAct} disabled={!may} onChange={e => setAct(u, e.target.checked)} />Can raise and comment</label><span className="text-xs text-slate-400 w-16 text-right">{u.status}</span></div>)}
      {!mine.length && <div className="text-xs text-slate-400 mb-2">No one at this client can sign in yet.</div>}
      {made && <div className="my-2"><Callout tone="ok">Login created. Share these now, the password is not shown again: <b>{made.email}</b> / <b className="font-mono">{made.password}</b></Callout></div>}
      {may ? <>
        {pickable.length > 0 && <select aria-label="Fill from a contact" className={inputCls + ' mt-2'} value="" onChange={e => { const c = pickable[Number(e.target.value)]; if (c) setF({ ...f, name: c.name, email: c.email }); }}>
          <option value="">Fill from a contact person…</option>{pickable.map((c: any, i: number) => <option key={i} value={i}>{c.name}{c.designation ? ` · ${c.designation}` : ''} ({c.email})</option>)}
        </select>}
        <div className="grid grid-cols-3 gap-2 mt-2">
          <input aria-label="Name" className={inputCls} placeholder="Person's name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <input aria-label="Email" className={inputCls} placeholder="Email" autoComplete="off" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
          <input aria-label="Password" className={inputCls + ' font-mono'} autoComplete="off" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
        </div>
        <label className="flex items-start gap-2 mt-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={f.portalAct} onChange={e => setF({ ...f, portalAct: e.target.checked })} /><span>Can raise issues, comment and confirm resolutions<span className="block text-[11px] text-slate-400">Leave unticked for view only.</span></span></label>
        <div className="flex items-center gap-2 mt-2"><Btn kind="ghost" onClick={create} disabled={busy}>{busy ? 'Creating…' : 'Create login'}</Btn><ErrChip>{err}</ErrChip></div>
        <div className="text-[11px] text-slate-400 mt-1">Reset or deactivate logins in Administration → Users.</div>
      </> : <div className="text-xs text-slate-400 mt-1">Someone with Administration edit rights can create logins.</div>}
    </div>
  );
}
