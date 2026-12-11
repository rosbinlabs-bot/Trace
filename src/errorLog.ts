import { supabase } from './supabaseClient';
import { getTenantId } from './db';

// Self-hosted error log: every uncaught error / failed promise / crashed screen in a signed-in staff browser is saved
// (de-duplicated, with a running count) as an admin_data row 'err:<hash>' and shown to Super Admins in
// Administration -> Error Log. No third-party service, nothing leaves the Supabase project.
const MAX_PER_SESSION = 10;
const IGNORE = [/ResizeObserver loop/i, /Loading chunk|Failed to fetch dynamically imported|vite:preloadError|Importing a module script failed/i, /Script error\.?$/i, /NetworkError|Load failed|Failed to fetch/i, /AbortError/i];
let who = '';
let sent = 0;
const seen = new Set<string>();

export const setErrorLogUser = (email: string) => { who = email || ''; };

const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

export async function reportError(err: any, where = 'window') {
  try {
    const msg = String(err?.message || err || 'Unknown error').slice(0, 300);
    if (!who || !getTenantId() || IGNORE.some((r) => r.test(msg))) return;
    const stack = String(err?.stack || '').split('\n').slice(0, 6).join('\n').slice(0, 900);
    const id = hash(msg + '|' + (stack.split('\n')[1] || ''));
    if (seen.has(id) || sent >= MAX_PER_SESSION) return;
    seen.add(id); sent++;
    const key = `err:${id}`;
    const { data } = await supabase.from('admin_data').select('value').eq('tenant_id', getTenantId()).eq('key', key).maybeSingle();
    const prev: any = data?.value || {};
    const users = Array.from(new Set([who, ...(prev.users || [])])).slice(0, 6);
    await supabase.from('admin_data').upsert({ tenant_id: getTenantId(), key, value: {
      id, msg, stack, where, url: location.pathname, ua: navigator.userAgent.slice(0, 160), users,
      count: (prev.count || 0) + 1, firstAt: prev.firstAt || new Date().toISOString(), lastAt: new Date().toISOString(),
      resolved: false,
    } });
  } catch { /* never let the reporter itself throw */ }
}

export function initErrorLog() {
  window.addEventListener('error', (e) => { reportError(e.error || e.message, 'window'); });
  window.addEventListener('unhandledrejection', (e) => { reportError((e as PromiseRejectionEvent).reason, 'promise'); });
}
