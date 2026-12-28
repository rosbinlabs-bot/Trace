import React from 'react';
import * as S from '../../shared';
import * as db from '../../db';
import * as T from '../../staffing';
import * as C from '../../clientPortal';
import { Callout, inputCls, useStaffScope } from './StaffKit';
import PortalView from '../portal/PortalView';

// Staffing -> Client Portal: see exactly what a chosen client sees. Read only.
export default function StaffPortal() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const scope = useStaffScope();
  const clients: any[] = (Array.isArray(admin?.[T.STAFF_KEYS.clients]) ? admin[T.STAFF_KEYS.clients] : []).filter((c: any) => scope === null || scope.includes(c.id)).slice().sort((a: any, b: any) => String(a.name).localeCompare(String(b.name)));
  const [picked, setPicked] = React.useState('');
  const id = picked || clients[0]?.id || '';
  const tickets = C.useStaffTickets(true);
  const [state, setState] = React.useState<{ id: string; data: any; error: string }>({ id: '', data: null, error: '' });
  React.useEffect(() => { if (!id) return; let alive = true; db.staffPortalData(id).then(data => alive && setState({ id, data, error: '' })).catch(e => alive && setState({ id, data: null, error: e.message })); return () => { alive = false; }; }, [id]);
  const logins = ((admin?.users || []) as any[]).filter(u => u.type === 'Client' && u.staffClient === id && u.status === 'Active');
  return (
    <div className="page-crm">
      <S.SectionTitle sub="Preview of what each client sees when they sign in. Create their logins in Staffing → Clients.">Client Portal</S.SectionTitle>
      {!clients.length ? <S.Card className="p-6 text-sm text-slate-500">No staffing clients to show yet.</S.Card> : <>
        <div className="flex items-center gap-3 flex-wrap mb-3">
          <select aria-label="Client" className={inputCls + ' max-w-xs'} value={id} onChange={e => setPicked(e.target.value)}>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <span className="text-xs text-slate-500">{logins.length ? `Logins: ${logins.map(u => u.email).join(', ')}` : 'This client has no portal login yet.'}</span>
        </div>
        {state.id !== id ? <div className="py-16 text-center text-sm text-slate-400">Loading…</div>
          : !state.data ? <Callout tone="bad">{state.error || 'You do not have access to this client.'}</Callout>
            : <div className="rounded-2xl border-2 border-dashed border-brand-200 p-4"><PortalView key={id} preview data={state.data} tickets={tickets.list} ticketError={tickets.error} email={email} admin={admin} /></div>}
      </>}
    </div>
  );
}
