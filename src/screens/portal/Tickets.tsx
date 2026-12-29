import React from 'react';
import * as S from '../../shared';
import * as C from '../../clientPortal';
import { Drawer, Btn, ErrChip, Section, Callout, L, Grid, Seg, inputCls, fmtDate, userName, useActiveUsers } from '../staffing/StaffKit';

export type Side = 'client' | 'team';
const when = (at: string) => `${fmtDate(String(at).slice(0, 10))} ${String(at).slice(11, 16)}`;
export const Pill = ({ tone, children }: any) => <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${tone}`}>{children}</span>;
export const StatusPill = ({ t, side }: { t: any; side: Side }) => <Pill tone={C.STATUS_TONE[t.status] || 'bg-slate-100 text-slate-600'}>{C.statusLabel(t.status, side)}</Pill>;

const STEPS = ['Raised', 'Being worked on', 'Under review', 'Your confirmation', 'Closed'];
export function Tracker({ t, side }: { t: any; side: Side }) {
  const at = C.ticketStep(t);
  const names = side === 'client' ? STEPS : ['Raised', 'In progress', 'L1 approval', 'With client', 'Closed'];
  return (
    <ol className="flex items-start mb-4" aria-label="Progress">
      {names.map((n, i) => (
        <li key={n} className="flex-1 flex flex-col items-center text-center relative">
          {i > 0 && <span className={`absolute top-3 right-1/2 w-full h-0.5 ${i <= at ? 'bg-brand-400' : 'bg-slate-200'}`} />}
          <span className={`relative z-10 w-6 h-6 rounded-full text-[11px] font-semibold flex items-center justify-center ${i < at || at === 4 ? 'bg-brand-500 text-white' : i === at ? 'bg-white border-2 border-brand-500 text-brand-600' : 'bg-white border border-slate-200 text-slate-400'}`}>{i < at || at === 4 ? '✓' : i + 1}</span>
          <span className={`text-[11px] mt-1 ${i === at ? 'font-semibold text-slate-700' : 'text-slate-400'}`}>{n}</span>
        </li>))}
    </ol>
  );
}

export function TicketTable({ list, side, today, onOpen, clientName }: { list: any[]; side: Side; today: string; onOpen: (id: string) => void; clientName?: (id: string) => string }) {
  if (!list.length) return <div className="px-4 py-10 text-center text-sm text-slate-400">No tickets here.</div>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Ticket</S.Th>{clientName && <S.Th>Client</S.Th>}<S.Th>Priority</S.Th><S.Th>Raised</S.Th><S.Th>Target date</S.Th><S.Th>Handled by</S.Th><S.Th>Status</S.Th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {list.map(t => (
            <tr key={t.id} onClick={() => onOpen(t.id)} className="hover:bg-slate-50 cursor-pointer align-top">
              <S.Td><button type="button" className="text-left"><div className="font-medium text-slate-800">{t.subject}</div><div className="text-[11px] text-slate-400">{t.id} · {t.category}{t.reopened ? ` · reopened ${t.reopened}×` : ''}</div></button></S.Td>
              {clientName && <S.Td>{clientName(t.clientId)}</S.Td>}
              <S.Td><Pill tone={C.PRIORITY_TONE[t.priority]}>{t.priority}</Pill></S.Td>
              <S.Td className="whitespace-nowrap">{fmtDate(t.raisedOn)}</S.Td>
              <S.Td className={`whitespace-nowrap ${C.isOverdue(t, today) ? 'text-red-600 font-semibold' : ''}`}>{fmtDate(t.due)}{C.isOverdue(t, today) ? ' · overdue' : ''}</S.Td>
              <S.Td>{t.assignee?.name || <span className="text-slate-300">Not yet assigned</span>}</S.Td>
              <S.Td><StatusPill t={t} side={side} /></S.Td>
            </tr>))}
        </tbody>
      </table>
    </div>
  );
}

// One ticket: progress, the resolution, the conversation, the timeline, and whatever this login may do next.
export function TicketDrawer({ t, side, email, admin, today, clientName, readOnly, onClose }: { t: any; side: Side; email: string; admin: any; today: string; clientName?: string; readOnly?: boolean; onClose: () => void }) {
  const caps = side === 'team' ? C.ticketCaps(email, admin) : { resolver: false, approver: false, boss: false };
  const people = useActiveUsers();
  const [msg, setMsg] = React.useState(''); const [internal, setInternal] = React.useState(false);
  const [text, setText] = React.useState(''); const [rating, setRating] = React.useState(0);
  const [err, setErr] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const run = async (action: string, data: any, done?: () => void) => {
    setBusy(true); setErr('');
    try { await C.ticketAction(action, t.id, data); done?.(); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const working = t.status === 'Open' || t.status === 'In progress';
  const ownResolution = String(t.resolution?.byEmail || '').toLowerCase() === email.toLowerCase() && !caps.boss;
  const act = !readOnly;
  return (
    <Drawer wide icon="note" tone={t.status === 'Closed' ? 'emerald' : C.isOverdue(t, today) ? 'amber' : 'brand'} title={t.subject} sub={`${t.id}${clientName ? ` · ${clientName}` : ''} · ${t.category}`} onClose={onClose}
      footer={<><Btn kind="ghost" onClick={onClose}>Close</Btn><ErrChip>{err}</ErrChip></>}>
      <Tracker t={t} side={side} />
      <div className="flex items-center gap-2 flex-wrap mb-3 text-xs text-slate-500">
        <StatusPill t={t} side={side} /><Pill tone={C.PRIORITY_TONE[t.priority]}>{t.priority}</Pill>
        <span>Raised {fmtDate(t.raisedOn)} by {t.raisedBy?.name}</span>
        <span className={C.isOverdue(t, today) ? 'text-red-600 font-semibold' : ''}>Target {fmtDate(t.due)}</span>
        {t.assignee?.name && <span className="ml-auto">Handled by <b className="text-slate-700">{t.assignee.name}</b></span>}
      </div>
      <Section title="The issue" icon="note"><p className="text-sm text-slate-700 whitespace-pre-wrap">{t.description}</p></Section>

      {t.resolution?.text && <Section title="Resolution" icon="check" tone="emerald">
        <p className="text-sm text-slate-700 whitespace-pre-wrap">{t.resolution.text}</p>
        <div className="text-xs text-slate-400 mt-1">Given by {t.resolution.by} on {fmtDate(t.resolution.on)}{t.approval?.on ? ` · approved ${fmtDate(t.approval.on)}${t.approval.by ? ` by ${t.approval.by}` : ''}` : ' · waiting for L1 approval'}</div>
      </Section>}
      {t.confirm && <Callout tone="ok">Confirmed by {t.confirm.by} on {fmtDate(t.confirm.on)} · {'★'.repeat(t.confirm.rating)}{'☆'.repeat(5 - t.confirm.rating)}{t.confirm.comment ? ` · “${t.confirm.comment}”` : ''}</Callout>}
      {side === 'team' && t.returnNote && <div className="mb-3"><Callout tone="warn">Sent back by L1: {t.returnNote}</Callout></div>}

      {act && side === 'client' && t.status === 'Awaiting client' && <Section title="Is this resolved for you?" icon="check" hint="It closes by itself after 7 days">
        <div className="flex items-center gap-1 mb-2" role="radiogroup" aria-label="Rating">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setRating(n)} className={`text-2xl leading-none ${n <= rating ? 'text-amber-400' : 'text-slate-300 hover:text-amber-300'}`}>★</button>)}</div>
        <textarea rows={2} className={inputCls} placeholder="Comment (needed if you reopen)" value={text} onChange={e => setText(e.target.value)} />
        <div className="flex gap-2 mt-2"><Btn disabled={busy} onClick={() => run('confirm', { rating: rating || '', text })}>Yes, close it</Btn><Btn kind="danger" disabled={busy} onClick={() => run('reopen', { text })}>No, reopen</Btn></div>
      </Section>}

      {act && side === 'team' && working && (caps.resolver || caps.approver) && <Section title="Who is handling it" icon="user">
        <select aria-label="Handled by" className={inputCls} value={t.assignee?.email || ''} disabled={busy} onChange={e => e.target.value && run('assign', { email: e.target.value, name: userName(admin, e.target.value) })}>
          <option value="">Choose a teammate</option>{people.map((u: any) => <option key={u.email} value={String(u.email).toLowerCase()}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}
        </select>
      </Section>}
      {act && side === 'team' && working && (caps.resolver ? <Section title="Give the resolution" icon="check" hint="Goes to L1 for approval">
        <textarea rows={3} className={inputCls} placeholder="What was done to resolve it" value={text} onChange={e => setText(e.target.value)} />
        <div className="mt-2"><Btn disabled={busy} onClick={() => run('resolve', { text }, () => setText(''))}>Send for approval</Btn></div>
      </Section> : <div className="mb-3"><Callout>The Staffing In-charge or Operations Manager gives the resolution.</Callout></div>)}
      {act && side === 'team' && t.status === 'Awaiting approval' && (caps.approver && !ownResolution ? <Section title="L1 approval" icon="shield" hint="Approve only if the issue is really resolved">
        <textarea rows={2} className={inputCls} placeholder="What needs to change (needed to send it back)" value={text} onChange={e => setText(e.target.value)} />
        <div className="flex gap-2 mt-2"><Btn disabled={busy} onClick={() => run('approve', {}, () => setText(''))}>Approve resolution</Btn><Btn kind="ghost" disabled={busy} onClick={() => run('return', { text }, () => setText(''))}>Send back</Btn></div>
      </Section> : <div className="mb-3"><Callout tone="warn">Waiting for L1 to approve this resolution.</Callout></div>)}

      <Section title="Conversation" icon="users">
        <div className="space-y-2 mb-3">
          {(t.thread || []).map((m: any, i: number) => (
            <div key={i} className={`rounded-xl px-3 py-2 text-sm max-w-[85%] ${m.internal ? 'bg-amber-50 border border-amber-200' : m.side === side ? 'ml-auto bg-brand-50' : 'bg-slate-100'}`}>
              <div className="text-[11px] text-slate-400">{m.by}{m.internal ? ' · team only' : ''} · {when(m.at)}</div><div className="whitespace-pre-wrap text-slate-700">{m.text}</div>
            </div>))}
          {!(t.thread || []).length && <div className="text-xs text-slate-400">No messages yet.</div>}
        </div>
        {act && <>
          <textarea rows={2} className={inputCls} placeholder={side === 'client' ? 'Add a message for our team' : internal ? 'Note for the team only' : 'Message the client'} value={msg} onChange={e => setMsg(e.target.value)} />
          <div className="flex items-center gap-3 mt-2"><Btn kind="ghost" disabled={busy || !msg.trim()} onClick={() => run('comment', { text: msg, internal }, () => setMsg(''))}>Send</Btn>
            {side === 'team' && <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer"><input type="checkbox" checked={internal} onChange={e => setInternal(e.target.checked)} />Team only (client will not see it)</label>}</div>
        </>}
      </Section>

      <Section title="Timeline" icon="clock">
        <ol className="border-l-2 border-slate-100 ml-1 space-y-2">
          {(t.history || []).map((h: any, i: number) => (
            <li key={i} className="pl-3 relative text-sm"><span className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-brand-400" />
              <span className="font-medium text-slate-700">{h.action}</span> <span className="text-xs text-slate-400">by {h.by} · {when(h.at)}</span>
              {h.note && <div className="text-xs text-slate-500">{h.note}</div>}
            </li>))}
        </ol>
      </Section>
    </Drawer>
  );
}

// New ticket, raised by the client, or by the team for a client who called in.
export function RaiseDrawer({ side, clients, category, onClose, onDone }: { side: Side; clients?: any[]; category?: string; onClose: () => void; onDone: (id: string) => void }) {
  const [f, setF] = React.useState<any>({ clientId: clients?.length === 1 ? clients[0].id : '', subject: '', category: category || C.TICKET_CATEGORIES[0], priority: 'Medium', text: '' });
  const [err, setErr] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const set = (p: any) => setF((x: any) => ({ ...x, ...p }));
  const save = async () => {
    if (side === 'team' && !f.clientId) return setErr('Choose a client.');
    if (f.subject.trim().length < 3) return setErr('Give the issue a short title.');
    if (f.text.trim().length < 5) return setErr('Describe the issue.');
    setBusy(true); setErr('');
    try { onDone(await C.ticketAction('raise', null, f)); } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  return (
    <Drawer icon="flag" title="Raise Complaint" sub={side === 'client' ? 'Tell us what is wrong. You can follow every step here.' : 'Record an issue a client reported to you.'} onClose={onClose}
      footer={<><Btn onClick={save} disabled={busy}>Submit</Btn><Btn kind="ghost" onClick={onClose}>Cancel</Btn><ErrChip>{err}</ErrChip></>}>
      <div className="space-y-3">
        {side === 'team' && <L t="Client *"><select className={inputCls} value={f.clientId} onChange={e => set({ clientId: e.target.value })}><option value="">Choose a client</option>{(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>}
        <L t="Short title *"><input className={inputCls} maxLength={150} placeholder="e.g. Night shift short by two people" value={f.subject} onChange={e => set({ subject: e.target.value })} /></L>
        <Grid cols={2}>
          <L t="About"><select className={inputCls} value={f.category} onChange={e => set({ category: e.target.value })}>{C.TICKET_CATEGORIES.map(x => <option key={x}>{x}</option>)}</select></L>
          <L t="Priority" hint={`We aim to resolve it in ${C.PRIORITY_DAYS[f.priority]} days.`}><Seg options={['High', 'Medium', 'Low']} value={f.priority} onChange={v => set({ priority: v })} /></L>
        </Grid>
        <L t="What happened *"><textarea rows={5} className={inputCls} maxLength={4000} placeholder="Where, when and who was affected" value={f.text} onChange={e => set({ text: e.target.value })} /></L>
      </div>
    </Drawer>
  );
}
