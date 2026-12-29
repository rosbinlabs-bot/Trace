// Figures for the Marketing results dashboard. Pure functions; no Meta calls here.
export type Channel = 'facebook' | 'instagram';
export const CHANNELS: { id: Channel; name: string; color: string }[] = [{ id: 'facebook', name: 'Facebook', color: '#1877f2' }, { id: 'instagram', name: 'Instagram', color: '#d6249f' }];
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
      days.push({ brand, channel, date: addDays(today, -i), followers: base + Math.round(n * (2 + c)), reach: Math.round((base / 4) * wave), engagement: Math.round((base / 45) * wave) });
      if ((n + b * 2 + c) % 6 === 0) { const t = titles[(n + b + c * 3) % titles.length]; posts.push({ brand, channel, date: addDays(today, -i), title: t, reach: Math.round(base * 0.6 * wave + (n % 7) * 40), engagement: Math.round((base / 14) * wave + (n % 11) * 6) }); }
    }
  }));
  return { days, posts };
}
