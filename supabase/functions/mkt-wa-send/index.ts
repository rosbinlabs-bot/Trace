// mkt-wa-send: a marketing person replies to a WhatsApp chat. WhatsApp allows free replies only within 24 hours of the customer's last message.
import { admin, brandToken, caller, cors, graph, json } from '../_shared/server.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { brand, contact, body } = await req.json();
    const who = await caller(req);
    if (!who) return json({ error: 'Please sign in again.' }, 401);
    const text = String(body || '').trim();
    if (!brand || !contact || !text || text.length > 4000) return json({ error: 'Type a message first.' }, 400);
    if (!(await who.can('inbox', 2, brand))) return json({ error: 'You can read this inbox but not reply.' }, 403);
    const { data: last } = await admin.from('mkt_messages').select('at').eq('tenant_id', who.tenant).eq('brand', brand).eq('contact', contact).eq('direction', 'in')
      .order('at', { ascending: false }).limit(1);
    if (!last?.length || Date.now() - Date.parse(last[0].at) > 24 * 3600000) return json({ error: 'More than 24 hours have passed since their last message, so WhatsApp does not allow a normal reply.' }, 400);
    const { data: acc } = await admin.from('mkt_accounts').select('wa_phone_id').eq('tenant_id', who.tenant).eq('brand', brand).maybeSingle();
    const token = Deno.env.get(`WA_TOKEN_${String(brand).toUpperCase()}`) || brandToken(brand);
    if (!acc?.wa_phone_id || !token) return json({ error: 'WhatsApp is not connected for this company yet.' }, 400);
    const r = await graph(`${acc.wa_phone_id}/messages`, token, { messaging_product: 'whatsapp', to: String(contact), type: 'text', text: JSON.stringify({ body: text }) }, 'POST');
    const { error } = await admin.from('mkt_messages').insert({ tenant_id: who.tenant, id: r.messages?.[0]?.id || crypto.randomUUID(), brand, contact, direction: 'out', body: text, status: 'sent', sent_by: who.email });
    if (error) throw new Error(error.message);
    return json({ ok: true });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
