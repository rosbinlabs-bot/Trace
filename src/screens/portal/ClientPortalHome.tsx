import React from 'react';
import * as S from '../../shared';
import * as db from '../../db';
import * as C from '../../clientPortal';
import { Callout } from '../staffing/StaffKit';
import PortalView from './PortalView';

// What a staffing client sees after signing in: their own company only.
export default function ClientPortalHome() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const tickets = C.useStaffTickets(true);
  const [state, setState] = React.useState<{ data: any; error: string; loading: boolean }>({ data: null, error: '', loading: true });
  React.useEffect(() => { db.staffPortalData().then(data => setState({ data, error: '', loading: false })).catch(e => setState({ data: null, error: e.message, loading: false })); }, []);
  if (state.loading) return <div className="py-24 text-center text-sm text-slate-400">Loading your portal…</div>;
  if (!state.data) return <Callout tone="bad">{state.error || 'This login is not linked to a client yet. Please contact your account manager.'}</Callout>;
  return <div className="page-crm"><PortalView viewOnly={!profile?.portalAct} data={state.data} tickets={tickets.list} ticketError={tickets.error} email={email} admin={admin} /></div>;
}
