// Shared server code for the Marketing functions. Meta keys are read from Supabase secrets and never leave the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const GRAPH = `https://graph.facebook.com/${Deno.env.get('META_API_VERSION') || 'v25.0'}`;
export const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || 'https://trace.rosbinlabs.com',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
export const brandToken = (brand: string) => Deno.env.get(`META_TOKEN_${brand.toUpperCase()}`) || '';
export const isCron = (req: Request) => { const s = Deno.env.get('CRON_SECRET'); return !!s && req.headers.get('x-cron-secret') === s; };

export async function graph(path: string, token: string, params: Record<string, string> = {}, method: 'GET' | 'POST' = 'GET'): Promise<any> {
  const url = new URL(path.startsWith('http') ? path : `${GRAPH}/${path}`);
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${token}` } };
  if (method === 'GET') for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) throw new Error(body.error?.message || `Meta returned ${res.status}`);
  return body;
}
export async function graphAll(path: string, token: string, params: Record<string, string> = {}, pages = 10): Promise<any[]> {
  let res = await graph(path, token, params);
  const out = [...(res.data || [])];
  for (let i = 1; i < pages && res.paging?.next; i++) { res = await graph(res.paging.next, token); out.push(...(res.data || [])); }
  return out;
}

// The signed-in person, with their Marketing rights checked by the same database functions that guard the tables.
export async function caller(req: Request) {
  const auth = req.headers.get('Authorization') || '';
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data } = await db.auth.getUser(auth.replace(/^Bearer /i, ''));
  if (!data?.user) return null;
  const { data: tenant } = await db.rpc('current_tenant_id');
  return {
    email: String(data.user.email || '').toLowerCase(),
    tenant: String(tenant),
    async can(section: string, need: number, brand: string) {
      const [r, b] = await Promise.all([db.rpc('app_mkt_rank', { sect: section }), db.rpc('app_mkt_brand', { b: brand })]);
      return Number(r.data) >= need && b.data === true;
    },
  };
}

export async function pushToCrm(tenant: string) {
  const { data } = await admin.from('mkt_leads').select('id').eq('tenant_id', tenant).is('crm_lead_id', null).limit(500);
  for (const l of data || []) await admin.rpc('mkt_push_lead', { p_id: l.id });
}
