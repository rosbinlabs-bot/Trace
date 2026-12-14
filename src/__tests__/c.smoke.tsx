// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { MemoryRouter } from 'react-router-dom';
import * as S from '../shared';
import CrmLeads from '../screens/crm/CrmLeads';
import CrmOpps from '../screens/crm/CrmOpps';
import CrmDashboard from '../screens/crm/CrmDashboard';
import CrmCalendar from '../screens/crm/CrmCalendar';
import CrmProposals from '../screens/crm/CrmProposals';
import CrmMous from '../screens/crm/CrmMous';
import ProductsPanel from '../screens/ProductsPanel';
import Administration from '../screens/Administration';
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const seed: any = {
  users: [{ name: 'Abin', email: 'a@x.com', status: 'Active', type: 'Staff', designation: 'BD' }], designationLevel: { BD: 'Officer' }, designationHierarchyLevel: { BD: 'L3' },
  products: [{ id: 'P1', name: 'Retainer', kind: 'Service', active: true, pricingType: 'Fixed price', amount: 1000, model: 'Retainer', paymentType: 'Advance' }],
  'crm:leads': [{ id: 'L1', name: 'Acme', stage: 'Qualified', createdAt: '2026-12-01', productId: 'P1', estValue: 2000 }, { id: 'L2', name: 'Beta', stage: 'New', createdAt: '2026-12-02' }],
  'crm:opps': [{ id: 'O1', name: 'Acme - Consulting', company: 'Acme', stage: 'Won', monthlyFee: 160000, months: 12, probability: 85, createdAt: '2026-12-03' }],
  'crm:proposals': [{ id: 'PR1', title: 'p', oppId: 'O1', status: 'Sent' }], 'crm:mous': [{ id: 'M1', mouNo: 'MOU-1', oppId: 'O1', status: 'Sent' }],
  'crm:events': [{ id: 'E1', title: 'Call', date: '2026-12-15', attendees: ['a@x.com'] }],
};
function Host({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = React.useState<any>(seed);
  const patchAdmin = (k: string, v: any) => setAdmin((a: any) => ({ ...a, [k]: typeof v === 'function' ? v(a[k]) : v }));
  return <MemoryRouter><S.AdminDataContext.Provider value={{ admin, patchAdmin } as any}><S.CurrentUserContext.Provider value={{ email: 'a@x.com', profile: { name: 'Abin' } } as any}>{children}</S.CurrentUserContext.Provider></S.AdminDataContext.Provider></MemoryRouter>;
}
const errors: any[] = [];
describe('view only', () => {
  for (const [name, C] of Object.entries({ CrmLeads, CrmOpps, CrmDashboard, CrmCalendar, CrmProposals, CrmMous })) {
    it(name, async () => {
      const el = document.createElement('div'); document.body.appendChild(el);
      const root = createRoot(el);
      const msgs: string[] = []; const origErr = console.error; console.error = (...a: any[]) => { msgs.push(String(a[0]).slice(0, 200)); };
      await act(async () => { root.render(<Host><C /></Host>); });
      const txt = () => [...el.querySelectorAll('button')].filter(b => !(b as HTMLButtonElement).disabled && !b.closest('fieldset[disabled]')).map(b => b.textContent || '');
      const row = el.querySelector('tbody tr'); if (row) await act(async () => { (row as HTMLElement).click(); });
      const all = txt().concat([...document.body.querySelectorAll('button')].filter(b => !(b as HTMLButtonElement).disabled && !b.closest('fieldset[disabled]')).map(b => b.textContent || ''));
      console.error = origErr;
      console.log(name, 'buttons:', JSON.stringify(all.filter(t => /New|Add|Import|Save|Delete|Push|Upload/.test(t))));
      expect(msgs.filter(m => !/not wrapped in act|Warning/.test(m))).toEqual([]);
      root.unmount();
    });
  }
});
