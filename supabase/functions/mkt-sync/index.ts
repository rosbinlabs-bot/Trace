// mkt-sync: reads figures, posts, ad results and ad-form leads from Meta. Also lists the accounts a brand's key can see.
// Deploy with --no-verify-jwt (the scheduled job has no user); every request is checked below.
import { admin, brandToken, caller, cors, graph, graphAll, isCron, json, pushToCrm } from '../_shared/server.ts';
import { addSeries, adRows, dailyBatches, leadFields, shiftDay, totalValue, type ByDate } from '../_shared/meta.ts';

const unix = (iso: string) => String(Math.floor(Date.parse(iso + 'T00:00:00Z') / 1000));

async function save(table: string, rows: any[], onConflict: string, ignore = false) {
  if (!rows.length) return;
  const { error } = await admin.from(table).upsert(rows, { onConflict, ignoreDuplicates: ignore });
  if (error) throw new Error(error.message);
}
// Meta renames metrics from time to time, so each figure tries the current name first and then the older one.
async function firstMetric(path: string, token: string, names: string[], params: Record<string, string>) {
  let last: unknown;
  for (const metric of names) {
    try { const r = await graph(path, token, { ...params, metric }); if (r.data?.length) return r; } catch (e) { last = e; }
  }
  if (last) throw last;
  return { data: [] };
}

