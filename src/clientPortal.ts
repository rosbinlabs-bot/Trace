// Client Tickets rules as the screens see them. The database (20261229_client_portal.sql) enforces the same ones.
import React from 'react';
import * as S from './shared';
import * as db from './db';

export const TICKET_CATEGORIES = ['Service', 'Support', 'Deployment', 'Payroll', 'Billing', 'Compliance', 'Other'];
export const PRIORITY_DAYS: Record<string, number> = { High: 2, Medium: 5, Low: 10 };
export const PRIORITY_TONE: Record<string, string> = { High: 'bg-red-100 text-red-700', Medium: 'bg-amber-100 text-amber-700', Low: 'bg-slate-100 text-slate-600' };
export const STATUS_TONE: Record<string, string> = { Open: 'bg-blue-100 text-blue-700', 'In progress': 'bg-violet-100 text-violet-700', 'Awaiting approval': 'bg-amber-100 text-amber-700', 'Awaiting client': 'bg-cyan-100 text-cyan-700', Closed: 'bg-emerald-100 text-emerald-700' };
// What each side calls a status.
export const statusLabel = (s: string, side: 'client' | 'team') => side === 'client'
  ? ({ Open: 'Received', 'In progress': 'Being worked on', 'Awaiting approval': 'Resolution under review', 'Awaiting client': 'Waiting for you', Closed: 'Closed' } as any)[s] || s
  : ({ 'Awaiting approval': 'Awaiting L1 approval', 'Awaiting client': 'With client' } as any)[s] || s;
// Work still on our side: not yet approved by L1.
export const isUnresolved = (t: any) => t.status === 'Open' || t.status === 'In progress' || t.status === 'Awaiting approval';
export const isOverdue = (t: any, today: string) => isUnresolved(t) && !!t.due && t.due < today;
// 0..4 for the progress tracker: Raised, Being worked on, Under review, Your confirmation, Closed.
export const ticketStep = (t: any) => ({ Open: 0, 'In progress': 1, 'Awaiting approval': 2, 'Awaiting client': 3, Closed: 4 } as any)[t.status] ?? 0;

export const ticketCaps = (email: string, admin: any) => {
  const boss = S.isSuperAdmin(email, admin);
  const u = ((admin?.users || []) as any[]).find(x => String(x.email || '').toLowerCase() === String(email || '').toLowerCase());
  const des = String(u?.designation || '').trim().toLowerCase();
  const any = S.staffAnyAccess(email, admin);
  const resolver = boss || (any && (['operations manager', 'staffing in-charge'].includes(des) || S.staffRoleIds(email, admin).some(r => r === 'L2' || r === 'L3')));
  const approver = boss || (any && S.isL1(email, admin));
  return { resolver, approver, boss };
};

// Menu count. Client: resolutions waiting for their confirmation. Team: unresolved tickets in their clients,
// red when one is overdue or is waiting for this person to act (approve, resolve, or their own assignment).
export const ticketBadge = (list: any[], who: { client?: boolean; viewOnly?: boolean; scope?: string[] | null; email?: string; resolver?: boolean; approver?: boolean }, today: string) => {
  if (who.client) { const n = who.viewOnly ? 0 : list.filter(t => t.status === 'Awaiting client').length; return { total: n, stuck: n }; }
  const open = list.filter(t => isUnresolved(t) && (!who.scope || who.scope.includes(t.clientId)));
  const me = String(who.email || '').toLowerCase();
  const stuck = open.filter(t => {
    const working = t.status !== 'Awaiting approval';
    return isOverdue(t, today) || (who.approver && !working) || (who.resolver && working) || (working && !!me && String(t.assignee?.email || '').toLowerCase() === me);
  }).length;
  return { total: open.length, stuck };
};

const EVENT = 'trace-tickets-changed';
export const ticketAction = async (action: string, id: string | null, data: Record<string, any> = {}) => {
  const r = await db.staffTicketAction(action, id, data); window.dispatchEvent(new Event(EVENT)); return r;
};
// Tickets this login may see. Re-read every minute, when the window regains focus, and after any action on this device.
export function useStaffTickets(enabled: boolean) {
  const [state, setState] = React.useState<{ list: any[]; error: string; loading: boolean }>({ list: [], error: '', loading: enabled });
  React.useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = () => db.staffTicketsList().then(list => alive && setState({ list, error: '', loading: false })).catch(e => alive && setState(s => ({ ...s, error: e.message, loading: false })));
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener(EVENT, load); window.addEventListener('focus', load);
    return () => { alive = false; clearInterval(timer); window.removeEventListener(EVENT, load); window.removeEventListener('focus', load); };
  }, [enabled]);
  return state;
}
