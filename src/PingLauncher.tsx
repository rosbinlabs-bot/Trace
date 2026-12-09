import React from 'react';
import * as S from './shared';

// Floating "Ping" chat button (bottom-right corner, staff only). Shows the unread count, expands into a
// compact chat panel on click (channel picker + recent messages + composer; threads, files, voice notes
// and @mentions stay in the full Ping screen, one click away), and plays a short two-note chime when someone ELSE posts a message. The chime is
// generated with the Web Audio API (no audio file to ship). Browsers keep audio locked until the page
// has had one click/keypress, so the AudioContext is unlocked on the first interaction -- before that
// a chime can't play (the unread badge and bounce still do). A small speaker toggle (appears on hover)
// mutes it; the choice is remembered per browser.

const KEY = 'trace_ping_sound';
let ctx: AudioContext | null = null;
const getCtx = (): AudioContext | null => {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    return ctx;
  } catch (e) { return null; }
};
export function playPingChime() {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') c.resume().catch(() => {});
  if (c.state !== 'running') return;
  const t = c.currentTime;
  [[880, 0], [1320, 0.13]].forEach(([f, d]) => {
    const o = c.createOscillator(); const g = c.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.2, t + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.4);
    o.connect(g); g.connect(c.destination);
    o.start(t + d); o.stop(t + d + 0.45);
  });
}
const readOn = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch (e) { return true; } };

const fmtT = (iso: string) => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
const fmtD = (iso: string) => { try { const d = new Date(iso); const t = new Date(); return d.toDateString() === t.toDateString() ? 'Today' : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); } catch (e) { return ''; } };