async function syncBrand(a: any, days: number) {
  const token = brandToken(a.brand);
  const base = { tenant_id: a.tenant_id, brand: a.brand };
  const today = new Date().toISOString().slice(0, 10);
  const since = shiftDay(today, -days);
  const range = { period: 'day', since: unix(since), until: unix(today) };
  const problems: string[] = [];
  const step = async (label: string, fn: () => Promise<void>) => { try { await fn(); } catch (e) { problems.push(`${label}: ${(e as Error).message}`); } };
  if (!token) return { ok: false, note: `No Meta key saved for this company (META_TOKEN_${a.brand.toUpperCase()}).` };

  let pageToken = token;
  if (a.page_id) await step('Page key', async () => { pageToken = (await graph(a.page_id, token, { fields: 'access_token' })).access_token || token; });

  if (a.page_id) {
    const fb: ByDate = {};
    await step('Facebook reach', async () => { addSeries(fb, await firstMetric(`${a.page_id}/insights`, pageToken, ['page_total_media_view_unique', 'page_impressions_unique'], range), 'reach'); });
    await step('Facebook engagement', async () => { addSeries(fb, await firstMetric(`${a.page_id}/insights`, pageToken, ['page_post_engagements'], range), 'engagement'); });
    await step('Facebook followers', async () => {
      const p = await graph(a.page_id, pageToken, { fields: 'followers_count' });
      if (typeof p.followers_count === 'number') (fb[today] ||= {}).followers = p.followers_count;
      addSeries(fb, await firstMetric(`${a.page_id}/insights`, pageToken, ['page_follows'], range), 'followers');
    });
    await step('Facebook figures', async () => { for (const rows of dailyBatches({ ...base, channel: 'facebook' }, fb)) await save('mkt_daily', rows, 'tenant_id,brand,channel,date'); });
    await step('Facebook posts', async () => {
      const list = await graph(`${a.page_id}/published_posts`, pageToken, { fields: 'id,message,created_time,shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)', limit: '25' });
      const rows = [];
      for (const p of list.data || []) {
        let reach = 0;
        try { reach = totalValue(await firstMetric(`${p.id}/insights`, pageToken, ['post_total_media_view_unique', 'post_impressions_unique'], {})) || 0; } catch { /* reach not offered for this post */ }
        rows.push({ ...base, channel: 'facebook', id: p.id, date: p.created_time.slice(0, 10), title: (p.message || 'Post without text').slice(0, 140), reach,
          engagement: (p.reactions?.summary?.total_count || 0) + (p.comments?.summary?.total_count || 0) + (p.shares?.count || 0) });
      }
      await save('mkt_posts', rows, 'tenant_id,id');
    });
    await step('Ad form leads', async () => {
      const forms = await graphAll(`${a.page_id}/leadgen_forms`, pageToken, { fields: 'id,name', limit: '50' });
      const after = Math.floor(Date.now() / 1000) - days * 86400;
      for (const f of forms) {
        const leads = await graphAll(`${f.id}/leads`, pageToken, { fields: 'id,created_time,field_data,campaign_name,ad_name', limit: '100',
          filtering: JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: after }]) });
        await save('mkt_leads', leads.map(l => { const d = leadFields(l); return { ...base, source: 'ad_form', external_id: l.id, name: d.name, phone: d.phone, email: d.email,
          details: { company: d.company, form: f.name, campaign: l.campaign_name || '', ad: l.ad_name || '', answers: d.answers }, received_at: l.created_time }; }), 'tenant_id,source,external_id', true);
      }
    });
  }

  if (a.ig_id) {
    const ig: ByDate = {};
    await step('Instagram reach', async () => {
      // Instagram allows at most 30 days per request.
      for (let from = since; from < today; from = shiftDay(from, 30)) {
        const to = shiftDay(from, 30) < today ? shiftDay(from, 30) : today;
        addSeries(ig, await graph(`${a.ig_id}/insights`, token, { metric: 'reach', period: 'day', since: unix(from), until: unix(to) }), 'reach');
      }
    });
    await step('Instagram engagement', async () => {
      for (let day = shiftDay(today, -Math.min(days, 14)); day < today; day = shiftDay(day, 1)) {
        const n = totalValue(await graph(`${a.ig_id}/insights`, token, { metric: 'total_interactions', metric_type: 'total_value', period: 'day', since: unix(day), until: unix(shiftDay(day, 1)) }));
        if (n !== undefined) (ig[day] ||= {}).engagement = n;
      }
    });
    await step('Instagram followers', async () => {
      const u = await graph(a.ig_id, token, { fields: 'followers_count' });
      if (typeof u.followers_count === 'number') (ig[today] ||= {}).followers = u.followers_count;
    });
    await step('Instagram figures', async () => { for (const rows of dailyBatches({ ...base, channel: 'instagram' }, ig)) await save('mkt_daily', rows, 'tenant_id,brand,channel,date'); });
    await step('Instagram posts', async () => {
      const list = await graph(`${a.ig_id}/media`, token, { fields: 'id,caption,timestamp,like_count,comments_count', limit: '25' });
      const rows = [];
      for (const p of list.data || []) {
        let reach = 0;
        try { reach = totalValue(await graph(`${p.id}/insights`, token, { metric: 'reach' })) || 0; } catch { /* reach not offered for this post */ }
        rows.push({ ...base, channel: 'instagram', id: p.id, date: p.timestamp.slice(0, 10), title: (p.caption || 'Post without caption').slice(0, 140), reach, engagement: (p.like_count || 0) + (p.comments_count || 0) });
      }
      await save('mkt_posts', rows, 'tenant_id,id');
    });
  }

  if (a.ad_account_id) await step('Ads', async () => {
    const act = `act_${String(a.ad_account_id).replace(/^act_/, '')}`;
    const data = await graphAll(`${act}/insights`, token, { level: 'campaign', time_increment: '1', fields: 'campaign_id,campaign_name,spend,impressions,reach,clicks,actions',
      time_range: JSON.stringify({ since, until: today }), limit: '500' });
    await save('mkt_ads', adRows(base, data), 'tenant_id,brand,campaign_id,date');
  });

  return { ok: !problems.length, note: problems.join(' | ').slice(0, 900) };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const body = await req.json().catch(() => ({}));
    const cron = isCron(req);
    const who = cron ? null : await caller(req);
    if (!cron && !who) return json({ error: 'Please sign in again.' }, 401);

    if (body.action === 'discover') {
      const brand = String(body.brand || '');
      if (!who || !(await who.can('dashboard', 3, brand))) return json({ error: 'Only the marketing head can connect accounts.' }, 403);
      const token = brandToken(brand);
      if (!token) return json({ error: `No Meta key is saved for this company yet (META_TOKEN_${brand.toUpperCase()}).` }, 400);
      const [pages, ads] = await Promise.all([
        graphAll('me/accounts', token, { fields: 'id,name,instagram_business_account{id,username}', limit: '100' }),
        graphAll('me/adaccounts', token, { fields: 'account_id,name,currency', limit: '100' }),
      ]);
      return json({
        pages: pages.map(p => ({ id: p.id, name: p.name, ig_id: p.instagram_business_account?.id || '', ig_name: p.instagram_business_account?.username || '' })),
        adAccounts: ads.map(x => ({ id: x.account_id, name: x.name, currency: x.currency || '' })),
      });
    }

    let q = admin.from('mkt_accounts').select('*');
    if (who) q = q.eq('tenant_id', who.tenant);
    const { data: accounts, error } = await q;
    if (error) throw new Error(error.message);
    const mine = [];
    for (const a of accounts || []) if (!who || (await who.can('dashboard', 1, a.brand))) mine.push(a);
    // Companies are read side by side so a manual refresh finishes within the function's time limit.
    const out = await Promise.all(mine.map(async a => {
      const res = await syncBrand(a, cron ? 7 : 90);
      await admin.from('mkt_sync_log').upsert({ tenant_id: a.tenant_id, brand: a.brand, ran_at: new Date().toISOString(), ...res });
      return { brand: a.brand, ...res };
    }));
    for (const t of new Set(mine.map(a => a.tenant_id))) await pushToCrm(t);
    return json({ results: out });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
