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
