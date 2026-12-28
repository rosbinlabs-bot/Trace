import React from 'react';
import * as NS from './noticeScope';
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
const dayKey = (iso: string) => { try { return new Date(iso).toDateString(); } catch (e) { return ''; } };
const fmtD = (iso: string) => { try { const d = new Date(iso); const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  return d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); } catch (e) { return ''; } };
const fmtList = (iso: string) => { try { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? fmtT(iso) : fmtD(iso); } catch (e) { return ''; } };
const initialsOf = (n: string) => (n || '').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase() || '?';
const PALETTE = ['bg-violet-500', 'bg-blue-500', 'bg-emerald-500', 'bg-amber-500', 'bg-rose-500', 'bg-cyan-600', 'bg-fuchsia-500', 'bg-indigo-500'];
const colorOf = (key: string) => { let h = 0; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0; return PALETTE[h % PALETTE.length]; };
const previewOf = (m: any, me: string) => {
  const who = (m.authorEmail || '').toLowerCase() === me ? 'You' : (m.authorName || '').split(' ')[0];
  const atts = (m.attachments || []) as any[];
  const txt = m.body ? m.body.replace(/\s+/g, ' ') : atts.some((a) => a.kind === 'audio') ? 'Voice note' : atts.length ? 'Attachment' : '';
  return `${who ? who + ': ' : ''}${txt}`;
};
const Ic = ({ d, className = 'w-4 h-4' }: { d: string; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
const Avatar = ({ name, id, size = 'w-10 h-10 text-sm', team }: { name: string; id: string; size?: string; team?: boolean }) => (
  <span className={`${size} shrink-0 rounded-full ${team ? 'bg-gradient-to-br from-violet-500 to-fuchsia-500' : colorOf(id)} text-white font-semibold flex items-center justify-center`}>
    {team ? <Ic d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" className="w-5 h-5" /> : initialsOf(name)}
  </span>
);

export default function PingLauncher({ raised, hidden, onOpenFull }: { raised?: boolean; hidden?: boolean; onOpenFull: () => void }) {
  const { messages, postMessage, markRead, readMap } = React.useContext(S.CommDataContext);
  const { projects: openProjects } = React.useContext(S.ProjectsDataContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext);
  const projects = React.useMemo(() => NS.noticeProjects(openProjects, email, admin), [openProjects, email, admin]);
  const { role } = React.useContext(S.RoleContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const TEAM = S.TEAM_CHANNEL_ID;
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false); // stays true briefly after closing so the exit animation can play
  const [view, setView] = React.useState<string>('list'); // 'list' = all channels, otherwise a channel id
  const [q, setQ] = React.useState('');
  const [draft, setDraft] = React.useState('');
  const [soundOn, setSoundOn] = React.useState(readOn);
  const [beacon, setBeacon] = React.useState(0); // bumps on each new message -> restarts the 3-pulse beacon
  const seen = React.useRef<Set<string> | null>(null);
  const soundRef = React.useRef(soundOn); soundRef.current = soundOn;
  const openRef = React.useRef(open); openRef.current = open;
  const feedRef = React.useRef<HTMLDivElement>(null);
  const me = (email || '').toLowerCase();

  const unread = S.pingUnreadCount(messages, email, readMap);
  const channels = React.useMemo(() => [...(S.pingGroupVisible(TEAM, email, admin) ? [{ id: TEAM, name: 'Team PMS', sub: 'Everyone · common channel', team: true }] : []),
    ...S.PING_GROUPS.filter(g => S.pingGroupVisible(g.id, email, admin)).map(g => ({ id: g.id, name: g.name, sub: g.sub, team: true })),
    ...S.staffClientChannels(admin, email).map(c => ({ id: c.id, name: c.name, sub: 'Team Staffing · client channel', team: false })),
    ...(projects || []).map((p: any) => ({ id: p.id, name: p.name, sub: 'Team PMS · ' + (p.client || 'client channel'), team: false }))], [projects, admin, email]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastBy = React.useMemo(() => {
    const out: Record<string, any> = {};
    (messages || []).forEach((m: any) => { if (m.parentId || !m.projectId) return; const c = out[m.projectId]; if (!c || String(m.createdAt || '') > String(c.createdAt || '')) out[m.projectId] = m; });
    return out;
  }, [messages]);
  const ordered = React.useMemo(() => {
    const lead = channels.filter(c => c.team), rest = channels.filter(c => !c.team);
    rest.sort((a, b) => String(lastBy[b.id]?.createdAt || '').localeCompare(String(lastBy[a.id]?.createdAt || '')) || a.name.localeCompare(b.name));
    const all = [...lead, ...rest];
    const t = q.trim().toLowerCase();
    return t ? all.filter((c) => c.name.toLowerCase().includes(t)) : all;
  }, [channels, lastBy, q]);

  React.useEffect(() => { if (view !== 'list' && !channels.some((c) => c.id === view)) setView('list'); }, [channels]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = view === 'list' ? null : channels.find((c) => c.id === view) || null;
  const proj: any = !cur || S.isCommonChannel(cur.id) ? null : (projects || []).find((p: any) => p.id === cur.id);
  const canPost = !!cur && S.capAtLeast(S.capabilityFor('Communication', email, admin), 'Edit')
    && (S.isCommonChannel(cur.id) ? S.pingRight(cur.id, email, admin) === 'Post' : (!!proj && !S.isProjectTerminated(proj) && (role === 'admin' || S.isOnProjectTeam(proj, profile?.name))));

  const feed = React.useMemo(() => !cur ? [] : (messages || []).filter((m: any) => m.projectId === cur.id && !m.parentId)
    .sort((a: any, b: any) => String(a.createdAt || '').localeCompare(String(b.createdAt || ''))).slice(-80), [messages, cur?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Unlock audio on the first interaction (browsers keep it locked until then).
  React.useEffect(() => {
    const unlock = () => { const c = getCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // New messages from other people: chime + blue beacon; if the panel is closed it will reopen straight
  // onto that channel. The first pass only records what already exists, so signing in never chimes.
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
      if (!openRef.current && last.projectId) setView(last.projectId);
    }
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  // A channel counts as read only while it is open in the panel.
  React.useEffect(() => { if (open && cur) markRead(cur.id); }, [open, cur?.id, feed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (open && feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight; }, [open, cur?.id, feed.length]);
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (view !== 'list') setView('list'); else setOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, view]);
  React.useEffect(() => { if (hidden) setOpen(false); }, [hidden]);
  React.useEffect(() => {
    if (open) { setMounted(true); return; }
    const t = window.setTimeout(() => setMounted(false), 200);
    return () => window.clearTimeout(t);
  }, [open]);

  const send = () => {
    const text = draft.trim();
    if (!text || !canPost || !cur) return;
    postMessage({
      id: S.uid('MSG'), projectId: cur.id, project: cur.name, parentId: null,
      authorEmail: email, authorName: profile?.name || email, body: text, attachments: [], mentions: [], taskRefs: [],
    });
    logActivity({ module: 'Communication', action: `Posted in "${cur.name}" channel`, ...(proj ? { project: proj.name } : {}) });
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
  const hdrBtn = 'p-1.5 rounded-lg text-white/90 hover:bg-white/15 transition-colors';

  return (
    <div className={`fixed right-5 z-40 flex flex-col items-end gap-3 ${raised ? 'bottom-24' : 'bottom-5'}`}>
      {mounted && (
        <div role="dialog" aria-label="Ping chat" className={`flex flex-col w-[20rem] max-w-[calc(100vw-2.5rem)] h-[27rem] max-h-[65vh] bg-white rounded-2xl ring-1 ring-slate-900/10 shadow-2xl shadow-slate-900/20 overflow-hidden ${open ? 'ping-panel-in' : 'ping-panel-out'}`}>
          {/* header */}
          <div className="bg-gradient-to-br from-violet-600 to-indigo-600 text-white px-3 py-3 flex items-center gap-2.5">
            {cur ? (
              <>
                <button type="button" onClick={() => setView('list')} aria-label="Back to all channels" title="All channels" className={hdrBtn}><Ic d="m15 18-6-6 6-6" className="w-5 h-5" /></button>
                <Avatar name={cur.name} id={cur.id} team={cur.team} size="w-9 h-9 text-xs" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold truncate leading-tight">{cur.name}</div>
                  <div className="text-[11px] text-white/75 truncate">{cur.sub}</div>
                </div>
              </>
            ) : (
              <div className="min-w-0 flex-1 pl-1">
                <div className="text-base font-semibold leading-tight">Ping</div>
                <div className="text-[11px] text-white/75">{unread > 0 ? `${unread} unread message${unread === 1 ? '' : 's'}` : 'All caught up'}</div>
              </div>
            )}
            <button type="button" onClick={toggleSound} title={soundOn ? 'Mute sound' : 'Unmute sound'} aria-label={soundOn ? 'Mute sound' : 'Unmute sound'} className={hdrBtn}>
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 5 6 9H3v6h3l5 4V5Z" />{soundOn ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}
              </svg>
            </button>
            <button type="button" onClick={() => { setOpen(false); onOpenFull(); }} title="Open full Ping (threads, files, voice notes, @mentions)" aria-label="Open full Ping" className={hdrBtn}><Ic d="M15 3h6v6M10 14 21 3M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" /></button>
            <button type="button" onClick={() => setOpen(false)} title="Close" aria-label="Close chat" className={hdrBtn}><Ic d="M18 6 6 18M6 6l12 12" /></button>
          </div>

          {!cur ? (
            /* all channels */
            <div key="list" className="flex-1 min-h-0 flex flex-col bg-white feed-swap">
              <div className="p-3 pb-2">
                <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-slate-400 focus-within:ring-2 focus-within:ring-violet-300">
                  <Ic d="m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search channels" aria-label="Search channels" className="flex-1 bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none" />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto pb-2">
                {ordered.length === 0 && <div className="text-center text-xs text-slate-400 py-10">No channels match “{q}”.</div>}
                {ordered.map((c, ci) => {
                  const lm = lastBy[c.id]; const n = chUnread(c.id);
                  return (
                    <button key={c.id} type="button" onClick={() => { setView(c.id); setQ(''); }} style={{ ['--i' as any]: ci }}
                      className="row-slide w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-violet-50/70 active:bg-violet-100/70 transition-colors">
                      <Avatar name={c.name} id={c.id} team={c.team} size="w-9 h-9 text-xs" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={`truncate text-sm ${n > 0 ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'}`}>{c.name}</span>
                          {lm && <span className={`ml-auto shrink-0 text-[10px] ${n > 0 ? 'text-violet-600 font-semibold' : 'text-slate-400'}`}>{fmtList(lm.createdAt)}</span>}
                        </span>
                        <span className="flex items-center gap-2 mt-0.5">
                          <span className={`truncate text-xs ${n > 0 ? 'text-slate-700' : 'text-slate-500'}`}>{lm ? previewOf(lm, me) : c.sub}</span>
                          {n > 0 && <span className="ml-auto shrink-0 min-w-[1.25rem] h-5 px-1.5 rounded-full bg-violet-600 text-white text-[11px] font-semibold flex items-center justify-center">{n > 99 ? '99+' : n}</span>}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* conversation */
            <React.Fragment key={cur.id}>
              <div ref={feedRef} className="feed-swap flex-1 min-h-0 overflow-y-auto px-3 py-3 bg-gradient-to-b from-slate-50 to-slate-100/60">
                {feed.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center px-8 text-slate-400">
                    <Avatar name={cur.name} id={cur.id} team={cur.team} size="w-14 h-14 text-lg" />
                    <div className="mt-3 text-sm font-medium text-slate-600">{cur.name}</div>
                    <div className="text-xs mt-1">{canPost ? 'No messages yet — start the conversation.' : 'No messages yet.'}</div>
                  </div>
                )}
                {feed.map((m: any, i: number) => {
                  const mine = (m.authorEmail || '').toLowerCase() === me;
                  const prev = feed[i - 1]; const next = feed[i + 1];
                  const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
                  const sameAsPrev = !newDay && prev && (prev.authorEmail || '') === (m.authorEmail || '');
                  const sameAsNext = next && dayKey(next.createdAt) === dayKey(m.createdAt) && (next.authorEmail || '') === (m.authorEmail || '');
                  const atts = (m.attachments || []) as any[];
                  const nAudio = atts.filter((a) => a.kind === 'audio').length; const nFile = atts.length - nAudio;
                  return (
                    <React.Fragment key={m.id}>
                      {newDay && <div className="flex justify-center my-2"><span className="text-[10px] font-medium text-slate-500 bg-white/80 ring-1 ring-slate-200 rounded-full px-2.5 py-0.5">{fmtD(m.createdAt)}</span></div>}
                      <div className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'} ${sameAsPrev ? 'mt-0.5' : 'mt-2.5'}`}>
                        {!mine && (sameAsNext ? <span className="w-7 shrink-0" /> : <Avatar name={m.authorName || m.authorEmail} id={m.authorEmail || m.authorName || ''} size="w-7 h-7 text-[10px]" />)}
                        <div className={`max-w-[78%] px-3 py-1.5 text-sm break-words shadow-sm ${mine ? 'bg-violet-600 text-white rounded-2xl rounded-br-md' : 'bg-white text-slate-800 ring-1 ring-slate-200 rounded-2xl rounded-bl-md'}`}>
                          {!mine && !sameAsPrev && <div className="text-[11px] font-semibold text-violet-700 mb-0.5">{m.authorName || m.authorEmail}</div>}
                          {m.body && <div className="whitespace-pre-wrap leading-snug">{m.body}</div>}
                          {atts.length > 0 && (
                            <div className={`flex items-center gap-1 text-[11px] mt-0.5 ${mine ? 'text-violet-100' : 'text-slate-500'}`}>
                              <Ic d="m21.4 11-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" className="w-3 h-3" />
                              {nAudio > 0 ? 'Voice note' : ''}{nAudio > 0 && nFile > 0 ? ' · ' : ''}{nFile > 0 ? `${nFile} file${nFile === 1 ? '' : 's'}` : ''} — view in full Ping
                            </div>
                          )}
                          {!sameAsNext && <div className={`text-[10px] mt-0.5 text-right ${mine ? 'text-violet-200' : 'text-slate-400'}`}>{fmtT(m.createdAt)}</div>}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>
              <div className="border-t border-slate-200 bg-white px-3 py-2.5">
                {canPost ? (
                  <div className="flex items-end gap-2 rounded-2xl bg-slate-100 pl-3 pr-1.5 py-1.5 focus-within:ring-2 focus-within:ring-violet-300">
                    <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={1} placeholder={`Message ${cur.name}`} aria-label="Message"
                      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                      className="flex-1 resize-none max-h-24 bg-transparent py-1.5 text-sm text-slate-800 placeholder-slate-400 outline-none" />
                    <button type="button" onClick={send} disabled={!draft.trim()} aria-label="Send message"
                      className="w-8 h-8 shrink-0 rounded-full bg-violet-600 text-white flex items-center justify-center disabled:opacity-30 hover:bg-violet-700 transition-colors">
                      <Ic d="m22 2-7 20-4-9-9-4 20-7Z" className="w-4 h-4" />
                    </button>
                  </div>
                ) : <div className="text-xs text-slate-400 text-center py-1.5">You have read-only access to this channel.</div>}
              </div>
            </React.Fragment>
          )}
        </div>
      )}
      <button type="button" onClick={() => setOpen((o) => !o)} title={open ? 'Close Ping' : 'Open Ping'} aria-expanded={open}
        aria-label={unread > 0 ? `Ping — ${unread} unread` : 'Ping'}
        className="relative w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 text-white shadow-lg shadow-violet-600/40 flex items-center justify-center transition-transform hover:scale-105 active:scale-95">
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
