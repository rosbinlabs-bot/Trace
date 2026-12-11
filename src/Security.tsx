import React, { useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient';
import * as S from './shared';

/* ===== Two-step sign-in (TOTP authenticator app) =====
   Uses Supabase Auth MFA. Anyone can switch it on from the account menu; once a verified factor exists, every new
   sign-in must also enter the 6-digit code (the session stays at "aal1" until it is verified). */

export function useMfaGate(session: any) {
  // 'checking' while we ask Supabase, 'ok' when no code is needed, 'challenge' when the session still needs its code.
  const [state, setState] = useState<'checking' | 'ok' | 'challenge'>('checking');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!session) { setState('ok'); return; }
    let live = true;
    supabase.auth.mfa.getAuthenticatorAssuranceLevel().then(({ data, error }) => {
      if (!live) return;
      setState(!error && data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2' ? 'challenge' : 'ok');
    }).catch(() => live && setState('ok'));
    return () => { live = false; };
  }, [session?.access_token, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return { state, recheck: () => setTick((t) => t + 1) };
}

export function MfaChallengeScreen({ onDone, onSignOut }: { onDone: () => void; onSignOut: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const verify = async (e?: any) => {
    e?.preventDefault(); if (code.length !== 6) return;
    setBusy(true); setErr('');
    try {
      const { data: f, error: fe } = await supabase.auth.mfa.listFactors();
      if (fe) throw fe;
      const factor = (f?.totp || []).find((x: any) => x.status === 'verified');
      if (!factor) throw new Error('No authenticator is set up for this account.');
      const { data: ch, error: ce } = await supabase.auth.mfa.challenge({ factorId: factor.id });
      if (ce) throw ce;
      const { error: ve } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: ch.id, code });
      if (ve) throw ve;
      onDone();
    } catch (ex: any) { setErr(ex.message || 'That code did not work. Try the newest one.'); setCode(''); }
    setBusy(false);
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <form onSubmit={verify} className="bg-white border border-slate-200 rounded-2xl p-7 w-full max-w-sm text-center shadow-sm">
        <div className="w-11 h-11 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center mx-auto mb-3"><S.Icon name="shield" className="w-5 h-5" /></div>
        <div className="text-lg font-semibold text-slate-800">Two-step sign-in</div>
        <div className="text-sm text-slate-500 mt-1 mb-4">Enter the 6-digit code from your authenticator app.</div>
        <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          className="w-full text-center tracking-[0.5em] text-2xl border border-slate-200 rounded-lg py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-400" placeholder="······" />
        {err && <div className="text-xs text-red-600 mt-2">{err}</div>}
        <button disabled={busy || code.length !== 6} className="w-full mt-4 bg-brand-500 hover:bg-brand-600 text-white rounded-lg py-2.5 text-sm font-medium disabled:opacity-40">{busy ? 'Checking…' : 'Verify'}</button>
        <button type="button" onClick={onSignOut} className="text-xs text-slate-400 hover:text-slate-600 mt-4">Sign out</button>
      </form>
    </div>
  );
}

