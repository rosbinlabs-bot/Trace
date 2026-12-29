import { describe, it, expect } from 'vitest';
import { serviceSummary, NO_SERVICE } from '../crmServices';

const prod = (id: string, name: string, extra: any = {}) => ({ id, name, kind: 'Service', active: true, pricingType: 'Fixed price', model: 'Retainer', paymentType: 'Advance', dept: 'PMS', service: 'Consulting', ...extra });
const products: any[] = [prod('p1', 'Audit'), prod('p2', 'Coaching'), prod('p3', 'Hiring', { dept: 'HPO', service: 'Recruitment Services', pricingType: '% fee' })];
const leads = [{ id: 'L1', productId: 'p1', stage: 'Qualified' }, { id: 'L2', productId: 'p3', stage: 'New' }, { id: 'L3', stage: 'New' }];
const opps = [
  { id: 'O1', productId: 'p1', stage: 'Proposal', monthlyFee: 100, months: 10 },
  { id: 'O2', productId: 'p2', stage: 'Won', monthlyFee: 50, months: 2 },
  { id: 'O3', category: 'Consulting', stage: 'Lost', monthlyFee: 5, months: 1 },
  { id: 'O4', productId: 'p3', stage: 'Discovery' },
  { id: 'O5', productId: 'p1', stage: 'Future prospects', monthlyFee: 9, months: 9 },
];

describe('service summary', () => {
  const { rows, total } = serviceSummary(leads, opps, products);
  const consulting = rows.find(r => r.service === 'Consulting')!;

  it('groups products under their service, including deals that only name the service', () => {
    expect(consulting).toMatchObject({ dept: 'PMS', leads: 1, qualified: 1, open: 1, pipeline: 1000, won: 1, wonValue: 100, lost: 1, winRate: 50 });
    expect(consulting.products.map(p => p.name)).toEqual(['Audit', 'Coaching', 'Product not set']);
    expect(consulting.stages.Proposal).toEqual({ n: 1, value: 1000 });
  });

  it('marks % fee services and keeps unassigned records last', () => {
    expect(rows.find(r => r.service === 'Recruitment Services')).toMatchObject({ dept: 'HPO', feeOnly: true, open: 1, pipeline: 0 });
    expect(rows[rows.length - 1]).toMatchObject({ service: NO_SERVICE, leads: 1 });
  });

  it('totals match the rows, with nothing counted twice or dropped', () => {
    for (const k of ['leads', 'open', 'pipeline', 'won', 'wonValue', 'lost'] as const) expect(rows.reduce((a, r) => a + r[k], 0)).toBe(total[k]);
  });
});