export default function PingLauncher({ raised, hidden, onOpenFull }: { raised?: boolean; hidden?: boolean; onOpenFull: () => void }) {
  const { messages, postMessage, markRead, readMap } = React.useContext(S.CommDataContext);
  const { projects } = React.useContext(S.ProjectsDataContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext);
  const { role } = React.useContext(S.RoleContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const TEAM = S.TEAM_CHANNEL_ID;
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState<string>(TEAM);
  const [draft, setDraft] = React.useState('');
  const [soundOn, setSoundOn] = React.useState(readOn);
  const [beacon, setBeacon] = React.useState(0); // bumps on each new message -> restarts the 3-pulse beacon
  const seen = React.useRef<Set<string> | null>(null);
  const soundRef = React.useRef(soundOn); soundRef.current = soundOn;
  const feedRef = React.useRef<HTMLDivElement>(null);
  const me = (email || '').toLowerCase();

  const unread = S.pingUnreadCount(messages, email, readMap);
  const channels = React.useMemo(() => [{ id: TEAM, name: 'Team' }, ...(projects || []).map((p: any) => ({ id: p.id, name: p.name }))], [projects]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (!channels.some((c) => c.id === active)) setActive(TEAM); }, [channels]); // eslint-disable-line react-hooks/exhaustive-deps
  const proj: any = active === TEAM ? null : (projects || []).find((p: any) => p.id === active);
  const canPost = S.capAtLeast(S.capabilityFor('Communication', email, admin), 'Edit')
    && (active === TEAM || (!!proj && !S.isProjectTerminated(proj) && (role === 'admin' || S.isOnProjectTeam(proj, profile?.name))));

  const feed = React.useMemo(() => (messages || []).filter((m: any) => m.projectId === active && !m.parentId)
    .sort((a: any, b: any) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).slice(-60), [messages, active]);

  // Unlock audio on the first interaction (browsers keep it locked until then).
  React.useEffect(() => {
    const unlock = () => { const c = getCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // New messages from other people: chime + blue beacon, and point the panel at that channel. The first
  // pass only records what already exists, so signing in never chimes for old messages.
  React.useEffect(() => {
    if (seen.current === null) { seen.current = new Set((messages || []).map((m: any) => m.id)); return; }
    let last: any = null;
    (messages || []).forEach((m: any) => {
      if (seen.current!.has(m.id)) return;
      seen.current!.add(m.id);
      if ((m.authorEmail || '').toLowerCase() !== me) last = m;
    });
    if (last) {
      if (soundRef.current) playPingChime();
      setBeacon((n) => n + 1);
      if (!open && last.projectId) setActive(last.projectId);
    }
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  // While the panel is open on a channel, that channel counts as read; keep the feed pinned to the latest.
  React.useEffect(() => { if (open && active) markRead(active); }, [open, active, feed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (open && feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight; }, [open, active, feed.length]);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  React.useEffect(() => { if (hidden) setOpen(false); }, [hidden]);

  const send = () => {
    const text = draft.trim();
    if (!text || !canPost) return;
    postMessage({
      id: S.uid('MSG'), projectId: active, project: active === TEAM ? 'Team' : proj?.name, parentId: null,
      authorEmail: email, authorName: profile?.name || email, body: text, attachments: [], mentions: [], taskRefs: [],
    });
    logActivity({ module: 'Communication', action: `Posted in "${active === TEAM ? 'Team' : proj?.name}" channel`, ...(proj ? { project: proj.name } : {}) });
    setDraft('');
  };
  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !soundOn; setSoundOn(next);
    try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch (err) {}
    if (next) playPingChime();
  };

  if (hidden) return null; // still mounted (so the chime keeps working on the Ping screen), just not drawn
  const chUnread = (id: string) => S.pingUnreadCount(messages, email, readMap, id);

  return (
    <div className={`fixed right-5 z-40 flex flex-col items-end gap-2 ${raised ? 'bottom-24' : 'bottom-5'}`}>
      {open && (
        <div role="dialog" aria-label="Ping chat" className="flex flex-col w-[22rem] max-w-[calc(100vw-2.5rem)] h-[30rem] max-h-[70vh] bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden pop-scale">
          <div className="flex items-center gap-2 px-3 py-2.5 bg-violet-600 text-white">
            <select value={active} onChange={(e) => setActive(e.target.value)} aria-label="Channel"
              className="flex-1 min-w-0 bg-violet-700/60 text-white text-sm rounded-lg px-2 py-1.5 outline-none border border-violet-400/40">
              {channels.map((c) => { const n = chUnread(c.id); return <option key={c.id} value={c.id} className="text-slate-800">{c.name}{n > 0 ? ` (${n})` : ''}</option>; })}
            </select>
            <button type="button" onClick={toggleSound} title={soundOn ? 'Mute sound' : 'Unmute sound'} aria-label={soundOn ? 'Mute sound' : 'Unmute sound'} className="p-1.5 rounded-lg hover:bg-violet-500">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />{soundOn ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}
              </svg>
            </button>
            <button type="button" onClick={() => { setOpen(false); onOpenFull(); }} title="Open full Ping (threads, files, voice notes, @mentions)" aria-label="Open full Ping" className="p-1.5 rounded-lg hover:bg-violet-500">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M10 14 21 3M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></svg>
            </button>
            <button type="button" onClick={() => setOpen(false)} title="Close" aria-label="Close chat" className="p-1.5 rounded-lg hover:bg-violet-500">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <div ref={feedRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-2 bg-slate-50">
            {feed.length === 0 && <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-6">No messages yet in this channel{canPost ? ' — say hello.' : '.'}</div>}
            {feed.map((m: any, i: number) => {
              const mine = (m.authorEmail || '').toLowerCase() === me;
              const prev = feed[i - 1];
              const newDay = !prev || fmtD(prev.createdAt) !== fmtD(m.createdAt);
              const atts = (m.attachments || []) as any[];
              return (
                <React.Fragment key={m.id}>
                  {newDay && <div className="text-center text-[10px] text-slate-400 py-0.5">{fmtD(m.createdAt)}</div>}
                  <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm break-words ${mine ? 'bg-violet-600 text-white rounded-br-sm' : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'}`}>
                      {!mine && <div className="text-[11px] font-semibold text-violet-700 mb-0.5">{m.authorName || m.authorEmail}</div>}
                      {m.body && <div className="whitespace-pre-wrap">{m.body}</div>}
                      {atts.length > 0 && <div className={`text-[11px] mt-0.5 ${mine ? 'text-violet-100' : 'text-slate-500'}`}>{atts.some((a) => a.kind === 'audio') ? 'Voice note' : ''}{atts.some((a) => a.kind === 'audio') && atts.some((a) => a.kind !== 'audio') ? ' · ' : ''}{atts.some((a) => a.kind !== 'audio') ? `${atts.filter((a) => a.kind !== 'audio').length} file(s)` : ''} — open full Ping to view</div>}
                      <div className={`text-[10px] mt-0.5 text-right ${mine ? 'text-violet-200' : 'text-slate-400'}`}>{fmtT(m.createdAt)}</div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
          <div className="border-t border-slate-200 bg-white p-2">
            {canPost ? (
              <div className="flex items-end gap-2">
                <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} placeholder="Type a message…" aria-label="Message"
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                  className="flex-1 resize-none max-h-24 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-violet-400" />
                <button type="button" onClick={send} disabled={!draft.trim()} aria-label="Send"
                  className="w-9 h-9 shrink-0 rounded-full bg-violet-600 text-white flex items-center justify-center disabled:opacity-40 hover:bg-violet-700">
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4 20-7Z" /></svg>
                </button>
              </div>
            ) : <div className="text-xs text-slate-400 text-center py-1.5">You have read-only access to this channel.</div>}
          </div>
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} title={open ? 'Close Ping' : 'Open Ping'} aria-expanded={open}
        aria-label={unread > 0 ? `Ping — ${unread} unread` : 'Ping'}
        className="relative w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-600/30 flex items-center justify-center transition-transform hover:scale-105 active:scale-95">
        {beacon > 0 && <>
          <span key={`a${beacon}`} className="ping-beacon absolute inset-0 rounded-full bg-blue-500/60 pointer-events-none" aria-hidden="true" />
          <span key={`b${beacon}`} className="ping-beacon absolute inset-0 rounded-full bg-blue-400/50 pointer-events-none" style={{ animationDelay: '0.3s' }} aria-hidden="true" />
        </>}
        <svg viewBox="0 0 24 24" className="relative w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {open ? <path d="M18 6 6 18M6 6l12 12" /> : <path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.6-.7L3 21l1.9-4.3a8.4 8.4 0 0 1-.9-3.8 8.4 8.4 0 0 1 8.9-8.4 8.5 8.5 0 0 1 8.1 6.5Z" />}
        </svg>
        {unread > 0 && !open && (
          <span className="absolute -top-1 -right-1 min-w-[1.25rem] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold flex items-center justify-center border-2 border-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    </div>
  );
}
