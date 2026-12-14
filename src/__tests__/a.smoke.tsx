import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import * as S from '../shared';
import { LeadForm, OppForm } from '../screens/crm/Forms';
import ProductsPanel from '../screens/ProductsPanel';
import CrmLeads from '../screens/crm/CrmLeads';
import CrmOpps from '../screens/crm/CrmOpps';
import CrmDashboard from '../screens/crm/CrmDashboard';
import CrmCalendar from '../screens/crm/CrmCalendar';

const wrap = (el: React.ReactElement) => renderToString(<MemoryRouter>{el}</MemoryRouter>);
describe('smoke render', () => {
  const ctx = { admin: { products: [{ id: 'P1', name: 'Retainer', kind: 'Service', active: true, pricingType: 'Fixed price', amount: 1000, model: 'Retainer', paymentType: 'Advance' }] }, settings: {}, team: [] };
  it('lead form', () => { expect(wrap(<LeadForm rec={{ id: 'L1', stage: 'New' }} setRec={() => {}} ctx={ctx} owners={['A']} locations={['X']} />)).toContain('Who'); });
  it('opp form', () => { expect(wrap(<OppForm rec={{ id: 'O1', stage: 'Discovery' }} setRec={() => {}} ctx={ctx} owners={[]} />)).toContain('Stage'); });
  it('products panel', () => { wrap(<ProductsPanel />); });
  it('crm pages', () => { wrap(<CrmLeads />); wrap(<CrmOpps />); wrap(<CrmDashboard />); wrap(<CrmCalendar />); });
});

describe('with data', () => {
  const admin: any = {
    users: [{ name: 'Abin', email: 'a@x.com', status: 'Active', type: 'Staff' }],
    products: [{ id: 'P1', name: 'Retainer', kind: 'Service', active: true, pricingType: '% fee', percent: 2, percentBase: 'Funds raised', model: 'Retainer', paymentType: 'Part advance', advancePct: 40 }],
    'crm:leads': [{ id: 'L1', name: 'Acme', stage: 'Qualified', createdAt: '2026-12-01', productId: 'P1', baseValue: 100000, estValue: 2000, oppId: 'O1' }, { id: 'L2', name: 'Beta', stage: 'New', createdAt: '2026-12-02' }],
    'crm:opps': [{ id: 'O1', name: 'Acme - Consulting', company: 'Acme', stage: 'MoU', monthlyFee: 160000, months: 12, probability: 85, productId: 'P1', createdAt: '2026-12-03' }],
    'crm:proposals': [{ id: 'PR1', title: 'p', oppId: 'O1', status: 'Sent', versions: [{ n: 1, label: 'v1', file: { path: 'x', name: 'x.pdf' }, at: '2026-12-03T10:00:00Z' }] }],
    'crm:mous': [{ id: 'M1', mouNo: 'MOU-1', oppId: 'O1', status: 'Sent' }],
    'crm:events': [{ id: 'E1', title: 'Call', date: '2026-12-15', attendees: ['a@x.com'] }],
    crmreminders: [{ id: 'E1', title: 'Call', date: '2026-12-15', attendees: ['a@x.com'] }],
  };
  const withData = (el: React.ReactElement) => wrap(<S.AdminDataContext.Provider value={{ admin, patchAdmin: () => {} } as any}>{el}</S.AdminDataContext.Provider>);
  it('pages', () => { for (const C of [CrmLeads, CrmOpps, CrmDashboard, CrmCalendar, ProductsPanel]) withData(<C />); });
  it('forms with product data', () => {
    const rec = admin['crm:opps'][0];
    withData(<OppForm rec={rec} setRec={() => {}} ctx={{ admin, settings: {}, team: [] }} owners={[]} />);
    withData(<LeadForm rec={admin['crm:leads'][0]} setRec={() => {}} ctx={{ admin, settings: {}, team: [] }} owners={[]} locations={[]} />);
  });
});
