import React from 'react';
import { supabase } from './supabaseClient';
import { getTenantId } from './db';

// Reading and saving Marketing data. The database decides what each person may see; see supabase/migrations/20261230_marketing.sql.
export async function rows<T = any>(table: string, shape: (q: any) => any = q => q, max = 5000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) { // the server returns at most 1000 rows at a time
    const { data, error } = await shape(supabase.from(table).select('*')).range(from, from + 999);
    if (error) throw error;
    out.push(...(data as T[]));
    if (data.length < 1000) break;
  }
  return out;
}

export function useLoad<T>(load: () => Promise<T>, every = 0) {
  const [state, set] = React.useState<{ data: T | null; error: string; loading: boolean }>({ data: null, error: '', loading: true });
  const fn = React.useRef(load); fn.current = load;
  const reload = React.useCallback(async () => {
    try { const data = await fn.current(); set({ data, error: '', loading: false }); }
    catch (e: any) { set(s => ({ data: s.data, error: /does not exist|schema cache/i.test(e?.message || '') ? 'The Marketing database is not set up yet.' : (e?.message || 'Could not load.'), loading: false })); }
  }, []);
  React.useEffect(() => { reload(); if (!every) return; const t = setInterval(reload, every); return () => clearInterval(t); }, [reload, every]);
  return { ...state, reload };
}

export async function call<T = any>(name: string, body: any): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const said = await (error as any).context?.json?.().catch(() => null);
    throw new Error(said?.error || 'The Meta connection is not set up yet, or could not be reached.');
  }
  if (data?.error) throw new Error(data.error);
  return data as T;
}

async function check(q: PromiseLike<{ data: any; error: any }>) {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  if (Array.isArray(data) && !data.length) throw new Error('You do not have permission for this change.');
}
export const saveAccount = (brand: string, fields: Record<string, string | null>) =>
  check(supabase.from('mkt_accounts').upsert({ tenant_id: getTenantId(), brand, ...fields, updated_at: new Date().toISOString() }).select());
export function savePlanned(p: any) {
  const row = { brand: p.brand, channels: p.channels, caption: p.caption, media_url: p.media_url, publish_at: p.publish_at, status: p.status };
  return check(p.id ? supabase.from('mkt_schedule').update(row).eq('id', p.id).select() : supabase.from('mkt_schedule').insert({ ...row, tenant_id: getTenantId() }).select());
}
export const removePlanned = (id: string) => check(supabase.from('mkt_schedule').delete().eq('id', id).select());

// Post pictures. JPEG only, because Instagram accepts nothing else.
export async function uploadPicture(file: File): Promise<string> {
  if (file.type !== 'image/jpeg') throw new Error('Use a JPG picture. Instagram does not accept other kinds.');
  if (file.size > 8 * 1024 * 1024) throw new Error('The picture must be under 8 MB.');
  const path = `${getTenantId()}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('mkt-media').upload(path, file, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return supabase.storage.from('mkt-media').getPublicUrl(path).data.publicUrl;
}
