import { describe, expect, it } from 'vitest';
import { addSeries, adRows, dailyBatches, leadFields, totalValue, validSignature, waEvents } from '../../supabase/functions/_shared/meta';

describe('Meta helpers', () => {
  it('puts a daily value on the day before its end_time', () => {
    expect(addSeries({}, { data: [{ values: [{ value: 7, end_time: '2026-12-02T08:00:00+0000' }] }] }, 'reach')).toEqual({ '2026-12-01': { reach: 7 } });
  });
  it('reads a total value', () => { expect(totalValue({ data: [{ total_value: { value: 4 } }] })).toBe(4); expect(totalValue({ data: [] })).toBeUndefined(); });
  it('groups daily rows by the figures present, so blanks do not overwrite', () => {
    const b = dailyBatches({ tenant_id: 't', brand: 'hsjb', channel: 'instagram' }, { a: { reach: 1 }, b: { reach: 2, followers: 9 }, c: {} });
    expect(b).toHaveLength(2);
    expect(b[0][0]).not.toHaveProperty('followers');
  });
  it('counts only the total lead action', () => {
    const [r] = adRows({ tenant_id: 't', brand: 'hsjb' }, [{ campaign_id: 1, date_start: '2026-12-01', spend: '12.5', actions: [{ action_type: 'lead', value: '3' }, { action_type: 'leadgen_grouped', value: '3' }] }]);
    expect(r).toMatchObject({ campaign_id: '1', spend: 12.5, leads: 3, clicks: 0 });
  });
  it('reads lead form answers', () => {
    expect(leadFields({ field_data: [{ name: 'first_name', values: ['Ravi'] }, { name: 'last_name', values: ['K'] }, { name: 'phone_number', values: ['+919876543210'] }] })).toMatchObject({ name: 'Ravi K', phone: '+919876543210', email: '' });
  });
  it('reads WhatsApp messages and delivery updates', () => {
    const ev = waEvents({ entry: [{ changes: [{ value: { metadata: { phone_number_id: 'P' }, contacts: [{ wa_id: '91', profile: { name: 'Anu' } }], messages: [{ id: 'm1', from: '91', timestamp: '1798000000', type: 'image', image: {} }], statuses: [{ id: 'm0', status: 'read' }] } }] }] });
    expect(ev[0]).toMatchObject({ kind: 'message', name: 'Anu', body: '[image]' });
    expect(ev[1]).toEqual({ kind: 'status', phoneId: 'P', id: 'm0', status: 'read' });
  });
  it('accepts only a correctly signed webhook', async () => {
    const good = 'sha256=f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8';
    const body = 'The quick brown fox jumps over the lazy dog';
    expect(await validSignature(body, good, 'key')).toBe(true);
    expect(await validSignature(body + '.', good, 'key')).toBe(false);
    expect(await validSignature(body, good, '')).toBe(false);
    expect(await validSignature(body, null, 'key')).toBe(false);
  });
});
