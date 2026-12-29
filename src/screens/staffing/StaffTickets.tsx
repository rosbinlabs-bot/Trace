import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import * as C from '../../clientPortal';
import { Btn, Callout, MiniTiles, inputCls, useStaffScope } from './StaffKit';
import { TicketTable, TicketDrawer, RaiseDrawer } from '../portal/Tickets';

const FILTERS = ['Unresolved', 'Awaiting approval', 'With client', 'Closed', 'All'];

// Staffing -> Client Tickets: every issue clients raised, with its target date and next step.
export default function StaffTickets() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const scope = useStaffScope();
  const today = S.TODAY_ISO;
  const { list, error, loading } = C.useStaffTickets(true);
  const clients: any[] = (Array.isArray(admin?.[T.STAFF_KEYS.clients]) ? admin[T.STAFF_KEYS.clients] : []).filter((c: any) => scope === null || scope.includes(c.id));
  const name = (id: string) => clients.find(c => c.id === id)?.name || 'Client';
  const mine = list.filter(t => scope === null || scope.includes(t.clientId));
  const [filter, setFilter] = React.useState(FILTERS[0]); const [client, setClient] = React.useState('');
  const [open, setOpen] = React.useState(''); const [raising, setRaising] = React.useState(false);
  const shown = mine.filter(t => (!client || t.clientId === client) && (filter === 'All' || (filter === 'Unresolved' ? C.isUnresolved(t) : filter === 'With client' ? t.status === 'Awaiting client' : t.status === filter)));
  const rated = mine.filter(t => t.confirm?.rating);
  const current = mine.find(t => t.id === open);
  const overdue = mine.filter(t => C.isOverdue(t, today)).length;
  return (
    <div className="page-crm">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <S.SectionTitle sub="The Staffing In-charge or Operations Manager resolves, L1 approves, then the client confirms.">Client Tickets</S.SectionTitle>
        {S.isSuperAdmin(email, admin) && <Btn onClick={() => setRaising(true)}>+ Raise Complaint</Btn>}
      </div>
      {error && <div className="mb-3"><Callout tone="bad">{error}</Callout></div>}
      <MiniTiles tiles={[
        { l: 'Unresolved', v: String(mine.filter(C.isUnresolved).length), bar: 'bg-brand-400', sub: 'Open, in progress or awaiting approval' },
        { l: 'Overdue', v: String(overdue), bar: overdue ? 'bg-red-500' : 'bg-emerald-500', sub: 'Past the target date' },
        { l: 'Awaiting L1 approval', v: String(mine.filter(t => t.status === 'Awaiting approval').length), bar: 'bg-amber-400', sub: 'Resolution given' },
        { l: 'Client rating', v: rated.length ? (rated.reduce((a, t) => a + t.confirm.rating, 0) / rated.length).toFixed(1) : '—', bar: 'bg-violet-400', sub: `From ${rated.length} confirmed ticket${rated.length === 1 ? '' : 's'}` },
      ]} />
      <div className="flex items-center gap-2 flex-wrap mb-3">
        {FILTERS.map(f => <button key={f} type="button" onClick={() => setFilter(f)} className={`text-sm px-3.5 py-1.5 rounded-full border transition ${filter === f ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{f}</button>)}
        <select aria-label="Client" className={inputCls + ' max-w-[16rem] ml-auto'} value={client} onChange={e => setClient(e.target.value)}><option value="">All clients</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <S.Card className="overflow-hidden">{loading ? <div className="py-10 text-center text-sm text-slate-400">Loading…</div> : <TicketTable list={shown} side="team" today={today} onOpen={setOpen} clientName={name} />}</S.Card>
      {current && <TicketDrawer key={current.id} t={current} side="team" email={email} admin={admin} today={today} clientName={name(current.clientId)} onClose={() => setOpen('')} />}
      {raising && <RaiseDrawer side="team" clients={clients} onClose={() => setRaising(false)} onDone={id => { setRaising(false); setOpen(id); }} />}
    </div>
  );
}
