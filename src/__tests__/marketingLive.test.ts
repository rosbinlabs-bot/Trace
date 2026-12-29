import { describe, expect, it } from 'vitest';
import * as M from '../marketing';

describe('marketing live figures', () => {
  it('carries the follower count forward over gaps', () => {
    const d = M.liveData([{ brand: 'hsjb', channel: 'facebook', date: '2026-12-02', followers: null, reach: 5, engagement: null },
      { brand: 'hsjb', channel: 'facebook', date: '2026-12-01', followers: 100, reach: null, engagement: 2 }], []);
    expect(d.days.map(r => [r.followers, r.reach, r.engagement])).toEqual([[100, 0, 2], [100, 5, 0]]);
  });
  it('adds up ads and works out cost per lead', () => {
    const row = { brand: 'hsjb', campaign_id: 'c', campaign: 'C', date: '2026-12-29', spend: 500, impressions: 1000, reach: 800, clicks: 25, leads: 4 };
    const s = M.adSummary([row, { ...row, date: '2026-12-22', spend: 100, leads: 0 }, { ...row, brand: 'teemar' }], ['hsjb'], 7, '2026-12-29');
    expect(s.now).toMatchObject({ spend: 500, leads: 4, costPerLead: 125, ctr: 2.5 });
    expect(s.campaigns).toHaveLength(1);
    expect(s.series).toHaveLength(7);
    expect(s.change.spend).toBe(400);
  });
  it('says what is wrong with a post', () => {
    const now = Date.parse('2026-12-29T00:00:00Z');
    const p: M.Planned = { brand: 'hsjb', channels: ['instagram'], caption: 'x', media_url: null, publish_at: '2026-12-30T00:00:00Z', status: 'draft' };
    expect(M.checkPost(p, 'draft', now)).toBe('');
    expect(M.checkPost(p, 'pending', now)).toBe('Instagram needs a picture.');
    expect(M.checkPost({ ...p, media_url: 'u', publish_at: '2026-12-01T00:00:00Z' }, 'approved', now)).toMatch(/passed/);
    expect(M.checkPost({ ...p, channels: [] }, 'draft', now)).toMatch(/Choose/);
  });
  it('lays a month out in whole weeks from Monday', () => {
    const g = M.monthGrid('2026-12');
    expect(g[0][0]).toBe('2026-11-30');
    expect(g[g.length - 1][6]).toBe('2027-01-03');
    expect(M.monthGrid('2027-02')).toHaveLength(4);
  });
  it('groups chats and closes replies after 24 hours', () => {
    const m = (id: string, contact: string, direction: 'in' | 'out', at: string): M.Msg => ({ id, brand: 'hsjb', contact, contact_name: null, direction, body: id, status: null, at });
    const t = M.threads([m('b', '91', 'out', '2026-12-28T10:00:00Z'), m('a', '91', 'in', '2026-12-28T09:00:00Z'), m('c', '92', 'in', '2026-12-29T09:00:00Z')], Date.parse('2026-12-29T10:00:00Z'));
    expect(t.map(x => [x.contact, x.waiting, x.canReply])).toEqual([['92', true, true], ['91', false, false]]);
    expect(t[0].name).toBe('+92');
  });
});
