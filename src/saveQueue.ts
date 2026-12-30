// Keeps every change until the database has confirmed it, so a failed save is never silently lost.
// Screens update at once; this file sends the change shortly after, remembers it if the send fails, and tells
// SaveStatusBanner so the person can see it and try again.

export type Change = { base: any; mine: any };   // base = value before editing, mine = latest value (undefined = deleted)
type Sender = (entries: Map<string, Change>) => Promise<void>;
type Job = { drain: () => Promise<void>; waiting: () => boolean; clear: () => void; error: () => any };

const jobs = new Set<Job>();
const listeners = new Set<() => void>();
export type SaveState = { waiting: boolean; failed: boolean; reason: string };
let snapshot: SaveState = { waiting: false, failed: false, reason: '' };

export function friendlyReason(e: any): string {
  const msg = String(e?.message || e || '');
  if (/failed to fetch|networkerror|load failed|network request/i.test(msg)) return 'No internet connection, or the server could not be reached.';
  if (/jwt|refresh token|not authenticated|401/i.test(msg)) return 'Your sign-in has expired. Sign in again in another tab, then press Try again.';
  if (e?.code === '42501' || /row-level security|permission denied/i.test(msg)) return 'You do not have permission to save this change.';
  return msg || 'Something went wrong while saving.';
}

function publish() {
  let waiting = false; let error: any = null;
  jobs.forEach((j) => { if (j.waiting()) waiting = true; if (j.error()) error = j.error(); });
  const next = { waiting, failed: !!error, reason: error ? friendlyReason(error) : '' };
  if (next.waiting === snapshot.waiting && next.failed === snapshot.failed && next.reason === snapshot.reason) return;
  snapshot = next;
  listeners.forEach((l) => l());
}
export const saveState = () => snapshot;
export const subscribeSaves = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

// One channel per list/table. Saves from a channel never overlap, so an older value cannot land after a newer one.
export function createSaveChannel(send: Sender, delay = 700) {
  const entries = new Map<string, Change>();
  let timer: any = null; let running: Promise<void> | null = null; let lastError: any = null;

  const drain = (): Promise<void> => {
    if (timer) { clearTimeout(timer); timer = null; }
    if (running) return running;
    if (!entries.size) return Promise.resolve();
    const batch = new Map(entries);
    running = (async () => {
      let ok = false;
      try { await send(batch); ok = true; lastError = null; }
      catch (e) { lastError = e; console.error('Supabase sync failed:', e); }
      if (ok) batch.forEach((sent, key) => {
        const now = entries.get(key);
        if (!now) return;
        if (now === sent) entries.delete(key);                        // nothing newer: done
        else entries.set(key, { base: sent.mine, mine: now.mine });   // edited again while saving
      });
      running = null;
      publish();
      if (ok && entries.size && !timer) await drain();
    })();
    return running;
  };

  const job: Job = {
    drain,
    waiting: () => entries.size > 0,
    error: () => (entries.size ? lastError : null),
    clear: () => { if (timer) clearTimeout(timer); timer = null; entries.clear(); lastError = null; },
  };
  jobs.add(job);

  return {
    record(key: string, before: any, after: any) {
      if (before === after) return;
      const held = entries.get(key);
      entries.set(key, { base: held ? held.base : before, mine: after });
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; drain(); }, delay);
      publish();
    },
  };
}

// For a write that happens once (a chat message, a notification).
export function saveOnce(run: () => Promise<unknown>): Promise<void> {
  let done = false; let running = false; let lastError: any = null;
  const job: Job = {
    waiting: () => !done,
    error: () => (done ? null : lastError),
    clear: () => { done = true; },
    drain: async () => {
      if (done || running) return;
      running = true;
      try { await run(); done = true; }
      catch (e: any) {
        if (e?.code === '23505') done = true;   // already in the database from the earlier attempt
        else { lastError = e; console.error('Supabase sync failed:', e); }
      }
      running = false;
      if (done) jobs.delete(job);
      publish();
    },
  };
  jobs.add(job);
  publish();
  return job.drain();
}

export const retryAll = async () => { await Promise.all([...jobs].map((j) => j.drain())); };
export const resetSaves = () => { jobs.forEach((j) => j.clear()); publish(); };

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { retryAll(); });
  window.addEventListener('beforeunload', (e) => {
    if (!snapshot.waiting) return;
    retryAll();
    e.preventDefault();
    e.returnValue = '';
  });
}
