import * as C from './crm';
import * as S from './shared';

// CRM reminders shown on the CRM dashboard, on the MoU menu and in the pop-up when a CRM user signs in.
//  - Delivery Status: due 90 days (setting) after a client is won, updated by the person who added the lead.
//    Seven days (setting) after the due date it also shows for that person's reporting manager as an overdue action.
//  - Key account: a client needs a key account manager within 7 days (setting) of being won.
//  - MoU renewal: shown one month (setting) before the MoU expiry date, until it is renewed or expires.
export type CrmReminder = { id: string; kind: 'delivery' | 'keyaccount' | 'mou'; text: string; due: string; overdue: boolean; escalated?: boolean; go: string };

const fmt = (iso: string) => iso.split('-').reverse().join('-');
const arr = (admin: any, k: string): any[] => (Array.isArray(admin?.[k]) ? admin[k] : []);

// Date the client was won: its own, or the date of the won deal behind it (clients created before won dates were stored).
export const clientWonOn = (c: any, opps: any[]): string => {
  if (c?.wonOn) return c.wonOn;
  const o = (opps || []).find(x => x.clientId === c?.id && x.stage === 'Won');
  return o ? String(o.wonOn || o.updatedAt || o.createdAt || '') : '';
};
// The person who is answerable for a client: who added its lead (or the owner after a transfer).
export const clientResponsible = (c: any): string => String(c?.ownerEmail || c?.addedByEmail || '').toLowerCase();

export function crmReminders(admin: any, email: string, today: string = S.TODAY_ISO): CrmReminder[] {
  const me = String(email || '').toLowerCase(); if (!me) return [];
  const st = C.crmSettings(admin).reminders;
  const out: CrmReminder[] = [];
  const bdId = S.deptMapOf(admin).departments.find((d: any) => d.kind === 'bd')?.id || 'bd';
  const managerOfOwner = (owner: string) => owner ? S.deptManagerOf(owner, admin, bdId)?.email || '' : '';
  const canMou = S.crmCan(me, admin, 'mous', 'View');
  const deals = arr(admin, C.CRM_KEYS.opps);
  arr(admin, C.CRM_KEYS.clients).forEach(c0 => {
    const won = clientWonOn(c0, deals); const c = { ...c0, wonOn: won };
    if (c.status === 'Inactive' || !c.wonOn) return;
    const owner = clientResponsible(c);
    const mine = owner === me || !owner && S.isL1(me, admin);
    if (!c.deliveryStatus) {
      const due = C.addDays(c.wonOn, st.deliveryDays); const overdue = today > due;
      const escalated = today > C.addDays(due, st.deliveryOverdueDays) && !!owner && managerOfOwner(owner) === me;
      if ((mine && today >= C.addDays(due, -7)) || escalated)
        out.push({ id: `DEL-${c.id}`, kind: 'delivery', due, overdue, escalated: escalated && !mine, go: '/crmclients',
          text: `${c.name}: update Delivery Status (Yes / No)${escalated && !mine ? ` , overdue for ${c.owner || owner}` : ''}` });
    }
    if (!c.keyAccount && (mine || S.isL1(me, admin))) {
      const due = C.addDays(c.wonOn, st.keyAccountDays);
      out.push({ id: `KEY-${c.id}`, kind: 'keyaccount', due, overdue: today > due, go: '/crmclients', text: `${c.name}: key account manager not set` });
    }
  });
  if (canMou) arr(admin, C.CRM_KEYS.mous).forEach(m => {
    if (!m.expiryDate || m.renewed) return;
    const from = C.addMonths(m.expiryDate, -Number(st.mouRenewalMonths || 1));
    if (today >= from) out.push({ id: `MOU-${m.id}`, kind: 'mou', due: m.expiryDate, overdue: today > m.expiryDate, go: '/crmmous',
      text: `MoU ${m.mouNo || ''} ${today > m.expiryDate ? 'expired' : 'expires'} on ${fmt(m.expiryDate)}: plan the renewal` });
  });
  return out.sort((a, b) => a.due.localeCompare(b.due));
}
// Clients won more than the allowed days ago with no key account manager (for the CRM dashboard card).
export const missingKeyAccounts = (admin: any, today: string = S.TODAY_ISO): any[] =>
  arr(admin, C.CRM_KEYS.clients).filter(c => { const w = clientWonOn(c, arr(admin, C.CRM_KEYS.opps)); return c.status !== 'Inactive' && w && !c.keyAccount && today > C.addDays(w, C.crmSettings(admin).reminders.keyAccountDays); });
