// Lists that have their own table, one row per record, instead of one big admin_data value.
// Screens still see an ordinary array under the same admin key; only loading and saving differ (see db.ts).
import { merge3 } from './merge';

export const ROW_LISTS: Record<string, string> = {
  'crm:leads': 'crm_leads', 'crm:opps': 'crm_opps', 'crm:contacts': 'crm_contacts', 'crm:clients': 'crm_clients',
  'crm:proposals': 'crm_proposals', 'crm:mous': 'crm_mous', 'crm:events': 'crm_events',
};

const same = (a: any, b: any) => a === b || JSON.stringify(a) === JSON.stringify(b);
const byId = (list: any) => new Map<string, any>((Array.isArray(list) ? list : []).filter((x) => x && x.id).map((x) => [x.id, x]));

// Ids this edit added, changed or removed.
export function changedIds(base: any, mine: any): string[] {
  const b = byId(base); const m = byId(mine);
  return [...new Set([...b.keys(), ...m.keys()])].filter((id) => !same(b.get(id), m.get(id)));
}

// What to write. `server` = the rows now stored for changedIds(base, mine), so a teammate's edit to another field survives.
export function planRowSave(base: any, mine: any, server: any[]): { upserts: any[]; deletes: string[] } {
  const b = byId(base); const m = byId(mine); const s = byId(server);
  const pick = (map: Map<string, any>, ids: string[]) => ids.filter((id) => map.has(id)).map((id) => map.get(id));
  const ids = changedIds(base, mine);
  const out = byId(merge3(pick(b, ids), pick(m, ids), pick(s, ids)));
  return {
    upserts: ids.filter((id) => out.has(id) && !same(out.get(id), s.get(id))).map((id) => out.get(id)),
    deletes: ids.filter((id) => !out.has(id) && s.has(id)),
  };
}

// The list as it is after one row arrived from, or left, the database.
export function putRow(list: any, row: any): any[] {
  const l: any[] = Array.isArray(list) ? list : [];
  return l.some((x) => x.id === row.id) ? l.map((x) => (x.id === row.id ? row : x)) : [...l, row];
}
export const dropRow = (list: any, id: string): any[] => (Array.isArray(list) ? list : []).filter((x) => x.id !== id);
