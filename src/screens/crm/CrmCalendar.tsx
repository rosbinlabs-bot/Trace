import React from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { Btn, Drawer, MiniTiles, fmtDate, inputCls, useStore, useCrmCap } from './CrmKit';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const TONE: Record<string, string> = {
  'Follow-up': 'bg-blue-100 text-blue-700', Meeting: 'bg-violet-100 text-violet-700', 'Proposal due': 'bg-amber-100 text-amber-700',
  'MoU signing': 'bg-emerald-100 text-emerald-700', 'Deal close': 'bg-slate-200 text-slate-700', Other: 'bg-slate-100 text-slate-600',
};
const TYPE_DOT: Record<string, string> = { 'Follow-up': 'bg-blue-500', Meeting: 'bg-violet-500', 'Proposal due': 'bg-amber-500', 'MoU signing': 'bg-emerald-500', Other: 'bg-slate-400' };
const addMin = (t: string, n: number) => { const [h, m] = (t || '10:00').split(':').map(Number); const x = h * 60 + m + n; return x >= 1440 ? '23:59' : `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
const diffMin = (a: string, b: string) => { const f = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }; return f(b) - f(a); };
const durText = (m: number) => m <= 0 ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
const initials = (n: string) => (n || '?').split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(x => x[0]).join('').toUpperCase();
// Non-working days: every Sunday, the 2nd Saturday and the 4th Saturday of the month.
const offDay = (iso: string): string => {
  const [y, m, d] = iso.split('-').map(Number); const dow = new Date(y, m - 1, d).getDay();
  if (dow === 0) return 'Sunday'; if (dow === 6) { const n = Math.ceil(d / 7); if (n === 2) return '2nd Saturday'; if (n === 4) return '4th Saturday'; }
  return '';
};
const stripOwn = (e: any) => { const { own, ...r } = e; return r; };

// CRM calendar: your follow-ups and meetings (with start / end time, who is invited and their Yes / No / Maybe replies),
// plus dates pulled from deals, proposals and MoUs. Colours: blue upcoming, green completed, red cancelled, yellow rescheduled.
export default function CrmCalendar() {
  const cap = useCrmCap('calendar');
  const canEdit = cap.edit;
  const events = useStore(C.CRM_KEYS.events), opps = useStore(C.CRM_KEYS.opps), proposals = useStore(C.CRM_KEYS.proposals), mous = useStore(C.CRM_KEYS.mous);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { addNotification } = React.useContext(S.PhaseDataContext);
  const { email: myEmail, profile: me } = React.useContext(S.CurrentUserContext) as any;
  const myMail = (myEmail || '').toLowerCase();
  const loc = useLocation();
  // Teammates who can be tagged: active staff logins in Trace.
  const people: { email: string; name: string }[] = React.useMemo(() => ((admin?.users || []) as any[])
    .filter(u => u.type !== 'Client' && (!u.status || u.status === 'Active') && u.email).map(u => ({ email: String(u.email).toLowerCase(), name: u.name || u.email })).sort((a, b) => a.name.localeCompare(b.name)), [admin?.users]);
  const nameOfEmail = (e: string) => people.find(p => p.email === e)?.name || e;
  const today = S.TODAY_ISO;

  // Mirror upcoming events into a small list every teammate's app can read (reminders, replies, "did it happen?" checks).
  React.useEffect(() => {
    const want = events.list.filter(e => e.date && S.crmEventStatus(e) === 'Upcoming' && ((e.attendees || []).length || e.owner))
      .map(e => ({ id: e.id, title: e.title, date: e.date, time: S.crmEventTimeText(e), startTime: e.startTime || '', endTime: e.endTime || '', eventType: e.type || '', attendees: e.attendees || [], owner: e.owner || '', status: 'Upcoming' }));
    const have = Array.isArray(admin?.[S.CRM_REMINDERS_KEY]) ? admin[S.CRM_REMINDERS_KEY] : [];
    // Compare ignoring key order: the database stores JSON with its own key order, so a plain string compare would
    // see a difference after every save and keep writing forever.
    const canon = (v: any): string => Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${k}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v);
    if (canEdit && canon(want) !== canon(have)) patchAdmin(S.CRM_REMINDERS_KEY, want);
  }, [events.list]); // eslint-disable-line

  const [year, setYear] = React.useState(Number(today.slice(0, 4)));
  const [month, setMonth] = React.useState(Number(today.slice(5, 7)) - 1);
  const [sel, setSel] = React.useState(today);
  const [rec, setRec] = React.useState<any>(null);
  const [err, setErr] = React.useState('');
  const [now, setNow] = React.useState(new Date());
  const [later, setLater] = React.useState<string[]>([]);
  const [resched, setResched] = React.useState<any>(null);
  React.useEffect(() => { const t = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(t); }, []);
  React.useEffect(() => { const d = (loc.state as any)?.date; if (d) { setSel(d); setYear(Number(d.slice(0, 4))); setMonth(Number(d.slice(5, 7)) - 1); } }, []); // eslint-disable-line

  const all = React.useMemo(() => C.calendarEvents({ events: events.list, opps: opps.list, proposals: proposals.list, mous: mous.list }), [events.list, opps.list, proposals.list, mous.list]);
  const byDate = React.useMemo(() => { const m: Record<string, any[]> = {}; all.forEach(e => { if (e.date) (m[e.date] = m[e.date] || []).push(e); }); Object.values(m).forEach(l => l.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''))); return m; }, [all]);
  const shift = (d: number) => { const n = new Date(year, month + d, 1); setYear(n.getFullYear()); setMonth(n.getMonth()); };
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const ym = `${year}-${pad(month + 1)}`;
  const inMonth = all.filter(e => (e.date || '').startsWith(ym));
  const dayList = byDate[sel] || [];
  // Delete: anyone with Full rights on the calendar, or the person who created the event (with Edit rights).
  const canDelEvent = (e: any) => cap.del || (canEdit && (e.owner || '').toLowerCase() === myMail);
  const deleteEvent = (e: any) => { if (!window.confirm(`Delete "${e.title}"? This cannot be undone.`)) return; events.remove(e.id); logActivity({ module: 'CRM', action: `Deleted calendar event "${e.title}"` }); setRec(null); };
  const due = events.list.filter(e => canEdit && (e.owner || '').toLowerCase() === myMail && S.crmEventNeedsConfirm(e, now) && !later.includes(e.id));

  // ---- changes ----
  const tell = (emails: string[], message: string, e: any) => { const to = Array.from(new Set(emails.map(x => (x || '').toLowerCase()).filter(x => x && x !== myMail))); if (to.length) addNotification({ type: 'CRM Event', priority: 'normal', forEmails: to, tags: to.map(nameOfEmail), eventId: e.id, eventDate: e.date, message }); };
  const when = (e: any) => `${fmtDate(e.date)}${S.crmEventTimeText(e) ? ' at ' + S.crmEventTimeText(e) : ''}`;
  const setStatus = (e: any, status: string) => {
    events.upsert({ ...stripOwn(e), status, done: status === 'Completed', statusAt: today, statusBy: myMail, updatedAt: today });
    if (status === 'Cancelled') tell(e.attendees || [], `${me?.name || 'A teammate'} cancelled "${e.title}" (${when(e)}).`, e);
    logActivity({ module: 'CRM', action: `Marked calendar event "${e.title}" ${status.toLowerCase()}` });
  };
  const doResched = () => {
    const r = resched; if (!r.date || !r.startTime || !r.endTime || diffMin(r.startTime, r.endTime) <= 0) { setResched({ ...r, err: 'Pick the new date, a start time and a later end time.' }); return; }
    const e = r.ev, id = S.uid('EVT');
    events.upsert({ ...stripOwn(e), status: 'Rescheduled', done: false, movedTo: id, statusAt: today, statusBy: myMail, updatedAt: today });
    const moved = { ...stripOwn(e), id, date: r.date, startTime: r.startTime, endTime: r.endTime, time: '', status: 'Upcoming', done: false, movedTo: undefined, rescheduledFrom: e.id, createdAt: today, updatedAt: today };
    events.upsert(moved);
    tell(e.attendees || [], `${me?.name || 'A teammate'} rescheduled "${e.title}" to ${when(moved)}. Please reply Yes, No or Maybe again.`, moved);
    logActivity({ module: 'CRM', action: `Rescheduled calendar event "${e.title}" to ${r.date}` }); setResched(null); setSel(r.date);
  };
  const openNew = (date: string) => { setRec({ id: S.uid('EVT'), createdAt: today, type: 'Follow-up', date, startTime: '10:00', endTime: '11:00', status: 'Upcoming', owner: myMail, attendees: [] }); setErr(''); };
  const save = () => {
    if (!rec.title?.trim() || !rec.date) { setErr('Title and date are required.'); return; }
    if (!rec.startTime || !rec.endTime) { setErr('Set the check-in time and the expected closing time.'); return; }
    if (diffMin(rec.startTime, rec.endTime) <= 0) { setErr('The closing time must be after the check-in time.'); return; }
    const before = events.list.find(x => x.id === rec.id);
    const had = new Set((before?.attendees || []) as string[]);
    const added = ((rec.attendees || []) as string[]).filter(a => !had.has(a) && a !== myMail);
    const moved = before && (before.date !== rec.date || before.startTime !== rec.startTime || before.endTime !== rec.endTime);
    events.upsert({ ...rec, owner: rec.owner || myMail, status: rec.status || 'Upcoming', time: '', updatedAt: today });
    if (added.length) tell(added, `${me?.name || 'A teammate'} invited you to "${rec.title}" on ${when(rec)}. Please reply Yes, No or Maybe. You will also get a reminder the day before and on the day.`, rec);
    if (moved) tell(((rec.attendees || []) as string[]).filter(a => had.has(a)), `"${rec.title}" has moved to ${when(rec)}.`, rec);
    logActivity({ module: 'CRM', action: `Saved calendar event "${rec.title}"` }); setRec(null);
  };

  const statusLine = (e: any) => { const st = S.crmEventStatus(e); return S.CRM_EVENT_STATUS[st]; };
  const rsvpSummary = (e: any) => { const m = S.crmRsvpMap(admin, e.id); const a = (e.attendees || []) as string[]; const cnt = (x: string) => a.filter(k => m[k]?.answer === x).length; return { m, yes: cnt('Yes'), no: cnt('No'), maybe: cnt('Maybe'), wait: a.filter(k => !m[k]).length }; };

  return (
    <div>
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Follow-ups, meetings and key deal dates. Colours: blue upcoming, green completed, red cancelled, yellow rescheduled.">CRM Calendar</S.SectionTitle>
        {canEdit && <Btn onClick={() => openNew(sel)}>+ New Event</Btn>}
      </div>
      <MiniTiles tiles={[
        { l: 'Events this month', v: String(inMonth.length), bar: 'bg-slate-300' },
        { l: 'Upcoming', v: String(inMonth.filter(e => e.own && S.crmEventStatus(e) === 'Upcoming').length), bar: 'bg-blue-400' },
        { l: 'Completed', v: String(inMonth.filter(e => e.own && S.crmEventStatus(e) === 'Completed').length), bar: 'bg-emerald-400' },
        { l: 'Overdue follow-ups', v: String(events.list.filter(e => e.type === 'Follow-up' && S.crmEventStatus(e) === 'Upcoming' && e.date < today).length), bar: 'bg-red-400' },
      ]} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        <S.Card className="p-4" style={{ animation: 'dash-rise .5s .1s both' }}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-base font-semibold text-slate-800">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
            <div className="flex gap-1.5"><Btn kind="ghost" onClick={() => shift(-1)}>‹</Btn><Btn kind="ghost" onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7)) - 1); setSel(today); }}>Today</Btn><Btn kind="ghost" onClick={() => shift(1)}>›</Btn></div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-[11px] text-slate-400 mb-1">{DOW.map(d => <div key={d} className="text-center">{d}</div>)}</div>
          <div key={ym} className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => d ? (
              <button key={d} onClick={() => setSel(d)} style={{ animation: `cell-in .35s ${Math.min(i, 41) * 11}ms both` }}
                title={offDay(d) ? `Non-working day (${offDay(d)})` : undefined}
                className={`min-h-[84px] text-left rounded-lg border p-1.5 transition-colors ${offDay(d) ? 'border-red-400 ring-1 ring-red-200 ' : ''}${d === sel ? (offDay(d) ? 'bg-brand-50/50' : 'border-brand-400 bg-brand-50/50') : (offDay(d) ? 'bg-red-50/30' : 'border-slate-100 hover:border-slate-300 bg-white')}`}>
                <div className="flex items-center justify-between"><div className={`text-xs mb-1 ${d === today ? 'inline-flex w-5 h-5 items-center justify-center rounded-full bg-brand-500 text-white' : offDay(d) ? 'text-red-500' : 'text-slate-500'}`}>{Number(d.slice(8))}</div>{offDay(d) && <span className="text-[9px] text-red-400 -mt-1">Off</span>}</div>
                {(byDate[d] || []).slice(0, 2).map(e => { const st = e.own ? statusLine(e) : null; return (
                  <div key={e.id} className={`text-[10px] rounded px-1 py-0.5 mb-0.5 truncate ${st ? st.pill : (TONE[e.type] || TONE.Other)} ${st?.strike ? 'line-through' : ''}`}>{e.startTime ? S.fmtClock(e.startTime) + ' ' : ''}{e.title}</div>); })}
                {(byDate[d] || []).length > 2 && <div className="text-[10px] text-slate-400">+{(byDate[d] || []).length - 2} more</div>}
              </button>
            ) : <div key={'e' + i} />)}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-slate-500">
            {Object.values(S.CRM_EVENT_STATUS).map(s => <span key={s.label} className="inline-flex items-center gap-1.5"><span className={`w-2.5 h-2.5 rounded-sm ${s.bar}`} />{s.label}</span>)}
            <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm border-2 border-red-400" />Non-working day (Sunday, 2nd and 4th Saturday)</span>
            <span className="text-slate-400">Completed, cancelled and rescheduled events are struck through.</span>
          </div>
        </S.Card>
        <S.Card className="p-4 lg:sticky lg:top-4" style={{ animation: 'dash-rise .5s .2s both' }}>
          <div className="flex items-center justify-between mb-2"><div className="text-sm font-semibold text-slate-800">{fmtDate(sel)}{offDay(sel) && <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded border border-red-300 text-red-600 align-middle">Non-working · {offDay(sel)}</span>}</div>{canEdit && <button onClick={() => openNew(sel)} className="text-xs text-brand-600 hover:underline">+ Add</button>}</div>
          {!dayList.length && <div className="text-xs text-slate-400 py-6 text-center">Nothing on this day.</div>}
          <div className="space-y-2.5">
            {dayList.map((e, i) => {
              const st = e.own ? statusLine(e) : null; const stName = e.own ? S.crmEventStatus(e) : ''; const att = (e.attendees || []) as string[];
              const sum = e.own && att.length ? rsvpSummary(e) : null; const mine = att.includes(myMail);
              return (
                <div key={e.id} style={{ animation: `dash-row .3s ${i * 40}ms both` }} className="rounded-xl border border-slate-200 overflow-hidden flex">
                  <div className={`w-1.5 shrink-0 ${st ? st.bar : 'bg-slate-300'}`} />
                  <div className="flex-1 min-w-0 p-3">
                    <div className="flex items-start gap-2">
                      <div className="flex-1 min-w-0">
                        <div className={`text-sm font-medium text-slate-800 ${st?.strike ? 'line-through opacity-70' : ''}`}>{e.title}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded ${TONE[e.type] || TONE.Other}`}>{e.type}</span>
                          {st && <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${st.chip}`}>{st.label}</span>}
                          {S.crmEventTimeText(e) && <span className="text-[11px] text-slate-500">{S.crmEventTimeText(e)}</span>}
                          {!e.own && <span className="text-[10px] text-slate-400">from deal data</span>}
                        </div>
                      </div>
                      {e.own && canEdit && <button onClick={() => { setRec(stripOwn(e)); setErr(''); }} className="text-xs text-slate-400 hover:text-brand-600">Edit</button>}
                    </div>
                    {e.notes && <div className="text-xs text-slate-500 mt-1.5">{e.notes}</div>}
                    {att.length > 0 && (
                      <div className="mt-2">
                        <div className="flex flex-wrap gap-1">{att.map(a => { const ans = sum?.m[a]?.answer; return (
                          <span key={a} title={ans ? `${nameOfEmail(a)}: ${ans}` : `${nameOfEmail(a)}: no reply yet`} className="inline-flex items-center gap-1 text-[11px] bg-slate-50 border border-slate-200 rounded-full pl-1 pr-2 py-0.5">
                            <span className="w-4 h-4 rounded-full bg-brand-100 text-brand-700 text-[8px] font-semibold flex items-center justify-center">{initials(nameOfEmail(a))}</span>{nameOfEmail(a).split(' ')[0]}
                            <span className={`text-[9px] px-1 rounded ${ans ? S.RSVP_STYLE[ans] : 'bg-slate-100 text-slate-400'}`}>{ans || '…'}</span></span>); })}</div>
                        {sum && <div className="text-[10px] text-slate-400 mt-1">{sum.yes} yes · {sum.maybe} maybe · {sum.no} no · {sum.wait} waiting</div>}
                      </div>)}
                    {e.own && mine && stName === 'Upcoming' && <div className="mt-2.5"><S.RsvpButtons ev={{ id: e.id, title: e.title, date: e.date, startTime: e.startTime, time: e.time, owner: e.owner, attendees: att }} /></div>}
                    {e.own && canEdit && (
                      <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                        {stName === 'Upcoming' ? <>
                          <button onClick={() => setStatus(e, 'Completed')} className="text-[11px] px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100">Completed</button>
                          <button onClick={() => setResched({ ev: e, date: e.date, startTime: e.startTime || '10:00', endTime: e.endTime || '11:00' })} className="text-[11px] px-2 py-1 rounded-md bg-yellow-50 text-yellow-800 hover:bg-yellow-100">Reschedule</button>
                          <button onClick={() => setStatus(e, 'Cancelled')} className="text-[11px] px-2 py-1 rounded-md bg-red-50 text-red-700 hover:bg-red-100">Cancel</button>
                        </> : stName !== 'Rescheduled' && <button onClick={() => setStatus(e, 'Upcoming')} className="text-[11px] px-2 py-1 rounded-md bg-slate-100 text-slate-600 hover:bg-slate-200">Reopen</button>}
                        {canDelEvent(e) && <button onClick={() => deleteEvent(e)} className="text-[11px] px-2 py-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 ml-auto">Delete</button>}
                      </div>)}
                  </div>
                </div>
              );
            })}
          </div>
        </S.Card>
      </div>

      {rec && (
        <Drawer title={events.list.some(x => x.id === rec.id) ? 'Edit event' : 'New event'} sub="Set when it starts and when it should finish. After that time you will be asked whether it happened." onClose={() => setRec(null)}
          footer={<><Btn onClick={save}>Save event</Btn><Btn kind="ghost" onClick={() => setRec(null)}>Cancel</Btn>{err && <span className="text-xs text-red-600 ml-2">{err}</span>}
            {canDelEvent(rec) && events.list.some(x => x.id === rec.id) && <Btn kind="danger" className="ml-auto" onClick={() => deleteEvent(rec)}>Delete event</Btn>}</>}>
          <div className="space-y-5">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">What is it?</div>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {C.EVENT_TYPES.map(t => <button key={t} type="button" onClick={() => setRec((r: any) => ({ ...r, type: t }))}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition-colors ${rec.type === t ? 'border-brand-400 bg-brand-50 text-brand-700 font-medium' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}><span className={`w-2 h-2 rounded-full ${TYPE_DOT[t] || 'bg-slate-400'}`} />{t}</button>)}
              </div>
              <input className={inputCls + ' !text-base !py-2.5'} placeholder="Event title, e.g. Discovery call with Teemar" value={rec.title || ''} onChange={e => setRec((r: any) => ({ ...r, title: e.target.value }))} />
            </div>

            <div className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">When</div>
              <div className="grid grid-cols-3 gap-3">
                <label><span className="block text-xs text-slate-500 mb-1">Date <span className="text-red-500">*</span></span><input type="date" className={inputCls} value={rec.date || ''} onChange={e => setRec((r: any) => ({ ...r, date: e.target.value }))} /></label>
                <label><span className="block text-xs text-slate-500 mb-1">Check-in time <span className="text-red-500">*</span></span><input type="time" className={inputCls} value={rec.startTime || ''}
                  onChange={e => setRec((r: any) => { const keep = r.startTime && r.endTime ? diffMin(r.startTime, r.endTime) : 60; return { ...r, startTime: e.target.value, endTime: e.target.value ? addMin(e.target.value, keep > 0 ? keep : 60) : r.endTime }; })} /></label>
                <label><span className="block text-xs text-slate-500 mb-1">Expected closing time <span className="text-red-500">*</span></span><input type="time" className={inputCls} value={rec.endTime || ''} onChange={e => setRec((r: any) => ({ ...r, endTime: e.target.value }))} /></label>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                <span className="text-[11px] text-slate-400 mr-1">Length</span>
                {[15, 30, 60, 90, 120].map(m => <button key={m} type="button" onClick={() => setRec((r: any) => ({ ...r, endTime: addMin(r.startTime || '10:00', m), startTime: r.startTime || '10:00' }))}
                  className={`text-[11px] px-2 py-1 rounded-full border ${rec.startTime && rec.endTime && diffMin(rec.startTime, rec.endTime) === m ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500 hover:border-slate-300 bg-white'}`}>{durText(m)}</button>)}
                {rec.startTime && rec.endTime && diffMin(rec.startTime, rec.endTime) > 0 && <span className="text-[11px] text-slate-500 ml-auto">{S.fmtClock(rec.startTime)} – {S.fmtClock(rec.endTime)} · {durText(diffMin(rec.startTime, rec.endTime))}</span>}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">Details</div>
              <label className="block mb-3"><span className="block text-xs text-slate-500 mb-1">Related opportunity</span>
                <select className={inputCls} value={rec.oppId || ''} onChange={e => setRec((r: any) => ({ ...r, oppId: e.target.value }))}><option value="">None</option>{opps.list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
              <label className="block"><span className="block text-xs text-slate-500 mb-1">Notes</span>
                <textarea rows={3} className={inputCls} placeholder="Agenda, what to discuss, who to meet…" value={rec.notes || ''} onChange={e => setRec((r: any) => ({ ...r, notes: e.target.value }))} /></label>
            </div>

            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1">Invite teammates</div>
              <div className="text-[11px] text-slate-400 mb-2">They are notified straight away, can reply Yes, No or Maybe, and get a reminder the day before and on the day.</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(rec.attendees || []).map((a: string) => { const ans = S.crmRsvpMap(admin, rec.id)[a]?.answer; return (
                  <span key={a} className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-full pl-1 pr-1.5 py-0.5 text-xs text-slate-700">
                    <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-700 text-[9px] font-semibold flex items-center justify-center">{initials(nameOfEmail(a))}</span>{nameOfEmail(a)}
                    {ans && <span className={`text-[9px] px-1 rounded ${S.RSVP_STYLE[ans]}`}>{ans}</span>}
                    <button type="button" className="text-slate-400 hover:text-red-600" onClick={() => setRec((r: any) => ({ ...r, attendees: (r.attendees || []).filter((x: string) => x !== a) }))}>×</button></span>); })}
                {!(rec.attendees || []).length && <span className="text-xs text-slate-400">No one invited yet.</span>}
              </div>
              <select className={inputCls} value="" onChange={e => e.target.value && setRec((r: any) => ({ ...r, attendees: [...(r.attendees || []), e.target.value] }))}>
                <option value="">+ Add a teammate…</option>
                {people.filter(p => !(rec.attendees || []).includes(p.email) && p.email !== myMail).map(p => <option key={p.email} value={p.email}>{p.name}</option>)}
              </select>
            </div>
          </div>
        </Drawer>
      )}

      {due[0] && !resched && !rec && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[120] flex items-center justify-center p-4">
          <S.Card className="max-w-md w-full p-5 shadow-2xl">
            <div className="flex items-center gap-2.5 mb-3"><span className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center shrink-0"><S.Icon name="crmcalendar" className="w-4 h-4" /></span>
              <div className="font-semibold text-slate-800">Did this meeting happen?</div>{due.length > 1 && <S.Badge cls="bg-slate-100 text-slate-500 ml-auto">{due.length} to confirm</S.Badge>}</div>
            <div className="rounded-lg border border-slate-200 p-3 mb-4">
              <div className="text-sm font-medium text-slate-800">{due[0].title}</div>
              <div className="text-xs text-slate-500 mt-0.5">{fmtDate(due[0].date)} · {S.crmEventTimeText(due[0])} · ended at {S.fmtClock(due[0].endTime)}</div>
              {(due[0].attendees || []).length > 0 && <div className="text-[11px] text-slate-400 mt-1">With {(due[0].attendees as string[]).map(nameOfEmail).join(', ')}</div>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button onClick={() => setStatus(due[0], 'Completed')} className="rounded-lg px-3 py-2.5 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white">Completed</button>
              <button onClick={() => setResched({ ev: due[0], date: due[0].date, startTime: due[0].startTime || '10:00', endTime: due[0].endTime || '11:00' })} className="rounded-lg px-3 py-2.5 text-sm font-medium bg-yellow-400 hover:bg-yellow-500 text-yellow-950">Rescheduled</button>
              <button onClick={() => setStatus(due[0], 'Cancelled')} className="rounded-lg px-3 py-2.5 text-sm font-medium bg-red-600 hover:bg-red-700 text-white">Cancelled</button>
            </div>
            <button onClick={() => setLater(l => [...l, due[0].id])} className="w-full mt-3 text-xs text-slate-400 hover:text-slate-600">Ask me later</button>
          </S.Card>
        </div>, document.body)}

      {resched && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[125] flex items-center justify-center p-4" onClick={() => setResched(null)}>
          <S.Card className="max-w-md w-full p-5 shadow-2xl" onClick={(e: any) => e.stopPropagation()}>
            <div className="font-semibold text-slate-800 mb-1">Reschedule "{resched.ev.title}"</div>
            <div className="text-xs text-slate-400 mb-3">The old slot stays on the calendar in yellow with a line through it. A new upcoming event is created and everyone invited is told.</div>
            <div className="grid grid-cols-3 gap-3">
              <label><span className="block text-xs text-slate-500 mb-1">New date</span><input type="date" className={inputCls} value={resched.date} onChange={e => setResched({ ...resched, date: e.target.value, err: '' })} /></label>
              <label><span className="block text-xs text-slate-500 mb-1">Check-in</span><input type="time" className={inputCls} value={resched.startTime} onChange={e => setResched({ ...resched, startTime: e.target.value, endTime: addMin(e.target.value, 60), err: '' })} /></label>
              <label><span className="block text-xs text-slate-500 mb-1">Closing</span><input type="time" className={inputCls} value={resched.endTime} onChange={e => setResched({ ...resched, endTime: e.target.value, err: '' })} /></label>
            </div>
            {resched.err && <div className="text-xs text-red-600 mt-2">{resched.err}</div>}
            <div className="flex gap-2 mt-4"><Btn onClick={doResched}>Reschedule</Btn><Btn kind="ghost" onClick={() => setResched(null)}>Back</Btn></div>
          </S.Card>
        </div>, document.body)}
    </div>
  );
}
