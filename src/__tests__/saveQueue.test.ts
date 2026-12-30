import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createSaveChannel, saveOnce, saveState, retryAll, resetSaves, friendlyReason } from '../saveQueue';

const offline = () => Promise.reject(new TypeError('Failed to fetch'));

beforeEach(() => { resetSaves(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });
const tick = () => vi.advanceTimersByTimeAsync(800);

describe('save channel', () => {
  it('sends one batch after the pause, from the value before the first edit to the latest', async () => {
    const sent: any[] = [];
    const ch = createSaveChannel(async (e) => { sent.push([...e]); });
    ch.record('a', 1, 2);
    ch.record('a', 2, 3);
    expect(saveState().waiting).toBe(true);
    await tick();
    expect(sent).toEqual([[['a', { base: 1, mine: 3 }]]]);
    expect(saveState()).toMatchObject({ waiting: false, failed: false });
  });

  it('keeps a failed change and sends it again together with later edits', async () => {
    let down = true;
    const sent: any[] = [];
    const ch = createSaveChannel(async (e) => { if (down) return offline(); sent.push([...e]); });
    ch.record('a', 1, 2);
    await tick();
    expect(saveState()).toMatchObject({ waiting: true, failed: true });
    down = false;
    ch.record('b', 10, 11);
    await tick();
    expect(sent).toEqual([[['a', { base: 1, mine: 2 }], ['b', { base: 10, mine: 11 }]]]);
    expect(saveState()).toMatchObject({ waiting: false, failed: false });
  });

  it('retryAll resends without a new edit', async () => {
    let down = true; let calls = 0;
    const ch = createSaveChannel(async () => { calls++; if (down) return offline(); });
    ch.record('a', 1, 2);
    await tick();
    down = false;
    await retryAll();
    expect(calls).toBe(2);
    expect(saveState().failed).toBe(false);
  });

  it('does not lose an edit made while the earlier save is still travelling', async () => {
    let release!: () => void;
    const sent: any[] = [];
    const ch = createSaveChannel((e) => { sent.push([...e]); return new Promise<void>((r) => { release = r; }); });
    ch.record('a', 1, 2);
    await tick();
    ch.record('a', 2, 3);
    await tick();
    expect(sent.length).toBe(1);        // never two saves of one list at once
    release(); await tick();
    expect(sent[1]).toEqual([['a', { base: 2, mine: 3 }]]);
    release(); await tick();
    expect(saveState().waiting).toBe(false);
  });

  it('keeps a deletion until it is confirmed', async () => {
    let down = true; const sent: any[] = [];
    const ch = createSaveChannel(async (e) => { if (down) return offline(); sent.push([...e]); });
    ch.record('a', { id: 'a' }, undefined);
    await tick();
    down = false; await retryAll();
    expect(sent).toEqual([[['a', { base: { id: 'a' }, mine: undefined }]]]);
  });
});

describe('single writes (messages, notifications)', () => {
  it('stays listed until it succeeds', async () => {
    let down = true;
    await saveOnce(() => (down ? offline() : Promise.resolve()));
    expect(saveState().failed).toBe(true);
    down = false; await retryAll();
    expect(saveState()).toMatchObject({ waiting: false, failed: false });
  });
  it('counts "already saved" as success', async () => {
    await saveOnce(() => Promise.reject({ code: '23505', message: 'duplicate key' }));
    expect(saveState().failed).toBe(false);
  });
});

describe('reason shown to the user', () => {
  it('uses plain words', () => {
    expect(friendlyReason(new TypeError('Failed to fetch'))).toMatch(/internet/i);
    expect(friendlyReason({ code: '42501', message: 'new row violates row-level security policy' })).toMatch(/permission/i);
    expect(friendlyReason({ message: 'JWT expired' })).toMatch(/sign-in/i);
  });
});

describe('a change the database refuses', () => {
  const denied = () => Promise.reject({ code: '42501', message: 'new row violates row-level security policy' });

  it('is dropped and reported, and does not hold up other records', async () => {
    const saved: string[] = [];
    const ch = createSaveChannel(async (e) => { for (const k of e.keys()) { if (k === 'users') return denied(); saved.push(k); } }, 700, true);
    ch.record('users', 1, 2);
    ch.record('onsite:C:x', 1, 2);
    await tick();
    expect(saved).toEqual(['onsite:C:x']);
    expect(saveState()).toMatchObject({ waiting: false, failed: false, refused: true });
  });

  it('is not retried for a one-off write either', async () => {
    let calls = 0;
    await saveOnce(() => { calls++; return denied(); });
    await retryAll();
    expect(calls).toBe(1);
    expect(saveState()).toMatchObject({ waiting: false, refused: true });
  });

  it('with each, an offline failure keeps only the record that failed', async () => {
    const ch = createSaveChannel(async (e) => { if (e.has('a')) return offline(); }, 700, true);
    ch.record('a', 1, 2);
    ch.record('b', 1, 2);
    await tick();
    expect(saveState()).toMatchObject({ waiting: true, failed: true, refused: false });
  });
});
