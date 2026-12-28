import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import * as NS from '../noticeScope';
import * as S from '../shared';
import * as db from '../db';
import { supabase } from '../supabaseClient';

// ============================================================================================
// Communication — one Slack-like channel per project (side nav "Ping"), auto-populated
// with that project's team (no separate membership list to keep in sync -- same S.buildRoster the
// rest of the app already uses for Phase Management assignees etc.). A message can carry free text,
// file attachments, and/or a recorded voice note; replying opens a thread under that message rather
// than cluttering the main feed; tagging someone with @Name raises a real notification for them
// (posting itself does not, to avoid flooding the bell on routine chatter). Typing #SubTaskName links
// a specific sub task into the message -- the way to say "here's the change needed" and point right
// at the item, clickable straight through to it in Phase Management. Messages are permanent -- no
// edit/delete, same as Remarks and the Activity Log elsewhere in this app.
// ============================================================================================

const initials = (name: string) => (name || '').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase() || '?';
const fmtTime = (iso: string) => { try { return new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
const fmtClock = (totalSec: number) => { const s = Math.max(0, Math.round(totalSec || 0)); const m = Math.floor(s / 60); return `${m}:${String(s % 60).padStart(2, '0')}`; };
const ri = (i: number): React.CSSProperties => ({ ['--i' as any]: i });
const fmtSize = (bytes: number) => (bytes ? `${(bytes / 1024).toFixed(0)} KB` : '');

// Renders a message body with its @mentions and #subtask references highlighted. Only names/tasks
// the composer's own @ and # pickers actually recorded (message.mentions[] / message.taskRefs[]) are
// ever highlighted -- never a regex guess over free text -- so a word that happens to match for some
// other reason is never mistaken for a tag. A #reference is clickable straight through to that sub
// task in Phase Management (onOpenTask); a @mention is plain highlight, no click target.
function MessageBody({ text, mentions, taskRefs, onOpenTask }: { text: string; mentions?: string[]; taskRefs?: any[]; onOpenTask?: (ref: any) => void }) {
  if (!text) return null;
  const mentionList = (mentions || []).filter(Boolean);
  const taskList = (taskRefs || []).filter((t: any) => t && t.name);
  if (!mentionList.length && !taskList.length) return <>{text}</>;
  const esc = (n: string) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  type Tok = { key: string; kind: 'mention' | 'task'; ref?: any };
  const tokens: Tok[] = [
    ...mentionList.map((n) => ({ key: `@${n}`, kind: 'mention' as const })),
    ...taskList.map((t) => ({ key: `#${t.name}`, kind: 'task' as const, ref: t })),
  ];
  // Longest token first so e.g. "#Design Review" isn't cut short by a shorter "#Design" also present.
  const ordered = [...tokens].sort((a, b) => b.key.length - a.key.length);
  const re = new RegExp(`(${ordered.map((t) => esc(t.key)).join('|')})`, 'g');
  const byKey = new Map(tokens.map((t) => [t.key, t]));
  const parts = text.split(re);
  return (
    <>
      {parts.map((p, i) => {
        const tok = byKey.get(p);
        if (!tok) return <React.Fragment key={i}>{p}</React.Fragment>;
        if (tok.kind === 'mention') return <span key={i} className="text-brand-700 bg-brand-50 rounded px-1 font-medium">{p}</span>;
        return (
          <button key={i} type="button" onClick={() => onOpenTask?.(tok.ref)}
            className="text-violet-700 bg-violet-50 hover:bg-violet-100 rounded px-1 font-medium underline decoration-dotted">
            {p}
          </button>
        );
      })}
    </>
  );
}

// A voice note's signed URL isn't fetched until someone actually presses play (Supabase signed URLs
// are short-lived and a message can sit rendered in the feed a long time before anyone clicks it) --
// same lazy-fetch-on-click pattern Phase Management's downloadDoc already uses for file attachments.
function ChatAudioPlayer({ a }: { a: any }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const audioRef = useRef<HTMLAudioElement>(null);
  const load = async () => {
    if (url || loading) return;
    setLoading(true); setErr('');
    try { setUrl(await db.getChatFileDownloadUrl(a.path)); }
    catch (e: any) { setErr(e.message || 'Could not load this voice note.'); }
    setLoading(false);
  };
  // Try to start playback the moment the URL is ready, but don't depend on it -- some browsers
  // (Safari especially) refuse autoplay once the tap-to-load fetch has put even a short async gap
  // between the click and playback starting. Native `controls` stay visible either way, so a blocked
  // attempt just means pressing the player's own play button instead of it starting by itself.
  useEffect(() => { if (url) audioRef.current?.play().catch(() => {}); }, [url]);
  return (
    <div className="flex items-center gap-2 bg-violet-50 rounded-lg px-2.5 py-2 max-w-xs">
      <S.Icon name={loading ? 'refresh' : 'mic'} className={`w-3.5 h-3.5 shrink-0 ${loading ? 'text-brand-500' : 'text-violet-500'}`} />
      {url
        ? <audio ref={audioRef} controls src={url} onError={() => setErr('This voice note could not be played back in this browser.')} className="h-8 flex-1 min-w-0" />
        : <button onClick={load} className="text-xs text-violet-700 hover:text-violet-800 flex-1 text-left truncate">
            {loading ? 'Loading…' : `Voice note${a.duration ? ` · ${fmtClock(a.duration)}` : ''} — tap to play`}
          </button>}
      {err && <span className="text-[10px] text-red-500 shrink-0">{err}</span>}
    </div>
  );
}

function AttachmentView({ a, onDownload, downloading }: any) {
  if (a.kind === 'audio') return <ChatAudioPlayer a={a} />;
  return (
    <button onClick={() => onDownload(a)} title="Download" className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 rounded-lg px-2.5 py-1.5 text-xs text-left max-w-xs">
      <S.Icon name={downloading ? 'refresh' : S.docIcon(a.n)} className={`w-3.5 h-3.5 shrink-0 ${downloading ? 'text-brand-500' : S.docIconTone(a.n)}`} />
      <span className="truncate flex-1">{a.n}</span>
      {a.size ? <span className="text-[10px] text-slate-400 whitespace-nowrap">{fmtSize(a.size)}</span> : null}
    </button>
  );
}

// Text box + attach/record/mention controls, shared by the main channel composer and the thread
// reply composer. Deliberately a top-level component (not defined inline inside Communication()) --
// an incoming realtime message re-renders Communication on every keystroke someone else makes
// elsewhere in the channel, and a component redefined inline on every render would remount (losing
// whatever the person was mid-typing) every single time that happens. Communication() forces an
// intentional remount instead by keying each usage on the active project/thread (see the two
// <Composer key=.../> render sites below) -- that's what clears a draft/tags left over from a
// channel or thread you've since switched away from, without touching this component on every
// unrelated re-render.
function Composer({ roster, subtasks, onSend, placeholder, disabled, focusKey }: {
  roster: { name: string; label: string }[];
  subtasks: { id: string; name: string; phaseId: string; msId: string; phaseName?: string; msName?: string }[];
  onSend: (payload: { text: string; files: File[]; audio: { blob: Blob; duration: number } | null; mentions: string[]; taskRefs: any[] }) => Promise<void> | void;
  placeholder?: string;
  disabled?: boolean;
  focusKey?: any;
}) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [taskRefs, setTaskRefs] = useState<any[]>([]);
  const [taskQuery, setTaskQuery] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [pendingAudio, setPendingAudio] = useState<{ blob: Blob; duration: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const taRef = useRef<HTMLTextAreaElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const recordSecondsRef = useRef(0);

  useEffect(() => { if (focusKey !== undefined) taRef.current?.focus(); }, [focusKey]);
  useEffect(() => () => { clearInterval(timerRef.current); streamRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  const onTextChange = (v: string) => {
    setText(v);
    const pos = taRef.current?.selectionStart ?? v.length;
    const head = v.slice(0, pos);
    const m = head.match(/(?:^|\s)@([a-zA-Z0-9 ]{0,24})$/);
    setMentionQuery(m ? m[1] : null);
    const t = head.match(/(?:^|\s)#([a-zA-Z0-9 ]{0,40})$/);
    setTaskQuery(t ? t[1] : null);
  };
  const pickMention = (name: string) => {
    const pos = taRef.current?.selectionStart ?? text.length;
    const upTo = text.slice(0, pos), rest = text.slice(pos);
    const replaced = upTo.replace(/(?:^|\s)@([a-zA-Z0-9 ]{0,24})$/, (full) => (full[0] === ' ' ? ' ' : '') + `@${name} `);
    setText(replaced + rest);
    setMentions((ms) => (ms.includes(name) ? ms : [...ms, name]));
    setMentionQuery(null);
    setTimeout(() => taRef.current?.focus(), 0);
  };
  // # opens a picker over the current channel's sub tasks (S.projectSubtasks, passed down from
  // Communication()) -- selecting one inserts "#Sub Task Name" and records the {id,phaseId,msId}
  // needed later to jump straight to it (MessageBody's onOpenTask), the same deep-link shape
  // Phase Management's own pending-approval jumps already use.
  const pickTask = (t: { id: string; name: string; phaseId: string; msId: string }) => {
    const pos = taRef.current?.selectionStart ?? text.length;
    const upTo = text.slice(0, pos), rest = text.slice(pos);
    const replaced = upTo.replace(/(?:^|\s)#([a-zA-Z0-9 ]{0,40})$/, (full) => (full[0] === ' ' ? ' ' : '') + `#${t.name} `);
    setText(replaced + rest);
    setTaskRefs((ts) => (ts.some((x) => x.id === t.id) ? ts : [...ts, t]));
    setTaskQuery(null);
    setTimeout(() => taRef.current?.focus(), 0);
  };
  const mentionOptions = mentionQuery === null ? [] : roster.filter((r) => r.name.toLowerCase().includes(mentionQuery.toLowerCase())).slice(0, 6);
  // No cap here (unlike mentionOptions' 6) -- a bare "#" is meant to browse the whole project's sub
  // task list, and a project can easily have more than 6; the dropdown already scrolls (max-h-48
  // overflow-auto below) so a long list is still usable rather than silently truncated.
  const taskOptions = taskQuery === null ? [] : subtasks.filter((t) => t.name.toLowerCase().includes(taskQuery.toLowerCase()));
  // Lets someone un-tag a person or un-reference a sub task after picking it, without having to hunt
  // through the raw text for "@Name"/"#Task Name" and delete it by hand -- strips that one occurrence
  // out of the text alongside dropping it from the tracked list.
  const escRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const removeMention = (name: string) => {
    setMentions((ms) => ms.filter((m) => m !== name));
    setText((tx) => tx.replace(new RegExp(`@${escRe(name)}\\s?`), ''));
  };
  const removeTaskRef = (id: string) => {
    const t = taskRefs.find((x) => x.id === id);
    setTaskRefs((ts) => ts.filter((x) => x.id !== id));
    if (t) setText((tx) => tx.replace(new RegExp(`#${escRe(t.name)}\\s?`), ''));
  };

  const addFiles = (list: FileList | null) => { if (list) setFiles((fs) => [...fs, ...Array.from(list)]); };
  const removeFile = (i: number) => setFiles((fs) => fs.filter((_, j) => j !== i));

  const startRecording = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      // Don't pass a mimeType -- let each browser record in whatever it natively supports (Chrome:
      // audio/webm;opus, Safari: audio/mp4;aac) rather than forcing one that browser can't actually
      // encode. mr.mimeType afterwards reports whichever format was actually used.
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = () => {
        // recordSecondsRef, not the recordSeconds state var -- this handler is created once, when
        // recording starts, so a captured state value would always read back as whatever it was at
        // that instant (0), not the count once stopped.
        setPendingAudio({ blob: new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' }), duration: recordSecondsRef.current });
        stream.getTracks().forEach((t) => t.stop());
      };
      recorderRef.current = mr;
      mr.start();
      recordSecondsRef.current = 0;
      setRecordSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => { recordSecondsRef.current += 1; setRecordSeconds(recordSecondsRef.current); }, 1000);
    } catch (e: any) {
      setErr('Microphone access was denied or is unavailable in this browser.');
    }
  };
  const stopRecording = () => { recorderRef.current?.stop(); clearInterval(timerRef.current); setRecording(false); };

  const canSubmit = !disabled && !sending && !recording && !!(text.trim() || files.length || pendingAudio);
  const submit = async () => {
    if (!canSubmit) return;
    setSending(true); setErr('');
    try {
      await onSend({ text: text.trim(), files, audio: pendingAudio, mentions, taskRefs });
      setText(''); setFiles([]); setPendingAudio(null); setMentions([]); setMentionQuery(null); setTaskRefs([]); setTaskQuery(null);
    } catch (e: any) {
      setErr(e.message || 'Could not send that — try again.');
    } finally {
      setSending(false);
    }
  };

  if (disabled) return <div className="text-xs text-slate-400 italic px-1 py-2">You have view-only access to this channel.</div>;

  return (
    <div className="border border-slate-200 rounded-xl p-2.5 bg-white transition-shadow duration-200 focus-within:border-brand-300 focus-within:shadow-[0_0_0_3px_rgba(59,91,219,0.12)]">
      {files.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {files.map((f, i) => (
            <span key={i} className="chip-in inline-flex items-center gap-1.5 bg-slate-50 rounded-lg px-2 py-1 text-[11px] text-slate-600">
              <S.Icon name={S.docIcon(f.name)} className={`w-3 h-3 ${S.docIconTone(f.name)}`} />
              <span className="max-w-[140px] truncate">{f.name}</span>
              <button onClick={() => removeFile(i)} className="text-slate-400 hover:text-red-500">✕</button>
            </span>
          ))}
        </div>
      )}
      {pendingAudio && (
        <div className="chip-in flex items-center gap-2 mb-2 bg-violet-50 rounded-lg px-2.5 py-1.5 text-xs text-violet-700">
          <S.Icon name="mic" className="w-3.5 h-3.5" />
          <span>Voice note ready — {fmtClock(pendingAudio.duration)}</span>
          <button onClick={() => setPendingAudio(null)} className="ml-auto text-violet-400 hover:text-red-500">✕</button>
        </div>
      )}
      <div className="relative">
        <textarea ref={taRef} rows={2} value={text} onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder={placeholder || 'Post an update… (@ to tag someone, # to reference a sub task)'}
          className="w-full border-0 focus:outline-none focus:ring-0 text-sm resize-none placeholder:text-slate-400" />
        {mentionOptions.length > 0 && (
          <div className="absolute bottom-full mb-1 left-0 bg-white border border-slate-200 rounded-lg shadow-lg py-1 w-56 max-h-48 overflow-auto z-10 pop-scale">
            {mentionOptions.map((r) => (
              <button key={r.name} onClick={() => pickMention(r.name)} className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50 flex items-center justify-between gap-2">
                <span className="font-medium text-slate-700 truncate">{r.name}</span>
                <span className="text-slate-400 shrink-0">{r.label}</span>
              </button>
            ))}
          </div>
        )}
        {taskQuery !== null && (
          <div className="absolute bottom-full mb-1 left-0 bg-white border border-slate-200 rounded-lg shadow-lg py-1 w-72 max-h-48 overflow-auto z-10 pop-scale">
            {taskOptions.length === 0 && <div className="px-3 py-1.5 text-xs text-slate-400">No matching sub tasks</div>}
            {taskOptions.map((t) => (
              <button key={t.id} onClick={() => pickTask(t)} className="w-full text-left px-3 py-1.5 text-xs hover:bg-slate-50">
                <span className="font-medium text-slate-700 truncate block">{t.name}</span>
                <span className="text-slate-400 truncate block">{t.phaseName}{t.msName ? ` › ${t.msName}` : ''}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {(mentions.length > 0 || taskRefs.length > 0) && (
        <div className="flex flex-wrap gap-1 mb-1">
          {mentions.map((m) => (
            <span key={`@${m}`} className="inline-flex items-center gap-1 text-[10px] bg-brand-50 text-brand-700 rounded-full pl-2 pr-1 py-0.5">
              @{m}
              <button type="button" onClick={() => removeMention(m)} className="text-brand-400 hover:text-red-500 leading-none">✕</button>
            </span>
          ))}
          {taskRefs.map((t) => (
            <span key={t.id} className="inline-flex items-center gap-1 text-[10px] bg-violet-50 text-violet-700 rounded-full pl-2 pr-1 py-0.5">
              #{t.name}
              <button type="button" onClick={() => removeTaskRef(t.id)} className="text-violet-400 hover:text-red-500 leading-none">✕</button>
            </span>
          ))}
        </div>
      )}
      {err && <div className="text-[11px] text-red-500 mb-1">{err}</div>}
      <div className="flex items-center gap-3 mt-1">
        <label className="cursor-pointer text-slate-400 hover:text-brand-600" title="Attach a file">
          <S.Icon name="attachment" className="w-4 h-4" />
          <input type="file" multiple accept={S.DOC_ACCEPT} className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        </label>
        {!recording ? (
          <button onClick={startRecording} title="Record a voice note" className="text-slate-400 hover:text-violet-600"><S.Icon name="mic" className="w-4 h-4" /></button>
        ) : (
          <button onClick={stopRecording} className="inline-flex items-center gap-1.5 text-red-600 text-xs font-medium">
            <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-red-400 opacity-75 animate-ping"></span><span className="relative w-2 h-2 rounded-full bg-red-500"></span></span>
            Recording {fmtClock(recordSeconds)} — click to stop
          </button>
        )}
        <button onClick={submit} disabled={!canSubmit} className={`ml-auto inline-flex items-center gap-1.5 text-xs font-medium rounded-lg px-3 py-1.5 transition-all duration-150 active:scale-95 ${canSubmit ? 'bg-brand-500 hover:bg-brand-600 text-white' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}>
          <S.Icon name="send" className={`w-3.5 h-3.5 ${sending ? 'send-fly' : ''}`} /> {sending ? 'Sending…' : 'Send'}
        </button>
      </div>
    </div>
  );
}

// One message row, reused for both the main feed (with a Reply/thread-count affordance) and the
// thread panel (parent + its replies, no further nesting -- Slack-style threads are one level deep).
function MessageRow({ m, onDownload, downloadingId, replyCount, onOpenThread, onOpenTask, compact, seenBy, highlighted, idx }: any) {
  // Scrolls itself into view the moment it becomes the deep-link target (see Communication()'s
  // highlightId), so clicking a @mention notification lands you looking right at the message
  // instead of leaving you to scroll the feed/thread for it.
  const rowRef = useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (highlighted) rowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [highlighted]);
  return (
    <div ref={rowRef} style={ri(idx || 0)} className={`msg-in flex gap-2.5 p-1.5 rounded-lg transition-colors duration-500 ${highlighted ? 'bg-amber-50 ring-2 ring-amber-300' : ''}`}>
      <div className={`${compact ? 'w-6 h-6 text-[10px]' : 'w-7 h-7 text-[11px]'} rounded-full bg-brand-100 text-brand-700 font-semibold flex items-center justify-center shrink-0`}>{initials(m.authorName)}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className={`font-medium text-slate-800 ${compact ? 'text-xs' : 'text-sm'}`}>{m.authorName}</span>
          <span className="text-[10px] text-slate-400">{fmtTime(m.createdAt)}</span>
        </div>
        {m.body && <div className={`text-slate-700 whitespace-pre-wrap break-words mt-0.5 ${compact ? 'text-xs' : 'text-sm'}`}><MessageBody text={m.body} mentions={m.mentions} taskRefs={m.taskRefs} onOpenTask={onOpenTask} /></div>}
        {(m.attachments || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {m.attachments.map((a: any) => <AttachmentView key={a.id} a={a} onDownload={onDownload} downloading={downloadingId === (a.id || a.path)} />)}
          </div>
        )}
        {onOpenThread && (
          <button onClick={() => onOpenThread(m.id)} className="text-[11px] text-slate-400 hover:text-brand-600 mt-1">
            {replyCount > 0 ? `${replyCount} repl${replyCount === 1 ? 'y' : 'ies'}` : 'Reply'}
          </button>
        )}
        {/* "Seen by" -- only ever passed in for the LATEST message in the feed/thread (WhatsApp/
            Slack-style: seeing the newest message implies every earlier one was seen too), so this
            never renders on any other row. */}
        {seenBy && seenBy.length > 0 && (
          <div className="text-[10px] text-slate-400 mt-1 pop-fade" title={seenBy.map((s: any) => `${s.name} — ${fmtTime(s.at)}`).join('\n')}>
            Seen by {seenBy.map((s: any) => `${s.name} (${fmtTime(s.at)})`).join(', ')}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Communication() {
  const navigate = useNavigate();
  const location = useLocation();
  const { projects: openProjects } = React.useContext(S.ProjectsDataContext);
  const { role } = React.useContext(S.RoleContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email: myEmail, profile: myProfile } = React.useContext(S.CurrentUserContext);
  // Only the channels of projects whose updates reach this person (see noticeScope.ts).
  const projects = useMemo(() => NS.noticeProjects(openProjects, myEmail, admin), [openProjects, myEmail, admin]);
  const { addNotification, tree } = React.useContext(S.PhaseDataContext);
  const { messages, postMessage, markRead, readMap, seenMap } = React.useContext(S.CommDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);

  const TEAM = S.TEAM_CHANNEL_ID;
  // Lands on the common Team channel by default; project channels sit below it in the rail.
  const [activeProj, setActiveProj] = useState<string>(TEAM);
  const isTeam = activeProj === TEAM;
  const isCommon = S.isCommonChannel(activeProj);
  const myGroups = S.PING_GROUPS.filter(g => S.pingGroupVisible(g.id, myEmail, admin));
  const teamVisible = S.pingGroupVisible(TEAM, myEmail, admin);
  const [openParents, setOpenParents] = useState<Record<string, boolean>>({}); // nested channels start hidden; clicking the main channel opens them
  const myStaffClients = S.staffClientChannels(admin, myEmail);
  const scMeta = myStaffClients.find(c => c.id === activeProj);
  const groupMeta = S.PING_GROUPS.find(g => g.id === activeProj);
  // Mobile-only (below md): which single pane is showing. Starts on the channel list unless
  // there's only one channel, in which case skip straight to it. md: and up never reads this.
  const [mobileView, setMobileView] = useState<'channels' | 'feed' | 'thread'>('channels');
  // If the account's visible-project list changes (e.g. removed from a project's team) and the
  // currently selected channel disappears from it, fall back to the first one still available.
  React.useEffect(() => {
    if (!(activeProj === TEAM && teamVisible) && !myGroups.some(g => g.id === activeProj) && !scMeta && !projects.some((p: any) => p.id === activeProj)) setActiveProj(teamVisible ? TEAM : (myGroups[0]?.id || projects[0]?.id || TEAM));
  }, [projects, myGroups.length, teamVisible, myStaffClients.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const projMeta: any = isTeam ? { id: TEAM, name: 'Team PMS' } : groupMeta ? { id: groupMeta.id, name: groupMeta.name } : scMeta ? { id: scMeta.id, name: scMeta.name } : (projects.find((p: any) => p.id === activeProj) || {});
  // The Team channel has no project team behind it: its roster is every active staff account.
  const teamRoster = useMemo(() => {
    const seen = new Set<string>();
    return (admin.users || [])
      .filter((u: any) => u.name && u.type !== 'Client' && (!u.status || u.status === 'Active'))
      .filter((u: any) => (seen.has(u.name) ? false : (seen.add(u.name), true)))
      .map((u: any) => ({ name: u.name, label: u.designation || u.type || 'Team' }));
  }, [admin.users]);
  const roster: any[] = isCommon ? S.pingMembers(activeProj, admin).map((u: any) => ({ name: u.name, label: u.designation || u.type || 'Team' })) : S.buildRoster(projMeta, admin);
  // Same per-project team-membership gate Phase Management uses: a full team member can post, a
  // Guest Teammate (or anyone viewing a project they're not tagged to at all) gets read-only.
  // Admin/Super Admin are exempt everywhere else in this app and stay exempt here too.
  const frozenChannel = !isCommon && S.isProjectTerminated(projMeta);
  const readOnly = isCommon ? S.pingRight(activeProj, myEmail, admin) !== 'Post' :  (frozenChannel || (role !== 'admin' && !S.isOnProjectTeam(projMeta, myProfile?.name)));
  const canPost = !readOnly && S.capAtLeast(S.capabilityFor('Communication', myEmail, admin), 'Edit');

  const notifyProject = (payload: any) => addNotification({ projectId: activeProj, project: projMeta.name, tags: roster.map((r: any) => r.name), priority: 'high', ...payload });

  const [onlineNames, setOnlineNames] = useState<Set<string>>(new Set());
  React.useEffect(() => {
    const tenantId = db.getTenantId();
    const myName = myProfile?.name;
    if (!activeProj || !tenantId || !myName) { setOnlineNames(new Set()); return; }
    const channel = supabase.channel(`ping-presence:${tenantId}:${activeProj}`, { config: { presence: { key: myName } } });
    channel.on('presence', { event: 'sync' }, () => setOnlineNames(new Set(Object.keys(channel.presenceState()))));
    channel.subscribe((status: string) => { if (status === 'SUBSCRIBED') channel.track({ name: myName, at: Date.now() }); });
    return () => { supabase.removeChannel(channel); };
  }, [activeProj, myProfile?.name]);

  // Flat sub task list for the # picker (S.projectSubtasks), and the click-through from a rendered
  // #reference -- same {projectId,phaseId,msId,stId} deep-link shape Phase Management's own
  // pending-approval jumps already use (see App.tsx's PendingApprovalsFlash).
  const subtasks = useMemo(() => S.projectSubtasks(tree, activeProj), [tree, activeProj]);
  const openTaskRef = (ref: any) => navigate('/phases', { state: { projectId: activeProj, phaseId: ref.phaseId, msId: ref.msId, stId: ref.id } });

  const channelMessages = useMemo(() => (messages || []).filter((m: any) => m.projectId === activeProj), [messages, activeProj]);
  // Viewing a channel marks it read (see S.pingUnreadCount/CommDataContext) -- both on first opening
  // it and again whenever its message count changes while it stays open, so a message that arrives
  // while you're already looking at the channel doesn't reappear as unread on the sidebar the moment
  // you leave it.
  React.useEffect(() => { if (activeProj) markRead(activeProj); }, [activeProj, channelMessages.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const topLevel = useMemo(() => channelMessages.filter((m: any) => !m.parentId).sort((a: any, b: any) => (a.createdAt < b.createdAt ? -1 : 1)), [channelMessages]);
  const repliesOf = (id: string) => channelMessages.filter((m: any) => m.parentId === id).sort((a: any, b: any) => (a.createdAt < b.createdAt ? -1 : 1));
  // The single most-recent message in the whole channel, top-level or a reply -- "Seen by" only
  // ever makes sense on this one message (everyone who's opened the channel since it posted has, by
  // definition, seen everything before it too), so it has to be found across BOTH lists rather than
  // just assumed to be the last top-level post, which a later reply could easily postdate.
  const lastOverallId = useMemo(() => channelMessages.reduce((latest: any, m: any) => (!latest || m.createdAt > latest.createdAt) ? m : latest, null)?.id, [channelMessages]);

  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  const threadParent = openThreadId ? channelMessages.find((m: any) => m.id === openThreadId) : null;
  const threadReplies = threadParent ? repliesOf(threadParent.id) : [];
  const [highlightId, setHighlightId] = useState<string | null>(null);
  // Deep link from a notification click (shared.tsx's notificationTarget) -- a @mention notification
  // carries {projectId, threadId, openId}. When the target channel differs from the one currently
  // open, stash the thread/highlight to apply once the channel switch below actually lands (see
  // pendingDeepLink), rather than applying them here where the project-switch effect would still
  // wipe openThreadId out from under us.
  const [pendingDeepLink, setPendingDeepLink] = useState<{ threadId: string | null; openId: string | null } | null>(null);
  React.useEffect(() => {
    const st: any = location.state;
    if (!st || !st.projectId) return;
    if (st.projectId === activeProj) {
      setOpenThreadId(st.threadId || null);
      setHighlightId(st.openId || null);
      setMobileView(st.threadId ? 'thread' : 'feed');
    } else {
      setPendingDeepLink({ threadId: st.threadId || null, openId: st.openId || null });
      setActiveProj(st.projectId);
    }
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps
  // Switching channels normally closes any open thread -- unless this project change is itself the
  // deep link's own doing, in which case apply the thread/highlight it asked for instead.
  React.useEffect(() => {
    if (pendingDeepLink) {
      setOpenThreadId(pendingDeepLink.threadId);
      setHighlightId(pendingDeepLink.openId);
      setMobileView(pendingDeepLink.threadId ? 'thread' : 'feed');
      setPendingDeepLink(null);
    } else {
      setOpenThreadId(null);
    }
  }, [activeProj]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fades the highlight on its own after a few seconds rather than leaving it stuck until the next
  // deep link -- long enough to catch the eye, short enough to not look broken.
  React.useEffect(() => {
    if (!highlightId) return;
    const t = setTimeout(() => setHighlightId(null), 4000);
    return () => clearTimeout(t);
  }, [highlightId]);

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const downloadAttachment = async (a: any) => {
    setDownloadingId(a.id || a.path);
    try { window.open(await db.getChatFileDownloadUrl(a.path, a.n), '_blank', 'noopener,noreferrer'); logActivity({ module: 'Communication', action: `Downloaded document "${a.n}"` }); }
    catch (e: any) { console.error('Could not generate a download link:', e); }
    setDownloadingId(null);
  };

  const send = async (payload: { text: string; files: File[]; audio: { blob: Blob; duration: number } | null; mentions: string[]; taskRefs: any[] }, parentId: string | null) => {
    const attachments: any[] = [];
    for (const f of payload.files) {
      const u = await db.uploadChatFile(S.uid('CHF'), f);
      attachments.push({ id: u.id, n: u.name, path: u.path, size: u.size, kind: 'file' });
    }
    if (payload.audio) {
      const audioMime = payload.audio.blob.type || 'audio/webm';
      const audioExt = audioMime.includes('mp4') ? 'm4a' : audioMime.includes('ogg') ? 'ogg' : audioMime.includes('wav') ? 'wav' : 'webm';
      const f = new File([payload.audio.blob], `voice-note-${Date.now()}.${audioExt}`, { type: audioMime });
      const u = await db.uploadChatFile(S.uid('CHF'), f);
      attachments.push({ id: u.id, n: u.name, path: u.path, size: u.size, kind: 'audio', duration: payload.audio.duration });
    }
    // Generated up front (rather than left for postChannelMessage to assign) so the notification
    // raised below can carry the exact message id as itemId -- notificationTarget (shared.tsx) uses
    // it to open and highlight this specific message when the tagged person clicks the notification.
    const msgId = S.uid('MSG');
    postMessage({
      id: msgId,
      projectId: activeProj, project: projMeta.name, parentId: parentId || null,
      authorEmail: myEmail, authorName: myProfile?.name || myEmail,
      body: payload.text, attachments, mentions: payload.mentions, taskRefs: payload.taskRefs,
    });
    logActivity({ module: 'Communication', action: parentId ? `Replied in "${projMeta.name}" channel` : `Posted in "${projMeta.name}" channel`, project: projMeta.name });
    // Posting a routine update doesn't page anyone -- only an explicit @tag does, same reasoning as
    // the recent remark-alert feature: a busy channel shouldn't flood the whole team's notification
    // bell for every line of chat, only for a direct instruction aimed at someone specific.
    if (payload.mentions && payload.mentions.length) {
      notifyProject({
        level: 'message', itemName: projMeta.name, type: 'Mentioned', priority: 'high', itemId: msgId, parentId: parentId || null,
        // Team channel: only the people actually @tagged are notified, not the whole company.
        ...(isCommon ? { tags: payload.mentions } : {}),
        message: `${myProfile?.name || myEmail} tagged ${payload.mentions.join(', ')} in "${projMeta.name}" Communication${parentId ? ' (thread reply)' : ''}${payload.text ? `: "${payload.text.slice(0, 140)}"` : ''}`,
      });
    }
  };

  return (
    <div>
      <S.SectionTitle sub="A common Team PMS channel for everyone, Team Staffing and Team BD for those groups, plus one channel per project with that project's team — updates, direction, files, and voice notes in one running feed">Ping</S.SectionTitle>
      {/* Below md (768px, same cutoff the mobile tab bar itself uses): one full-width pane at a
          time -- channel list, then feed, then thread -- driven by mobileView. md: and up shows all
          panes side by side as before, and ignores mobileView entirely. A 240px channel rail plus a
          320px-minimum feed (plus a 320px thread panel, when open) never fit a ~360-400px phone
          screen, so below md this was an awkward sideways-scrolling row instead of something usable. */}
      <div className="flex flex-col md:flex-row gap-3 md:overflow-x-auto pb-1" style={{ alignItems: 'flex-start' }}>
        {/* Channel rail — one entry per project, same name, mirrors Phase Management's project list */}
        <S.Card className={`p-2.5 w-full md:w-60 md:shrink-0 space-y-1 panel-in ${mobileView === 'channels' ? 'block' : 'hidden'} md:block`}>
          {(() => {
            const row = (id: string, name: string, sub: string, icon: string, tint: string, nested = false) => {
              const unread = S.pingUnreadCount(messages, myEmail, readMap, id); const on = activeProj === id;
              return (
                <button key={id} onClick={() => { setActiveProj(id); setMobileView('feed'); }}
                  className={`ping-row w-full text-left ${nested ? 'px-3 py-2' : 'px-3 py-2.5'} rounded-xl border ${on ? 'border-brand-300 bg-brand-50' : 'border-transparent hover:bg-slate-50'}`}>
                  <div className={`flex items-center gap-1.5 text-sm truncate ${on ? 'font-medium text-brand-700' : 'text-slate-700'}`}>
                    <S.Icon name={icon} className={`w-3.5 h-3.5 shrink-0 ${tint}`} />
                    <span className="truncate flex-1">{name}</span>
                    {unread > 0 && <span key={unread} className="badge-pop shrink-0 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-semibold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
                  </div>
                  {sub && <div className="text-[10px] text-slate-400 mt-0.5 pl-5 truncate">{sub}</div>}
                </button>);
            };
            const subs = projects.map((p: any) => row(p.id, p.name, '', 'communication', 'text-slate-400', true));
            const scSubs = myStaffClients.map(c => row(c.id, c.name, '', 'communication', 'text-violet-400', true));
            const unreadOf = (ids: string[]) => ids.reduce((n, id) => n + S.pingUnreadCount(messages, myEmail, readMap, id), 0);
            // A main channel with nested channels: clicking it opens them; the arrow hides them again. Nested channels start hidden,
            // and stay open while one of them is the channel being read.
            const parent = (key: string, id: string, name: string, sub: string, tint: string, kids: any[], kidIds: string[]) => {
              const open = !!openParents[key] || kidIds.includes(activeProj); const un = unreadOf(kidIds);
              return (
                <div key={key}>
                  <div className="flex items-stretch gap-1">
                    <div className="flex-1 min-w-0" onClickCapture={() => setOpenParents(o => ({ ...o, [key]: true }))}>{row(id, name, sub, 'team', tint)}</div>
                    {kids.length > 0 && <button onClick={() => setOpenParents(o => ({ ...o, [key]: !open }))} title={open ? 'Hide channels' : 'Show channels'} className="shrink-0 w-7 rounded-lg text-slate-400 hover:bg-slate-50 text-xs relative">{open ? '▼' : '▶'}{!open && un > 0 && <span className="absolute top-1 right-0.5 w-2 h-2 rounded-full bg-red-500" />}</button>}
                  </div>
                  {open && kids.length > 0 && <div className="ml-4 pl-2 border-l border-slate-200 space-y-0.5 mt-0.5">{kids}</div>}
                </div>);
            };
            return (<>
              {teamVisible && parent('pms', TEAM, 'Team PMS', 'Everyone · click to open client channels', 'text-brand-500', subs, projects.map((p: any) => p.id))}
              {!teamVisible && projects.length > 0 && <div><div className="text-[10px] uppercase tracking-wide text-slate-400 px-3 pt-1 pb-1">Client channels</div><div className="space-y-0.5">{subs}</div></div>}
              {myGroups.length > 0 && <div className="border-t border-slate-100 my-1" />}
              {myGroups.map(g => g.kind === 'staffing'
                ? parent('staffing', g.id, g.name, myStaffClients.length ? g.sub + ' · click to open client channels' : g.sub, 'text-violet-500', scSubs, myStaffClients.map(c => c.id))
                : row(g.id, g.name, g.sub, 'team', 'text-violet-500'))}
            </>);
          })()}
        </S.Card>

        {/* Channel feed */}
        <S.Card className={`p-4 w-full md:flex-1 md:min-w-[320px] ${mobileView === 'feed' ? 'block' : 'hidden'} md:block`}>
          <div className="mb-3 pb-3 border-b border-slate-100">
            <button onClick={() => setMobileView('channels')} className="md:hidden flex items-center gap-1 text-xs text-slate-400 hover:text-brand-600 mb-2">
              <span className="text-sm leading-none">‹</span> Channels
            </button>
            <div className="text-sm font-semibold text-slate-800">{projMeta.name}</div>
            <div className="text-[11px] text-slate-400 mb-2">{isCommon
              ? (scMeta ? `${roster.length} member${roster.length === 1 ? '' : 's'} · Staffing client channel — Team Staffing members assigned to this client` : groupMeta ? `${roster.length} member${roster.length === 1 ? '' : 's'} · ${groupMeta.sub} — members can read, reply and attach files` : `${roster.length} teammate${roster.length === 1 ? '' : 's'} · common channel — everyone can read, reply and attach files`)
              : `${roster.length} team member${roster.length === 1 ? '' : 's'} · visible to everyone tagged to this project`}</div>
            <div key={`chips-${activeProj}`} className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto overflow-x-hidden">
              {roster.map((r: any, ci: number) => (
                <span key={r.name} style={ri(ci)} title={onlineNames.has(r.name) ? `${r.name} — online now` : r.name}
                  className="chip-in inline-flex items-center gap-1.5 text-[10px] bg-slate-50 text-slate-600 rounded-full pl-1.5 pr-2 py-1">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${onlineNames.has(r.name) ? 'bg-emerald-500 presence-pulse' : 'bg-slate-300'}`} />
                  {r.name}
                </span>
              ))}
            </div>
          </div>

          <div key={activeProj} className="feed-swap space-y-4 mb-4 max-h-[55vh] overflow-y-auto overflow-x-hidden pr-1">
            {topLevel.length === 0 && <div className="text-sm text-slate-300 text-center py-10">{isCommon ? `No messages in ${projMeta.name} yet — say hello.` : 'No updates yet — be the first to post.'}</div>}
            {topLevel.map((m: any, mi: number) => {
              const replies = repliesOf(m.id);
              return (
                <div key={m.id}>
                  <MessageRow m={m} idx={Math.max(0, mi - Math.max(0, topLevel.length - 10))} onDownload={downloadAttachment} downloadingId={downloadingId}
                    replyCount={replies.length} onOpenThread={(id: string) => { setOpenThreadId(id); setMobileView('thread'); }} onOpenTask={openTaskRef}
                    highlighted={highlightId === m.id}
                    seenBy={m.id === lastOverallId ? S.seenByFor(seenMap[activeProj], roster, m, admin, myEmail) : undefined} />
                  {/* Replies now show right here in the main feed instead of staying hidden until
                      "Reply" is clicked -- that button (and the side thread panel it opens) is still
                      how you POST a new reply, but reading one no longer needs an extra click. */}
                  {replies.length > 0 && (
                    <div className="ml-10 mt-1.5 pl-3 border-l-2 border-slate-100 space-y-2">
                      {replies.map((r: any) => (
                        <MessageRow key={r.id} m={r} onDownload={downloadAttachment} downloadingId={downloadingId} onOpenTask={openTaskRef} compact
                          highlighted={highlightId === r.id}
                          seenBy={r.id === lastOverallId ? S.seenByFor(seenMap[activeProj], roster, r, admin, myEmail) : undefined} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {frozenChannel && (
            <div className="text-xs text-red-700 bg-red-50 border-t border-red-200 px-3 py-2 flex items-center gap-1.5">
              <S.Icon name="lock" className="w-3.5 h-3.5"/> This project was terminated — its Ping channel is frozen. History stays readable; no new messages or replies.
            </div>
          )}
          <Composer key={`composer-${activeProj}`} roster={roster} subtasks={subtasks} disabled={!canPost} onSend={(p) => send(p, null)} placeholder={isCommon ? `Message ${isTeam ? 'the whole team' : projMeta.name}… (@ to tag someone)` : `Post an update in ${projMeta.name}…`} />
        </S.Card>

        {/* Thread panel — opens alongside the feed when a message's Reply is clicked */}
        {threadParent && (
          <S.Card key={openThreadId} className={`panel-in p-4 w-full md:w-80 md:shrink-0 ${mobileView === 'thread' ? 'block' : 'hidden'} md:block`}>
            <div className="flex items-center justify-between mb-3 pb-3 border-b border-slate-100">
              <button onClick={() => setMobileView('feed')} className="md:hidden flex items-center gap-1 text-xs text-slate-400 hover:text-brand-600">
                <span className="text-sm leading-none">‹</span> Back
              </button>
              <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Thread</span>
              <button onClick={() => { setOpenThreadId(null); setMobileView('feed'); }} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            <div className="space-y-3 mb-3 max-h-[45vh] overflow-y-auto overflow-x-hidden pr-1">
              <div className="pb-3 border-b border-slate-100">
                <MessageRow m={threadParent} onDownload={downloadAttachment} downloadingId={downloadingId} onOpenTask={openTaskRef}
                  highlighted={highlightId === threadParent.id}
                  seenBy={threadParent.id === lastOverallId ? S.seenByFor(seenMap[activeProj], roster, threadParent, admin, myEmail) : undefined} />
              </div>
              {threadReplies.map((m: any) => (
                <MessageRow key={m.id} m={m} onDownload={downloadAttachment} downloadingId={downloadingId} onOpenTask={openTaskRef} compact
                  highlighted={highlightId === m.id}
                  seenBy={m.id === lastOverallId ? S.seenByFor(seenMap[activeProj], roster, m, admin, myEmail) : undefined} />
              ))}
            </div>
            <Composer key={`thread-composer-${activeProj}-${openThreadId}`} roster={roster} subtasks={subtasks} disabled={!canPost} onSend={(p) => send(p, threadParent.id)} placeholder="Reply in thread…" focusKey={openThreadId} />
          </S.Card>
        )}
      </div>
    </div>
  );
}
