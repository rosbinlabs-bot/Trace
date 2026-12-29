import { describe, it, expect } from 'vitest';
import * as R from '../crmReports';

const data: R.CrmData = {
  leads: [
    { id: 'L1', name: 'Acme', stage: 'Qualified', source: 'Referral', owner: 'Anu', estValue: 100, createdAt: '2026-04-10' },
    { id: 'L2', name: 'Beta', stage: 'New', source: 'Website', owner: 'Binu', estValue: 50, createdAt: '2026-05-02' },
    { id: 'L3', name: 'Core', stage: 'Lost', source: 'Referral', owner: 'Anu', createdAt: '2026-03-30' },
  ],
  opps: [
    { id: 'O1', leadId: 'L1', stage: 'Won', owner: 'Anu', monthlyFee: 100, months: 10, probability: 100, clientId: 'C1', projectId: 'P1', createdAt: '2026-04-15', wonOn: '2026-06-01' },
    { id: 'O2', leadId: 'L2', stage: 'Proposal', owner: 'Binu', monthlyFee: 200, months: 5, probability: 40, createdAt: '2026-05-05' },
    { id: 'O3', leadId: 'L3', stage: 'Lost', owner: 'Anu', monthlyFee: 10, months: 1, createdAt: '2026-04-01', lostReason: 'Price' },
  ],
  contacts: [{ id: 'K1', name: 'Ravi', clientId: 'C1' }],
  clients: [{ id: 'C1', name: 'Acme', status: 'Active' }],
  proposals: [{ id: 'PR1', oppId: 'O2', status: 'Sent', value: 900 }],
  mous: [{ id: 'M1', oppId: 'O1', status: 'Signed', monthlyFee: 100, signedOn: '2026-06-01' }],
  events: [{ id: 'E1', title: 'Call', type: 'Meeting', date: '2026-06-03', owner: 'anu@x.com', oppId: 'O1' }],
  nameOf: () => 'Anu', eventStatus: () => 'Upcoming',
};
const src = R.buildSources(data);
const dim = (s: R.SourceId, id: string) => src[s].dims.find(d => d.id === id)!;
const measure = (s: R.SourceId, id: string) => src[s].measures.find(m => m.id === id)!;
const cfg = (patch: Partial<R.Config>): R.Config => ({ source: 'leads', group: 'stage', split: '', measure: 'count', dateField: 'createdAt', period: 'all', from: '', to: '', filters: [], ...patch });

describe('crm reports', () => {
  it('uses April-March financial years and quarters', () => {
    expect(R.fyLabel('2026-03-31')).toBe('FY 2025-26');
    expect(R.fyLabel('2026-04-01')).toBe('FY 2026-27');
    expect(R.quarterLabel('2026-04-01')).toBe('FY 2026-27 Q1');
    expect(R.quarterLabel('2027-01-15')).toBe('FY 2026-27 Q4');
    expect(R.periodRange('thisFy', '2026-12-29')).toEqual({ from: '2026-04-01', to: '2027-03-31' });
    expect(R.periodRange('lastMonth', '2027-01-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(R.periodRange('last12', '2026-12-29')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
  });

  it('joins lists so deals carry lead source and clients carry won fees', () => {
    expect(dim('opps', 'source').get(src.opps.rows[0])).toBe('Referral');
    expect(measure('clients', 'fee').calc(src.clients.rows)).toBe(100);
    expect(dim('contacts', 'client').get(src.contacts.rows[0])).toBe('Acme');
    expect(dim('proposals', 'owner').get(src.proposals.rows[0])).toBe('Binu');
    expect(dim('events', 'owner').get(src.events.rows[0])).toBe('Anu');
  });

  it('filters by period, and by values (any within a field, all across fields)', () => {
    expect(R.applyConfig(src.leads, cfg({ period: 'thisFy' }), '2026-12-29').map(r => r.id)).toEqual(['L1', 'L2']);
    const two = cfg({ filters: [{ dim: 'stage', value: 'New' }, { dim: 'stage', value: 'Lost' }] });
    expect(R.applyConfig(src.leads, two, '2026-12-29').map(r => r.id)).toEqual(['L2', 'L3']);
    two.filters.push({ dim: 'owner', value: 'Anu' });
    expect(R.applyConfig(src.leads, two, '2026-12-29').map(r => r.id)).toEqual(['L3']);
  });

  it('pivots with totals, keeping stage order and month order', () => {
    const p = R.pivot(src.leads.rows, dim('leads', 'source'), dim('leads', 'stage'), measure('leads', 'count'));
    expect(p.columns).toEqual(['New', 'Qualified', 'Lost']);
    expect(p.rows.map(r => r.key)).toEqual(['Referral', 'Website']);
    expect(p.rows[0].cells).toEqual({ New: 0, Qualified: 1, Lost: 1 });
    expect(p.total).toBe(3);
    const m = R.pivot(src.leads.rows, dim('leads', 'month'), null, measure('leads', 'count'));
    expect(m.rows.map(r => r.key)).toEqual(['Mar 2026', 'Apr 2026', 'May 2026']);
  });

  it('folds many split values into one column without losing any', () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ stage: 'New', location: `P${i % 15}` }));
    const s = R.buildSources({ ...data, leads: rows }).leads;
    const p = R.pivot(rows, s.dims.find(d => d.id === 'stage')!, s.dims.find(d => d.id === 'location')!, s.measures[0]);
    expect(p.columns).toHaveLength(9);
    expect(Object.values(p.rows[0].cells).reduce((a, b) => a + b, 0)).toBe(30);
  });

  it('computes values, win rate, scorecard and funnel', () => {
    expect(measure('opps', 'value').calc(src.opps.rows)).toBe(2010);
    expect(measure('opps', 'weighted').calc(src.opps.rows)).toBe(1400);
    expect(measure('opps', 'winRate').calc(src.opps.rows)).toBe(50);
    const anu = R.scorecard(data.leads, data.opps, src.leads, src.opps, 'owner').find(x => x.key === 'Anu')!;
    expect(anu).toMatchObject({ leads: 2, qualified: 1, opps: 2, won: 1, lost: 1, wonValue: 1000, winRate: 50 });
    expect(R.funnel(data.leads, data.opps).map(f => f.count)).toEqual([3, 3, 2, 1, 1, 1]);
  });

  it('gives every ready-made report a real grouping and measure', () => {
    Object.values(R.CRM_REPORT_CATALOG).flat().filter(p => !p.kind).forEach(p => {
      expect(dim(p.source, p.group!), p.key).toBeTruthy();
      if (p.split) expect(dim(p.source, p.split), p.key).toBeTruthy();
      expect(measure(p.source, p.measure || 'count'), p.key).toBeTruthy();
      if (p.dateField) expect(src[p.source].dates.map(d => d.id), p.key).toContain(p.dateField);
    });
  });
});
