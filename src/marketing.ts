// Figures for the Marketing results dashboard. Pure functions; no Meta calls here.
export type Channel = 'facebook' | 'instagram';
export const CHANNELS: { id: Channel; name: string; color: string }[] = [{ id: 'facebook', name: 'Facebook', color: '#2a78d6' }, { id: 'instagram', name: 'Instagram', color: '#d6249f' }];
export type DayRow = { brand: string; channel: Channel; date: string; followers: number; reach: number; engagement: number };
export type Post = { brand: string; channel: Channel; date: string; title: string; reach: number; engagement: number };
export type MktData = { days: DayRow[]; posts: Post[] };
export type Totals = { followers: number; reach: number; engagement: number; posts: number };
export type Summary = {
  now: Totals; prev: Totals; change: Record<keyof Totals, number | null>;
  series: { date: string; facebook: { reach: number; engagement: number }; instagram: { reach: number; engagement: number } }[];
  top: Post[]; empty: boolean;
};

export const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Percentage change, or null when there is nothing to compare with.
export const pct = (now: number, prev: number): number | null => prev > 0 ? Math.round((now - prev) / prev * 100) : null;

export function summarize(data: MktData, brands: string[], days: number, today: string): Summary {
  const from = addDays(today, -(days - 1)), prevFrom = addDays(from, -days), prevTo = addDays(from, -1);
  const mine = data.days.filter(r => brands.includes(r.brand));
  const posts = data.posts.filter(p => brands.includes(p.brand));
  const totals = (a: string, b: string): Totals => {
    const rows = mine.filter(r => r.date >= a && r.date <= b);
    const latest = new Map<string, DayRow>(); // follower count is a level, not a sum: take the newest per account
    rows.forEach(r => { const k = r.brand + r.channel; if (!latest.has(k) || latest.get(k)!.date < r.date) latest.set(k, r); });
    return {
      followers: [...latest.values()].reduce((x, r) => x + r.followers, 0),
      reach: rows.reduce((x, r) => x + r.reach, 0),
      engagement: rows.reduce((x, r) => x + r.engagement, 0),
      posts: posts.filter(p => p.date >= a && p.date <= b).length,
    };
  };
  const now = totals(from, today), prev = totals(prevFrom, prevTo);
  const series: Summary['series'] = Array.from({ length: days }, (_, i) => ({ date: addDays(from, i), facebook: { reach: 0, engagement: 0 }, instagram: { reach: 0, engagement: 0 } }));
  const at = new Map(series.map(s => [s.date, s]));
  mine.forEach(r => { const s = at.get(r.date); if (s) { s[r.channel].reach += r.reach; s[r.channel].engagement += r.engagement; } });
  return {
    now, prev,
    change: { followers: pct(now.followers, prev.followers), reach: pct(now.reach, prev.reach), engagement: pct(now.engagement, prev.engagement), posts: pct(now.posts, prev.posts) },
    series,
    top: posts.filter(p => p.date >= from && p.date <= today).sort((a, b) => b.engagement - a.engagement).slice(0, 5),
    empty: !mine.length,
  };
}

// Made-up figures so the screen can be judged before Meta is connected. Same every time for a given day.
export function sampleData(today: string): MktData {
  const days: DayRow[] = [], posts: Post[] = [];
  const titles = ['Client success story', 'Meet the team', '5 tips for owners', 'Service spotlight', 'Festive greetings', 'We are hiring', 'Behind the scenes', 'Free consultation week'];
  ['hsjb', 'teemar'].forEach((brand, b) => (['facebook', 'instagram'] as Channel[]).forEach((channel, c) => {
    const base = 1200 - b * 350 + c * 280;
    for (let i = 179; i >= 0; i--) {
      const n = 179 - i, wave = 1 + 0.35 * Math.sin((n + b * 3 + c * 5) / 4.5) + n / 700;
      days.push({ brand, channel, date: addDays(today, -i), followers: base + Math.round(n * (2 + c)), reach: Math.round((base / 4) * wave), engagement: Math.round((base / 45) * wave * (1 + 0.22 * c - 0.15 * b + 0.12 * Math.sin(n / 3 + c))) });
      if ((n + b * 2 + c) % 6 === 0) { const t = titles[(n + b + c * 3) % titles.length]; posts.push({ brand, channel, date: addDays(today, -i), title: t, reach: Math.round(base * 0.6 * wave + (n % 7) * 40), engagement: Math.round((base / 14) * wave + (n % 11) * 6) }); }
    }
  }));
  return { days, posts };
}

