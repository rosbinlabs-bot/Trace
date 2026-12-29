import { describe, it, expect } from 'vitest';
import * as M from '../marketing';

const row = (brand: string, date: string, followers: number, reach: number): M.DayRow => ({ brand, channel: 'facebook', date, followers, reach, engagement: 1 });
const data: M.MktData = {
  days: [row('hsjb', '2026-01-09', 90, 50), row('hsjb', '2026-01-10', 100, 50), row('hsjb', '2026-01-11', 110, 70), row('hsjb', '2026-01-12', 120, 80), row('teemar', '2026-01-12', 999, 999)],
  posts: [{ brand: 'hsjb', channel: 'facebook', date: '2026-01-11', title: 'a', reach: 1, engagement: 5 }, { brand: 'hsjb', channel: 'facebook', date: '2026-01-12', title: 'b', reach: 1, engagement: 9 }],
};

describe('marketing figures', () => {
  const s = M.summarize(data, ['hsjb'], 2, '2026-01-12');
  it('sums the period, takes the newest follower count and leaves other brands out', () => {
    expect(s.now).toEqual({ followers: 120, reach: 150, engagement: 2, posts: 2 });
    expect(s.prev).toEqual({ followers: 100, reach: 100, engagement: 2, posts: 0 });
    expect(s.change).toEqual({ followers: 20, reach: 50, engagement: 0, posts: null });
  });
  it('gives one point per day and the best posts first', () => {
    expect(s.series.map((x) => x.facebook.reach)).toEqual([70, 80]);
    expect(s.top.map((p) => p.title)).toEqual(['b', 'a']);
  });
  it('is empty with no brands', () => {
    const none = M.summarize(data, [], 7, '2026-01-12');
    expect([none.empty, none.now.followers, none.top.length]).toEqual([true, 0, 0]);
  });
  it('has sample figures for both brands covering two 90 day periods', () => {
    const x = M.summarize(M.sampleData('2026-01-12'), ['hsjb', 'teemar'], 90, '2026-01-12');
    expect(x.prev.reach).toBeGreaterThan(0);
    expect(x.top.length).toBe(5);
  });
});

describe('marketing breakdowns', () => {
  it('gives one row per brand and channel with its own figures', () => {
    const rows = M.accounts(data, ['hsjb', 'teemar'], 2, '2026-01-12');
    expect(rows.map((r) => [r.brand, r.channel, r.reach, r.followers])).toEqual([['hsjb', 'facebook', 150, 120], ['teemar', 'facebook', 999, 999]]);
    expect(rows[0].trend).toEqual([70, 80]);
  });
  it('gives daily totals for the chosen brands only', () => {
    expect(M.daily(data, ['hsjb'], 2, '2026-01-12')).toEqual({ followers: [110, 120], reach: [70, 80], engagement: [1, 1], posts: [1, 1] });
  });
  it('averages post engagement by weekday', () => {
    const w = M.byWeekday(data, ['hsjb'], 2, '2026-01-12'); // 11 Jan 2026 is a Sunday
    expect(w.find((x) => x.day === 'Sun')).toEqual({ day: 'Sun', posts: 1, average: 5 });
    expect(w.find((x) => x.day === 'Mon')).toEqual({ day: 'Mon', posts: 1, average: 9 });
  });
  it('has no rate when nothing was reached', () => {
    expect([M.rate(5, 0), M.rate(9, 200)]).toEqual([null, 4.5]);
  });
});
