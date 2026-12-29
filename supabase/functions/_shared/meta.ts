// Pure helpers for the Marketing functions: no Deno or network code here, so vitest can test them.
export type Metrics = { followers?: number; reach?: number; engagement?: number };
export type ByDate = Record<string, Metrics>;

export const shiftDay = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Meta stamps a daily value with the END of its day, so the figure belongs to the day before.
export function addSeries(into: ByDate, res: any, key: keyof Metrics): ByDate {
  for (const v of res?.data?.[0]?.values || []) {
    if (typeof v?.value !== 'number' || !v.end_time) continue;
    const date = shiftDay(String(v.end_time).slice(0, 10), -1);
    (into[date] ||= {})[key] = v.value;
  }
  return into;
}
export const totalValue = (res: any): number | undefined => {
  const n = res?.data?.[0]?.total_value?.value ?? res?.data?.[0]?.values?.[0]?.value;
  return typeof n === 'number' ? n : undefined;
};

// A bulk upsert writes every column it names, so rows are grouped by the figures they really have. A missing figure never wipes a stored one.
export function dailyBatches(base: { tenant_id: string; brand: string; channel: string }, byDate: ByDate) {
  const groups: Record<string, any[]> = {};
  for (const [date, m] of Object.entries(byDate)) {
    const keys = Object.keys(m).sort().join();
    if (keys) (groups[keys] ||= []).push({ ...base, date, ...m });
  }
  return Object.values(groups);
}

export function adRows(base: { tenant_id: string; brand: string }, data: any[]) {
  return (data || []).filter(r => r?.campaign_id && r.date_start).map(r => ({
    ...base, campaign_id: String(r.campaign_id), campaign: r.campaign_name || '', date: r.date_start,
    spend: Number(r.spend) || 0, impressions: Number(r.impressions) || 0, reach: Number(r.reach) || 0, clicks: Number(r.clicks) || 0,
    // 'lead' is Meta's total of all lead kinds; adding the sub-kinds too would count the same person twice.
    leads: Number((r.actions || []).find((a: any) => a.action_type === 'lead')?.value) || 0,
  }));
}

export function leadFields(lead: any) {
  const all: Record<string, string> = {};
  for (const f of lead?.field_data || []) all[String(f.name)] = (f.values || []).join(', ');
  const pick = (...names: string[]) => names.map(n => all[n]).find(Boolean) || '';
  return {
    name: pick('full_name', 'name') || [all.first_name, all.last_name].filter(Boolean).join(' '),
    phone: pick('phone_number', 'phone', 'whatsapp_number'),
    email: pick('email', 'work_email'),
    company: pick('company_name', 'company'),
    answers: all,
  };
}

export type WaEvent =
  | { kind: 'message'; phoneId: string; id: string; contact: string; name: string; body: string; at: string }
  | { kind: 'status'; phoneId: string; id: string; status: string };
export function waEvents(payload: any): WaEvent[] {
  const out: WaEvent[] = [];
  for (const e of payload?.entry || []) for (const c of e?.changes || []) {
    const v = c?.value; const phoneId = v?.metadata?.phone_number_id;
    if (!phoneId) continue;
    const names: Record<string, string> = {};
    for (const p of v.contacts || []) names[p.wa_id] = p.profile?.name || '';
    for (const m of v.messages || []) out.push({ kind: 'message', phoneId, id: m.id, contact: m.from, name: names[m.from] || '',
      body: m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title ?? m[m.type]?.caption ?? `[${m.type}]`,
      at: new Date(Number(m.timestamp) * 1000).toISOString() });
    for (const s of v.statuses || []) out.push({ kind: 'status', phoneId, id: s.id, status: s.status });
  }
  return out;
}

export async function validSignature(body: string, header: string | null, secret: string): Promise<boolean> {
  if (!secret || !header?.startsWith('sha256=')) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)))].map(b => b.toString(16).padStart(2, '0')).join('');
  const got = header.slice(7);
  if (got.length !== mac.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
