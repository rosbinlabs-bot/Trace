import React, { useState } from 'react';
import * as S from '../shared';

// Roles & Permissions, per department. One set-up card (switch, fill, add/rename/delete departments) and one tab per department with
// four panes: Levels & designations, Reporting, Permissions, People. Nothing is automatic except Super Admin (always full access).
// While "Menu follows department mapping" is OFF, none of this changes what anyone sees today.

function useDept(canEdit: boolean) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const m = S.deptMapOf(admin);
  const users: any[] = (admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && u.name);
  const viewAdmin = { ...admin, [S.DEPT_MAP_KEY]: { ...(admin?.[S.DEPT_MAP_KEY] || {}), enabled: true } };
  const save = (next: any, what: string) => { if (!canEdit) return; patchAdmin(S.DEPT_MAP_KEY, (v: any) => ({ ...(v || {}), ...next })); logActivity({ module: 'Administration', action: `Departments & levels: ${what}` }); };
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
    if (!m.enabled) { patchAdmin(S.STAFF_ACCESS_KEY, { rules: S.staffRules(admin) }); patchAdmin(S.CRM_ACCESS_KEY, { rules: S.crmRules(admin) }); }
    save({ members }, "filled the mapping from today's access");
  };
  const turn = (on: boolean) => {
    if (on && !m.members.length && canEdit && window.confirm("Fill the mapping from today's access first? Without it, nobody would be mapped to Staffing or Business Development and they would disappear from the menu.\n\nOK = fill from today's access, then turn on.\nCancel = turn on with an empty mapping.")) { fill(); }
    save({ enabled: on }, `menu follows department mapping ${on ? 'ON' : 'OFF'}`);
  };
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Departments &amp; mapping switch</div>
      <div className="text-xs text-slate-400 mb-3">Each department has its own tab with its levels, designations, reporting structure, permissions and people. Nothing is automatic except Super Admin, who always has full access. L1, L2 and the rest mean whatever you decide for that department.</div>
      <div className={`rounded-xl border p-3 mb-4 ${m.enabled ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" disabled={!canEdit} checked={m.enabled} onChange={e => turn(e.target.checked)} className="mt-1" />
          <span><b>Menu follows department mapping</b><br/><span className="text-xs text-slate-500">{m.enabled ? 'ON: Staffing and CRM (Business Development) show only for people mapped to them, with the rights set in each department tab. PMS stays open to everyone unless you change it in the PMS tab.' : 'OFF: nothing changes. Everyone sees what they see today. Set up each department, then turn this on.'}</span></span></label>
        {canEdit && <button onClick={fill} className="mt-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50">Fill mapping from today's access</button>}
      </div>
      {msg && <div className="text-xs text-red-600 mb-2">{msg}</div>}
      <div className="space-y-1.5">
        {m.departments.map(d => (
          <div key={d.id} className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2">
            {editName?.id === d.id
              ? <input autoFocus value={editName.v} onChange={e => setEditName({ id: d.id, v: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') renameDept(d.id, editName.v); if (e.key === 'Escape') setEditName(null); }} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm" />
              : <span className="flex-1 text-sm font-medium text-slate-800">{d.name}<span className="ml-2 text-[10px] font-normal text-slate-400">{d.kind === 'pms' ? 'menu: PMS' : d.kind === 'staffing' ? 'menu: Staffing' : d.kind === 'bd' ? 'menu: CRM' : 'custom'}</span></span>}
            {canEdit && (editName?.id === d.id
              ? <><button onClick={() => renameDept(d.id, editName.v)} className="text-xs text-brand-600">Save</button><button onClick={() => setEditName(null)} className="text-xs text-slate-400">Cancel</button></>
              : <><button onClick={() => setEditName({ id: d.id, v: d.name })} className="text-xs text-slate-400 hover:text-brand-600">Rename</button>{d.kind === 'custom' && <button onClick={() => delDept(d)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</>)}
          </div>))}
      </div>
      {canEdit && <div className="flex gap-1.5 mt-3"><input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDept(); } }} placeholder="New department, e.g. Accounts" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm" /><button onClick={addDept} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600">Add department</button></div>}
    </S.Card>
  );
}

// One department's tab, with its four panes. `perm` is the permissions table to show for that department (Staffing or CRM).
export function DeptTab({ deptId, canEdit, perm }: { deptId: string; canEdit: boolean; perm?: React.ReactNode }) {
  const { m } = useDept(canEdit);
  const [pane, setPane] = useState('levels');
  const d = m.departments.find(x => x.id === deptId);
  if (!d) return <S.Card className="p-4 text-sm text-slate-400">This department no longer exists.</S.Card>;
  const panes: [string, string][] = d.kind === 'pms' ? [['people', 'People'], ['perm', 'Permissions']] : [['levels', 'Levels & designations'], ['report', 'Reporting'], ['perm', 'Permissions'], ['people', 'People']];
  const cur = panes.some(p => p[0] === pane) ? pane : panes[0][0];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {panes.map(([id, label]) => <button key={id} onClick={() => setPane(id)} className={`text-xs px-3 py-1 rounded-lg border ${cur === id ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{label}</button>)}
      </div>
      {cur === 'levels' && <DeptLevelsPane d={d} canEdit={canEdit} />}
      {cur === 'report' && <DeptReportingPane d={d} canEdit={canEdit} />}
      {cur === 'people' && <DeptPeoplePane d={d} canEdit={canEdit} />}
      {cur === 'perm' && <>
        {perm}
        {(d.kind === 'staffing' || d.kind === 'bd') && <PersonExceptions d={d} canEdit={canEdit} />}
        {d.kind === 'pms' && <S.Card className="p-4 text-xs text-slate-500">PMS permissions are the capability matrix (what each permission level can do in every PMS module). It is shown below on this tab. Who is in PMS is set in the People pane.</S.Card>}
        {d.kind === 'custom' && <S.Card className="p-4 text-xs text-slate-500">This department has no menu pages of its own yet, so there are no permissions to set. Its levels, reporting and people are kept in the other panes.</S.Card>}
      </>}
    </div>
  );
}