// Account-menu row + modal: turn two-step sign-in on (scan QR, confirm a code) or off.
export function MfaSetupRow({ onStatus }: { onStatus?: (on: boolean) => void }) {
  const [factor, setFactor] = useState<any>(null);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState(false);
  const [enroll, setEnroll] = useState<any>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = () => supabase.auth.mfa.listFactors().then(({ data }) => {
    const f = (data?.totp || []).find((x: any) => x.status === 'verified') || null;
    setFactor(f); setLoaded(true); onStatus?.(!!f);
  }).catch(() => setLoaded(true));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setErr(''); setBusy(true);
    try {
      // clear any half-finished enrolment first
      const { data: all } = await supabase.auth.mfa.listFactors();
      for (const f of ((all as any)?.all || []).filter((x: any) => x.factor_type === 'totp' && x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Trace PMT ' + Date.now() });
      if (error) throw error;
      setEnroll(data);
    } catch (e: any) { setErr(e.message || 'Could not start setup. Two-step sign-in may not be enabled for this project yet.'); }
    setBusy(false);
  };
  const confirm = async () => {
    if (!enroll || code.length !== 6) return;
    setBusy(true); setErr('');
    try {
      const { data: ch, error: ce } = await supabase.auth.mfa.challenge({ factorId: enroll.id });
      if (ce) throw ce;
      const { error: ve } = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.id, code });
      if (ve) throw ve;
      setEnroll(null); setCode(''); await load(); setOpen(false);
    } catch (e: any) { setErr(e.message || 'That code did not match. Try the newest one.'); setCode(''); }
    setBusy(false);
  };
  const turnOff = async () => {
    if (!factor || !window.confirm('Turn off two-step sign-in for your account?')) return;
    setBusy(true); setErr('');
    try { const { error } = await supabase.auth.mfa.unenroll({ factorId: factor.id }); if (error) throw error; await load(); setOpen(false); }
    catch (e: any) { setErr(e.message || 'Could not turn it off. Sign in again and retry.'); }
    setBusy(false);
  };
  if (!loaded) return null;
  return (
    <>
      <button onClick={() => { setOpen(true); setErr(''); setEnroll(null); setCode(''); }} className="w-full text-left text-sm text-slate-600 hover:bg-slate-50 rounded-lg px-2 py-1.5 flex items-center justify-between">
        <span>Two-step sign-in</span><span className={`text-[11px] px-1.5 py-0.5 rounded ${factor ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{factor ? 'On' : 'Off'}</span>
      </button>
      {open && (
        <div className="pop-fade fixed inset-0 bg-black/40 flex items-center justify-center z-[90] p-4" onClick={() => setOpen(false)}>
          <S.Card className="max-w-sm w-full p-5 shadow-2xl" onClick={(e: any) => e.stopPropagation()}>
            <div className="font-semibold text-slate-800 mb-1">Two-step sign-in</div>
            {factor ? (
              <>
                <div className="text-sm text-slate-500 mb-4">It is <b className="text-emerald-600">on</b>. Signing in asks for a 6-digit code from your authenticator app, after your password.</div>
                {err && <div className="text-xs text-red-600 mb-2">{err}</div>}
                <div className="flex gap-2"><button onClick={turnOff} disabled={busy} className="px-3 py-1.5 text-sm rounded-lg border border-red-300 text-red-600 hover:bg-red-50">Turn off</button><button onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600">Close</button></div>
              </>
            ) : enroll ? (
              <>
                <div className="text-sm text-slate-500 mb-3">1. Scan this with Google Authenticator, Microsoft Authenticator or similar.<br />2. Type the 6-digit code it shows.</div>
                <img src={enroll.totp.qr_code} alt="QR code" className="w-40 h-40 mx-auto bg-white rounded border border-slate-200" />
                <div className="text-[11px] text-slate-400 text-center mt-2 break-all">Can't scan? Enter this key: <span className="font-mono text-slate-600">{enroll.totp.secret}</span></div>
                <input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" className="w-full mt-3 text-center tracking-[0.4em] text-lg border border-slate-200 rounded-lg py-2" />
                {err && <div className="text-xs text-red-600 mt-2">{err}</div>}
                <div className="flex gap-2 mt-3"><button onClick={confirm} disabled={busy || code.length !== 6} className="flex-1 bg-brand-500 hover:bg-brand-600 text-white rounded-lg py-2 text-sm font-medium disabled:opacity-40">Turn on</button><button onClick={() => setOpen(false)} className="px-3 py-2 text-sm rounded-lg border border-slate-200 text-slate-600">Cancel</button></div>
              </>
            ) : (
              <>
                <div className="text-sm text-slate-500 mb-4">Adds a second check at sign-in: your password, then a 6-digit code from an authenticator app on your phone. Recommended for Admin and Super Admin accounts.</div>
                {err && <div className="text-xs text-red-600 mb-2">{err}</div>}
                <div className="flex gap-2"><button onClick={start} disabled={busy} className="flex-1 bg-brand-500 hover:bg-brand-600 text-white rounded-lg py-2 text-sm font-medium">Set up</button><button onClick={() => setOpen(false)} className="px-3 py-2 text-sm rounded-lg border border-slate-200 text-slate-600">Not now</button></div>
              </>
            )}
          </S.Card>
        </div>
      )}
    </>
  );
}

/* ===== Idle sign-out =====
   No mouse / key / touch / scroll for `minutes` -> a 2-minute warning, then sign out. 0 disables it. Checked every 15 s
   against a timestamp, so it still fires correctly after a laptop sleeps. */
export function IdleGuard({ minutes, onSignOut }: { minutes: number; onSignOut: () => void }) {
  const last = useRef(Date.now());
  const [left, setLeft] = useState<number | null>(null); // seconds until sign-out, only while warning
  useEffect(() => {
    if (!minutes || minutes <= 0) return;
    const bump = () => { if (left === null) last.current = Date.now(); };
    const evs = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'wheel'];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const timer = window.setInterval(() => {
      const idle = (Date.now() - last.current) / 1000;
      const limit = minutes * 60;
      if (idle >= limit) { onSignOut(); return; }
      setLeft(idle >= limit - 120 ? Math.round(limit - idle) : null);
    }, 1000);
    return () => { evs.forEach((e) => window.removeEventListener(e, bump)); window.clearInterval(timer); };
  }, [minutes, left === null]); // eslint-disable-line react-hooks/exhaustive-deps
  if (left === null) return null;
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[200] p-4">
      <S.Card className="max-w-sm w-full p-5 text-center shadow-2xl">
        <div className="font-semibold text-slate-800">Still there?</div>
        <div className="text-sm text-slate-500 mt-1 mb-4">For your security you'll be signed out in <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b> because of inactivity.</div>
        <button onClick={() => { last.current = Date.now(); setLeft(null); }} className="w-full bg-brand-500 hover:bg-brand-600 text-white rounded-lg py-2 text-sm font-medium">Stay signed in</button>
      </S.Card>
    </div>
  );
}