// Engagement as a share of reach, one decimal; null when nothing was reached.
export const rate = (engagement: number, reach: number): number | null => reach > 0 ? Math.round(engagement / reach * 1000) / 10 : null;
const inPeriod = (date: string, days: number, today: string) => date >= addDays(today, -(days - 1)) && date <= today;

export type Account = Totals & { brand: string; channel: Channel; rate: number | null; followersChange: number | null; reachChange: number | null; trend: number[] };
// One row per brand and channel that has figures, for the accounts table.
export function accounts(data: MktData, brands: string[], days: number, today: string): Account[] {
  return brands.flatMap(brand => CHANNELS.flatMap(c => {
    const one: MktData = { days: data.days.filter(r => r.brand === brand && r.channel === c.id), posts: data.posts.filter(p => p.brand === brand && p.channel === c.id) };
    const s = summarize(one, [brand], days, today);
    if (s.empty) return [];
    return [{ brand, channel: c.id, ...s.now, rate: rate(s.now.engagement, s.now.reach), followersChange: s.change.followers, reachChange: s.change.reach, trend: s.series.map(x => x[c.id].reach) }];
  }));
}

// Daily totals across the chosen brands, for the small trend line on each headline card.
export function daily(data: MktData, brands: string[], days: number, today: string): Record<keyof Totals, number[]> {
  const out: Record<keyof Totals, number[]> = { followers: [], reach: [], engagement: [], posts: [] };
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(today, -i);
    const rows = data.days.filter(r => r.date === d && brands.includes(r.brand));
    out.followers.push(rows.reduce((a, r) => a + r.followers, 0));
    out.reach.push(rows.reduce((a, r) => a + r.reach, 0));
    out.engagement.push(rows.reduce((a, r) => a + r.engagement, 0));
    out.posts.push(data.posts.filter(p => p.date === d && brands.includes(p.brand)).length);
  }
  return out;
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// Average engagement per post by the weekday it was published.
export function byWeekday(data: MktData, brands: string[], days: number, today: string): { day: string; posts: number; average: number }[] {
  const mine = data.posts.filter(p => brands.includes(p.brand) && inPeriod(p.date, days, today));
  return WEEKDAYS.map((day, i) => {
    const on = mine.filter(p => (new Date(`${p.date}T00:00:00Z`).getUTCDay() + 6) % 7 === i);
    return { day, posts: on.length, average: on.length ? Math.round(on.reduce((a, p) => a + p.engagement, 0) / on.length) : 0 };
  });
}

export const postsIn = (data: MktData, brands: string[], days: number, today: string) =>
  data.posts.filter(p => brands.includes(p.brand) && inPeriod(p.date, days, today)).map(p => ({ ...p, rate: rate(p.engagement, p.reach) }));

// ---------- Live figures ----------
export type DailyRec = { brand: string; channel: Channel; date: string; followers: number | null; reach: number | null; engagement: number | null };
// Stored figures can have gaps. Followers are a level, so the last known count carries forward.
export function liveData(daily: DailyRec[], posts: Post[]): MktData {
  const last: Record<string, number> = {};
  const days = [...daily].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).map(r => {
    const k = r.brand + r.channel;
    if (r.followers != null) last[k] = r.followers;
    return { brand: r.brand, channel: r.channel, date: r.date, followers: last[k] || 0, reach: r.reach || 0, engagement: r.engagement || 0 };
  });
  return { days, posts };
}

