import React from 'react';

// Floating "Ping" chat button (bottom-right corner, staff only). Shows the unread count, opens the Ping
// screen on click, and plays a short two-note chime when someone ELSE posts a message. The chime is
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

export default function PingLauncher({ email, messages, unread, onOpen, raised, hidden }: {
  email: string; messages: any[]; unread: number; onOpen: () => void; raised?: boolean; hidden?: boolean;
}) {
  const [soundOn, setSoundOn] = React.useState(readOn);
  const [bounce, setBounce] = React.useState(false);
  const seen = React.useRef<Set<string> | null>(null);
  const soundRef = React.useRef(soundOn);
  soundRef.current = soundOn;

  // Unlock audio on the first interaction.
  React.useEffect(() => {
    const unlock = () => { const c = getCtx(); if (c && c.state === 'suspended') c.resume().catch(() => {}); };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // Detect genuinely new messages from other people. The first pass only records what already exists.
  React.useEffect(() => {
    const me = (email || '').toLowerCase();
    if (seen.current === null) { seen.current = new Set((messages || []).map((m: any) => m.id)); return; }
    let fresh = 0;
    (messages || []).forEach((m: any) => {
      if (seen.current!.has(m.id)) return;
      seen.current!.add(m.id);
      if ((m.authorEmail || '').toLowerCase() !== me) fresh++;
    });
    if (fresh > 0) {
      if (soundRef.current) playPingChime();
      setBounce(true);
      window.setTimeout(() => setBounce(false), 1400);
    }
  }, [messages, email]);

  const toggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !soundOn;
    setSoundOn(next);
    try { localStorage.setItem(KEY, next ? 'on' : 'off'); } catch (err) {}
    if (next) playPingChime();
  };

  if (hidden) return null; // still mounted (so the chime keeps working on the Ping screen), just not drawn
  return (
    <div className={`group fixed right-5 z-40 flex flex-col items-end gap-2 ${raised ? 'bottom-24' : 'bottom-5'}`}>
      <button type="button" onClick={toggleSound} title={soundOn ? 'Mute Ping sound' : 'Unmute Ping sound'}
        aria-label={soundOn ? 'Mute Ping sound' : 'Unmute Ping sound'}
        className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity w-8 h-8 rounded-full bg-white border border-slate-200 shadow text-slate-600 flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 5 6 9H3v6h3l5 4V5Z" />
          {soundOn ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6m0-6-5 6" />}
        </svg>
      </button>
      <button type="button" onClick={onOpen} title="Open Ping" aria-label={unread > 0 ? `Open Ping — ${unread} unread` : 'Open Ping'}
        className={`relative w-14 h-14 rounded-full bg-violet-600 hover:bg-violet-700 text-white shadow-lg shadow-violet-600/30 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 ${bounce ? 'animate-bounce' : ''}`}>
        {unread > 0 && <span className="absolute inset-0 rounded-full bg-violet-500 opacity-40 animate-ping" aria-hidden="true" />}
        <svg viewBox="0 0 24 24" className="relative w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.6-.7L3 21l1.9-4.3a8.4 8.4 0 0 1-.9-3.8 8.4 8.4 0 0 1 8.9-8.4 8.5 8.5 0 0 1 8.1 6.5Z" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[1.25rem] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold flex items-center justify-center border-2 border-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
    </div>
  );
}
