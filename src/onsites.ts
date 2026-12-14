import * as S from './shared';

// Onsites data model (Views -> Onsites, plus the daily "Have you made onsite?" prompt).
// Everything is derived from two sources and then adjusted by small admin_data rows, one per fact (so two people
// writing at once never overwrite each other):
//   Monthly Plan  : an activity marked "Onsite" puts the project's tagged teammates (Project Team minus L1) onsite that day
//   onsite:ONS-*  : an onsite day a teammate added by hand
//   onsite:X:*    : a CHANGE -- the date moved, or the day handed over to another teammate; always carries a remark
//   onsite:C:*    : confirmation of which project a double-booked teammate really goes to that day
//   onsite:V:*    : the teammate's answer to "Have you made onsite to <project>?" (visited true / false)
//   onsite:M:*    : a teammate's sign-off of a finished month

export const pad = (n: number) => String(n).padStart(2, '0');
export const ymOf = (d: string) => String(d || '').slice(0, 7);
export const shiftYm = (ym: string, delta: number) => { const [y, m] = ym.split('-').map(Number); const n = new Date(y, m - 1 + delta, 1); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}`; };
export const monthName = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }); };
export const dayShort = (iso: string) => { try { return new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { return iso; } };

export const isManualKey = (k: string) => k.startsWith('onsite:ONS-');
export const confirmKey = (date: string, person: string) => `onsite:C:${date}:${person}`;
export const visitKey = (date: string, person: string, project: string) => `onsite:V:${date}:${person}:${project || ''}`;
export const changeKey = (id: string) => `onsite:X:${id}`;
export const monthConfirmKey = (ym: string, person: string) => `onsite:M:${ym}:${person}`;

export interface OnsiteResult { entries: any[]; conflicts: any[]; planned: any[]; changes: any[]; monthConfirms: Record<string, any> }

export function computeOnsites(projects: any[], plan: any, admin: any, yms: string[]): OnsiteResult {
  const rows = Object.entries(admin || {}) as [string, any][];
  const pool: any[] = []; const seen = new Set<string>();
  const add = (e: any) => { const id = `${e.date}|${e.person}|${e.project || ''}`; if (seen.has(id)) return; seen.add(id); pool.push(e); };

  yms.forEach((ym) => projects.forEach((p: any) => {
    // Only an approved (Final) Monthly Plan counts: a Draft or Pending Approval plan shows no onsites yet.
    if (plan?.[p.id]?.[ym]?.confirmStatus !== 'Final') return;
    const acts = (plan?.[p.id]?.[ym]?.activities || []).filter((a: any) => a.onsite === 'Onsite' && a.date);
    if (!acts.length) return;
    const tagged = (p.team || []).filter((t: any) => t.level !== 'L1');
    const members = (tagged.length ? tagged : (p.team || [])).map((t: any) => t.name).filter(Boolean);
    acts.forEach((a: any) => members.forEach((name: string) => add({ date: a.date, person: name, project: p.name, source: 'Monthly Plan', note: a.activity })));
  }));
  rows.forEach(([k, v]) => { if (isManualKey(k) && v && !v.removed && v.date && yms.includes(ymOf(v.date))) add({ date: v.date, person: v.person, project: v.project || '', source: 'Added manually', note: v.note || '', key: k, by: v.by }); });

  const planned = pool.map((e) => ({ ...e }));

  // changes, oldest first
  const changes = rows.filter(([k, v]) => k.startsWith('onsite:X:') && v && !v.removed).map(([, v]) => v).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  let working = pool.map((e) => ({ ...e }));
  changes.forEach((c) => {
    const e = working.find((x) => x.date === c.from && x.person === c.person && (x.project || '') === (c.project || ''));
    if (!e) return;
    if (c.type === 'date') { e.date = c.to; e.source = 'Moved'; } else { e.person = c.toPerson; e.source = 'Handed over'; }
    e.changed = true; (e.changes = e.changes || []).push(c);
  });
  const uniq = new Map<string, any>();
  working.forEach((e) => { const id = `${e.date}|${e.person}|${e.project || ''}`; const prev = uniq.get(id); if (!prev || (e.changed && !prev.changed)) uniq.set(id, e); });
  working = Array.from(uniq.values());

  // one project per teammate per day: resolved by a confirmation, otherwise flagged
  const confirms: Record<string, any> = {};
  rows.forEach(([k, v]) => { if (k.startsWith('onsite:C:') && v && !v.removed && v.date) confirms[`${v.date}|${v.person}`] = v; });
  const byDay: Record<string, any[]> = {};
  working.forEach((e) => { if (e.project) (byDay[`${e.date}|${e.person}`] = byDay[`${e.date}|${e.person}`] || []).push(e); });
  const drop = new Set<any>(); const conflicts: any[] = [];
  Object.entries(byDay).forEach(([id, list]) => {
    const projs = Array.from(new Set(list.map((e) => e.project)));
    if (projs.length < 2) return;
    const [date, person] = id.split('|');
    const conf = confirms[id];
    if (conf && conf.none) list.forEach((e) => drop.add(e)); // "Neither": not going onsite that day
    else if (conf && projs.includes(conf.project)) list.forEach((e) => { if (e.project !== conf.project) drop.add(e); });
    else { conflicts.push({ date, person, projects: projs }); list.forEach((e) => { e.conflict = true; }); }
  });
  const entries = working.filter((e) => !drop.has(e));

  // visit answers
  const visits: Record<string, any> = {};
  rows.forEach(([k, v]) => { if (k.startsWith('onsite:V:') && v && !v.removed) visits[`${v.date}|${v.person}|${v.project || ''}`] = v; });
  entries.forEach((e) => { const v = visits[`${e.date}|${e.person}|${e.project || ''}`]; if (v) e.visit = v; });

  const monthConfirms: Record<string, any> = {};
  rows.forEach(([k, v]) => { if (k.startsWith('onsite:M:') && v && !v.removed) monthConfirms[`${v.ym}|${v.person}`] = v; });

  conflicts.sort((a, b) => a.date.localeCompare(b.date) || a.person.localeCompare(b.person));
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.person.localeCompare(b.person));
  return { entries, conflicts, planned, changes, monthConfirms };
}

// Per-person month figures for the summary table.
export function monthStats(res: OnsiteResult, ym: string, person: string, today: string) {
  const days = (list: any[]) => new Set(list.map((e) => e.date)).size;
  const plannedDays = days(res.planned.filter((e) => e.person === person && ymOf(e.date) === ym));
  const mine = res.entries.filter((e) => e.person === person && ymOf(e.date) === ym);
  const actual = days(mine.filter((e) => e.visit?.visited === true));
  const notMade = days(mine.filter((e) => e.visit?.visited === false));
  const pending = mine.filter((e) => !e.visit && e.date < today).length;
  const changed = res.changes.filter((c) => c.person === person && ymOf(c.from) === ym);
  return { plannedDays, actual, notMade, pending, changed, confirmed: res.monthConfirms[`${ym}|${person}`] || null, scheduled: days(mine) };
}
