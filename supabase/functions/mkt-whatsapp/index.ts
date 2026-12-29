// mkt-whatsapp: the address Meta calls when a WhatsApp message arrives or is delivered.
// Deploy with --no-verify-jwt. Every POST must carry Meta's signature made with META_APP_SECRET.
import { admin, pushToCrm } from '../_shared/server.ts';
import { validSignature, waEvents } from '../_shared/meta.ts';

Deno.serve(async (req) => {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const ok = !!Deno.env.get('WA_VERIFY_TOKEN') && url.searchParams.get('hub.verify_token') === Deno.env.get('WA_VERIFY_TOKEN');
    return new Response(ok ? url.searchParams.get('hub.challenge') : 'no', { status: ok ? 200 : 403 });
  }
  const raw = await req.text();
  if (!(await validSignature(raw, req.headers.get('x-hub-signature-256'), Deno.env.get('META_APP_SECRET') || ''))) return new Response('bad signature', { status: 401 });
  try {
    const tenants = new Set<string>();
    for (const e of waEvents(JSON.parse(raw))) {
      const { data: acc } = await admin.from('mkt_accounts').select('tenant_id,brand').eq('wa_phone_id', e.phoneId).maybeSingle();
      if (!acc) continue;
      if (e.kind === 'status') {
        await admin.from('mkt_messages').update({ status: e.status }).eq('tenant_id', acc.tenant_id).eq('id', e.id);
        continue;
      }
      const { error } = await admin.from('mkt_messages').upsert({ tenant_id: acc.tenant_id, id: e.id, brand: acc.brand, contact: e.contact, contact_name: e.name,
        direction: 'in', body: e.body, at: e.at }, { onConflict: 'tenant_id,id', ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      // First message from a number becomes a lead. Later messages hit the unique key and are ignored.
      await admin.from('mkt_leads').upsert({ tenant_id: acc.tenant_id, brand: acc.brand, source: 'whatsapp', external_id: `${acc.brand}:${e.contact}`,
        name: e.name, phone: `+${e.contact}`, details: { firstMessage: e.body }, received_at: e.at }, { onConflict: 'tenant_id,source,external_id', ignoreDuplicates: true });
      tenants.add(acc.tenant_id);
    }
    for (const t of tenants) await pushToCrm(t);
  } catch (e) {
    console.error((e as Error).message);
    return new Response('try again', { status: 500 });
  }
  return new Response('ok');
});
