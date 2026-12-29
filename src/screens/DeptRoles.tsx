import React, { useState } from 'react';
import * as S from '../shared';

// Roles & Permissions, per department. One set-up card (switch, fill, add/rename/delete departments) and one tab per department with
// four panes: Levels & designations, Reporting, Permissions, People. Nothing is automatic except Super Admin (always full access).
// Department mapping is always on: access follows these tabs.

function useDept(canEdit: boolean) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const m = S.deptMapOf(admin);
  const users: any[] = (admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && u.name);
  const viewAdmin = { ...admin, [S.DEPT_MAP_KEY]: { ...(admin?.[S.DEPT_MAP_KEY] || {}), enabled: true } };
  const save = (next: any, what: string) => { if (!canEdit) return; patchAdmin(S.DEPT_MAP_KEY, (v: any) => ({ ...(v || {}), ...next, enabled: true })); logActivity({ module: 'Administration', action: `Departments & levels: ${what}` }); };
  return { admin, patchAdmin, m, users, viewAdmin, save };
}
const lc = (x: any) => String(x || '').toLowerCase();
const chip = 'text-[11px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-60';
const lvLabel = (d: S.AccessDept, l: string) => `${l}${d.levels[l] ? ' · ' + d.levels[l] : ''}`;

export function DeptSetupCard({ canEdit }: { canEdit: boolean }) {
  const { admin, patchAdmin, m, users, save } = useDept(canEdit);
  const [draft, setDraft] = useState('');
  const [editName, setEditName] = useState<{ id: string; v: string } | null>(null);
  const [msg, setMsg] = useState('');
  const withDepts = (departments: S.AccessDept[]) => ({ departments });
  const addDept = () => { const n = draft.trim(); if (!n) return; if (m.departments.some(d => d.name.toLowerCase() === n.toLowerCase())) { setMsg(`"${n}" already exists.`); return; }
    save(withDepts([...m.departments, { id: 'd-' + S.uid('D'), name: n, kind: 'custom', levels: {} }]), `added department ${n}`); setDraft(''); setMsg(''); };
  const renameDept = (id: string, v: string) => { const n = v.trim(); if (!n) { setEditName(null); return; }
    if (m.departments.some(d => d.id !== id && d.name.toLowerCase() === n.toLowerCase())) { setMsg(`"${n}" already exists.`); return; }
    save(withDepts(m.departments.map(d => d.id === id ? { ...d, name: n } : d)), `renamed department to ${n}`); setEditName(null); setMsg(''); };
  const delDept = (d: S.AccessDept) => { if (d.kind !== 'custom') return;
    if (m.members.some(x => x.deptId === d.id) || Object.keys(m.designations[d.id] || {}).length) { setMsg(`"${d.name}" still has people or designations mapped. Remove them first.`); return; }
    if (!window.confirm(`Delete the department "${d.name}"?`)) return;
    save(withDepts(m.departments.filter(x => x.id !== d.id)), `deleted department ${d.name}`); setMsg(''); };
  // Fill from today's access: everyone who can open Staffing or CRM today is mapped (with the level from their hierarchy level), and today's tables are saved as they are
  // (including the L1 row that used to be forced), so turning the switch on removes nobody by surprise.
  const fill = () => {
    const members: S.DeptMember[] = [...m.members];
    users.forEach(u => { if (S.isSuperAdmin(u.email, admin)) return; const em = lc(u.email); const hl = u.level || S.designationHierarchyLevel(u.designation, admin) || ''; const lv = S.DEPT_LEVELS.includes(hl) ? hl : '';
      ([['staffing', S.staffAnyAccessLegacy(u.email, admin)], ['bd', S.crmAnyAccessLegacy(u.email, admin)]] as [string, boolean][]).forEach(([id, can]) => { if (can && !members.some(x => x.deptId === id && lc(x.email) === em)) members.push({ email: em, deptId: id, level: lv }); }); });
    save({ members }, "filled the mapping from today's access");
  };
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Departments &amp; mapping switch</div>
      <div className="text-xs text-slate-400 mb-3">Each department has its own tab with its levels, designations, reporting structure, permissions and people. Nothing is automatic except Super Admin, who always has full access. L1, L2 and the rest mean whatever you decide for that department.</div>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 mb-4">
        <div className="text-xs text-slate-600">Access follows the department tabs: Staffing, CRM and Marketing show only for people in them, with the rights set in each tab, and PMS follows the PMS tab. There is no on/off switch.</div>
        {canEdit && <button onClick={fill} className="mt-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50">Add everyone who has Staffing or CRM access today</button>}
      </div>
      {msg && <div className="text-xs text-red-600 mb-2">{msg}</div>}
      <div className="space-y-1.5">
        {m.departments.map(d => (
          <div key={d.id} className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2">
            {editName?.id === d.id
              ? <input autoFocus value={editName.v} onChange={e => setEditName({ id: d.id, v: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') renameDept(d.id, editName.v); if (e.key === 'Escape') setEditName(null); }} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm" />
              : <span className="flex-1 text-sm font-medium text-slate-800">{d.name}<span className="ml-2 text-[10px] font-normal text-slate-400">{d.kind === 'pms' ? 'menu: PMS' : d.kind === 'staffing' ? 'menu: Staffing' : d.kind === 'bd' ? 'menu: CRM' : d.kind === 'marketing' ? 'menu: Marketing' : 'custom'}</span></span>}
            {canEdit && (editName?.id === d.id
              ? <><button onClick={() => renameDept(d.id, editName.v)} className="text-xs text-brand-600">Save</button><button onClick={() => setEditName(null)} className="text-xs text-slate-400">Cancel</button></>
              : <><button onClick={() => setEditName({ id: d.id, v: d.name })} className="text-xs text-slate-400 hover:text-brand-600">Rename</button>{d.kind === 'custom' && <button onClick={() => delDept(d)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</>)}
          </div>))}
      </div>
      {canEdit && <div className="flex gap-1.5 mt-3"><input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDept(); } }} placeholder="New department, e.g. Accounts" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm" /><button onClick={addDept} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600">Add department</button></div>}
    </S.Card>
  );
}

// One department's tab (PMS, Staffing, CRM and any custom one): four sub-tabs: Designations, Levels, Permissions, Users.
// PMS keeps its own permission matrix (by permission level), passed in by Administration so nothing about how PMS works changes.
// Each tab also carries the Ping channel of its department in Permissions (pingCard), and PMS carries the full designation list (desigCard).
export function DeptTab({ deptId, canEdit, pmsMatrix, pingCard }: { deptId: string; canEdit: boolean; pmsMatrix?: React.ReactNode; desigCard?: React.ReactNode; pingCard?: (channelId: string) => React.ReactNode }) {
  const { m, admin } = useDept(canEdit);
  const [pane, setPane] = useState('desig');
  const d = m.departments.find(x => x.id === deptId);
  if (!d) return <S.Card className="p-4 text-sm text-slate-400">This department no longer exists.</S.Card>;
  const panes: [string, string][] = [['desig', '1. Designations'], ['levels', '2. Levels'], ['perm', '3. Permissions'], ['users', '4. Users']];
  const channel = d.kind === 'pms' ? S.TEAM_CHANNEL_ID : d.kind === 'staffing' ? S.PING_GROUPS.find(g => g.kind === 'staffing')?.id : d.kind === 'bd' ? S.PING_GROUPS.find(g => g.kind === 'bd')?.id : undefined;
  return (
    <div className="space-y-3">
      <S.Card className="p-4">
        <div className="flex flex-wrap items-center gap-2"><span className="font-semibold text-slate-800">{d.name}</span><span className="text-[10px] text-slate-400">{d.kind === 'pms' ? 'menu: PMS' : d.kind === 'staffing' ? 'menu: Staffing' : d.kind === 'bd' ? 'menu: CRM' : d.kind === 'marketing' ? 'menu: Marketing' : 'custom department'}</span>
          <span className="ml-auto flex flex-wrap gap-1.5 text-[11px] text-slate-500"><span className="bg-slate-100 rounded-full px-2 py-0.5">{S.deptDesignations(admin, d).length || (d.kind === 'pms' ? S.designationsList(admin).length : 0)} designations</span><span className="bg-slate-100 rounded-full px-2 py-0.5">{S.DEPT_LEVELS.filter(l => l in d.levels || Object.values(m.designations[d.id] || {}).includes(l)).length} levels</span><span className="bg-slate-100 rounded-full px-2 py-0.5">{(admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && S.inDept(u.email, admin, d.id)).length} people</span></span></div>
        <div className="text-xs text-slate-400 mt-1">Same four steps for every department: list the designations, set up the levels, set the permissions, then add the users.</div>
      </S.Card>
      <div className="flex flex-wrap gap-1.5">
        {panes.map(([id, label]) => <button key={id} onClick={() => setPane(id)} className={`text-xs px-3 py-1.5 rounded-lg border ${pane === id ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{label}</button>)}
      </div>
      {pane === 'desig' && <DeptLevelsPane d={d} canEdit={canEdit} part="designations" />}
      {pane === 'levels' && <DeptLevelsPane d={d} canEdit={canEdit} part="levels" />}
      {pane === 'perm' && <>
        {d.kind === 'pms'
          ? <>{pmsMatrix}</>
          : (d.kind === 'staffing' || d.kind === 'bd')
            ? <><DeptPermTable d={d} canEdit={canEdit} /><PersonExceptions d={d} canEdit={canEdit} /></>
            : d.kind === 'marketing' ? <><MktPermPane d={d} canEdit={canEdit} /><PersonExceptions d={d} canEdit={canEdit} /></>
            : <S.Card className="p-4 text-xs text-slate-500">This department has no menu pages of its own yet, so there are no permissions to set. Its designations, levels and users are kept in the other sub-tabs.</S.Card>}
        {channel && pingCard && pingCard(channel)}
      </>}
      {pane === 'users' && <><DeptPeoplePane d={d} canEdit={canEdit} /><DeptReportingPane d={d} canEdit={canEdit} /></>}
    </div>
  );
}

// Renames a designation everywhere it is used: the company list, its levels, the people who hold it, every department's designation list and level map,
// the Staffing and CRM permission rows, and the Ping channel rows. Used by the Designations sub-tabs and by All designations, so they never drift apart.
export function renameDesignationAll(admin: any, patchAdmin: (k: string, v: any) => void, oldName: string, v: string) {
  const sw = (x: any) => (x === oldName ? v : x);
  patchAdmin('designations', () => S.designationsList(admin).map(sw));
  patchAdmin('designationLevel', (dl: any) => { const cp = { ...(dl || {}) }; if (oldName in cp) { cp[v] = cp[oldName]; delete cp[oldName]; } return cp; });
  patchAdmin('designationHierarchyLevel', (dl: any) => { const cp = { ...(dl || {}) }; if (oldName in cp) { cp[v] = cp[oldName]; delete cp[oldName]; } return cp; });
  patchAdmin('users', (us: any[]) => (us || []).map((u: any) => u.designation === oldName ? { ...u, designation: v } : u));
  patchAdmin(S.DEPT_MAP_KEY, (cur: any) => { if (!cur) return cur; const next = { ...cur };
    if (cur.desigList) next.desigList = Object.fromEntries(Object.entries(cur.desigList).map(([k, l]: any) => [k, Array.isArray(l) ? l.map(sw) : l]));
    if (cur.designations) next.designations = Object.fromEntries(Object.entries(cur.designations).map(([k, o]: any) => [k, Object.fromEntries(Object.entries(o || {}).map(([n, lv]) => [sw(n), lv]))]));
    return next; });
  [S.STAFF_ACCESS_KEY, S.CRM_ACCESS_KEY, S.MKT_ACCESS_KEY].forEach(key => patchAdmin(key, (cur: any) => Array.isArray(cur?.rules) ? { ...cur, rules: cur.rules.map((r: any) => r.kind === 'designation' && r.name === oldName ? { ...r, name: v } : r) } : cur));
  patchAdmin(S.PING_ACCESS_KEY, (cur: any) => { if (!cur?.channels) return cur; return { ...cur, channels: Object.fromEntries(Object.entries(cur.channels).map(([k, l]: any) => [k, Array.isArray(l) ? l.map((r: any) => r.kind === 'designation' && r.name === oldName ? { ...r, name: v } : r) : l])) }; });
}

// 1. Designations in this department, 2. level names L1 to L7, 3. designation -> level.
function DeptLevelsPane({ d, canEdit, part }: { d: S.AccessDept; canEdit: boolean; part: 'designations' | 'levels' }) {
  const { admin, patchAdmin, m, save } = useDept(canEdit);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [draft, setDraft] = useState('');
  const globalList: string[] = S.designationsList(admin);
  // PMS has no saved list of its own until one is made: it starts from the whole company designation list, so every designation can be given a PMS level.
  const pms = d.kind === 'pms';
  const list = d.kind === 'pms' && !Array.isArray(m.desigList[d.id]) ? globalList : S.deptDesignations(admin, d);
  const setList = (next: string[], what: string) => save({ desigList: { ...m.desigList, [d.id]: next } }, `${d.name}: ${what}`);
  const addDesig = () => { const v = draft.trim(); if (!v) return; if (list.some(x => x.toLowerCase() === v.toLowerCase())) { setDraft(''); return; }
    // A new designation is also added to the company designation list (lowest tier, like any new designation) so it can be given to people in Users.
    if (!globalList.some(x => x.toLowerCase() === v.toLowerCase())) { patchAdmin('designations', () => [...globalList, v]); patchAdmin('designationLevel', (dl: any) => ({ ...dl, [v]: 'Officer' })); patchAdmin('designationHierarchyLevel', (dl: any) => ({ ...(dl || {}), [v]: 'L9' })); }
    setList([...list, v], `designation ${v} added`); setDraft(''); };
  const renameDesig = (n: string) => { const v = (window.prompt(`Rename the designation "${n}". It changes everywhere (Users, all departments, permissions, Ping).`, n) || '').trim(); if (!v || v === n) return;
    if (globalList.some(x => x.toLowerCase() === v.toLowerCase() && x !== n)) { window.alert(`"${v}" already exists.`); return; }
    renameDesignationAll(admin, patchAdmin, n, v); logActivity({ module: 'Administration', action: `${d.name}: designation ${n} renamed to ${v}` }); };
  const addExisting = (v: string) => { if (v && !list.some(x => x.toLowerCase() === v.toLowerCase())) setList([...list, v], `designation ${v} added`); };
  const removeDesig = (n: string) => { if (!window.confirm(`Take "${n}" out of ${d.name}? People with this designation stop being in ${d.name} through it, and its permission row is removed. The designation itself stays in the company list.`)) return;
    const des = { ...(m.designations[d.id] || {}) }; delete des[n];
    const key = d.kind === 'staffing' ? S.STAFF_ACCESS_KEY : d.kind === 'bd' ? S.CRM_ACCESS_KEY : d.kind === 'marketing' ? S.MKT_ACCESS_KEY : ''; const rules: S.CrmRule[] = d.kind === 'staffing' ? S.staffRules(admin) : d.kind === 'bd' ? S.crmRules(admin) : d.kind === 'marketing' ? S.mktRules(admin) : [];
    if (key && (d.kind !== 'marketing' || rules.length)) patchAdmin(key, { ...(admin as any)?.[key], rules: rules.filter(r => !(r.kind === 'designation' && lc(r.name) === lc(n))) });
    save({ desigList: { ...m.desigList, [d.id]: list.filter(x => x !== n) }, designations: { ...m.designations, [d.id]: des } }, `designation ${n} removed`); logActivity({ module: 'Administration', action: `${d.name}: designation ${n} removed` }); };
  const setLevelName = (l: string, v: string) => save({ departments: m.departments.map(x => x.id === d.id ? { ...x, levels: { ...x.levels, [l]: v } } : x) }, `${d.name} ${l} named "${v}"`);
  // A level is in use when it has a name, was added here, has a designation mapped to it or has a person at it. Delete takes it out of all of those (people stay in the department, without a level).
  const usedLevels = S.DEPT_LEVELS.filter(l => l in d.levels || Object.values(m.designations[d.id] || {}).includes(l) || m.members.some(x => x.deptId === d.id && x.level === l));
  const addLevel = () => { const l = S.DEPT_LEVELS.find(x => !usedLevels.includes(x)); if (l) setLevelName(l, ''); };
  const deleteLevel = (l: string) => { if (!window.confirm(`Delete level ${l}${d.levels[l] ? ' (' + d.levels[l] + ')' : ''} from ${d.name}? Designations mapped to it become unmapped and people at it stay in ${d.name} with no level.`)) return;
    const des = Object.fromEntries(Object.entries(m.designations[d.id] || {}).filter(([, v]) => v !== l)); const lv = { ...d.levels }; delete lv[l];
    const par = Object.fromEntries(Object.entries(m.levelParent[d.id] || {}).filter(([k, v]) => k !== l && v !== l));
    save({ departments: m.departments.map(x => x.id === d.id ? { ...x, levels: lv } : x), designations: { ...m.designations, [d.id]: des }, members: m.members.map(x => x.deptId === d.id && x.level === l ? { ...x, level: '' } : x), levelParent: { ...m.levelParent, [d.id]: par } }, `${d.name}: level ${l} deleted`); };
  const mapDesig = (des: string, level: string) => { const cur = { ...(m.designations[d.id] || {}) }; if (level) cur[des] = level; else delete cur[des]; save({ designations: { ...m.designations, [d.id]: cur } }, `${d.name}: designation ${des} ${level ? '= ' + level : 'unmapped'}`); };
  const others = globalList.filter(x => !list.some(y => y.toLowerCase() === x.toLowerCase()));
  return (
    <S.Card className="p-4 space-y-5">
      <div className={part !== 'designations' ? 'hidden' : ''}>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Designations in {d.name}</div>
        <div className="text-xs text-slate-400 mb-2">The designations that work in this department. A new one is also added to the company designation list so you can give it to people in Users.</div>
        <div className="flex flex-wrap gap-1.5 mb-2">{list.map(n => <span key={n} className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-700 rounded-full pl-2.5 pr-1.5 py-1">{n}{canEdit && <button onClick={() => renameDesig(n)} title="Rename (changes it everywhere, for everyone who holds it)" className="text-slate-400 hover:text-brand-600">✎</button>}{canEdit && <button onClick={() => removeDesig(n)} title="Remove from this department" className="text-slate-400 hover:text-red-500">×</button>}</span>)}{!list.length && <span className="text-xs text-slate-400">None yet.</span>}</div>
        {canEdit && <div className="flex flex-wrap items-center gap-1.5">
          <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDesig(); } }} placeholder="New designation" className="border border-slate-200 rounded-lg px-2 py-1.5 text-xs w-48" /><button onClick={addDesig} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600">Add</button>
          {!!others.length && <select value="" onChange={e => addExisting(e.target.value)} className={chip}><option value="">or pick an existing designation…</option>{others.map(x => <option key={x} value={x}>{x}</option>)}</select>}
        </div>}
      </div>
      <div className={part !== 'levels' ? 'hidden' : ''}>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Levels (L1 to L7)</div>
        <div className="text-xs text-slate-400 mb-2">Add the levels this department uses (up to 7), rename them, or delete one. L1 is simply the top level; it does not have to mean anything fixed.</div>
        <div className="grid sm:grid-cols-4 gap-2">{usedLevels.map(l => <div key={l} className="flex items-center gap-1.5"><span className="text-[11px] font-mono text-slate-400 w-6">{l}</span><input disabled={!canEdit} defaultValue={d.levels[l] || ''} onBlur={e => { if (e.target.value !== (d.levels[l] || '')) setLevelName(l, e.target.value); }} placeholder="name this level" className="flex-1 min-w-0 border border-slate-200 rounded-lg px-2 py-1 text-xs disabled:opacity-60" />{canEdit && <button onClick={() => deleteLevel(l)} title="Delete this level" className="text-slate-300 hover:text-red-500 text-sm px-0.5">✕</button>}</div>)}</div>
        {!usedLevels.length && <div className="text-xs text-slate-400">No levels yet.</div>}
        {canEdit && usedLevels.length < S.DEPT_LEVELS.length && <button onClick={addLevel} className="mt-2 text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600">+ Add level</button>}
      </div>
      <div className={part !== 'levels' ? 'hidden' : ''}>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Map designations to levels</div>
        <div className="text-xs text-slate-400 mb-2">Everyone with the designation is in {d.name} at that level. A designation that is not mapped here does not bring people into this department (you can still add single people in the Users sub-tab).</div>
        <table className="text-sm">
          <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-400"><th className="py-1.5 pr-6 font-medium">Designation</th><th className="py-1.5 pr-4 font-medium">Level in {d.name}</th>{pms && <th className="py-1.5 pr-4 font-medium">Permission level</th>}{pms && <th className="py-1.5 font-medium">Seniority (approvals)</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">{list.map(n => <tr key={n}><td className="py-1.5 pr-6 text-slate-700">{n}</td><td className="py-1.5 pr-4"><select disabled={!canEdit} value={(m.designations[d.id] || {})[n] || ''} onChange={e => mapDesig(n, e.target.value)} className={chip}><option value="">not mapped</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{lvLabel(d, l)}</option>)}</select></td>
            {pms && <td className="py-1.5 pr-4"><select disabled={!canEdit} value={(admin as any).designationLevel?.[n] || 'Officer'} onChange={e => { const v = e.target.value; patchAdmin('designationLevel', (dl: any) => ({ ...(dl || {}), [n]: v })); logActivity({ module: 'Administration', action: `PMS: "${n}" permission level set to "${v}"` }); }} className={chip}>{S.PERMISSION_LEVELS.map((l: string) => <option key={l} value={l}>{l}</option>)}</select></td>}
            {pms && <td className="py-1.5"><select disabled={!canEdit} value={S.designationHierarchyLevel(n, admin)} onChange={e => { const v = e.target.value; patchAdmin('designationHierarchyLevel', (dl: any) => ({ ...(dl || {}), [n]: v })); logActivity({ module: 'Administration', action: `PMS: "${n}" seniority set to "${v}"` }); }} className={chip}>{S.HIERARCHY_LEVELS.map((l: string) => <option key={l} value={l}>{l}</option>)}</select></td>}
          </tr>)}
          {!list.length && <tr><td className="text-xs text-slate-400 py-2">Add designations above first.</td></tr>}</tbody></table>
      </div>
    </S.Card>
  );
}

// 2. The permission table: designations on the left, the department's areas across (like the PMS capability matrix).
function DeptPermTable({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, patchAdmin, m } = useDept(canEdit);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [openDuty, setOpenDuty] = useState('');
  const staff = d.kind === 'staffing';
  const sections: { id: string; label: string }[] = staff ? S.STAFF_SECTIONS : S.CRM_SECTIONS;
  const key = staff ? S.STAFF_ACCESS_KEY : S.CRM_ACCESS_KEY;
  const rules: S.CrmRule[] = staff ? S.staffRules(admin) : S.crmRules(admin);
  const none = () => Object.fromEntries(sections.map(x => [x.id, 'None'])) as Record<string, string>;
  const list = S.deptDesignations(admin, d);
  const saved = Array.isArray((admin as any)?.[key]?.rules);
  const save = (next: S.CrmRule[], what: string) => { if (!canEdit) return; patchAdmin(key, { rules: next }); logActivity({ module: 'Administration', action: `${d.name} permissions: ${what}` }); };
  const sel = 'text-xs font-medium rounded-full px-2 py-1 border-0 disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-400';
  const tone = (r: string) => r === 'Full' ? 'bg-emerald-100 text-emerald-700' : r === 'Edit' ? 'bg-sky-100 text-sky-700' : r === 'View' ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 text-slate-400';
  const fld = 'text-xs border border-slate-200 rounded-lg px-1.5 py-1 bg-white disabled:opacity-60';
  const rowOf = (n: string) => rules.find(r => r.kind === 'designation' && lc(r.name) === lc(n));
  const patchRow = (r: S.CrmRule | undefined, name: string, patch: Partial<S.CrmRule>, what: string) => {
    if (r) save(rules.map(x => x === r ? { ...x, ...patch } : x), what);
    else save([...rules, { kind: 'designation', name, rights: none(), push: false, scope: 'all', duties: [], role: '', ...patch }], what); };
  const remove = (r: S.CrmRule) => { if (window.confirm(`Remove the row for ${r.name}?`)) save(rules.filter(x => x !== r), `removed ${r.name}`); };
  const recommended = () => { if (saved && !window.confirm('Replace the current Staffing rows with the recommended setup? You can change anything afterwards.')) return; save(S.STAFF_RECOMMENDED(), 'applied the recommended setup'); };
  const extra = rules.filter(r => !(r.kind === 'designation' && list.some(n => lc(n) === lc(r.name))));
  const Row = ({ label, sub, r, name, removable }: { label: string; sub?: string; r: S.CrmRule | undefined; name: string; removable?: S.CrmRule }) => {
    const rights = r?.rights || none(); const lvl = r?.kind === 'level' ? r.name : ((m.designations[d.id] || {})[name] || '');
    const rk = (r ? r.kind : 'd') + name;
    return (<>
      <tr>
        <S.Td className="font-medium whitespace-nowrap">{label}<div className="text-[10px] font-normal text-slate-400">{sub || (lvl ? lvLabel(d, lvl) : 'no level')}</div></S.Td>
        <S.Td><select disabled={!canEdit} value="" onChange={e => e.target.value && patchRow(r, name, { rights: Object.fromEntries(sections.map(x => [x.id, e.target.value])) }, `${name}: all = ${e.target.value}`)} className={fld}><option value="">—</option>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>
        {sections.map(x => { const v = rights[x.id] || 'None'; return <S.Td key={x.id}><select disabled={!canEdit} value={v} onChange={e => patchRow(r, name, { rights: { ...rights, [x.id]: e.target.value } }, `${name}: ${x.label} = ${e.target.value}`)} className={`${sel} ${tone(v)}`}>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>; })}
        {staff && <S.Td><select disabled={!canEdit} value={r?.scope || 'all'} onChange={e => patchRow(r, name, { scope: e.target.value as any }, `${name}: sees ${e.target.value} clients`)} className={fld}><option value="all">all clients</option><option value="assigned">assigned only</option></select></S.Td>}
        <S.Td><label className="flex items-center gap-1 text-xs text-slate-600 whitespace-nowrap"><input type="checkbox" disabled={!canEdit} checked={!!r?.push} onChange={e => patchRow(r, name, { push: e.target.checked }, `${name}: ${staff ? 'in-charge' : 'push to onboarding'} = ${e.target.checked ? 'yes' : 'no'}`)} />{staff ? 'In-charge' : 'Allowed'}</label></S.Td>
        <S.Td className="whitespace-nowrap">{staff && <button onClick={() => setOpenDuty(openDuty === rk ? '' : rk)} className="text-[11px] text-brand-600 mr-2">Duties</button>}{canEdit && removable && <button onClick={() => remove(removable)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</S.Td>
      </tr>
      {staff && openDuty === rk && <tr><td colSpan={sections.length + 6} className="bg-slate-50 px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5"><span className="text-[11px] text-slate-500">Responsibilities of {label}</span>
          <select disabled={!canEdit} value={r?.role || ''} onChange={e => patchRow(r, name, { role: e.target.value, duties: S.STAFF_ROLE_DUTIES[e.target.value] || r?.duties || [] }, `${name}: preset ${e.target.value}`)} className={fld}><option value="">Fill from a preset…</option>{S.STAFF_ROLES.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          {S.STAFF_DUTIES.map(du => <label key={du.id} className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" disabled={!canEdit} checked={(r?.duties || []).includes(du.id)} onChange={() => { const cur = r?.duties || []; patchRow(r, name, { duties: cur.includes(du.id) ? cur.filter(x => x !== du.id) : [...cur, du.id] }, `${name}: duty ${du.id}`); }} />{du.label}</label>)}</div>
      </td></tr>}
    </>);
  };
  return (
    <S.Card className="p-4 overflow-x-auto">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
        <div><div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> {d.name} permissions</div>
          <div className="text-xs text-slate-400 mt-0.5">Each designation and what it can do in every part of {d.name}. Super Admin always has full rights. None hides the page, View reads, Edit adds and changes, Full also deletes. If someone matches more than one row they get the higher right.</div></div>
        {canEdit && staff && <button onClick={recommended} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">Use recommended setup</button>}
      </div>
      <table className="w-full text-sm mt-3" style={{ minWidth: 760 + sections.length * 70 }}>
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Designation</S.Th><S.Th>Set all</S.Th>{sections.map(x => <S.Th key={x.id}>{x.label}</S.Th>)}{staff && <S.Th>Sees</S.Th>}<S.Th>{staff ? 'In-charge' : 'Push to onboarding'}</S.Th><S.Th> </S.Th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          <tr className="bg-slate-50/60"><S.Td className="font-medium whitespace-nowrap">Super Admin<div className="text-[10px] font-normal text-slate-400">always</div></S.Td><S.Td>—</S.Td>{sections.map(x => <S.Td key={x.id}><span className={`text-xs font-medium rounded-full px-2 py-1 ${tone('Full')}`}>Full</span></S.Td>)}{staff && <S.Td>all clients</S.Td>}<S.Td><span className="text-xs text-emerald-700">Yes</span></S.Td><S.Td> </S.Td></tr>
          {list.map(n => <Row key={n} label={n} r={rowOf(n)} name={n} removable={rowOf(n)} />)}
          {extra.map(r => <Row key={r.kind + r.name} label={r.name} sub={r.kind === 'level' ? 'rule by level (older setup)' : 'designation not in this department'} r={r} name={r.name} removable={r} />)}
          {!list.length && !extra.length && <tr><S.Td colSpan={sections.length + 6} className="text-center text-xs text-slate-400 py-6">Add designations in the Designations sub-tab first.</S.Td></tr>}
        </tbody>
      </table>
    </S.Card>
  );
}

// Marketing permissions (designation rows) and which brands each person handles.
function MktPermPane({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, patchAdmin, users, viewAdmin } = useDept(canEdit);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const cfg: any = (admin as any)?.[S.MKT_ACCESS_KEY] || {};
  const saved = Array.isArray(cfg.rules), rules = S.mktRules(admin);
  const members = users.filter(u => S.inDept(u.email, viewAdmin, d.id) && !S.isSuperAdmin(u.email, admin));
  const list = S.deptDesignations(admin, d);
  const rowOf = (n: string) => rules.find(r => r.kind === 'designation' && lc(r.name) === lc(n));
  const isHead = (u: any) => ['L1', 'L2'].includes(S.deptLevelOf(u, viewAdmin, d.id) || u.level || '');
  // What a designation gets before the table is first saved, so that saving one cell does not take rights from the other rows.
  const fallback = (n: string, sec: string) => members.some(u => lc(u.designation) === lc(n) && isHead(u)) ? 'Full' : S.MKT_DEFAULT[sec] || 'None';
  const rightsOf = (n: string, sec: string) => saved ? (rowOf(n)?.rights?.[sec] || 'None') : fallback(n, sec);
  const setRight = (name: string, sec: string, right: string) => {
    if (!canEdit) return;
    const next = list.map(n => ({ kind: 'designation' as const, name: n, push: false, rights: Object.fromEntries(S.MKT_SECTIONS.map(x => [x.id, n === name && x.id === sec ? right : rightsOf(n, x.id)])) }));
    patchAdmin(S.MKT_ACCESS_KEY, (v: any) => ({ ...(v || {}), rules: [...(v?.rules || []).filter((r: any) => !(r.kind === 'designation' && list.some(n => lc(n) === lc(r.name)))), ...next] }));
    logActivity({ module: 'Administration', action: `${d.name} permissions: ${name} = ${right}` });
  };
  const toggleBrand = (u: any, brand: string) => {
    if (!canEdit) return;
    patchAdmin(S.MKT_ACCESS_KEY, (v: any) => { const cur: string[] = v?.brands?.[lc(u.email)] || []; return { ...(v || {}), brands: { ...(v?.brands || {}), [lc(u.email)]: cur.includes(brand) ? cur.filter(x => x !== brand) : [...cur, brand] } }; });
    logActivity({ module: 'Administration', action: `${d.name}: brands of ${u.name} changed` });
  };
  return (<>
    <S.Card className="p-4 overflow-x-auto">
      <div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> {d.name} permissions</div>
      <div className="text-xs text-slate-400 mt-0.5 mb-3">Super Admin always has full rights. None hides the page, View reads, Edit adds and changes, Full also deletes.{!saved && ' Until you change something here, L1 and L2 have Full. Others view results and leads, draft posts and answer chats, but do not see ad reports.'}</div>
      <table className="w-full text-sm"><thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Designation</S.Th>{S.MKT_SECTIONS.map(x => <S.Th key={x.id}>{x.label}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {list.map(n => <tr key={n}><S.Td className="font-medium">{n}</S.Td>{S.MKT_SECTIONS.map(x => <S.Td key={x.id}><select aria-label={`${n}: ${x.label}`} disabled={!canEdit} value={rightsOf(n, x.id)} onChange={e => setRight(n, x.id, e.target.value)} className={chip}>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>)}</tr>)}
          {!list.length && <tr><S.Td colSpan={S.MKT_SECTIONS.length + 1} className="text-center text-xs text-slate-400 py-6">Add designations in the Designations sub-tab first.</S.Td></tr>}
        </tbody></table>
    </S.Card>
    <S.Card className="p-4">
      <div className="text-sm font-semibold text-slate-800">Brands each person handles</div>
      <div className="text-xs text-slate-400 mb-3">A person sees figures only for the brands ticked here. Super Admin always sees both.</div>
      <div className="space-y-1">{members.map(u => <div key={u.id || u.email} className="flex items-center gap-4 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
        <span className="flex-1 truncate text-slate-700">{u.name} <span className="text-slate-400">· {u.designation || 'no designation'}</span></span>
        {S.BRANDS.map(b => <label key={b.id} className="flex items-center gap-1.5 text-slate-600"><input type="checkbox" disabled={!canEdit} checked={(cfg.brands?.[lc(u.email)] || []).includes(b.id)} onChange={() => toggleBrand(u, b.id)} />{b.name}</label>)}</div>)}
        {!members.length && <div className="text-xs text-slate-400">Add people in the Users sub-tab first.</div>}</div>
    </S.Card>
  </>);
}

function DeptReportingPane({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, m, users, viewAdmin, save } = useDept(canEdit);
  const members = users.filter(u => S.inDept(u.email, viewAdmin, d.id));
  const parents = m.levelParent[d.id] || {};
  const setParent = (l: string, p: string) => { const cur = { ...parents }; if (p) cur[l] = p; else delete cur[l]; save({ levelParent: { ...m.levelParent, [d.id]: cur } }, `${d.name}: ${l} reports to ${p || 'nobody (top)'}`); };
  const setManager = (u: any, mgr: string) => { const rest = m.managers.filter(x => !(x.deptId === d.id && lc(x.email) === lc(u.email)));
    save({ managers: mgr ? [...rest, { email: lc(u.email), deptId: d.id, managerEmail: lc(mgr) }] : rest }, `${u.name} reports to ${mgr ? (users.find(x => lc(x.email) === lc(mgr))?.name || mgr) : 'by level'}`); };
  const nameOf = (em: string) => users.find(x => lc(x.email) === lc(em))?.name || em;
  return (
    <S.Card className="p-4 space-y-4">
      <div>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Level reports to level</div>
        <div className="text-xs text-slate-400 mb-2">For each level, pick the level above it that it reports to. Leave “top” for the highest level.</div>
        <div className="grid sm:grid-cols-2 gap-2">{S.DEPT_LEVELS.map((l, i) => <div key={l} className="flex items-center gap-2 text-xs"><span className="w-40 text-slate-700 truncate">{lvLabel(d, l)}</span><span className="text-slate-400">reports to</span>
          <select disabled={!canEdit} value={parents[l] || ''} onChange={e => setParent(l, e.target.value)} className={chip}><option value="">top (nobody)</option>{S.DEPT_LEVELS.slice(0, i).map(p => <option key={p} value={p}>{lvLabel(d, p)}</option>)}</select></div>)}</div>
      </div>
      <div>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Person reports to person</div>
        <div className="text-xs text-slate-400 mb-2">A named manager wins over the level rule. With “by level”, the manager is the first person at the level above.</div>
        <div className="space-y-1 max-h-96 overflow-y-auto">
          {members.map(u => { const named = m.managers.find(x => x.deptId === d.id && lc(x.email) === lc(u.email)); const eff = S.deptManagerOf(u.email, admin, d.id); const lv = S.deptLevelOf(u, viewAdmin, d.id);
            return (<div key={u.id || u.email} className="flex items-center gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
              <span className="flex-1 text-slate-700 truncate">{u.name} <span className="text-slate-400">· {lv ? lvLabel(d, lv) : (u.designation || 'no level')}</span></span>
              <select disabled={!canEdit || S.isSuperAdmin(u.email, admin)} value={named?.managerEmail || ''} onChange={e => setManager(u, e.target.value)} className={chip}><option value="">by level{!named && eff ? ` (${nameOf(eff.email)})` : ''}</option>{members.filter(x => lc(x.email) !== lc(u.email)).map(x => <option key={x.id || x.email} value={x.email}>{x.name}</option>)}</select>
            </div>); })}
          {!members.length && <div className="text-xs text-slate-400">Nobody is in {d.name} yet. Add people in the People pane.</div>}
        </div>
      </div>
    </S.Card>
  );
}

function DeptPeoplePane({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, m, users, viewAdmin, save } = useDept(canEdit);
  const memberOf = (email: string) => m.members.find(x => x.deptId === d.id && lc(x.email) === lc(email));
  const mapUser = (u: any, on: boolean, level?: string) => { const em = lc(u.email); const rest = m.members.filter(x => !(x.deptId === d.id && lc(x.email) === em));
    save({ members: on ? [...rest, { email: em, deptId: d.id, level: level ?? (memberOf(em)?.level || '') }] : rest, excluded: m.excluded.filter(x => !(x.deptId === d.id && lc(x.email) === em)) }, `${u.name} ${on ? 'mapped to' : 'removed from'} ${d.name}${on && level ? ' at ' + level : ''}`); };
  const takeOut = (u: any) => { const em = lc(u.email);
    save({ members: m.members.filter(x => !(x.deptId === d.id && lc(x.email) === em)), excluded: [...m.excluded.filter(x => !(x.deptId === d.id && lc(x.email) === em)), { email: em, deptId: d.id }] }, `${u.name} taken out of ${d.name}`); };
  const setEveryone = (v: boolean) => save({ departments: m.departments.map(x => x.id === d.id ? { ...x, everyone: v } : x) }, `${d.name}: everyone mapped = ${v ? 'yes' : 'no'}`);
  const lvOf = (u: any) => d.kind === 'pms' ? (u.level || S.designationHierarchyLevel(u.designation, admin) || '') : (S.deptLevelOf(u, viewAdmin, d.id) || '');
  const rows = users.filter(u => S.inDept(u.email, viewAdmin, d.id)).map(u => ({ u, lv: lvOf(u), auto: S.deptAutoAll(u, admin), mem: memberOf(u.email), via: !!(m.designations[d.id] || {})[u.designation], byDept: S.deptByUserDept(u, d) }))
    .sort((a, b) => (a.lv || 'Z').localeCompare(b.lv || 'Z') || a.u.name.localeCompare(b.u.name));
  const rest = users.filter(u => !S.inDept(u.email, viewAdmin, d.id));
  return (
    <S.Card className="p-4">
      {d.kind === 'pms' && <label className="flex items-start gap-2 text-xs text-slate-600 mb-3"><input type="checkbox" disabled={!canEdit} checked={d.everyone !== false} onChange={e => setEveryone(e.target.checked)} className="mt-0.5" /><span>Everyone is mapped to PMS (keeps the PMS team exactly as it is today). Exception: people mapped to Staffing whose level is below L2 do not get PMS unless you give it to them below. Keep this ticked unless you want to map PMS people one by one.</span></label>}
      <div className="text-sm font-semibold text-slate-800 mb-1.5">People in {d.name} ({rows.length})</div>
      <div className="space-y-1 max-h-96 overflow-y-auto">
        {rows.map(({ u, lv, auto, mem, via, byDept }) => (
          <div key={u.id || u.email} className="flex items-center gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
            <span className="flex-1 text-slate-700 truncate">{u.name} <span className="text-slate-400">· {u.designation || 'no designation'}</span></span>
            {d.kind !== 'pms' && !auto ? <select disabled={!canEdit} value={mem ? mem.level : lv} onChange={e => mapUser(u, true, e.target.value)} className={chip}><option value="">level…</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{lvLabel(d, l)}</option>)}</select>
              : <span className="text-slate-500">{lv ? lvLabel(d, lv) : 'no level'}</span>}
            {(d.kind === 'staffing' || d.kind === 'bd') && !(d.kind === 'staffing' ? S.staffAnyAccess(u.email, viewAdmin) : S.crmAnyAccess(u.email, viewAdmin)) && <span title={`No permission row matches ${u.designation || 'this person'} in ${d.name} yet. Set it in the Permissions sub-tab.`} className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">no pages yet</span>}
            {d.kind === 'marketing' && !S.mktAnyAccess(u.email, viewAdmin) && <span title={`No permission row matches ${u.designation || 'this person'} in ${d.name} yet. Set it in the Permissions sub-tab.`} className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">no pages yet</span>}
            <span className="text-[10px] text-slate-400 w-28 text-right">{auto ? 'always (Super Admin)' : mem ? 'mapped' : via ? 'by designation' : byDept ? 'by department' : d.kind === 'pms' ? 'everyone' : ''}</span>
            {canEdit && !auto ? <button onClick={() => (mem && !via && !byDept && d.kind !== 'pms') ? mapUser(u, false) : takeOut(u)} title="Remove from this department" className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button> : <span className="w-3.5" />}
          </div>))}
        {!rows.length && <div className="text-xs text-slate-400">Nobody yet.</div>}
      </div>
      {canEdit && rest.length > 0 && <div className="flex items-center gap-2 mt-2 flex-wrap"><span className="text-xs text-slate-500">{d.kind === 'pms' ? 'Give PMS to a person' : 'Add a person'}</span>
        <select value="" onChange={e => { const u = users.find(x => (x.id || x.email) === e.target.value); if (u) mapUser(u, true); }} className={chip}><option value="">Pick…</option>{rest.map(u => <option key={u.id || u.email} value={u.id || u.email}>{u.name} · {u.designation || 'no designation'}</option>)}</select>
        <span className="text-[11px] text-slate-400">{d.kind === 'pms' ? 'For a Staffing person who is below L2 but must still use PMS.' : "then choose their level here. A person's designation (set in Users) is the same everywhere; the level can differ per department."}</span></div>}
      {m.excluded.some(x => x.deptId === d.id) && <div className="mt-2 text-xs text-slate-500">Taken out: {m.excluded.filter(x => x.deptId === d.id).map(x => { const u = users.find(y => lc(y.email) === lc(x.email)); return u ? <span key={x.email} className="inline-flex items-center gap-1 bg-slate-100 rounded-full px-2 py-0.5 mr-1">{u.name}{canEdit && <button onClick={() => save({ excluded: m.excluded.filter(y => !(y.deptId === d.id && lc(y.email) === lc(x.email))) }, `${u.name} restored to ${d.name}`)} className="text-brand-600">restore</button>}</span> : null; })}</div>}
    </S.Card>
  );
}

// Per-person exceptions: replaces the level's rights for that one person in this department.
function PersonExceptions({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, m, users, viewAdmin, save } = useDept(canEdit);
  const sections: { id: string; label: string }[] = d.kind === 'staffing' ? S.STAFF_SECTIONS : d.kind === 'marketing' ? S.MKT_SECTIONS : S.CRM_SECTIONS;
  const rightFn = d.kind === 'staffing' ? S.staffRight : d.kind === 'marketing' ? S.mktRight : S.crmRight;
  const mine = m.overrides.filter(x => x.deptId === d.id);
  const candidates = users.filter(u => S.inDept(u.email, viewAdmin, d.id) && !S.isSuperAdmin(u.email, admin) && !mine.some(x => lc(x.email) === lc(u.email)));
  const sel = 'text-xs font-medium rounded-full px-2 py-1 border-0 disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-400';
  const tone = (r: string) => r === 'Full' ? 'bg-emerald-100 text-emerald-700' : r === 'Edit' ? 'bg-sky-100 text-sky-700' : r === 'View' ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 text-slate-400';
  const add = (u: any) => save({ overrides: [...m.overrides, { email: lc(u.email), deptId: d.id, rights: Object.fromEntries(sections.map(x => [x.id, rightFn(u.email, viewAdmin, x.id)])) }] }, `${u.name}: personal exception added in ${d.name}`);
  const setRight = (o: S.DeptOverride, section: string, right: string) => save({ overrides: m.overrides.map(x => x === o ? { ...x, rights: { ...x.rights, [section]: right } } : x) }, `${o.email}: ${section} = ${right} (exception)`);
  const remove = (o: S.DeptOverride) => save({ overrides: m.overrides.filter(x => x !== o) }, `${o.email}: exception removed in ${d.name}`);
  return (
    <S.Card className="p-4 overflow-x-auto">
      <div className="text-sm font-semibold text-slate-800 mb-0.5">Exceptions for single people</div>
      <div className="text-xs text-slate-400 mb-3">For one person only, these rights replace what their level gives them in {d.name}. Use sparingly. Remove the exception to put them back on their level's rights.</div>
      {!!mine.length && <table className="w-full text-sm min-w-[900px] mb-3">
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Person</S.Th>{sections.map(x => <S.Th key={x.id}>{x.label}</S.Th>)}<S.Th> </S.Th></tr></thead>
        <tbody className="divide-y divide-slate-100">{mine.map(o => { const u = users.find(x => lc(x.email) === lc(o.email));
          return (<tr key={o.email}><S.Td className="font-medium whitespace-nowrap">{u?.name || o.email}</S.Td>
            {sections.map(x => { const v = o.rights?.[x.id] || 'None'; return <S.Td key={x.id}><select disabled={!canEdit} value={v} onChange={e => setRight(o, x.id, e.target.value)} className={`${sel} ${tone(v)}`}>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>; })}
            <S.Td>{canEdit && <button onClick={() => remove(o)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</S.Td></tr>); })}</tbody>
      </table>}
      {canEdit && <div className="flex items-center gap-2"><span className="text-xs text-slate-500">Add an exception for</span>
        <select value="" onChange={e => { const u = users.find(x => (x.id || x.email) === e.target.value); if (u) add(u); }} className={chip}><option value="">Pick a person…</option>{candidates.map(u => <option key={u.id || u.email} value={u.id || u.email}>{u.name}</option>)}</select></div>}
      {!mine.length && !canEdit && <div className="text-xs text-slate-400">No exceptions.</div>}
    </S.Card>
  );
}

// PMS keeps its own capability matrix (PMS tab). This card only says who is in PMS (used by the department mapping switch).
export function PmsPeopleCard({ canEdit }: { canEdit: boolean }) {
  const { m } = useDept(canEdit);
  const d = m.departments.find(x => x.kind === 'pms');
  return d ? <DeptPeoplePane d={d} canEdit={canEdit} /> : null;
}

// "Check a person": for one person, shows what they get today (live) and what they would get with the mapping on, with the reason for each department and each Ping channel.
export function PersonCheckCard() {
  const { admin, m, users, viewAdmin } = useDept(false);
  const [who, setWho] = useState('');
  const u = users.find(x => (x.id || x.email) === who);
  const why = (d: S.AccessDept): string => {
    if (!u) return '';
    if (S.isSuperAdmin(u.email, admin)) return 'Super Admin: always in';
    if (m.excluded.some(x => x.deptId === d.id && lc(x.email) === lc(u.email))) return 'taken out of this department';
    const mem = m.members.find(x => x.deptId === d.id && lc(x.email) === lc(u.email)); if (mem) return `mapped by you${mem.level ? ' at ' + mem.level : ''}`;
    if (Object.keys(m.designations[d.id] || {}).some(x => lc(x.trim()) === lc(String(u.designation || '').trim()))) return 'by designation';
    if (S.deptByUserDept(u, d)) return 'by Department set in Users';
    if (d.kind === 'pms') {
      if (d.everyone === false) return 'not mapped, and "Everyone is mapped to PMS" is off';
      const sid = m.departments.find(x => x.kind === 'staffing')?.id || 'staffing';
      const inStaff = S.inDept(u.email, viewAdmin, sid) && !S.isSuperAdmin(u.email, admin);
      if (inStaff && !['L1', 'L2'].includes(S.deptLevelOf(u, viewAdmin, sid) || u.level || S.designationHierarchyLevel(u.designation, admin) || '')) return 'in Staffing below L2, so PMS is closed';
      return 'everyone is mapped to PMS';
    }
    return 'not mapped';
  };
  const yes = (v: boolean) => <span className={`text-xs px-2 py-0.5 rounded-full ${v ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{v ? 'Yes' : 'No'}</span>;
  const chans: [string, string][] = [['__team__', 'Team PMS'], ['__staffing__', 'Team Staffing'], ['__bd__', 'Team BD']];
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="search" className="w-4 h-4 text-slate-400"/> Check a person</div>
      <div className="text-xs text-slate-400 mb-3">Pick someone to see what they get right now, what they would get once the mapping is on, and why.</div>
      <select value={who} onChange={e => setWho(e.target.value)} className={chip}><option value="">Pick a person…</option>{users.map(x => <option key={x.id || x.email} value={x.id || x.email}>{x.name} · {x.designation || 'no designation'}</option>)}</select>
      {u && <table className="w-full text-sm mt-3"><thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Area</S.Th><S.Th>Right now</S.Th><S.Th>With mapping on</S.Th><S.Th>Why</S.Th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {m.departments.map(d => <tr key={d.id}><S.Td className="font-medium">{d.name} menu</S.Td><S.Td>{yes(S.inDept(u.email, admin, d.id))}</S.Td><S.Td>{yes(S.inDept(u.email, viewAdmin, d.id))}</S.Td><S.Td className="text-xs text-slate-500">{why(d)}{(d.kind === 'staffing' || d.kind === 'bd') && S.inDept(u.email, viewAdmin, d.id) ? (() => { const secs = d.kind === 'staffing' ? S.STAFF_SECTIONS : S.CRM_SECTIONS; const f = d.kind === 'staffing' ? S.staffRight : S.crmRight; const n = secs.filter(x => f(u.email, viewAdmin, x.id) !== 'None').length; return n ? ` · ${n} of ${secs.length} pages` : ' · NO pages: add a row for their designation in the Permissions sub-tab'; })() : ''}</S.Td></tr>)}
          {chans.map(([id, name]) => <tr key={id}><S.Td className="font-medium">Ping: {name}</S.Td><S.Td>{yes(S.pingRight(id, u.email, admin) !== 'None')}</S.Td><S.Td>{yes(S.pingRight(id, u.email, viewAdmin) !== 'None')}</S.Td><S.Td className="text-xs text-slate-500">{id === '__team__' ? 'follows PMS' : id === '__staffing__' ? 'follows Staffing' : 'follows Business Development'}</S.Td></tr>)}
        </tbody></table>}
    </S.Card>
  );
}
