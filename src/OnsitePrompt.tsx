import React from 'react';
import * as S from './shared';
import * as O from './onsites';

// Daily pop-up, shown the first time a teammate opens Trace on a day: for every onsite of theirs on a day that is
// over and not yet confirmed, "Have you made onsite to <Project>?" Yes / No -> saved and reflected on the Onsites
// calendar. After a month ends it also asks them to confirm that month's visits. Closing with "Ask me later" leaves
// the questions open on the Onsites page; the pop-up itself comes back the next day.
export default function OnsitePrompt() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { projects: scoped } = React.useContext(S.ProjectsDataContext);
  const { plan } = React.useContext(S.MonthlyPlanDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext);
  const { role } = React.useContext(S.RoleContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const myName = profile?.name || '';
  const today = S.TODAY_ISO;
  const curYm = today.slice(0, 7);
  const prevYm = O.shiftYm(curYm, -1);
  const flagKey = `trace-onsite-ask:${email}:${today}`;

  const projects = React.useMemo(() => S.liveProjects(scoped).filter((p: any) => !S.isProjectInactive(p)), [scoped]);
  const res = React.useMemo(() => O.computeOnsites(projects, plan, admin, [O.shiftYm(curYm, -2), prevYm, curYm]), [projects, plan, admin, curYm, prevYm]);

  const pending = React.useMemo(() => res.entries.filter((e) => e.person === myName && e.date < today && !e.visit && !e.conflict
    && !res.monthConfirms[`${O.ymOf(e.date)}|${myName}`]), [res, myName, today]);
  const st = O.monthStats(res, prevYm, myName, today);
  const monthStep = !!myName && st.plannedDays + st.scheduled > 0 && !st.confirmed && st.pending === 0;
  const needed = !!myName && role !== 'client' && (pending.length > 0 || monthStep);

  const [open, setOpen] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);
  const [askReason, setAskReason] = React.useState(false);
  const [reason, setReason] = React.useState('');
  React.useEffect(() => {
    if (open || dismissed || !needed) return;
    let seen = false; try { seen = !!localStorage.getItem(flagKey); } catch (e) { /* storage blocked */ }
    if (seen) { setDismissed(true); return; }
    try { localStorage.setItem(flagKey, '1'); } catch (e) { /* ignore */ }
    setOpen(true);
  }, [needed, open, dismissed, flagKey]);

  if (!open || dismissed || !needed) return null;
  const close = () => { setOpen(false); setDismissed(true); };
  const cur = pending[0];

  const answer = (visited: boolean) => {
    if (!cur) return;
    if (!visited && !reason.trim()) return; // a reason is mandatory for "No"
    patchAdmin(O.visitKey(cur.date, cur.person, cur.project), { date: cur.date, person: cur.person, project: cur.project || '', visited, reason: visited ? '' : reason.trim(), by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `${cur.person} ${visited ? 'made' : `did not make (${reason.trim()})`} the onsite${cur.project ? ` to ${cur.project}` : ''} on ${cur.date}`, project: cur.project || undefined });
    setReason(''); setAskReason(false);
  };
  const confirmMonth = () => {
    patchAdmin(O.monthConfirmKey(prevYm, myName), { ym: prevYm, person: myName, planned: st.plannedDays, actual: st.actual, by: myName, at: new Date().toISOString() });
    logActivity({ module: 'Onsites', action: `${myName}'s onsite visits for ${O.monthName(prevYm)} confirmed (${st.actual} of ${st.plannedDays} planned days)` });
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[100] p-4">
      <S.Card className="max-w-md w-full p-5 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-3">
          <span className="w-9 h-9 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center shrink-0"><S.Icon name="pin" className="w-4 h-4" /></span>
          <div className="font-semibold text-slate-800">Onsite check-in</div>
          {pending.length > 1 && <S.Badge cls="bg-slate-100 text-slate-500 ml-auto">{pending.length} to confirm</S.Badge>}
        </div>
        {cur ? (
          <>
            <div className="text-sm text-slate-500 mb-1">{new Date(cur.date + 'T00:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
            <div className="text-base text-slate-800 mb-5">Have you made onsite{cur.project ? <> to <b>{cur.project}</b></> : ''}?</div>
            {askReason ? (
              <div className="space-y-2">
                <textarea autoFocus value={reason} onChange={(ev) => setReason(ev.target.value)} rows={3} placeholder="Why was this onsite not made? (required)" className="w-full border border-red-200 rounded-lg px-3 py-2 text-sm"/>
                <div className="flex gap-2">
                  <button onClick={() => answer(false)} disabled={!reason.trim()} className="flex-1 bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-2.5 text-sm font-medium disabled:opacity-40">Save as not made</button>
                  <button onClick={() => { setAskReason(false); setReason(''); }} className="px-4 py-2.5 text-sm rounded-lg border border-slate-200 text-slate-600">Back</button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => answer(true)} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-4 py-2.5 text-sm font-medium">Yes</button>
                <button onClick={() => setAskReason(true)} className="flex-1 bg-white border border-red-300 text-red-600 hover:bg-red-50 rounded-lg px-4 py-2.5 text-sm font-medium">No</button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="text-base text-slate-800 mb-1">Confirm your onsite visits for <b>{O.monthName(prevYm)}</b></div>
            <div className="text-sm text-slate-500 mb-5">{st.plannedDays} day{st.plannedDays === 1 ? '' : 's'} planned · {st.actual} made · {st.notMade} not made · {st.changed.length} changed or swapped.</div>
            <button onClick={confirmMonth} className="w-full bg-brand-600 hover:bg-brand-700 text-white rounded-lg px-4 py-2.5 text-sm font-medium">Confirm {O.monthName(prevYm)}</button>
          </>
        )}
        <button onClick={close} className="w-full mt-2 text-xs text-slate-500 hover:text-slate-700 py-1.5">Ask me later</button>
      </S.Card>
    </div>
  );
}
