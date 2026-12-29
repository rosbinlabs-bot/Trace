// mkt-publish: run every 5 minutes. Publishes approved posts whose time has come. Never retries by itself,
// so a post can't go out twice: a failure waits for an approver to approve it again.
// Deploy with --no-verify-jwt; only the scheduled job (CRON_SECRET) may call it.
import { admin, brandToken, graph, isCron, json } from '../_shared/server.ts';

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function publishTo(channel: string, post: any, acc: any, token: string): Promise<string> {
  if (channel === 'facebook') {
    if (!acc.page_id) throw new Error('No Facebook Page is connected.');
    const pageToken = (await graph(acc.page_id, token, { fields: 'access_token' })).access_token || token;
    const r = post.media_url
      ? await graph(`${acc.page_id}/photos`, pageToken, { url: post.media_url, caption: post.caption }, 'POST')
      : await graph(`${acc.page_id}/feed`, pageToken, { message: post.caption }, 'POST');
    return r.post_id || r.id;
  }
  if (!acc.ig_id) throw new Error('No Instagram account is connected.');
  if (!post.media_url) throw new Error('Instagram needs a picture.');
  const box = await graph(`${acc.ig_id}/media`, token, { image_url: post.media_url, caption: post.caption }, 'POST');
  for (let i = 0; i < 10; i++) {
    const s = await graph(box.id, token, { fields: 'status_code' });
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram could not use this picture.');
    await sleep(3000);
  }
  return (await graph(`${acc.ig_id}/media_publish`, token, { creation_id: box.id }, 'POST')).id;
}

Deno.serve(async (req) => {
  if (!isCron(req)) return json({ error: 'Not allowed.' }, 401);
  const now = new Date();
  await admin.from('mkt_schedule').update({ status: 'failed', error: 'Publishing was interrupted. Check the Page before approving again.' })
    .eq('status', 'publishing').lt('claimed_at', new Date(now.getTime() - 15 * 60000).toISOString());
  // Claiming and reading in one step, so two runs never pick up the same post.
  const { data: due, error } = await admin.from('mkt_schedule').update({ status: 'publishing', claimed_at: now.toISOString() })
    .eq('status', 'approved').lte('publish_at', now.toISOString()).select('*');
  if (error) return json({ error: error.message }, 500);
  for (const post of due || []) {
    const results: Record<string, string> = { ...(post.results || {}) };
    const problems: string[] = [];
    const { data: acc } = await admin.from('mkt_accounts').select('*').eq('tenant_id', post.tenant_id).eq('brand', post.brand).maybeSingle();
    const token = brandToken(post.brand);
    for (const channel of post.channels) {
      if (results[channel]) continue;
      try {
        if (!acc || !token) throw new Error('This company is not connected to Meta yet.');
        results[channel] = await publishTo(channel, post, acc, token);
        await admin.from('mkt_schedule').update({ results }).eq('id', post.id);
      } catch (e) { problems.push(`${channel}: ${(e as Error).message}`); }
    }
    await admin.from('mkt_schedule').update({ status: problems.length ? 'failed' : 'published', results, error: problems.join(' | ') || null }).eq('id', post.id);
  }
  return json({ published: due?.length || 0 });
});
