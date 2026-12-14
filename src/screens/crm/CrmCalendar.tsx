import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { Btn, Drawer, FormFields, MiniTiles, fmtDate, useStore, useCrmCap } from './CrmKit';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const pad = (n: number) => String(n).padStart(2, '0');
const TONE: Record<string, string> = {
  'Follow-up': 'bg-blue-100 text-blue-700', Meeting: 'bg-violet-100 text-violet-700', 'Proposal due': 'bg-amber-100 text-amber-700',
  'MoU signing': 'bg-emerald-100 text-emerald-700', 'Deal close': 'bg-slate-200 text-slate-700', Other: 'bg-slate-100 text-slate-600',
};

// CRM calendar (Super Admin only): your own follow-ups and meetings, plus dates pulled from deals, proposals and MoUs.
export default function CrmCalendar() {
  const cap = useCrmCap('calendar');
  const canEdit = cap.edit;
  const events = useStore(C.CRM_KEYS.events), opps = useStore(C.CRM_KEYS.opps), proposals = useStore(C.CRM_KEYS.proposals), mous = useStore(C.CRM_KEYS.mous);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { addNotification } = React.useContext(S.PhaseDataContext);
  const { email: myEmail, profile: me } = React.useContext(S.CurrentUserContext) as any;
  // Teammates who can be tagged: active staff logins in Trace.
  const people: { email: string; name: string }[] = React.useMemo(() => ((admin?.users || []) as any[])
    .filter(u => u.type !== 'Client' && (!u.status || u.status === 'Active') && u.email).map(u => ({ email: String(u.email).toLowerCase(), name: u.name || u.email })).sort((a, b) => a.name.localeCompare(b.name)), [admin?.users]);
  const nameOfEmail = (e: string) => people.find(p => p.email === e)?.name || e;
  // Mirror events that tag people into a small list every teammate's app can read (see S.crmEventReminders).
  React.useEffect(() => {
    const want = events.list.filter(e => (e.attendees || []).length && e.date).map(e => ({ id: e.id, title: e.title, date: e.date, time: e.time || '', eventType: e.type || '', attendees: e.attendees, done: !!e.done }));
    const have = Array.isArray(admin?.[S.CRM_REMINDERS_KEY]) ? admin[S.CRM_REMINDERS_KEY] : [];
    // Compare ignoring key order: the database stores JSON with its own key order, so a plain string compare would
    // see a difference after every save and keep writing forever.
    const canon = (v: any): string => Array.isArray(v) ? `[${v.map(canon).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${k}:${canon(v[k])}`).join(',')}}` : JSON.stringify(v);
    if (canEdit && canon(want) !== canon(have)) patchAdmin(S.CRM_REMINDERS_KEY, want);
  }, [events.list]); // eslint-disable-line
  const today = S.TODAY_ISO;
  const [year, setYear] = React.useState(Number(today.slice(0, 4)));
  const [month, setMonth] = React.useState(Number(today.slice(5, 7)) - 1);
  const [sel, setSel] = React.useState(today);
  const [rec, setRec] = React.useState<any>(null);
  const [err, setErr] = React.useState('');

  const all = React.useMemo(() => C.calendarEvents({ events: events.list, opps: opps.list, proposals: proposals.list, mous: mous.list }), [events.list, opps.list, proposals.list, mous.list]);
  const byDate = React.useMemo(() => { const m: Record<string, any[]> = {}; all.forEach(e => { if (e.date) (m[e.date] = m[e.date] || []).push(e); }); return m; }, [all]);
  const shift = (d: number) => { const n = new Date(year, month + d, 1); setYear(n.getFullYear()); setMonth(n.getMonth()); };
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${year}-${pad(month + 1)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);
  const ym = `${year}-${pad(month + 1)}`;
  const inMonth = all.filter(e => (e.date || '').startsWith(ym));

  const fields: any[] = [
    { k: 'title', label: 'Title', required: true, span: 2 }, { k: 'type', label: 'Type', type: 'select', options: C.EVENT_TYPES },
    { k: 'date', label: 'Date', type: 'date', required: true }, { k: 'time', label: 'Time', placeholder: 'e.g. 10:30 AM' },
    { k: 'oppId', label: 'Related opportunity', type: 'select', options: () => opps.list.map(o => ({ v: o.id, l: o.name })) },
    { k: 'notes', label: 'Notes', type: 'textarea' },
  ];
  const openNew = (date: string) => { setRec({ id: S.uid('EVT'), createdAt: today, type: 'Follow-up', date }); setErr(''); };
  const save = () => {
    if (!rec.title?.trim() || !rec.date) { setErr('Title and date are required.'); return; }
    const before = events.list.find(x => x.id === rec.id);
    const had = new Set((before?.attendees || []) as string[]);
    const added = ((rec.attendees || []) as string[]).filter(a => !had.has(a) && a !== (myEmail || '').toLowerCase());
    events.upsert({ ...rec, updatedAt: today });
    if (added.length) addNotification({ type: 'CRM Event', priority: 'normal', forEmails: added, tags: added.map(nameOfEmail), eventId: rec.id,
      message: `${me?.name || 'A teammate'} added you to "${rec.title}" on ${fmtDate(rec.date)}${rec.time ? ' at ' + rec.time : ''}. You will get a reminder the day before and on the day.` }); logActivity({ module: 'CRM', action: `Saved calendar event "${rec.title}"` }); setRec(null);
  };
  const dayList = byDate[sel] || [];

  return (
    <div>
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Follow-ups, meetings and key deal dates. Super Admin edits; BD, HR, Accounts and L1/L2 can view.">CRM Calendar</S.SectionTitle>
        {canEdit && <Btn onClick={() => openNew(sel)}>+ New Event</Btn>}
      </div>
      <MiniTiles tiles={[
        { l: 'Events this month', v: String(inMonth.length), bar: 'bg-slate-300' },
        { l: 'Follow-ups', v: String(inMonth.filter(e => e.type === 'Follow-up').length), bar: 'bg-blue-400' },
        { l: 'Meetings', v: String(inMonth.filter(e => e.type === 'Meeting').length), bar: 'bg-violet-400' },
        { l: 'Overdue follow-ups', v: String(events.list.filter(e => e.type === 'Follow-up' && !e.done && e.date < today).length), bar: 'bg-red-400' },
      ]} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <S.Card className="p-4" style={{ animation: 'dash-rise .5s .1s both' }}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-base font-semibold text-slate-800">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
            <div className="flex gap-1.5"><Btn kind="ghost" onClick={() => shift(-1)}>‹</Btn><Btn kind="ghost" onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7)) - 1); setSel(today); }}>Today</Btn><Btn kind="ghost" onClick={() => shift(1)}>›</Btn></div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-[11px] text-slate-400 mb-1">{DOW.map(d => <div key={d} className="text-center">{d}</div>)}</div>
          <div key={ym} className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => d ? (
              <button key={d} onClick={() => setSel(d)} style={{ animation: `cell-in .35s ${Math.min(i, 41) * 11}ms both` }}
                className={`min-h-[84px] text-left rounded-lg border p-1.5 transition-colors ${d === sel ? 'border-brand-400 bg-brand-50/50' : 'border-slate-100 hover:border-slate-300 bg-white'}`}>
                <div className={`text-xs mb-1 ${d === today ? 'inline-flex w-5 h-5 items-center justify-center rounded-full bg-brand-500 text-white' : 'text-slate-500'}`}>{Number(d.slice(8))}</div>
                {(byDate[d] || []).slice(0, 2).map(e => <div key={e.id} className={`text-[10px] rounded px-1 py-0.5 mb-0.5 truncate ${TONE[e.type] || TONE.Other} ${e.done ? 'line-through opacity-60' : ''}`}>{e.title}</div>)}
                {(byDate[d] || []).length > 2 && <div className="text-[10px] text-slate-400">+{(byDate[d] || []).length - 2} more</div>}
              </button>
            ) : <div key={'e' + i} />)}
          </div>
        </S.Card>
        <S.Card className="p-4 lg:sticky lg:top-4" style={{ animation: 'dash-rise .5s .2s both' }}>
          <div className="flex items-center justify-between mb-2"><div className="text-sm font-semibold text-slate-800">{fmtDate(sel)}</div>{canEdit && <button onClick={() => openNew(sel)} className="text-xs text-brand-600 hover:underline">+ Add</button>}</div>
          {!dayList.length && <div className="text-xs text-slate-400 py-6 text-center">Nothing on this day.</div>}
          <div className="space-y-2">
            {dayList.map((e, i) => (
              <div key={e.id} style={{ animation: `dash-row .3s ${i * 40}ms both` }} className="rounded-lg border border-slate-200 p-2.5">
                <div className="flex items-start gap-2">
                  {e.own && <input type="checkbox" className="mt-1" checked={!!e.done} onChange={() => events.upsert({ ...e, own: undefined, done: !e.done })} title="Mark done" />}
                  <div className="flex-1 min-w-0"><div className={`text-sm text-slate-800 ${e.done ? 'line-through opacity-60' : ''}`}>{e.title}</div>
                    <div className="flex items-center gap-1.5 mt-1"><span className={`text-[10px] px-1.5 py-0.5 rounded ${TONE[e.type] || TONE.Other}`}>{e.type}</span>{e.time && <span className="text-[11px] text-slate-400">{e.time}</span>}{!e.own && <span className="text-[10px] text-slate-400">from deal data</span>}</div>
                    {e.notes && <div className="text-xs text-slate-500 mt-1">{e.notes}</div>}
                    {(e.attendees || []).length > 0 && <div className="text-[11px] text-slate-400 mt-1">With {(e.attendees as string[]).map(nameOfEmail).join(', ')}</div>}</div>
                  {e.own && canEdit && <button onClick={() => { const { own, ...r } = e; setRec(r); setErr(''); }} className="text-xs text-slate-400 hover:text-brand-600">Edit</button>}
                </div>
              </div>
            ))}
          </div>
        </S.Card>
      </div>
      {rec && (
        <Drawer title={events.list.some(x => x.id === rec.id) ? 'Edit event' : 'New event'} onClose={() => setRec(null)}
          footer={<><Btn onClick={save}>Save</Btn><Btn kind="ghost" onClick={() => setRec(null)}>Cancel</Btn>{err && <span className="text-xs text-red-600 ml-2">{err}</span>}
            {cap.del && events.list.some(x => x.id === rec.id) && <Btn kind="danger" className="ml-auto" onClick={() => { if (window.confirm('Delete this event?')) { events.remove(rec.id); setRec(null); } }}>Delete</Btn>}</>}>
          <FormFields fields={fields} rec={rec} setRec={(p: any) => setRec((r: any) => ({ ...r, ...p }))} ctx={{}} />
          <div className="mt-4">
            <div className="text-xs text-slate-500 mb-1">Tag teammates <span className="text-slate-400">(they get a reminder the day before and on the day, and a pop-up the first time they open Trace that day)</span></div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {(rec.attendees || []).map((a: string) => <span key={a} className="inline-flex items-center gap-1 bg-brand-50 text-brand-700 rounded-full pl-2.5 pr-1.5 py-0.5 text-xs">{nameOfEmail(a)}<button type="button" className="text-brand-400 hover:text-brand-700" onClick={() => setRec((r: any) => ({ ...r, attendees: (r.attendees || []).filter((x: string) => x !== a) }))}>×</button></span>)}
              {!(rec.attendees || []).length && <span className="text-xs text-slate-400">No one tagged.</span>}
            </div>
            <select className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white" value="" onChange={e => e.target.value && setRec((r: any) => ({ ...r, attendees: [...(r.attendees || []), e.target.value] }))}>
              <option value="">+ Tag a teammate…</option>
              {people.filter(p => !(rec.attendees || []).includes(p.email)).map(p => <option key={p.email} value={p.email}>{p.name}</option>)}
            </select>
          </div>
        </Drawer>
      )}
    </div>
  );
}