function DeptLevelsPane({ d, canEdit }: { d: S.AccessDept; canEdit: boolean }) {
  const { admin, m, save } = useDept(canEdit);
  const desigs: string[] = S.designationsList(admin);
  const setLevelName = (l: string, v: string) => save({ departments: m.departments.map(x => x.id === d.id ? { ...x, levels: { ...x.levels, [l]: v } } : x) }, `${d.name} ${l} named "${v}"`);
  const mapDesig = (des: string, level: string) => { const cur = { ...(m.designations[d.id] || {}) }; if (level) cur[des] = level; else delete cur[des]; save({ designations: { ...m.designations, [d.id]: cur } }, `${d.name}: designation ${des} ${level ? '= ' + level : 'unmapped'}`); };
  return (
    <S.Card className="p-4 space-y-4">
      <div>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Levels in {d.name}</div>
        <div className="text-xs text-slate-400 mb-2">Name the levels this department uses, L1 (top) to L7. Leave a name empty to keep the level unused. The names are only labels: what a level can do is set in the Permissions pane.</div>
        <div className="grid sm:grid-cols-4 gap-2">{S.DEPT_LEVELS.map(l => <div key={l} className="flex items-center gap-1.5"><span className="text-[11px] font-mono text-slate-400 w-6">{l}</span><input disabled={!canEdit} defaultValue={d.levels[l] || ''} onBlur={e => { if (e.target.value !== (d.levels[l] || '')) setLevelName(l, e.target.value); }} placeholder="not used" className="flex-1 min-w-0 border border-slate-200 rounded-lg px-2 py-1 text-xs disabled:opacity-60" /></div>)}</div>
      </div>
      <div>
        <div className="text-sm font-semibold text-slate-800 mb-0.5">Designations in {d.name}</div>
        <div className="text-xs text-slate-400 mb-2">Everyone with a designation you map here is in {d.name} at that level. You can still add or take out single people in the People pane. (Designations themselves are created in the Designations tab.)</div>
        <div className="flex flex-wrap gap-2">{desigs.map(des => <label key={des} className="flex items-center gap-1 text-xs text-slate-600"><span>{des}</span>
          <select disabled={!canEdit} value={(m.designations[d.id] || {})[des] || ''} onChange={e => mapDesig(des, e.target.value)} className={chip}><option value="">not mapped</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{lvLabel(d, l)}</option>)}</select></label>)}</div>
      </div>
    </S.Card>
  );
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
            {d.kind !== 'pms' && mem && !auto ? <select disabled={!canEdit} value={mem.level} onChange={e => mapUser(u, true, e.target.value)} className={chip}><option value="">level…</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{lvLabel(d, l)}</option>)}</select>
              : <span className="text-slate-500">{lv ? lvLabel(d, lv) : 'no level'}</span>}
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
  const sections = d.kind === 'staffing' ? S.STAFF_SECTIONS : S.CRM_SECTIONS;
  const rightFn = d.kind === 'staffing' ? S.staffRight : S.crmRight;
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