// ---------- Ad results ----------
export type AdRow = { brand: string; campaign_id: string; campaign: string; date: string; spend: number; impressions: number; reach: number; clicks: number; leads: number };
export type AdTotals = { spend: number; impressions: number; clicks: number; leads: number; costPerLead: number | null; ctr: number | null };
const adTotals = (rows: AdRow[]): AdTotals => {
  const sum = (k: 'spend' | 'impressions' | 'clicks' | 'leads') => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
  const spend = Math.round(sum('spend') * 100) / 100, impressions = sum('impressions'), clicks = sum('clicks'), leads = sum('leads');
  return { spend, impressions, clicks, leads, costPerLead: leads ? Math.round(spend / leads) : null, ctr: impressions ? Math.round(clicks / impressions * 10000) / 100 : null };
};
export function adSummary(rows: AdRow[], brands: string[], days: number, today: string) {
  const mine = rows.filter(r => brands.includes(r.brand) && inPeriod(r.date, days, today));
  const prevEnd = addDays(today, -days);
  const prev = rows.filter(r => brands.includes(r.brand) && inPeriod(r.date, days, prevEnd));
  const now = adTotals(mine), before = adTotals(prev);
  const by = new Map<string, AdRow[]>();
  mine.forEach(r => { const k = `${r.brand}|${r.campaign_id}`; by.set(k, [...(by.get(k) || []), r]); });
  return {
    now,
    change: { spend: pct(now.spend, before.spend), leads: pct(now.leads, before.leads), costPerLead: pct(now.costPerLead || 0, before.costPerLead || 0), ctr: pct(now.ctr || 0, before.ctr || 0) },
    campaigns: [...by.entries()].map(([key, list]) => ({ key, brand: list[0].brand, campaign: list[0].campaign, ...adTotals(list) })),
    series: Array.from({ length: days }, (_, i) => { const date = addDays(today, -(days - 1 - i)); const on = mine.filter(r => r.date === date); return { date, spend: adTotals(on).spend, leads: adTotals(on).leads }; }),
  };
}

// ---------- Content calendar ----------
export type PostStatus = 'draft' | 'pending' | 'approved' | 'publishing' | 'published' | 'failed';
export type Planned = { id?: string; brand: string; channels: Channel[]; caption: string; media_url: string | null; publish_at: string; status: PostStatus; created_by?: string; approved_by?: string | null; error?: string | null };
export const STATUS: Record<PostStatus, { name: string; tone: string }> = {
  draft: { name: 'Draft', tone: 'bg-slate-100 text-slate-700' }, pending: { name: 'Waiting for approval', tone: 'bg-amber-100 text-amber-800' },
  approved: { name: 'Approved', tone: 'bg-indigo-100 text-indigo-800' }, publishing: { name: 'Publishing', tone: 'bg-sky-100 text-sky-800' },
  published: { name: 'Published', tone: 'bg-emerald-100 text-emerald-800' }, failed: { name: 'Failed', tone: 'bg-red-100 text-red-800' },
};
// What stops this post from being saved with the given status, or '' when it is fine.
export function checkPost(p: Planned, status: PostStatus, now: number): string {
  if (!p.channels.length) return 'Choose Facebook, Instagram or both.';
  if (!p.publish_at || Number.isNaN(Date.parse(p.publish_at))) return 'Choose the date and time.';
  if (status === 'draft') return '';
  if (!p.caption.trim() && !p.media_url) return 'Write the text or add a picture.';
  if (p.channels.includes('instagram') && !p.media_url) return 'Instagram needs a picture.';
  if (p.channels.includes('instagram') && p.caption.length > 2200) return 'Instagram allows up to 2,200 characters.';
  if (Date.parse(p.publish_at) < now - 60000) return 'That time has already passed.';
  return '';
}
// The month as whole weeks, Monday first. ym is 'YYYY-MM'.
export function monthGrid(ym: string): string[][] {
  const first = `${ym}-01`;
  const start = addDays(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7));
  const weeks: string[][] = [];
  for (let d = start; !weeks.length || d.slice(0, 7) === ym; d = addDays(d, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  return weeks;
}

// ---------- WhatsApp chats ----------
export type Msg = { id: string; brand: string; contact: string; contact_name: string | null; direction: 'in' | 'out'; body: string | null; status: string | null; at: string; sent_by?: string | null };
export type Thread = { key: string; brand: string; contact: string; name: string; messages: Msg[]; last: Msg; waiting: boolean; canReply: boolean };
// WhatsApp allows a free reply only within 24 hours of the customer's last message.
export function threads(msgs: Msg[], now: number): Thread[] {
  const by = new Map<string, Msg[]>();
  [...msgs].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).forEach(m => { const k = `${m.brand}|${m.contact}`; by.set(k, [...(by.get(k) || []), m]); });
  return [...by.entries()].map(([key, list]) => {
    const last = list[list.length - 1], lastIn = [...list].reverse().find(m => m.direction === 'in');
    return { key, brand: last.brand, contact: last.contact, name: list.map(m => m.contact_name).filter(Boolean).pop() || `+${last.contact}`, messages: list, last,
      waiting: last.direction === 'in', canReply: !!lastIn && now - Date.parse(lastIn.at) < 24 * 3600000 };
  }).sort((a, b) => Date.parse(b.last.at) - Date.parse(a.last.at));
}
