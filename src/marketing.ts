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
