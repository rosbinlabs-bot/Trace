import React, { useState, useMemo, useEffect, useContext, useRef } from 'react';
import ProductsPanel from './ProductsPanel';
import * as S from '../shared';
import * as db from '../db';

function TagListSetting({ title, hint, field, placeholder, settings, setSettings, canEdit=true }: any){
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [draft, setDraft] = useState('');
  const list = settings[field] || [];
  const add = () => {
    if(!canEdit) return;
    const v = draft.trim();
    if(!v) return;
    if(list.some(x=>x.toLowerCase()===v.toLowerCase())){ setDraft(''); return; }
    setSettings(s => ({ ...s, [field]: [...(s[field]||[]), v] }));
    logActivity({ module:'Project Settings', action: `Added "${v}" to ${title}` });
    setDraft('');
  };
  const remove = (i) => { if(!canEdit) return; const v=list[i]; setSettings(s => ({ ...s, [field]: (s[field]||[]).filter((_,j)=>j!==i) })); logActivity({ module:'Project Settings', action: `Removed "${v}" from ${title}` }); };
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800">{title}</div>
      {hint && <div className="text-xs text-slate-400 mt-0.5 mb-3">{hint}</div>}
      <div className="flex flex-wrap items-center gap-1.5 mb-3">
        {list.map((v,i)=>(
          <span key={i} className="inline-flex items-center gap-1 bg-violet-100 text-violet-700 rounded-full px-2 py-0.5 text-[11px]">
            {v}{canEdit && <button onClick={()=>remove(i)} className="text-violet-400 hover:text-violet-600">×</button>}
          </span>
        ))}
        {list.length===0 && <span className="text-xs text-slate-400">None yet.</span>}
      </div>
      {canEdit && (
        <div className="flex items-center gap-1.5">
          <input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}}
            placeholder={placeholder} className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button onClick={add} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button>
        </div>
      )}
    </S.Card>
  );
}

// Manages the master lists that back the New Project form's Category, Industry, Consulting Category
// and Engagement Type dropdowns. Lives under Administration -> Project Settings.
function ProjectSettingsPanel(){
  const { settings, setSettings } = React.useContext(S.SettingsContext);
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const logSettings = (action: string) => logActivity({ module:'Project Settings', action });
  // Every Administration sub-panel independently re-checks the Administration module capability
  // (rather than trusting a parent wrapper) so it stays correctly locked down even if reached some
  // other way -- View means read/browse only, Edit or above is required to actually change anything.
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');

  const [tierCode, setTierCode] = useState('');
  const [tierLabel, setTierLabel] = useState('');
  const addTier = () => {
    if(!canEdit) return;
    const code = tierCode.trim().toUpperCase();
    const label = tierLabel.trim();
    if(!code || !label) return;
    if(settings.categories.some(c=>c.code.toUpperCase()===code)) return;
    setSettings(s => ({ ...s, categories:[...s.categories, { code, label }] }));
    logSettings(`Added category "${code} - ${label}"`);
    setTierCode(''); setTierLabel('');
  };
  const removeTier = (code) => { if(!canEdit) return; setSettings(s => ({ ...s, categories: s.categories.filter(c=>c.code!==code) })); logSettings(`Removed category "${code}"`); };
  const editTierLabel = (code, label) => { if(!canEdit) return; setSettings(s => ({ ...s, categories: s.categories.map(c=>c.code===code?{...c,label}:c) })); };
  const resetDefaults = () => { if(canEdit){ setSettings(S.DEFAULT_PROJECT_SETTINGS); logSettings('Reset Project Settings to defaults'); } };

  return (
    <div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">You have view-only access here — ask a Super Admin for Edit access on Administration to change these lists.</div>}
      <div className="flex justify-between items-start mb-4 gap-3 flex-wrap">
        <div className="text-sm text-slate-500 max-w-2xl">These lists power the dropdowns on the New Project form — Category, Industry, Consulting Category and Engagement Type. Add or remove options here and they apply immediately across the app.</div>
        {canEdit && <button onClick={resetDefaults} className="text-xs px-3 py-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 whitespace-nowrap">Reset to Defaults</button>}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <S.Card className="p-4">
          <div className="font-semibold text-slate-800">Category (Client Tier)</div>
          <div className="text-xs text-slate-400 mt-0.5 mb-3">A = Premium, B = Medium Class, C = Normal Class by default — codes and labels are fully editable.</div>
          <div className="space-y-2 mb-3">
            {settings.categories.map(c=>(
              <div key={c.code} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5">
                <span className="font-mono text-xs font-semibold text-slate-500 w-6">{c.code}</span>
                <input value={c.label} disabled={!canEdit} onChange={e=>editTierLabel(c.code, e.target.value)}
                  className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500" />
                {canEdit && <button onClick={()=>removeTier(c.code)} className="text-xs text-red-400 hover:text-red-600">✕</button>}
              </div>
            ))}
            {settings.categories.length===0 && <div className="text-xs text-slate-400">No categories defined yet.</div>}
          </div>
          {canEdit && (
            <div className="flex items-center gap-1.5">
              <input value={tierCode} onChange={e=>setTierCode(e.target.value)} placeholder="Code (e.g. D)" maxLength={3}
                className="w-24 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <input value={tierLabel} onChange={e=>setTierLabel(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addTier();}}} placeholder="Label (e.g. Strategic)"
                className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <button onClick={addTier} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button>
            </div>
          )}
        </S.Card>

        <TagListSetting title="Industry" hint="Top industries shown in the New Project Industry dropdown. New industries can also be added inline from the form itself." field="industries" placeholder="e.g. Aviation" settings={settings} setSettings={setSettings} canEdit={canEdit} />
        <TagListSetting title="Consulting Category" hint="Options offered in the New Project Consulting Category dropdown." field="consultingCategories" placeholder="e.g. Strategy Advisory" settings={settings} setSettings={setSettings} canEdit={canEdit} />
        <TagListSetting title="Engagement Type" hint="Options offered in the New Project Engagement Type dropdown." field="engagementTypes" placeholder="e.g. Retainer Plus" settings={settings} setSettings={setSettings} canEdit={canEdit} />
        <TagListSetting title="Phase / Milestone / Sub Task Status" hint="Shared status vocabulary used across Phase Management (Not Started / In Progress are picked freely; Completed and Implemented still require their normal approvals)." field="itemStatuses" placeholder="e.g. Blocked" settings={settings} setSettings={setSettings} canEdit={canEdit} />
      </div>
    </div>
  );
}

/* ===================== Administration sub-panels ===================== */

// Small reusable "simple tag list" editor — add/remove plain strings — used for template lists.
function SimpleListEditor({ list, onChange, placeholder, canEdit=true }: any){
  const [draft, setDraft] = useState('');
  const add = () => { if(!canEdit) return; const v=draft.trim(); if(!v) return; onChange([...(list||[]), v]); setDraft(''); };
  const remove = (i) => { if(!canEdit) return; onChange(list.filter((_,idx)=>idx!==i)); };
  return (
    <div>
      <div className="space-y-1.5 mb-2">
        {(list||[]).map((v,i)=>(
          <div key={i} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="flex-1 text-sm text-slate-700 truncate">{v}</span>
            {canEdit && <button onClick={()=>remove(i)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}
          </div>
        ))}
        {(!list||list.length===0) && <div className="text-xs text-slate-400">Nothing added yet.</div>}
      </div>
      {canEdit && (
        <div className="flex gap-1.5">
          <input value={draft} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}} placeholder={placeholder||'Add new…'}
            className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
          <button onClick={add} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button>
        </div>
      )}
    </div>
  );
}

function RolesPermissionsPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const logRoles = (action: string) => logActivity({ module:'Roles & Permissions', action });
  // Deliberately a HIGHER bar than the rest of Administration (Edit): this panel rewrites the rules
  // themselves, so an Edit-level Admin (who can otherwise manage Users/Company/Billing) still can't
  // grant themselves more access by editing the matrix -- only Full (Super Admin by default) can.
  const canEditRoles = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Full');
  const designations = S.designationsList(admin);
  const [newDesignation, setNewDesignation] = useState('');
  const [rtab, setRtab] = useState('depts');
  const [designationDrafts, setDesignationDrafts] = useState<{[k:string]:string}>({});
  const usersWithDesignation = (d:string) => (admin.users||[]).filter((u:any)=>u.designation===d);
  const setLevel = (designation, level) => { if(!canEditRoles) return; patchAdmin('designationLevel', dl => ({ ...dl, [designation]: level })); logRoles(`Set "${designation}" permission level to "${level}"`); };
  const setHierarchyLevel = (designation, level) => { if(!canEditRoles) return; patchAdmin('designationHierarchyLevel', dl => ({ ...(dl||{}), [designation]: level })); logRoles(`Set "${designation}" hierarchy level to "${level}"`); };
  const setCap = (mod, level, cap) => { if(!canEditRoles) return; patchAdmin('matrix', m => ({ ...m, [mod]: { ...(m[mod]||S.matrixRow({matrix:m}, mod)), [level]: cap } })); logRoles(`Set "${mod}" capability for "${level}" to "${cap}"`); };
  const resetDefaults = () => { if(!canEditRoles) return; patchAdmin('designations', ()=>[...S.DEFAULT_DESIGNATIONS]); patchAdmin('designationLevel', ()=>({...S.DEFAULT_DESIGNATION_LEVEL})); patchAdmin('designationHierarchyLevel', ()=>({...S.DEFAULT_HIERARCHY_LEVEL})); patchAdmin('matrix', ()=>JSON.parse(JSON.stringify(S.DEFAULT_PERMISSION_MATRIX))); logRoles('Reset Roles & Permissions to defaults'); };
  // Designations are admin-editable (added 2026-08-31): add / rename / remove them here, then link
  // each one's Permission Level and Hierarchy Level in the two tables below. A brand-new designation
  // seeds at the lowest tier of both (Officer / L9) -- least-privilege by default until deliberately
  // raised, rather than silently inheriting whatever the first PERMISSION_LEVELS/HIERARCHY_LEVELS
  // option happens to be.
  const addDesignation = () => {
    if(!canEditRoles) return;
    const v = newDesignation.trim();
    if(!v || designations.some(d=>d.toLowerCase()===v.toLowerCase())){ setNewDesignation(''); return; }
    patchAdmin('designations', () => [...designations, v]);
    patchAdmin('designationLevel', dl => ({ ...dl, [v]: 'Officer' }));
    patchAdmin('designationHierarchyLevel', dl => ({ ...(dl||{}), [v]: 'L9' }));
    logRoles(`Added designation "${v}"`);
    setNewDesignation('');
  };
  // Renames the designation everywhere it's referenced -- the designations list itself, both level
  // maps (moving the value from the old key to the new one), and every teammate currently holding it
  // (Administration -> Users) -- so nobody's account silently falls back to "no designation" mid-edit.
  const renameDesignation = (oldName:string, rawNew:string) => {
    const clearDraft = () => setDesignationDrafts(ds=>{ const next={...ds}; delete next[oldName]; return next; });
    if(!canEditRoles){ clearDraft(); return; }
    const v = rawNew.trim();
    if(!v || v===oldName){ clearDraft(); return; }
    if(designations.some(d=>d!==oldName && d.toLowerCase()===v.toLowerCase())){ clearDraft(); return; }
    patchAdmin('designations', () => designations.map(d=>d===oldName?v:d));
    patchAdmin('designationLevel', dl => { const cp={...dl}; cp[v]=cp[oldName]; delete cp[oldName]; return cp; });
    patchAdmin('designationHierarchyLevel', dl => { const cp={...(dl||{})}; cp[v]=cp[oldName]; delete cp[oldName]; return cp; });
    const affected = usersWithDesignation(oldName);
    if(affected.length) patchAdmin('users', (us:any[]) => us.map((u:any)=>u.designation===oldName ? {...u, designation:v} : u));
    logRoles(`Renamed designation "${oldName}" to "${v}"${affected.length?` (updated ${affected.length} teammate${affected.length===1?'':'s'})`:''}`);
    clearDraft();
  };
  // Blocked while anyone currently holds the designation (reassign them first, in Administration ->
  // Users) and while it's the last remaining one -- both enforced on the button itself (disabled +
  // tooltip) below, this is just a safety net against a stale click slipping through.
  const removeDesignation = (d:string) => {
    if(!canEditRoles || designations.length<=1 || usersWithDesignation(d).length) return;
    if(!window.confirm(`Remove designation "${d}"?\n\nThis cannot be undone.`)) return;
    patchAdmin('designations', () => designations.filter(x=>x!==d));
    patchAdmin('designationLevel', dl => { const cp={...dl}; delete cp[d]; return cp; });
    patchAdmin('designationHierarchyLevel', dl => { const cp={...(dl||{})}; delete cp[d]; return cp; });
    logRoles(`Removed designation "${d}"`);
  };
  return (
    <div className="space-y-5">
      {!canEditRoles && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">You have view-only access to Roles & Permissions — only a Super Admin (Full capability on Administration) can change designations, designation levels or the capability matrix.</div>}
      <div className="flex justify-between items-start gap-3 flex-wrap">
        <div className="text-sm text-slate-500 max-w-2xl">Every person is assigned one <b>designation</b>. Each designation maps to exactly one <b>permission level</b>, which drives the capability matrix below. Designations, and both level mappings, are fully editable. The <b>Client</b> column is separate — it's not assigned via designation, it applies automatically to every Client-type login added from Administration → Users → Add Client.</div>
        {canEditRoles && <button onClick={resetDefaults} className="text-xs px-3 py-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 whitespace-nowrap">Reset to Defaults</button>}
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
        {[['depts','Departments & mapping'],['desig','Designations'],['pms','PMS permissions'],['staff','Staffing'],['bd','Business Development (CRM)'],['ping','Ping channels'],['fb','Client Feedback']].map(([id,label])=>(
          <button key={id} onClick={()=>setRtab(id)} className={`text-xs px-3.5 py-1.5 rounded-full border transition-colors ${rtab===id?'bg-brand-500 text-white border-brand-500':'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {rtab==='depts' && <DeptOverviewCard />}

      {rtab==='desig' && (
      <S.Card className="p-4 overflow-x-auto">
        <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="briefcase" className="w-4 h-4 text-slate-400"/> Designations</div>
        <div className="text-xs text-slate-400 mb-3">One row per designation. <b>Permission level</b> decides what the person can do (the PMS permissions tab). <b>Hierarchy level</b> is seniority, L1 most senior, used for approvals. A designation held by someone cannot be removed until they are moved to another.</div>
        <table className="w-full text-sm min-w-[620px]">
          <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Designation</S.Th><S.Th>People</S.Th><S.Th>Permission level</S.Th><S.Th>Hierarchy level</S.Th><S.Th> </S.Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {designations.map(d=>{
              const inUse = usersWithDesignation(d);
              return (
                <tr key={d}>
                  <S.Td><input value={designationDrafts[d] ?? d} disabled={!canEditRoles}
                    onChange={e=>setDesignationDrafts(ds=>({...ds, [d]:e.target.value}))}
                    onBlur={()=>renameDesignation(d, designationDrafts[d] ?? d)}
                    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();(e.target as HTMLInputElement).blur();}}}
                    className="w-full min-w-0 bg-transparent text-sm text-slate-700 border border-transparent hover:border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-brand-400 disabled:text-slate-400"/></S.Td>
                  <S.Td className="text-slate-500">{inUse.length}</S.Td>
                  <S.Td><select value={admin.designationLevel[d] || 'Officer'} disabled={!canEditRoles} onChange={e=>setLevel(d, e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500">{S.PERMISSION_LEVELS.map(l=><option key={l} value={l}>{l}</option>)}</select></S.Td>
                  <S.Td><select value={S.designationHierarchyLevel(d, admin)} disabled={!canEditRoles} onChange={e=>setHierarchyLevel(d, e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500">{S.HIERARCHY_LEVELS.map(l=><option key={l} value={l}>{l}</option>)}</select></S.Td>
                  <S.Td>{canEditRoles && <button onClick={()=>removeDesignation(d)} disabled={inUse.length>0 || designations.length<=1}
                    title={inUse.length>0 ? `Held by ${inUse.length} teammate${inUse.length===1?'':'s'}. Reassign them first` : designations.length<=1 ? 'At least one designation is required' : 'Remove designation'}
                    className="text-slate-300 hover:text-red-500 disabled:opacity-30 disabled:hover:text-slate-300"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</S.Td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {canEditRoles && (
          <div className="flex gap-1.5 mt-3">
            <input value={newDesignation} onChange={e=>setNewDesignation(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();addDesignation();}}} placeholder="Add new designation…"
              className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
            <button onClick={addDesignation} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button>
          </div>
        )}
      </S.Card>
      )}

      {rtab==='pms' && (
      <S.Card className="p-4 overflow-x-auto">
        <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Capability Matrix</div>
        <div className="text-xs text-slate-400 mb-3">What each permission level — and Client logins — can do, per module. Click any cell to change it.</div>
        <table className="w-full text-sm min-w-[820px]">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr><S.Th>Module</S.Th>{S.MATRIX_COLUMNS.map(l=><S.Th key={l}>{l}</S.Th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {S.PERMISSION_MODULES.map(mod=>(
              <tr key={mod}>
                <S.Td className="font-medium whitespace-nowrap">{mod}{mod==='CRM' && <div className="text-[10px] font-normal text-slate-400">Set in the Business Development (CRM) tab</div>}</S.Td>
                {S.MATRIX_COLUMNS.map(level=>{
                  const cap = S.matrixRow(admin, mod)[level] || 'None';
                  return (
                    <S.Td key={level}>
                      <select value={cap} disabled={!canEditRoles || mod==='CRM'} onChange={e=>setCap(mod, level, e.target.value)}
                        className={`text-xs font-medium rounded-full px-2 py-1 border-0 disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-400 ${S.CAPABILITY_COLOR[cap]}`}>
                        {S.CAPABILITY_LEVELS.map(c=><option key={c} value={c}>{c}</option>)}
                      </select>
                    </S.Td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </S.Card>
      )}

      {rtab==='depts' && <DeptAccessCard canEdit={canEditRoles} />}
      {rtab==='bd' && <CrmAccessCard canEdit={canEditRoles} />}
      {rtab==='staff' && <StaffAccessCard canEdit={canEditRoles} />}
      {rtab==='ping' && <PingAccessCard canEdit={canEditRoles} />}
      {rtab==='fb' && <FeedbackAccessCard canEdit={canEditRoles} />}
    </div>
  );
}

// Who is in which department, at a glance (read only). Shows the level where one is set, a tick where mapped, a dash where not.
function DeptOverviewCard(){
  const { admin } = React.useContext(S.AdminDataContext);
  const m = S.deptMapOf(admin);
  const view = { ...admin, [S.DEPT_MAP_KEY]: { ...(admin?.[S.DEPT_MAP_KEY] || {}), enabled: true } };
  const users: any[] = (admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && u.name);
  const [q, setQ] = useState('');
  const shown = users.filter(u => !q || `${u.name} ${u.designation || ''}`.toLowerCase().includes(q.toLowerCase()));
  const cell = (u: any, d: S.AccessDept) => { if (!S.inDept(u.email, view, d.id)) return <span className="text-slate-300">—</span>;
    const auto = S.deptAutoAll(u, admin); const lv = d.kind === 'pms' ? (u.level || S.designationHierarchyLevel(u.designation, admin)) : (S.deptLevelOf(u, view, d.id) || (auto ? (u.level || S.designationHierarchyLevel(u.designation, admin)) : ''));
    return <span className={`text-xs px-2 py-0.5 rounded-full ${auto ? 'bg-slate-100 text-slate-500' : 'bg-emerald-50 text-emerald-700'}`}>{lv ? `${lv}${d.levels[lv] ? ' · ' + d.levels[lv] : ''}` : '✓'}</span>; };
  return (
    <S.Card className="p-4 overflow-x-auto">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
        <div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="structure" className="w-4 h-4 text-slate-400"/> Who is in which department</div>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search person or designation" className="border border-slate-200 rounded-lg px-2 py-1 text-xs w-56" />
      </div>
      <div className="text-xs text-slate-400 mb-3">{m.enabled ? 'The menu follows this mapping.' : 'The menu does NOT follow this yet (switch is off below). This shows what it would be.'} Grey = automatic (Super Admin, L1). Green = mapped by you. Change the mapping in the card below.</div>
      <table className="w-full text-sm min-w-[560px]">
        <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Person</S.Th><S.Th>Designation</S.Th>{m.departments.map(d => <S.Th key={d.id}>{d.name}</S.Th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">
          {shown.map(u => <tr key={u.id || u.email}><S.Td className="font-medium text-slate-700 whitespace-nowrap">{u.name}</S.Td><S.Td className="text-slate-500">{u.designation || '—'}</S.Td>{m.departments.map(d => <S.Td key={d.id}>{cell(u, d)}</S.Td>)}</tr>)}
          {!shown.length && <tr><S.Td className="text-xs text-slate-400" colSpan={2 + m.departments.length}>No one matches.</S.Td></tr>}
        </tbody>
      </table>
    </S.Card>
  );
}

// Departments & levels (Roles & Permissions tab): add, rename and delete departments, name each department's L1-L7 levels, map designations to a level,
// and map people (a person can be in several departments with a separate level in each). Turn "Menu follows department mapping" on when ready;
// until then nothing changes for anyone. Super Admin and L1 are mapped everywhere automatically (L2 is not). PMS is mapped for everyone unless switched off.
function DeptAccessCard({ canEdit }: { canEdit: boolean }){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const m = S.deptMapOf(admin);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [editName, setEditName] = useState<{ id: string; v: string } | null>(null);
  const [msg, setMsg] = useState('');
  const users: any[] = (admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && u.name);
  const viewAdmin = { ...admin, [S.DEPT_MAP_KEY]: { ...(admin?.[S.DEPT_MAP_KEY] || {}), enabled: true } };
  const desigs: string[] = S.designationsList(admin);
  const save = (next: any, what: string) => { if (!canEdit) return; patchAdmin(S.DEPT_MAP_KEY, (v: any) => ({ ...(v || {}), ...next })); logActivity({ module: 'Administration', action: `Departments & levels: ${what}` }); };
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
  const setLevelName = (d: S.AccessDept, l: string, v: string) => save(withDepts(m.departments.map(x => x.id === d.id ? { ...x, levels: { ...x.levels, [l]: v } } : x)), `${d.name} ${l} named "${v}"`);
  const setEveryone = (d: S.AccessDept, v: boolean) => save(withDepts(m.departments.map(x => x.id === d.id ? { ...x, everyone: v } : x)), `${d.name}: everyone mapped = ${v ? 'yes' : 'no'}`);
  const mapDesig = (d: S.AccessDept, des: string, level: string) => { const cur = { ...(m.designations[d.id] || {}) }; if (level) cur[des] = level; else delete cur[des]; save({ designations: { ...m.designations, [d.id]: cur } }, `${d.name}: designation ${des} ${level ? '= ' + level : 'unmapped'}`); };
  const memberOf = (email: string, deptId: string) => m.members.find(x => x.deptId === deptId && String(x.email || '').toLowerCase() === email.toLowerCase());
  const isEx = (em: string, deptId: string) => m.excluded.some(x => x.deptId === deptId && String(x.email || '').toLowerCase() === em.toLowerCase());
  const mapUser = (u: any, d: S.AccessDept, on: boolean, level?: string) => { const em = String(u.email || '').toLowerCase(); const rest = m.members.filter(x => !(x.deptId === d.id && String(x.email || '').toLowerCase() === em));
    save({ members: on ? [...rest, { email: em, deptId: d.id, level: level ?? (memberOf(em, d.id)?.level || '') }] : rest, excluded: m.excluded.filter(x => !(x.deptId === d.id && String(x.email || '').toLowerCase() === em)) }, `${u.name} ${on ? 'mapped to' : 'removed from'} ${d.name}${on && level ? ' at ' + level : ''}`); };
  // Take someone out of a department even when they are in it by "everyone", designation or Users department.
  const takeOut = (u: any, d: S.AccessDept) => { const em = String(u.email || '').toLowerCase();
    save({ members: m.members.filter(x => !(x.deptId === d.id && String(x.email || '').toLowerCase() === em)), excluded: [...m.excluded.filter(x => !(x.deptId === d.id && String(x.email || '').toLowerCase() === em)), { email: em, deptId: d.id }] }, `${u.name} taken out of ${d.name}`); };
  // Fill from today's access: puts each person into Staffing and Business Development when they can already open it, so turning the switch on removes nobody by surprise.
  const fill = () => { const members: S.DeptMember[] = [...m.members];
    users.forEach(u => { if (S.deptAutoAll(u, admin)) return; const em = String(u.email || '').toLowerCase();
      [['staffing', S.staffAnyAccessLegacy(u.email, admin)], ['bd', S.crmAnyAccessLegacy(u.email, admin)]].forEach(([id, can]: any) => { if (can && !members.some(x => x.deptId === id && x.email === em)) members.push({ email: em, deptId: id, level: '' }); }); });
    save({ members }, 'filled the mapping from today\'s access'); };
  const chip = 'text-[11px] px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-60';
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Departments &amp; levels</div>
      <div className="text-xs text-slate-400 mb-3">Set up departments (PMS, Staffing, Business Development, or your own), name each department's L1 to L7 levels, map designations to a level, then map people. A person can be in several departments, with a separate level in each. Super Admin and L1 are mapped to every department automatically.</div>
      <div className={`rounded-xl border p-3 mb-4 ${m.enabled ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
        <label className="flex items-start gap-2 text-sm text-slate-800"><input type="checkbox" disabled={!canEdit} checked={m.enabled} onChange={e => save({ enabled: e.target.checked }, `menu follows department mapping ${e.target.checked ? 'ON' : 'OFF'}`)} className="mt-1" />
          <span><b>Menu follows department mapping</b><br/><span className="text-xs text-slate-500">{m.enabled ? 'ON: Staffing and CRM (Business Development) show only for people mapped to them. PMS stays open to everyone unless you change it below.' : 'OFF: nothing changes. Everyone sees what they see today. Set up the mapping first, then switch this on.'}</span></span></label>
        {canEdit && <button onClick={fill} className="mt-2 text-xs bg-white border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50">Fill mapping from today's access</button>}
      </div>
      {msg && <div className="text-xs text-red-600 mb-2">{msg}</div>}
      <div className="space-y-2">
        {m.departments.map(d => {
          const isOpen = open === d.id; const mapped = users.filter(u => S.inDept(u.email, { ...admin, [S.DEPT_MAP_KEY]: { ...(admin?.[S.DEPT_MAP_KEY] || {}), enabled: true } }, d.id));
          return (
            <div key={d.id} className="border border-slate-200 rounded-xl">
              <div className="flex items-center gap-2 px-3 py-2">
                <button onClick={() => setOpen(isOpen ? null : d.id)} className="text-slate-400 w-4">{isOpen ? '▼' : '▶'}</button>
                {editName?.id === d.id
                  ? <input autoFocus value={editName.v} onChange={e => setEditName({ id: d.id, v: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') renameDept(d.id, editName.v); if (e.key === 'Escape') setEditName(null); }} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm" />
                  : <button onClick={() => setOpen(isOpen ? null : d.id)} className="flex-1 text-left text-sm font-medium text-slate-800">{d.name}{d.kind !== 'custom' && <span className="ml-2 text-[10px] font-normal text-slate-400">{d.kind === 'pms' ? 'menu: PMS' : d.kind === 'staffing' ? 'menu: Staffing' : 'menu: CRM'}</span>}</button>}
                <span className="text-xs text-slate-400">{mapped.length} {mapped.length === 1 ? 'person' : 'people'}</span>
                {canEdit && (editName?.id === d.id
                  ? <><button onClick={() => renameDept(d.id, editName.v)} className="text-xs text-brand-600">Save</button><button onClick={() => setEditName(null)} className="text-xs text-slate-400">Cancel</button></>
                  : <><button onClick={() => setEditName({ id: d.id, v: d.name })} className="text-xs text-slate-400 hover:text-brand-600">Edit</button>{d.kind === 'custom' && <button onClick={() => delDept(d)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}</>)}
              </div>
              {isOpen && (
                <div className="border-t border-slate-100 px-3 py-3 space-y-4">
                  {d.kind === 'pms' && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" disabled={!canEdit} checked={d.everyone !== false} onChange={e => setEveryone(d, e.target.checked)} /> Everyone is mapped to PMS (keeps the PMS team exactly as it is today). Exception: people mapped to Staffing do not get PMS unless they are L2 or above, or you add them here.</label>}
                  {d.kind !== 'pms' && <div>
                    <div className="text-xs font-medium text-slate-600 mb-1.5">Level names</div>
                    <div className="grid sm:grid-cols-4 gap-2">{S.DEPT_LEVELS.map(l => <div key={l} className="flex items-center gap-1.5"><span className="text-[11px] font-mono text-slate-400 w-6">{l}</span><input disabled={!canEdit} defaultValue={d.levels[l] || ''} onBlur={e => { if (e.target.value !== (d.levels[l] || '')) setLevelName(d, l, e.target.value.trim()); }} placeholder="Name" className="flex-1 min-w-0 border border-slate-200 rounded-lg px-2 py-1 text-xs" /></div>)}</div>
                  </div>}
                  {d.kind !== 'pms' && <div>
                    <div className="text-xs font-medium text-slate-600 mb-1.5">Designations in this department <span className="text-slate-400 font-normal">(everyone with that designation is mapped at the level you pick)</span></div>
                    <div className="flex flex-wrap gap-2">{desigs.map(des => <label key={des} className="flex items-center gap-1 text-xs text-slate-600"><span>{des}</span>
                      <select disabled={!canEdit} value={(m.designations[d.id] || {})[des] || ''} onChange={e => mapDesig(d, des, e.target.value)} className={chip}><option value="">not mapped</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{l}{d.levels[l] ? ` · ${d.levels[l]}` : ''}</option>)}</select></label>)}</div>
                  </div>}
                  {(() => {
                    const lvOf = (u: any) => d.kind === 'pms' ? (u.level || S.designationHierarchyLevel(u.designation, admin) || '') : (S.deptLevelOf(u, viewAdmin, d.id) || (S.deptAutoAll(u, admin) ? (u.level || S.designationHierarchyLevel(u.designation, admin) || 'L1') : ''));
                    const rows = users.filter(u => S.inDept(u.email, viewAdmin, d.id)).map(u => ({ u, lv: lvOf(u), auto: S.deptAutoAll(u, admin), mem: memberOf(u.email, d.id), via: !!(m.designations[d.id] || {})[u.designation], byDept: S.deptByUserDept(u, d) }))
                      .sort((a, b) => (a.lv || 'Z').localeCompare(b.lv || 'Z') || a.u.name.localeCompare(b.u.name));
                    const rest = users.filter(u => !S.inDept(u.email, viewAdmin, d.id));
                    return (<div>
                      <div className="text-xs font-medium text-slate-600 mb-1.5">People in {d.name} ({rows.length})</div>
                      <div className="space-y-1 max-h-72 overflow-y-auto">
                        {rows.map(({ u, lv, auto, mem, via, byDept }) => (
                          <div key={u.id || u.email} className="flex items-center gap-2 text-xs bg-slate-50 rounded-lg px-2.5 py-1.5">
                            <span className="flex-1 text-slate-700 truncate">{u.name} <span className="text-slate-400">· {u.designation || 'no designation'}</span></span>
                            {d.kind !== 'pms' && mem && !auto ? <select disabled={!canEdit} value={mem.level} onChange={e => mapUser(u, d, true, e.target.value)} className={chip}><option value="">level…</option>{S.DEPT_LEVELS.map(l => <option key={l} value={l}>{l}{d.levels[l] ? ` · ${d.levels[l]}` : ''}</option>)}</select>
                              : <span className="text-slate-500">{lv ? `${lv}${d.levels[lv] ? ' · ' + d.levels[lv] : ''}` : 'no level'}</span>}
                            <span className="text-[10px] text-slate-400 w-28 text-right">{auto ? 'automatic' : mem ? 'mapped' : via ? 'by designation' : byDept ? 'by department' : d.kind === 'pms' ? 'everyone' : ''}</span>
                            {canEdit && !auto ? <button onClick={() => (mem && !via && !byDept && d.kind !== 'pms') ? mapUser(u, d, false) : takeOut(u, d)} title="Remove from this department" className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button> : <span className="w-3.5" />}
                          </div>))}
                        {!rows.length && <div className="text-xs text-slate-400">Nobody yet.</div>}
                      </div>
                      {canEdit && rest.length > 0 && <div className="flex items-center gap-2 mt-2"><span className="text-xs text-slate-500">{d.kind === 'pms' ? 'Give PMS to a person' : 'Add a person'}</span>
                        <select value="" onChange={e => { const u = users.find(x => (x.id || x.email) === e.target.value); if (u) mapUser(u, d, true); }} className={chip}><option value="">Pick…</option>{rest.map(u => <option key={u.id || u.email} value={u.id || u.email}>{u.name} · {u.designation || 'no designation'}</option>)}</select>
                        <span className="text-[11px] text-slate-400">{d.kind === 'pms' ? 'For a Staffing person who is below L2 but must still use PMS.' : 'then choose their level in this department. A person\'s designation (set in Users) is the same everywhere.'}</span></div>}
                      {m.excluded.some(x => x.deptId === d.id) && <div className="mt-2 text-xs text-slate-500">Taken out: {m.excluded.filter(x => x.deptId === d.id).map(x => { const u = users.find(y => String(y.email || '').toLowerCase() === String(x.email || '').toLowerCase()); return u ? <span key={x.email} className="inline-flex items-center gap-1 mr-2 bg-amber-50 border border-amber-100 rounded-full px-2 py-0.5">{u.name}{canEdit && <button onClick={() => mapUser(u, d, false)} className="text-brand-600 hover:underline">restore</button>}</span> : null; })}</div>}
                    </div>);
                  })()}
                  {d.kind === 'pms' && <div className="text-xs text-slate-400">PMS levels (L1 to L9) and permissions are set in Users and in the permission table above. They are not changed here.</div>}
                  {d.kind === 'custom' && <div className="text-xs text-slate-400">This department has no menu section of its own yet. It is a place to keep levels and people together.</div>}
                </div>)}
            </div>);
        })}
      </div>
      {canEdit && <div className="flex gap-1.5 mt-3"><input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDept(); } }} placeholder="New department, e.g. Accounts" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm" /><button onClick={addDept} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button></div>}
    </S.Card>
  );
}

// CRM roles & permissions (Roles & Permissions tab): pick the designations (and hierarchy levels) that may use CRM and
// what each can do in every CRM section. Super Admin always has full rights. Reading and saving are enforced in the
// database too; deleting a single record is enforced in the app.
function CrmAccessCard({ canEdit }: { canEdit: boolean }){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const rules = S.crmRules(admin);
  const names: string[] = Array.from(new Set([...S.designationsList(admin), ...S.DEFAULT_CRM_ACCESS.designations, ...rules.filter(r => r.kind === 'designation').map(r => r.name)]));
  const save = (next: S.CrmRule[], what: string) => { patchAdmin(S.CRM_ACCESS_KEY, { rules: S.withCrmL1(next) }); logActivity({ module: 'Administration', action: `CRM roles & permissions: ${what}` }); };
  const savedCrm = Array.isArray((admin as any)?.[S.CRM_ACCESS_KEY]?.rules); const l1Stored = savedCrm && ((admin as any)[S.CRM_ACCESS_KEY].rules as S.CrmRule[]).some(r => r.kind === 'level' && r.name === 'L1' && Object.values(r.rights || {}).every(v => v === 'Full'));
  React.useEffect(() => { if (canEdit && savedCrm && !l1Stored) patchAdmin(S.CRM_ACCESS_KEY, { rules: S.withCrmL1((admin as any)[S.CRM_ACCESS_KEY].rules) }); }, [canEdit, savedCrm, l1Stored]); // L1 is mandatory: store it so the database sees it too
  const has = (kind: string, name: string) => rules.some(r => r.kind === kind && r.name.toLowerCase() === name.toLowerCase());
  const toggle = (kind: 'designation' | 'level', name: string) => has(kind, name)
    ? save(rules.filter(r => !(r.kind === kind && r.name.toLowerCase() === name.toLowerCase())), `removed ${kind} ${name}`)
    : save([...rules, { kind, name, rights: S.crmRuleRights('View'), push: false }], `added ${kind} ${name} (view only)`);
  const setRight = (r: S.CrmRule, section: string, right: string) => save(rules.map(x => x === r ? { ...x, rights: { ...x.rights, [section]: right } } : x), `${r.name}: ${section} = ${right}`);
  const setAll = (r: S.CrmRule, right: string) => { if (!right) return; save(rules.map(x => x === r ? { ...x, rights: S.crmRuleRights(right) } : x), `${r.name}: all sections = ${right}`); };
  const setPush = (r: S.CrmRule, v: boolean) => save(rules.map(x => x === r ? { ...x, push: v } : x), `${r.name}: push to onboarding = ${v ? 'yes' : 'no'}`);
  const chip = (on: boolean) => `text-xs px-3 py-1.5 rounded-full border transition-colors disabled:opacity-60 ${on ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`;
  const sel = 'text-xs font-medium rounded-full px-2 py-1 border-0 disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-400';
  const tone = (r: string) => r === 'Full' ? 'bg-emerald-100 text-emerald-700' : r === 'Edit' ? 'bg-sky-100 text-sky-700' : r === 'View' ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 text-slate-400';
  return (
    <S.Card className="p-4 overflow-x-auto">
      <div className="font-semibold text-slate-800 mb-1 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> CRM roles &amp; permissions</div>
      <div className="text-xs text-slate-400 mb-3">Choose who can use CRM and what they can do in each part of it. Super Admin always has full rights. L1 is mandatory and always has full rights; every other level is optional.</div>
      <div className="grid sm:grid-cols-4 gap-2 mb-4 text-[11px] text-slate-500">
        <div className="rounded-lg bg-slate-50 p-2"><b className="text-slate-700">None</b><br/>Cannot see that part. It is hidden from the menu.</div>
        <div className="rounded-lg bg-slate-50 p-2"><b className="text-slate-700">View</b><br/>Can open and read. Cannot add, change or delete.</div>
        <div className="rounded-lg bg-slate-50 p-2"><b className="text-slate-700">Edit</b><br/>View, plus add, change, move stages and upload files.</div>
        <div className="rounded-lg bg-slate-50 p-2"><b className="text-slate-700">Full</b><br/>Edit, plus delete records.</div>
      </div>
      <div className="text-xs font-medium text-slate-600 mb-1.5">1. Designations that can access CRM <span className="text-slate-400 font-normal">(tick as many as you like)</span></div>
      <div className="flex flex-wrap gap-2 mb-4">
        {names.map(n => <button key={n} disabled={!canEdit} onClick={() => toggle('designation', n)} className={chip(has('designation', n))}>{has('designation', n) ? '✓ ' : ''}{n}</button>)}
      </div>
      <div className="text-xs font-medium text-slate-600 mb-1.5">2. Hierarchy levels that can access CRM <span className="text-slate-400 font-normal">(everyone at that level, whatever their designation)</span></div>
      <div className="flex flex-wrap gap-2 mb-4">
        {S.HIERARCHY_LEVELS.map((l: string) => <button key={l} disabled={!canEdit || l === 'L1'} title={l === 'L1' ? 'L1 is mandatory and always has full rights' : undefined} onClick={() => toggle('level', l)} className={chip(has('level', l))}>{has('level', l) ? '✓ ' : ''}{l}{l === 'L1' ? ' (mandatory)' : ''}</button>)}
      </div>
      <div className="text-xs font-medium text-slate-600 mb-1.5">3. What each can do</div>
      <table className="w-full text-sm min-w-[980px]">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr><S.Th>Who</S.Th><S.Th>Set all</S.Th>{S.CRM_SECTIONS.map(x => <S.Th key={x.id}>{x.label}</S.Th>)}<S.Th>Push to onboarding</S.Th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          <tr className="bg-slate-50/60">
            <S.Td className="font-medium whitespace-nowrap">Super Admin<div className="text-[10px] font-normal text-slate-400">always</div></S.Td><S.Td>—</S.Td>
            {S.CRM_SECTIONS.map(x => <S.Td key={x.id}><span className={`text-xs font-medium rounded-full px-2 py-1 ${tone('Full')}`}>Full</span></S.Td>)}
            <S.Td><span className="text-xs text-emerald-700">Yes</span></S.Td>
          </tr>
          {rules.map(r => (
            <tr key={r.kind + r.name} className={r.kind === 'level' && r.name === 'L1' ? 'pointer-events-none opacity-80 bg-violet-50/40' : ''}>
              <S.Td className="font-medium whitespace-nowrap">{r.name}<div className="text-[10px] font-normal text-slate-400">{r.kind === 'level' ? (r.name === 'L1' ? 'hierarchy level · mandatory, full' : 'hierarchy level') : 'designation'}</div></S.Td>
              <S.Td><select disabled={!canEdit} value="" onChange={e => setAll(r, e.target.value)} className="text-xs border border-slate-200 rounded-lg px-1.5 py-1 disabled:opacity-60"><option value="">—</option>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>
              {S.CRM_SECTIONS.map(x => { const v = r.rights?.[x.id] || 'None'; return (
                <S.Td key={x.id}><select disabled={!canEdit} value={v} onChange={e => setRight(r, x.id, e.target.value)} className={`${sel} ${tone(v)}`}>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></S.Td>
              ); })}
              <S.Td><label className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" disabled={!canEdit} checked={!!r.push} onChange={e => setPush(r, e.target.checked)} /> Allowed</label></S.Td>
            </tr>
          ))}
          {!rules.length && <tr><S.Td colSpan={11} className="text-center text-xs text-slate-400 py-6">Nobody but Super Admin can use CRM. Tick a designation or level above.</S.Td></tr>}
        </tbody>
      </table>
      <div className="text-[11px] text-slate-400 mt-3">If someone matches a designation and a level, they get the higher right in each part. Push to onboarding also needs Edit on Opportunities, Clients and Contacts. The database also checks View and Edit; deleting a single record is checked in the app.</div>
    </S.Card>
  );
}

// Staffing roles & permissions (Roles & Permissions tab). The staffing ladder, bottom to top: Site Supervisor (L5) -> Key Accounts Officer (L4)
// -> Staffing In-charge (L3) -> Operations Manager (L2) -> COO (L1); BD, Accounts and HRM take part from outside the ladder.
// Each row below says WHO (a designation or hierarchy level), their staffing ROLE, whether they see ALL clients or only ASSIGNED ones,
// what they can do on every page, and their DUTIES. Super Admin always has full rights. View/Edit is enforced in the database;
// the assigned-clients limit and deleting a single record are enforced in the app.
function StaffAccessCard({ canEdit }: { canEdit: boolean }){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const rules = S.staffRules(admin);
  const designations: string[] = Array.from(new Set([...S.designationsList(admin), ...rules.filter(r => r.kind === 'designation').map(r => r.name)]));
  const saved = Array.isArray((admin as any)?.[S.STAFF_ACCESS_KEY]?.rules);
  const save = (next: S.CrmRule[], what: string) => { patchAdmin(S.STAFF_ACCESS_KEY, { rules: S.withStaffL1(next) }); logActivity({ module: 'Administration', action: `Staffing roles & permissions: ${what}` }); };
  const l1Stored = saved && ((admin as any)[S.STAFF_ACCESS_KEY].rules as S.CrmRule[]).some(r => r.kind === 'level' && r.name === 'L1' && Object.values(r.rights || {}).every(v => v === 'Full'));
  React.useEffect(() => { if (canEdit && saved && !l1Stored) patchAdmin(S.STAFF_ACCESS_KEY, { rules: S.withStaffL1((admin as any)[S.STAFF_ACCESS_KEY].rules) }); }, [canEdit, saved, l1Stored]); // L1 is mandatory: store it so the database sees it too
  const upd = (i: number, p: Partial<S.CrmRule>, what: string) => save(rules.map((x, j) => j === i ? { ...x, ...p } : x), what);
  const setRight = (i: number, section: string, right: string) => upd(i, { rights: { ...rules[i].rights, [section]: right } }, `${rules[i].name}: ${section} = ${right}`);
  const setAll = (i: number, right: string) => right && upd(i, { rights: S.staffRuleRights(right) }, `${rules[i].name}: all pages = ${right}`);
  const toggleDuty = (i: number, d: string) => { const cur = rules[i].duties || []; upd(i, { duties: cur.includes(d) ? cur.filter(x => x !== d) : [...cur, d] }, `${rules[i].name}: duty ${d}`); };
  const setRole = (i: number, role: string) => upd(i, { role, duties: S.STAFF_ROLE_DUTIES[role] || [], push: role === 'L3', scope: role === 'L4' || role === 'L5' ? 'assigned' : 'all' }, `${rules[i].name}: role = ${role}`);
  const remove = (i: number) => save(rules.filter((_, j) => j !== i), `removed ${rules[i].name}`);
  const addRow = () => save([...rules, { kind: 'designation', name: designations.find(d => !rules.some(r => r.name === d)) || '', role: '', scope: 'all', push: false, duties: [], rights: S.staffRuleRights('View') }], 'added a row (view only)');
  const recommended = () => { if (saved && !window.confirm('Replace the current Staffing rows with the recommended setup? You can change anything afterwards.')) return; save(S.STAFF_RECOMMENDED(), 'applied the recommended setup'); };
  const sel = 'text-xs font-medium rounded-full px-2 py-1 border-0 disabled:opacity-70 focus:outline-none focus:ring-2 focus:ring-brand-400';
  const tone = (r: string) => r === 'Full' ? 'bg-emerald-100 text-emerald-700' : r === 'Edit' ? 'bg-sky-100 text-sky-700' : r === 'View' ? 'bg-slate-100 text-slate-600' : 'bg-slate-50 text-slate-400';
  const field = 'text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white disabled:opacity-60';
  const roleTone: Record<string, string> = { L1: 'bg-violet-100 text-violet-700', L2: 'bg-indigo-100 text-indigo-700', L3: 'bg-sky-100 text-sky-700', L4: 'bg-emerald-100 text-emerald-700', L5: 'bg-amber-100 text-amber-700', BD: 'bg-pink-100 text-pink-700', ACC: 'bg-teal-100 text-teal-700', HRM: 'bg-slate-200 text-slate-700' };
  return (
    <S.Card className="p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
        <div><div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Staffing roles &amp; permissions</div>
          <div className="text-xs text-slate-400 mt-0.5">Who can use Staffing, which clients they see, what they can do on each page and what they are responsible for. Super Admin always has full rights. L1 is mandatory and always has full rights; every other level is optional.</div></div>
        {canEdit && <div className="flex gap-2"><button onClick={recommended} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600">Use recommended setup</button><button onClick={addRow} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50">+ Add a row</button></div>}
      </div>

      <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 my-3">
        <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">The staffing ladder (top to bottom)</div>
        <div className="grid md:grid-cols-5 gap-2">{S.STAFF_ROLES.slice(0, 5).map((r, i) => <div key={r.id} className="rounded-lg bg-white border border-slate-200 p-2"><div className="flex items-center gap-1.5 mb-1"><span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${roleTone[r.id]}`}>{r.short}</span><span className="text-xs font-medium text-slate-700">{r.label}</span></div><div className="text-[10.5px] text-slate-400 leading-snug">{r.what}</div>{i < 4 && <div className="text-[10px] text-slate-300 mt-1">reports to ↑ {S.STAFF_ROLES[i + 1].label}</div>}</div>)}</div>
        <div className="grid md:grid-cols-3 gap-2 mt-2">{S.STAFF_ROLES.slice(5).map(r => <div key={r.id} className="rounded-lg bg-white border border-dashed border-slate-300 p-2"><div className="flex items-center gap-1.5 mb-1"><span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${roleTone[r.id]}`}>{r.short}</span><span className="text-xs font-medium text-slate-700">{r.label}</span></div><div className="text-[10.5px] text-slate-400 leading-snug">{r.what}</div></div>)}</div>
      </div>
      {!saved && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-3">The table has not been saved yet, so only L1 (full) and L2 (view) can use Staffing. Click “Use recommended setup” to create the rows for every role, then adjust.</div>}

      <div className="space-y-3">
        {rules.map((r, i) => { const role = S.STAFF_ROLES.find(x => x.id === r.role); return (
          <div key={i} className={`rounded-xl border border-slate-200 bg-white overflow-hidden ${r.kind === 'level' && r.name === 'L1' ? 'pointer-events-none opacity-80' : ''}`}>
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-100">
              <select disabled={!canEdit} value={r.role || ''} onChange={e => setRole(i, e.target.value)} className={`${field} font-medium ${r.role ? roleTone[r.role] : ''}`}><option value="">Role…</option>{S.STAFF_ROLES.map(x => <option key={x.id} value={x.id}>{x.short} · {x.label}</option>)}</select>
              <span className="text-[11px] text-slate-400">applies to</span>
              <select disabled={!canEdit} value={r.kind} onChange={e => upd(i, { kind: e.target.value as any, name: e.target.value === 'level' ? 'L1' : (designations[0] || '') }, `${r.name}: match by ${e.target.value}`)} className={field}><option value="designation">designation</option><option value="level">hierarchy level</option></select>
              {r.kind === 'level'
                ? <select disabled={!canEdit} value={r.name} onChange={e => upd(i, { name: e.target.value }, `now applies to ${e.target.value}`)} className={field}>{S.HIERARCHY_LEVELS.map((l: string) => <option key={l}>{l}</option>)}</select>
                : <select disabled={!canEdit} value={r.name} onChange={e => upd(i, { name: e.target.value }, `now applies to ${e.target.value}`)} className={field}>{!designations.includes(r.name) && <option value={r.name}>{r.name || 'Pick a designation'} (not in your designation list)</option>}{designations.map(d => <option key={d}>{d}</option>)}</select>}
              <span className="text-[11px] text-slate-400 ml-2">sees</span>
              <select disabled={!canEdit} value={r.scope || 'all'} onChange={e => upd(i, { scope: e.target.value as any }, `${r.name}: scope = ${e.target.value}`)} className={field}><option value="all">all clients</option><option value="assigned">only assigned clients</option></select>
              <span className="ml-auto flex items-center gap-2"><select disabled={!canEdit} value="" onChange={e => setAll(i, e.target.value)} className={field}><option value="">Set all pages…</option>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select>{canEdit && <button onClick={() => remove(i)} className="text-xs text-slate-400 hover:text-red-600">Remove</button>}</span>
            </div>
            <div className="px-3 py-3">
              {role && <div className="text-[11px] text-slate-400 mb-2">{role.what}</div>}
              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2 mb-3">{S.STAFF_SECTIONS.map(x => { const v = r.rights?.[x.id] || 'None'; return <label key={x.id} className="block"><span className="block text-[10.5px] text-slate-400 mb-0.5">{x.label}</span><select disabled={!canEdit} value={v} onChange={e => setRight(i, x.id, e.target.value)} className={`${sel} ${tone(v)} w-full`}>{S.CRM_RIGHTS.map(c => <option key={c} value={c}>{c}</option>)}</select></label>; })}</div>
              <div className="text-[10.5px] text-slate-400 mb-1">Responsibilities (used as the default on each client's process flow)</div>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">{S.STAFF_DUTIES.map(d => <label key={d.id} className="flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" disabled={!canEdit} checked={(r.duties || []).includes(d.id)} onChange={() => toggleDuty(i, d.id)} />{d.label}</label>)}</div>
              {(r.role === 'L3' || r.push) && <div className="text-[11px] text-sky-700 mt-2">In-charge: confirms the visit schedule and reviews statutory filings.</div>}
              {(r.scope === 'assigned') && <div className="text-[11px] text-amber-700 mt-1">Sees only clients where they are the account owner or are named on the client's process flow.</div>}
            </div>
          </div>); })}
        {!rules.length && <div className="text-center text-xs text-slate-400 py-6">Nobody but Super Admin can use Staffing. Use the recommended setup or add a row.</div>}
      </div>
      <div className="text-[11px] text-slate-400 mt-3 leading-relaxed">If someone matches more than one row they get the higher right on each page. Rights: None hides the page; View reads; Edit adds and changes; Full also deletes. Margin is shown only to L1 and the Accounts designation. Client Report remarks: each of L4, L3 and L2 writes their own part and L1 acknowledges. The database enforces View and Edit; “only assigned clients” and deleting one record are enforced in the app. Add the designation names (Site Supervisor, Key Accounts Officer, Staffing In-charge, Operations Manager, HRM) under Designations if they are missing.</div>
    </S.Card>
  );
}

// Ping channel access (Roles & Permissions tab): who can see and who can post in the three common channels.
// A channel with no saved list keeps its default; once you customise it, only the rows below (plus Super Admin) get in.
function PingAccessCard({ canEdit }: { canEdit: boolean }){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const people = (admin.users || []).filter((u: any) => u.type !== 'Client' && u.status === 'Active' && u.email);
  const designations: string[] = S.designationsList(admin);
  const field = 'text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white disabled:opacity-60';
  const set = (id: string, next: S.PingRule[] | null, what: string) => {
    patchAdmin(S.PING_ACCESS_KEY, (cur: any) => { const ch = { ...((cur && cur.channels) || {}) }; if (next === null) delete ch[id]; else ch[id] = next; return { channels: ch }; });
    logActivity({ module: 'Administration', action: `Ping channel access (${S.PING_COMMON.find(c => c.id === id)?.name}): ${what}` });
  };
  const blank = (): S.PingRule => ({ kind: 'designation', name: designations[0] || '', right: 'Post' });
  const defaultText: Record<string, string> = { [S.TEAM_CHANNEL_ID]: 'Everyone on staff can see and post.', __staffing__: 'Operations Manager, Staffing In-charge, Key Accounts Officer, Site Supervisor, HRM and Accounts can see and post.', __bd__: 'BD, HRM and Accounts can see and post.' };
  return (
    <S.Card className="p-4">
      <div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="shield" className="w-4 h-4 text-slate-400"/> Ping channels: who can see and post</div>
      <div className="text-xs text-slate-400 mt-0.5 mb-3">Pick people by designation, level or name for each channel. “Can post” also lets them read; “View only” lets them read but not write. Super Admin always has full access.</div>
      <div className="space-y-4">
        {S.PING_COMMON.map(ch => { const rules = S.pingRulesOf(admin, ch.id); const members = S.pingMembers(ch.id, admin); return (
          <div key={ch.id} className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-slate-50 border-b border-slate-100">
              <span className="font-medium text-sm text-slate-800">{ch.name}</span>
              <span className={`text-[10px] px-2 py-0.5 rounded-full ${rules ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-600'}`}>{rules ? 'Custom list' : 'Default'}</span>
              <span className="text-[11px] text-slate-400">{members.length} member{members.length === 1 ? '' : 's'}</span>
              {canEdit && <span className="ml-auto flex gap-2">
                {rules && <button onClick={() => window.confirm(`Go back to the default for ${ch.name}?`) && set(ch.id, null, 'reset to default')} className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-white">Reset to default</button>}
                <button onClick={() => set(ch.id, [...(rules || []), blank()], 'added a row')} className="text-xs px-2.5 py-1 rounded-lg bg-brand-500 text-white hover:bg-brand-600">{rules ? '+ Add a row' : 'Customise'}</button>
              </span>}
            </div>
            <div className="px-3 py-3">
              {!rules && <div className="text-xs text-slate-500 mb-2">Default: {defaultText[ch.id]}</div>}
              {rules && !rules.length && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-2">Nobody except Super Admin can open this channel. Add a row.</div>}
              {rules && rules.map((r, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 mb-2">
                  <select disabled={!canEdit} value={r.kind} onChange={e => { const k = e.target.value as any; set(ch.id, rules.map((x, j) => j === i ? { ...x, kind: k, name: k === 'level' ? S.HIERARCHY_LEVELS[0] : k === 'person' ? (people[0]?.email || '') : (designations[0] || '') } : x), `row ${i + 1} by ${k}`); }} className={field}><option value="designation">Designation</option><option value="level">Level</option><option value="person">Person</option></select>
                  {r.kind === 'level'
                    ? <select disabled={!canEdit} value={r.name} onChange={e => set(ch.id, rules.map((x, j) => j === i ? { ...x, name: e.target.value } : x), `row ${i + 1} = ${e.target.value}`)} className={field}>{S.HIERARCHY_LEVELS.map((l: string) => <option key={l}>{l}</option>)}</select>
                    : r.kind === 'person'
                      ? <select disabled={!canEdit} value={r.name} onChange={e => set(ch.id, rules.map((x, j) => j === i ? { ...x, name: e.target.value } : x), `row ${i + 1} = ${e.target.value}`)} className={field}>{people.map((u: any) => <option key={u.email} value={u.email}>{u.name}</option>)}</select>
                      : <select disabled={!canEdit} value={r.name} onChange={e => set(ch.id, rules.map((x, j) => j === i ? { ...x, name: e.target.value } : x), `row ${i + 1} = ${e.target.value}`)} className={field}>{!designations.includes(r.name) && <option value={r.name}>{r.name || 'Pick a designation'}</option>}{designations.map(d => <option key={d}>{d}</option>)}</select>}
                  <select disabled={!canEdit} value={r.right} onChange={e => set(ch.id, rules.map((x, j) => j === i ? { ...x, right: e.target.value as any } : x), `row ${i + 1}: ${e.target.value}`)} className={`${field} font-medium ${r.right === 'Post' ? 'text-emerald-700' : 'text-slate-600'}`}><option value="Post">Can post</option><option value="View">View only</option></select>
                  {canEdit && <button onClick={() => set(ch.id, rules.filter((_, j) => j !== i), `removed row ${i + 1}`)} className="text-slate-400 hover:text-red-500 text-sm px-1" title="Remove">✕</button>}
                </div>))}
              <div className="flex flex-wrap gap-1 mt-1">{members.slice(0, 24).map((u: any) => <span key={u.name} className={`text-[10.5px] px-2 py-0.5 rounded-full ${S.pingRightUser(ch.id, u, admin) === 'Post' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{u.name}{S.pingRightUser(ch.id, u, admin) === 'View' ? ' (view)' : ''}</span>)}{members.length > 24 && <span className="text-[10.5px] text-slate-400 px-1">+{members.length - 24} more</span>}</div>
            </div>
          </div>); })}
      </div>
      <div className="text-[11px] text-slate-400 mt-3 leading-relaxed">If someone matches more than one row they get the higher right. Client channels under Team PMS follow each project's team in Project Master. Each Staffing client has its own channel under Team Staffing, created automatically with the client: it follows the Team Staffing list above, limited to the clients a person is assigned to. These rules are applied by the app, not the database.</div>
    </S.Card>
  );
}

// Clients' Feedback access (Roles & Permissions tab): choose, per person, who can View, Comment and Edit
// the Clients' Feedback page. Edit implies Comment implies View. With no override a person gets their
// permission level's default (S.FEEDBACK_LEVEL_DEFAULTS); a Super Admin always has all three.
function FeedbackAccessCard({ canEdit }: { canEdit: boolean }){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const people = (admin.users || []).filter((u: any) => u.type !== 'Client' && u.status === 'Active');
  const keyOf = (u: any) => (u.email || '').toLowerCase();
  const effective = (u: any) => S.feedbackCapsFor(u.email, admin);
  const custom = (u: any) => !!admin?.feedbackAccess?.[keyOf(u)];
  const setCaps = (u: any, next: any) => {
    if (!canEdit) return;
    const caps = S.normalizeFeedbackCaps(next);
    patchAdmin('feedbackAccess', (cur: any) => ({ ...(cur || {}), [keyOf(u)]: caps }));
    logActivity({ module: 'Roles & Permissions', action: `Set Clients' Feedback access for ${u.name || u.email}: view ${caps.view ? 'yes' : 'no'}, comment ${caps.comment ? 'yes' : 'no'}, edit ${caps.edit ? 'yes' : 'no'}` });
  };
  const toggle = (u: any, which: 'view' | 'comment' | 'edit') => {
    const c = effective(u);
    const on = !c[which];
    if (which === 'view') setCaps(u, on ? { ...c, view: true } : { view: false, comment: false, edit: false });
    else if (which === 'comment') setCaps(u, on ? { ...c, view: true, comment: true } : { ...c, comment: false, edit: false });
    else setCaps(u, on ? { view: true, comment: true, edit: true } : { ...c, edit: false });
  };
  const resetOne = (u: any) => {
    if (!canEdit) return;
    patchAdmin('feedbackAccess', (cur: any) => { const cp = { ...(cur || {}) }; delete cp[keyOf(u)]; return cp; });
    logActivity({ module: 'Roles & Permissions', action: `Reset Clients' Feedback access for ${u.name || u.email} to the default for their level` });
  };
  const resetAll = () => {
    if (!canEdit) return;
    if (!window.confirm("Reset everyone's Clients' Feedback access to the defaults for their permission level?")) return;
    patchAdmin('feedbackAccess', () => ({}));
    logActivity({ module: 'Roles & Permissions', action: "Reset all Clients' Feedback access to level defaults" });
  };
  const box = (u: any, which: 'view' | 'comment' | 'edit') => {
    const locked = S.effectivePermissionLevel(u, admin) === 'Super Admin';
    return (
      <input type="checkbox" className="w-5 h-5 accent-brand-600 disabled:opacity-50" checked={!!effective(u)[which]} disabled={!canEdit || locked}
        onChange={() => toggle(u, which)} aria-label={`${u.name || u.email}: ${which}`} />
    );
  };
  return (
    <S.Card className="p-4">
      <div className="flex justify-between items-start gap-3 flex-wrap mb-1">
        <div className="font-semibold text-slate-800 flex items-center gap-2"><S.Icon name="issues" className="w-4 h-4 text-slate-400"/> Clients' Feedback access</div>
        {canEdit && <button onClick={resetAll} className="text-xs px-3 py-2 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 whitespace-nowrap">Reset all to level defaults</button>}
      </div>
      <div className="text-xs text-slate-500 mb-3 max-w-3xl">Choose who can <b>view</b> Clients' Feedback (ratings, comments, history), who can <b>comment</b> (per-question comments, remarks, action items, amendments) and who can <b>edit</b> (record ratings, save and lock, create issues, escalate to the Risk Register). Edit includes Comment, and Comment includes View. Someone with no View access does not see the menu item at all. Super Admins always have full access. Defaults: Admin = all three, Manager = view and comment, Officer = none.</div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[620px]">
          <thead><tr><S.Th>Person</S.Th><S.Th>Designation</S.Th><S.Th>Level</S.Th><S.Th>View</S.Th><S.Th>Comment</S.Th><S.Th>Edit</S.Th><S.Th>Setting</S.Th></tr></thead>
          <tbody>
            {people.map((u: any) => (
              <tr key={u.email} className="border-t border-slate-100">
                <S.Td className="font-medium">{u.name || u.email}</S.Td>
                <S.Td className="text-slate-500">{u.designation || '—'}</S.Td>
                <S.Td className="text-slate-500">{S.effectivePermissionLevel(u, admin) || '—'}</S.Td>
                <S.Td>{box(u, 'view')}</S.Td>
                <S.Td>{box(u, 'comment')}</S.Td>
                <S.Td>{box(u, 'edit')}</S.Td>
                <S.Td>
                  {S.effectivePermissionLevel(u, admin) === 'Super Admin' ? <S.Badge cls="bg-emerald-100 text-emerald-700">Always full</S.Badge>
                    : custom(u) ? <span className="flex items-center gap-2"><S.Badge cls="bg-amber-100 text-amber-700">Custom</S.Badge>{canEdit && <button onClick={() => resetOne(u)} className="text-xs text-brand-600 hover:underline">Reset</button>}</span>
                    : <S.Badge cls="bg-slate-100 text-slate-500">Level default</S.Badge>}
                </S.Td>
              </tr>
            ))}
            {people.length === 0 && <tr><S.Td colSpan={7} className="text-slate-400">No active staff accounts yet.</S.Td></tr>}
          </tbody>
        </table>
      </div>
      {!canEdit && <div className="text-xs text-amber-700 mt-3">View-only: only a Super Admin can change these settings.</div>}
    </S.Card>
  );
}

// Temporary password: 14 random characters from a CSPRNG (no ambiguous 0/O/1/l/I). Shown to the admin
// once, never stored in admin_data -- the account is forced to set its own password on first sign-in.
// The `name` argument is kept only so existing call sites don't change; it is deliberately ignored.
const defaultPasswordFor = (_name?: string) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const buf = new Uint32Array(14);
  crypto.getRandomValues(buf);
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
};

function UsersPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { projects } = React.useContext(S.ProjectsDataContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  // Department Master is the single source of truth for department names (same list Project
  // Settings -> Masters -> Department Master edits) -- if a teammate already has a dept value from
  // before this list existed, or one outside the master list, it's kept as a selectable option too.
  const DEPT_OPTS = (settings.departments && settings.departments.length) ? settings.departments : S.DEFAULT_PROJECT_SETTINGS.departments;
  const deptOptsFor = (current: string) => (current && !DEPT_OPTS.includes(current)) ? [...DEPT_OPTS, current] : DEPT_OPTS;
  const logUser = (action: string) => logActivity({ module:'Administration', action });
  // Derived from the actual Administration capability (configurable in Roles & Permissions), not a
  // hardcoded role==='admin' shortcut -- by default Admin permission level is 'View' on Administration
  // (browse only) and Super Admin is 'Full', so only Super Admin can manage users out of the box. A
  // Super Admin can grant Admin-level staff Edit (or Full) on Administration if they want them to
  // manage users too.
  const canEditUsers = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  // Custom permission-level override — bypasses the standard designation -> level mapping for one
  // specific account (e.g. an Associate, normally Officer level, manually bumped to Admin). This is
  // deliberately a harder gate than canEditUsers: it's the one control in the app that can hand out
  // Super Admin rights outright, so only an actual Super Admin (not just anyone with Edit on
  // Administration) may touch it.
  const iAmSuperAdmin = S.isSuperAdmin(email, admin);
  // addMode drives the two-step "+ Add User" flow: null (closed) -> 'menu' (choose Teammate vs
  // Client) -> 'teammate' or 'client' (the actual form). Teammate keeps the original single-step
  // form/behavior untouched; Client is new (see addClient below).
  const [addMode, setAddMode] = useState<null|'menu'|'teammate'|'client'>(null);
  const [draft, setDraft] = useState<any>({ name:'', email:'', designation:'Associate', level:S.DEFAULT_HIERARCHY_LEVEL['Associate'], dept:'', capacity:'40h/wk', password: defaultPasswordFor('') });
  const [levelTouched, setLevelTouched] = useState(false); // true once the admin manually picks a level, so we stop re-defaulting it as the designation changes
  const [pwTouched, setPwTouched] = useState(false); // true once the admin manually edits the password field, so we stop overwriting it as the name changes
  const [clientDraft, setClientDraft] = useState<any>({ name:'', email:'', projectId:'', password: defaultPasswordFor('') });
  const [clientPwTouched, setClientPwTouched] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [resetFor, setResetFor] = useState<any>(null); // { user, password }
  // Set once a reset has actually gone through, so the admin gets a clear on-screen confirmation --
  // previously the panel just silently closed on success (same as every other action here), which
  // reads as "nothing happened" / "reset password isn't working" when there's no toast system in
  // this app to surface a transient success message instead.
  const [resetDone, setResetDone] = useState<any>(null); // { name, email, password } | null
  const [editingId, setEditingId] = useState<string|null>(null); // id of the user row currently being edited (Name/Email)
  const [editDraft, setEditDraft] = useState<any>({ name:'', email:'' });
  const [busy, setBusy] = useState<string|null>(null); // user id currently mid-action
  const [err, setErr] = useState('');

  const setDraftName = (name: string) => setDraft(d => ({ ...d, name }));
  const setClientDraftName = (name: string) => setClientDraft(d => ({ ...d, name }));

  const addUser = async () => {
    if(!canEditUsers) return;
    setErr('');
    const name = draft.name.trim(), email = draft.email.trim();
    if(!name || !email || !draft.password || draft.password.length<8) { setErr('Name, email and an 8+ character password are required.'); return; }
    if(admin.users.some((u:any)=>u.email.toLowerCase()===email.toLowerCase())) { setErr('A user with that email already exists.'); return; }
    setBusy('adding');
    try {
      await db.createUserAccount(email, draft.password, name);
      patchAdmin('users', (us:any[]) => [...us, { id:S.uid('USR'), name, email, designation:draft.designation, level:draft.level||S.designationHierarchyLevel(draft.designation, admin)||'L9', dept:draft.dept||'', capacity:draft.capacity||'40h/wk', status:'Active', joined: S.TODAY_ISO}]);
      logUser(`Added teammate "${name}" (${email}, ${draft.designation})`);
      setDraft({ name:'', email:'', designation:'Associate', level:S.DEFAULT_HIERARCHY_LEVEL['Associate'], dept:'', capacity:'40h/wk', password: defaultPasswordFor('') }); setPwTouched(false); setLevelTouched(false); setAddMode(null);
    } catch(e:any) { setErr(e.message || 'Could not create the login.'); }
    setBusy(null);
  };
  // A Client-type login is hard-restricted (see deriveRole/CLIENT_NAV in shared.tsx and the route
  // table in App.tsx's Shell) to the Client Portal + Project Structure for exactly ONE tagged
  // project — no designation/permission level, since it never touches the staff permission ladder.
  const addClient = async () => {
    if(!canEditUsers) return;
    setErr('');
    const name = clientDraft.name.trim(), email = clientDraft.email.trim();
    if(!name || !email || !clientDraft.projectId) { setErr('Name, email and a project are required.'); return; }
    if(!clientDraft.password || clientDraft.password.length<8) { setErr('An 8+ character password is required.'); return; }
    if(admin.users.some((u:any)=>u.email.toLowerCase()===email.toLowerCase())) { setErr('A user with that email already exists.'); return; }
    setBusy('adding');
    try {
      await db.createUserAccount(email, clientDraft.password, name);
      patchAdmin('users', (us:any[]) => [...us, { id:S.uid('USR'), name, email, type:'Client', project:clientDraft.projectId, status:'Active', joined: S.TODAY_ISO}]);
      logUser(`Added client login "${name}" (${email})`);
      setClientDraft({ name:'', email:'', projectId:'', password: defaultPasswordFor('') }); setClientPwTouched(false); setAddMode(null);
    } catch(e:any) { setErr(e.message || 'Could not create the login.'); }
    setBusy(null);
  };
  const setDesignation = (id, designation) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,designation}:u)); const u=admin.users.find((x:any)=>x.id===id); logUser(`Changed ${u?.name||id}'s designation to "${designation}"`); };
  const setHierarchyLevel = (id, level) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,level}:u)); const u=admin.users.find((x:any)=>x.id===id); logUser(`Changed ${u?.name||id}'s hierarchy level to "${level}"`); };
  // Department and Weekly Capacity -- moved here from the old Team Management roster (see
  // S.computeTeamRoster) so a person's identity/attributes live in exactly one place; edited inline
  // in the Team table below, same onBlur pattern Team Management's own inline fields already used.
  const setDept = (id, dept) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,dept}:u)); };
  const setCapacity = (id, capacity) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,capacity}:u)); const u=admin.users.find((x:any)=>x.id===id); logUser(`Updated ${u?.name||id}'s weekly capacity to "${capacity}"`); };
  // '' clears the override (back to the standard designation -> level mapping); any PERMISSION_LEVELS
  // value pins that account to that level regardless of designation.
  const setPermissionOverride = (id, level) => { if(!iAmSuperAdmin) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,permissionOverride:level||null}:u)); const u=admin.users.find((x:any)=>x.id===id); logUser(`${level?`Set custom permission override "${level}"`:'Cleared custom permission override'} for ${u?.name||id}`); };
  const setClientProject = (id, projectId) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(u=>u.id===id?{...u,project:projectId}:u)); };
  const approveUser = (u:any) => { if(!canEditUsers) return; patchAdmin('users', (us:any[]) => us.map(x=>x.id===u.id?{...x,status:'Active'}:x)); logUser(`Approved pending signup for "${u.name}"`); };
  const toggleSuspend = async (u:any) => {
    if(!canEditUsers) return;
    setErr(''); setBusy(u.id);
    try {
      await db.setUserBanned(u.email, u.status==='Active');
      patchAdmin('users', (us:any[]) => us.map(x=>x.id===u.id?{...x,status:x.status==='Active'?'Suspended':'Active'}:x));
      logUser(`${u.status==='Active'?'Deactivated':'Reactivated'} "${u.name}"`);
    } catch(e:any) { setErr(e.message || 'Could not update that account.'); }
    setBusy(null);
  };
  const removeUser = async (u:any) => {
    if(!canEditUsers) return;
    setErr(''); setBusy(u.id);
    try {
      await db.deleteUserAccount(u.email);
      patchAdmin('users', (us:any[]) => us.filter(x=>x.id!==u.id));
      logUser(`Removed login "${u.name}" (${u.email})`);
      setConfirmRemove(null);
    } catch(e:any) { setErr(e.message || 'Could not remove that account.'); }
    setBusy(null);
  };
  const doReset = async () => {
    if(!canEditUsers || !resetFor) return;
    setErr(''); setBusy(resetFor.user.id);
    try {
      await db.resetUserPassword(resetFor.user.email, resetFor.password);
            logUser(`Reset password for "${resetFor.user.name}"`);
      setResetDone({ name: resetFor.user.name, email: resetFor.user.email, password: resetFor.password });
      setResetFor(null);
    }
    catch(e:any) { setErr(e.message || 'Could not reset that password.'); }
    setBusy(null);
  };
  const startEdit = (u:any) => { if(!canEditUsers) return; setErr(''); setEditingId(u.id); setEditDraft({ name:u.name, email:u.email }); };
  const cancelEdit = () => { setEditingId(null); setErr(''); };
  const saveEdit = async (u:any) => {
    if(!canEditUsers) return;
    const name = editDraft.name.trim(), email = editDraft.email.trim();
    if(!name || !email) { setErr('Name and email are required.'); return; }
    if(admin.users.some((x:any)=>x.id!==u.id && x.email.toLowerCase()===email.toLowerCase())) { setErr('A user with that email already exists.'); return; }
    setErr(''); setBusy(u.id);
    try {
      // Email is the Supabase Auth sign-in identifier, so any change has to go through the edge
      // function (service role key) to keep the login and the profile record in sync; Name alone
      // could be a local-only patch, but routing both through the same call keeps this simple.
      await db.updateUserProfile(u.email, { name, email });
      patchAdmin('users', (us:any[]) => us.map(x=>x.id===u.id?{...x,name,email}:x));
      logUser(`Edited user "${u.name}" -> name "${name}", email "${email}"`);
      setEditingId(null);
    } catch(e:any) { setErr(e.message || 'Could not update that user.'); }
    setBusy(null);
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-3 gap-3 flex-wrap">
        <div className="text-sm text-slate-500 max-w-2xl">Everyone who can sign in, their designation and derived permission level. Deactivate blocks sign-in but keeps the record; Remove deletes the login entirely. Password shows the last one set here — if someone signs in and changes it themselves afterward, this won't reflect that.</div>
        {canEditUsers && <button onClick={()=>setAddMode(m=>m?null:'menu')} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-2 whitespace-nowrap inline-flex items-center gap-1.5"><S.Icon name="userplus" className="w-3.5 h-3.5"/> Add User</button>}
      </div>

      {!canEditUsers && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">You have view-only access here — ask a Super Admin for Edit access on Administration to manage users.</div>}
      {err && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{err}</div>}

      {canEditUsers && addMode==='menu' && (
        <S.Card className="p-3 mb-3 border-2 border-dashed border-brand-300 bg-brand-50/30">
          <div className="text-xs text-slate-500 mb-2">What kind of user are you adding?</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button onClick={()=>setAddMode('teammate')} className="text-left border border-slate-200 hover:border-brand-400 bg-white rounded-lg px-3 py-2.5 transition-colors">
              <div className="text-sm font-medium text-slate-800 inline-flex items-center gap-1.5"><S.Icon name="userplus" className="w-3.5 h-3.5 text-brand-500"/> Add Teammate</div>
              <div className="text-xs text-slate-400 mt-0.5">Internal staff — designation, permission level and full app access.</div>
            </button>
            <button onClick={()=>setAddMode('client')} className="text-left border border-slate-200 hover:border-brand-400 bg-white rounded-lg px-3 py-2.5 transition-colors">
              <div className="text-sm font-medium text-slate-800 inline-flex items-center gap-1.5"><S.Icon name="building" className="w-3.5 h-3.5 text-brand-500"/> Add Client</div>
              <div className="text-xs text-slate-400 mt-0.5">External client, tagged to one project — Client Portal + Project Structure only, nothing else.</div>
            </button>
          </div>
        </S.Card>
      )}

      {addMode==='teammate' && (
        <S.Card className="p-3 mb-3 border-2 border-dashed border-brand-300 bg-brand-50/30">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5"><S.Icon name="userplus" className="w-3.5 h-3.5 text-brand-500"/> Add Teammate</div>
            <button onClick={()=>setAddMode('menu')} className="text-[11px] text-slate-400 hover:text-slate-600">Change type</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-8 gap-2 items-end">
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Name</label>
              <input autoComplete="off" value={draft.name} onChange={e=>setDraftName(e.target.value)} placeholder="Full name" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Email</label>
              <input autoComplete="off" value={draft.email} onChange={e=>setDraft(d=>({...d,email:e.target.value}))} placeholder="name@company.com" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Designation</label>
              <select value={draft.designation} onChange={e=>{ const designation=e.target.value; setDraft(d=>({...d,designation, level: levelTouched ? d.level : (S.designationHierarchyLevel(designation, admin)||d.level) })); }} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                {S.designationsList(admin).map(d=><option key={d}>{d}</option>)}
              </select></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Level</label>
              <select value={draft.level} onChange={e=>{setLevelTouched(true); setDraft(d=>({...d,level:e.target.value}));}} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                {S.HIERARCHY_LEVELS.map(l=><option key={l}>{l}</option>)}
              </select></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Department</label>
              <select value={draft.dept} onChange={e=>setDraft(d=>({...d,dept:e.target.value}))} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="">— Select —</option>
                {deptOptsFor(draft.dept).map(d=><option key={d} value={d}>{d}</option>)}
              </select></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Weekly Capacity</label>
              <input value={draft.capacity} onChange={e=>setDraft(d=>({...d,capacity:e.target.value}))} placeholder="e.g. 40h/wk" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Temporary Password</label>
              <div className="flex gap-1">
                <input autoComplete="new-password" value={draft.password} onChange={e=>{setPwTouched(true); setDraft(d=>({...d,password:e.target.value}));}} placeholder="8+ characters" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-0 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                <button type="button" title="Generate a new random password" aria-label="Reset password to default" onClick={()=>{setPwTouched(false); setDraft(d=>({...d,password:defaultPasswordFor(d.name)}));}} className="text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg px-2"><S.Icon name="refresh" className="w-3.5 h-3.5"/></button>
              </div></div>
            <div className="flex gap-1.5">
              <button onClick={addUser} disabled={busy==='adding'} className="flex-1 text-xs bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white rounded-lg px-3 py-2">{busy==='adding'?'Adding…':'Add'}</button>
              <button onClick={()=>{setAddMode(null);setErr('');}} className="flex-1 text-xs border border-slate-200 text-slate-500 rounded-lg px-3 py-2 hover:bg-slate-50">Cancel</button>
            </div>
          </div>
          <div className="text-[11px] text-slate-400 mt-2">They can sign in immediately with this email/password, and should change it after their first login.</div>
        </S.Card>
      )}

      {addMode==='client' && (
        <S.Card className="p-3 mb-3 border-2 border-dashed border-violet-300 bg-violet-50/30">
          <div className="flex items-center justify-between mb-2">
            <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5"><S.Icon name="building" className="w-3.5 h-3.5 text-violet-500"/> Add Client</div>
            <button onClick={()=>setAddMode('menu')} className="text-[11px] text-slate-400 hover:text-slate-600">Change type</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Name</label>
              <input autoComplete="off" value={clientDraft.name} onChange={e=>setClientDraftName(e.target.value)} placeholder="Client contact name" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"/></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Email</label>
              <input autoComplete="off" value={clientDraft.email} onChange={e=>setClientDraft(d=>({...d,email:e.target.value}))} placeholder="name@clientcompany.com" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"/></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Project</label>
              <select value={clientDraft.projectId} onChange={e=>setClientDraft(d=>({...d,projectId:e.target.value}))} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                <option value="">Select project…</option>
                {projects.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
            <div className="flex flex-col gap-1"><label className="text-[10px] text-slate-400">Temporary Password</label>
              <div className="flex gap-1">
                <input autoComplete="new-password" value={clientDraft.password} onChange={e=>{setClientPwTouched(true); setClientDraft(d=>({...d,password:e.target.value}));}} placeholder="8+ characters" className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm flex-1 min-w-0 focus:outline-none focus:ring-2 focus:ring-violet-500"/>
                <button type="button" title="Generate a new random password" aria-label="Reset password to default" onClick={()=>{setClientPwTouched(false); setClientDraft(d=>({...d,password:defaultPasswordFor(d.name)}));}} className="text-slate-400 hover:text-violet-600 hover:bg-violet-50 rounded-lg px-2"><S.Icon name="refresh" className="w-3.5 h-3.5"/></button>
              </div></div>
            <div className="flex gap-1.5">
              <button onClick={addClient} disabled={busy==='adding'} className="flex-1 text-xs bg-violet-500 hover:bg-violet-600 disabled:opacity-50 text-white rounded-lg px-3 py-2">{busy==='adding'?'Adding…':'Add'}</button>
              <button onClick={()=>{setAddMode(null);setErr('');}} className="flex-1 text-xs border border-slate-200 text-slate-500 rounded-lg px-3 py-2 hover:bg-slate-50">Cancel</button>
            </div>
          </div>
          <div className="text-[11px] text-slate-400 mt-2">This login is hard-restricted to the Client Portal and Project Structure for the selected project only — no other screen, and no edit access anywhere in the app.</div>
        </S.Card>
      )}

      {resetFor && (
        <S.Card className="p-3 mb-3 border-2 border-dashed border-amber-300 bg-amber-50/30">
          <div className="text-xs text-slate-600 mb-2">Reset password for <b>{resetFor.user.name}</b> ({resetFor.user.email})</div>
          <div className="flex gap-1.5 items-center flex-wrap">
            <div className="text-xs text-slate-500">New password will be:</div>
            <div className="text-sm font-mono font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">{resetFor.password}</div>
            <button onClick={doReset} disabled={busy===resetFor.user.id} className="text-xs bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white rounded-lg px-3 py-2 whitespace-nowrap">{busy===resetFor.user.id?'Resetting…':'Reset Password'}</button>
            <button onClick={()=>{setResetFor(null);setErr('');}} className="text-xs border border-slate-200 text-slate-500 rounded-lg px-3 py-2 hover:bg-slate-50 whitespace-nowrap">Cancel</button>
          </div>
          <div className="text-[11px] text-slate-400 mt-2">Always the first 4 letters of their name + "1234" — same rule new logins get. They'll be asked to set their own password on next sign-in.</div>
        </S.Card>
      )}

      {resetDone && (
        <S.Card className="p-3 mb-3 border-2 border-dashed border-emerald-300 bg-emerald-50/40">
          <div className="flex items-start gap-2">
            <S.Icon name="checkcircle" className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"/>
            <div className="text-xs text-slate-600 flex-1">
              <div className="font-medium text-emerald-700 mb-0.5">Password reset for {resetDone.name}</div>
              <div>New password: <b className="font-mono">{resetDone.password}</b> — share this with them directly. They'll be asked to set their own password the next time they sign in with it.</div>
            </div>
            <button onClick={()=>setResetDone(null)} className="text-xs border border-emerald-200 text-emerald-700 rounded-lg px-3 py-1.5 hover:bg-emerald-100 whitespace-nowrap">Done</button>
          </div>
        </S.Card>
      )}

      {(() => {
        // Actions cell is identical for both Team and Client rows — shared here so the two tables
        // below don't have to duplicate the edit/reset/suspend/remove logic.
        const ActionsCell = ({u}:any) => {
          const isEditing = editingId===u.id;
          return isEditing ? (
            <div className="flex items-center gap-1 whitespace-nowrap">
              <button onClick={()=>saveEdit(u)} disabled={busy===u.id} className="text-xs text-white bg-brand-500 hover:bg-brand-600 disabled:opacity-50 rounded px-2 py-1">{busy===u.id?'Saving…':'Save'}</button>
              <button onClick={cancelEdit} disabled={busy===u.id} className="text-xs text-slate-400 hover:text-slate-600 px-1">Cancel</button>
            </div>
          ) : (
            <div className="flex items-center gap-1 whitespace-nowrap">
              {canEditUsers && u.status==='Pending Approval' && (
                <button onClick={()=>approveUser(u)} title="Approve this sign-up" disabled={busy===u.id} className="text-xs text-white bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 rounded px-2 py-1 inline-flex items-center gap-1"><S.Icon name="checkcircle" className="w-3.5 h-3.5"/> Approve</button>
              )}
              {canEditUsers && (
                <>
                  <button onClick={()=>startEdit(u)} title="Edit name/email" aria-label={`Edit name/email for ${u.name}`} disabled={busy===u.id} className="text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded px-1.5 py-1 disabled:opacity-40">
                    <S.Icon name="edit" className="w-3.5 h-3.5"/>
                  </button>
                  <button onClick={()=>{setErr('');setResetFor({user:u,password:defaultPasswordFor(u.name)});}} title="Reset password" aria-label={`Reset password for ${u.name}`} disabled={busy===u.id} className="text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded px-1.5 py-1 disabled:opacity-40">
                    <S.Icon name="lock" className="w-3.5 h-3.5"/>
                  </button>
                  <button onClick={()=>toggleSuspend(u)} title={u.status==='Active'?'Deactivate user':'Reactivate user'} aria-label={`${u.status==='Active'?'Deactivate':'Reactivate'} ${u.name}`} disabled={busy===u.id} className="text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded px-1.5 py-1 disabled:opacity-40">
                    <S.Icon name={u.status==='Active'?'ban':'checkcircle'} className="w-3.5 h-3.5"/>
                  </button>
                  {confirmRemove===u.id ? (
                    <span className="inline-flex items-center gap-1">
                      <button onClick={()=>removeUser(u)} disabled={busy===u.id} className="text-xs text-white bg-red-500 hover:bg-red-600 disabled:opacity-50 rounded px-2 py-1">{busy===u.id?'Removing…':'Confirm'}</button>
                      <button onClick={()=>setConfirmRemove(null)} className="text-xs text-slate-400 hover:text-slate-600 px-1">Cancel</button>
                    </span>
                  ) : (
                    <button onClick={()=>{setErr('');setConfirmRemove(u.id);}} title="Remove user" aria-label={`Remove ${u.name}`} disabled={busy===u.id} className="text-slate-400 hover:text-red-600 hover:bg-red-50 rounded px-1.5 py-1 disabled:opacity-40"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>
                  )}
                </>
              )}
              {!canEditUsers && <span className="text-xs text-slate-300">—</span>}
            </div>
          );
        };
        const NameEmailCells = ({u}:any) => {
          const isEditing = editingId===u.id;
          return (<>
            <S.Td className="font-medium whitespace-nowrap">
              {isEditing
                ? <input autoFocus autoComplete="off" value={editDraft.name} onChange={e=>setEditDraft(d=>({...d,name:e.target.value}))} className="border border-slate-200 rounded-lg px-2 py-1 text-sm w-full min-w-[8rem] focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                : u.name}
            </S.Td>
            <S.Td className="text-slate-500 whitespace-nowrap">
              {isEditing
                ? <input type="email" autoComplete="off" value={editDraft.email} onChange={e=>setEditDraft(d=>({...d,email:e.target.value}))} className="border border-slate-200 rounded-lg px-2 py-1 text-sm w-full min-w-[10rem] focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                : u.email}
            </S.Td>
          </>);
        };
        const StatusCell = ({u}:any) => (
          u.status==='Active' ? <S.Badge cls="bg-emerald-100 text-emerald-700">Active</S.Badge>
            : u.status==='Pending Approval' ? <S.Badge cls="bg-amber-100 text-amber-700">Pending Approval</S.Badge>
            : <S.Badge cls="bg-slate-200 text-slate-600">Deactivated</S.Badge>
        );
        const rowCls = (u:any, isEditing:boolean) => u.status==='Suspended'?'bg-slate-50/60 opacity-70':u.status==='Pending Approval'?'bg-amber-50/40':isEditing?'bg-brand-50/30':'';

        const teamUsers = admin.users.filter((u:any)=>u.type!=='Client');
        const clientUsers = admin.users.filter((u:any)=>u.type==='Client');

        return (<>
          {/* Team — internal staff with a designation and derived permission level */}
          <div className="flex items-center gap-2 mb-2 mt-1">
            <S.Icon name="team" className="w-4 h-4 text-brand-600"/>
            <span className="text-sm font-semibold text-slate-700">Team</span>
            <S.Badge cls="bg-brand-50 text-brand-700">{teamUsers.length}</S.Badge>
          </div>
          <S.Card className="overflow-hidden mb-6">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr><S.Th>Name</S.Th><S.Th>Email</S.Th><S.Th>Designation</S.Th><S.Th>Permission Level</S.Th><S.Th>Hierarchy Level</S.Th><S.Th>Department</S.Th><S.Th>Weekly Capacity</S.Th><S.Th>Status</S.Th><S.Th>Joined</S.Th><S.Th>Actions</S.Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamUsers.map((u:any)=>{
                  const isEditing = editingId===u.id;
                  return (
                  <tr key={u.id} className={rowCls(u, isEditing)}>
                    {NameEmailCells({u})}
                    <S.Td>
                      {canEditUsers ? (
                        <select value={u.designation} onChange={e=>setDesignation(u.id, e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500">
                          {S.designationsList(admin).map(d=><option key={d}>{d}</option>)}
                        </select>
                      ) : u.designation}
                    </S.Td>
                    <S.Td>
                      {/* Standard result (from designation) always shown; a Super Admin can additionally
                          pin this account to a specific level regardless of designation via the small
                          "Custom" selector underneath — bypassing the standard rule entirely. */}
                      <S.Badge cls={u.permissionOverride ? 'bg-amber-50 text-amber-700' : 'bg-brand-50 text-brand-700'}>{admin.designationLevel[u.designation]||'—'}{u.permissionOverride && ` → ${u.permissionOverride}`}</S.Badge>
                      {iAmSuperAdmin && (
                        <select value={u.permissionOverride||''} onChange={e=>setPermissionOverride(u.id, e.target.value)} title="Custom override — bypasses the standard designation-based rule for this account only" aria-label={`Custom permission override for ${u.name}`} className="block mt-1 border border-amber-200 bg-amber-50/40 rounded px-1.5 py-0.5 text-[10px] focus:outline-none focus:ring-1 focus:ring-amber-400">
                          <option value="">Custom: none (use default)</option>
                          {S.PERMISSION_LEVELS.map(l=><option key={l} value={l}>Custom: {l}</option>)}
                        </select>
                      )}
                    </S.Td>
                    <S.Td>
                      {canEditUsers ? (
                        <select value={u.level||''} onChange={e=>setHierarchyLevel(u.id, e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500">
                          <option value="">—</option>
                          {S.HIERARCHY_LEVELS.map(l=><option key={l}>{l}</option>)}
                        </select>
                      ) : <S.Badge cls="bg-violet-50 text-violet-700">{u.level||'—'}</S.Badge>}
                    </S.Td>
                    <S.Td>
                      {canEditUsers ? (
                        <select value={u.dept||''} onChange={e=>setDept(u.id, e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-brand-500">
                          <option value="">— Select —</option>
                          {deptOptsFor(u.dept).map(d=><option key={d} value={d}>{d}</option>)}
                        </select>
                      ) : (u.dept || '—')}
                    </S.Td>
                    <S.Td>
                      {canEditUsers ? (
                        <input defaultValue={u.capacity||'40h/wk'} placeholder="e.g. 40h/wk" onBlur={e=>setCapacity(u.id, e.target.value)} className="w-20 border border-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"/>
                      ) : (u.capacity || '—')}
                    </S.Td>
                    <S.Td>{StatusCell({u})}</S.Td>
                    <S.Td className="text-slate-400 whitespace-nowrap">{u.joined}</S.Td>
                    <S.Td>{ActionsCell({u})}</S.Td>
                  </tr>
                  );
                })}
                {teamUsers.length===0 && (
                  <tr><td colSpan={11} className="text-center text-sm text-slate-400 py-8">No team members yet — click "Add User" above.</td></tr>
                )}
              </tbody>
            </table>
            </div>
          </S.Card>

          {/* Clients — external logins hard-restricted to one project's Client Portal + Structure */}
          <div className="flex items-center gap-2 mb-2">
            <S.Icon name="building" className="w-4 h-4 text-violet-600"/>
            <span className="text-sm font-semibold text-slate-700">Clients</span>
            <S.Badge cls="bg-violet-50 text-violet-700">{clientUsers.length}</S.Badge>
          </div>
          <S.Card className="overflow-hidden">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr><S.Th>Name</S.Th><S.Th>Email</S.Th><S.Th>Project</S.Th><S.Th>Access</S.Th><S.Th>Status</S.Th><S.Th>Joined</S.Th><S.Th>Actions</S.Th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clientUsers.map((u:any)=>{
                  const isEditing = editingId===u.id;
                  return (
                  <tr key={u.id} className={rowCls(u, isEditing)}>
                    {NameEmailCells({u})}
                    <S.Td>
                      {canEditUsers ? (
                        <select value={u.project||''} onChange={e=>setClientProject(u.id, e.target.value)} className="border border-slate-200 rounded-lg px-1.5 py-1 text-xs max-w-[9rem] focus:outline-none focus:ring-2 focus:ring-violet-500">
                          <option value="">— no project —</option>
                          {projects.map((p:any)=><option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-500 truncate max-w-[9rem] inline-block">{projects.find((p:any)=>p.id===u.project)?.name || 'No project'}</span>
                      )}
                    </S.Td>
                    <S.Td><S.Badge cls="bg-slate-100 text-slate-500">Restricted</S.Badge></S.Td>
                    <S.Td>{StatusCell({u})}</S.Td>
                    <S.Td className="text-slate-400 whitespace-nowrap">{u.joined}</S.Td>
                    <S.Td>{ActionsCell({u})}</S.Td>
                  </tr>
                  );
                })}
                {clientUsers.length===0 && (
                  <tr><td colSpan={8} className="text-center text-sm text-slate-400 py-8">No clients yet — click "Add User" above and choose Add Client.</td></tr>
                )}
              </tbody>
            </table>
            </div>
          </S.Card>
        </>);
      })()}
    </div>
  );
}

// Team Productivity Settings — per-teammate benchmarks that Team Management measures live actuals
// against (No. of Projects, Team Size, Billing Target, On Site Visits Per Project). Keyed by the
// teammate's Administration -> Users id rather than name, so a later name edit doesn't orphan their
// benchmark. Uses the same uncontrolled-input + onBlur pattern as Team Management's inline row
// editors, for the same reason (no re-render/focus loss on every keystroke).
function ProductivityPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  // Suspended/deactivated accounts aren't shown or counted here either -- same rule Team
  // Management applies to itself.
  const teammates = (admin.users||[]).filter((u:any)=>u.type!=='Client' && (!u.status || u.status==='Active'));
  const benchFor = (userId:string) => ({ ...S.DEFAULT_PRODUCTIVITY_BENCHMARK, ...((admin.productivity||{})[userId]||{}) });
  const setBench = (userId:string, key:string, val:string) => {
    if(!canEdit) return;
    const num = Number(val)||0;
    patchAdmin('productivity', (prod:any) => ({ ...(prod||{}), [userId]: { ...S.DEFAULT_PRODUCTIVITY_BENCHMARK, ...((prod||{})[userId]||{}), [key]: num } }));
    const u = teammates.find((x:any)=>x.id===userId);
    logActivity({ module:'Team Productivity', action: `Set ${u?.name||userId}'s "${key}" benchmark to ${num}` });
  };
  return (
    <div>
      <div className="text-sm text-slate-500 mb-4 max-w-2xl">Per-teammate targets that Team Management measures live actuals against — projects, team size, billing and onsite visits are all pulled from Project Master and Billing Tracker, not entered by hand. A Premium-tier project counts as <b>two</b> projects toward the "No. of Projects" actual.</div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">You have view-only access here — ask a Super Admin for Edit access on Administration to change benchmarks.</div>}
      <S.Card className="overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr><S.Th>Teammate</S.Th><S.Th>Designation</S.Th>{S.PRODUCTIVITY_METRICS.map((m:any)=><S.Th key={m.key}>{m.label}</S.Th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {teammates.map((u:any)=>{
              const b = benchFor(u.id);
              return (
                <tr key={u.id} className="hover:bg-slate-50">
                  <S.Td className="font-medium whitespace-nowrap">{u.name}</S.Td>
                  <S.Td className="text-slate-500 whitespace-nowrap">{u.designation||'—'}</S.Td>
                  {S.PRODUCTIVITY_METRICS.map((m:any)=>(
                    <S.Td key={m.key}>
                      <div className="flex items-center gap-1">
                        {m.unit && <span className="text-xs text-slate-400">{m.unit}</span>}
                        <input type="text" inputMode="numeric" pattern="[0-9]*" defaultValue={b[m.key]} disabled={!canEdit}
                          onBlur={e=>setBench(u.id, m.key, e.target.value.replace(/[^0-9]/g,''))}
                          className="w-20 border border-transparent hover:border-slate-200 focus:border-brand-400 rounded px-1.5 py-1 text-sm text-slate-600 focus:outline-none bg-transparent focus:bg-white disabled:cursor-not-allowed"/>
                      </div>
                    </S.Td>
                  ))}
                </tr>
              );
            })}
            {teammates.length===0 && (
              <tr><td colSpan={2+S.PRODUCTIVITY_METRICS.length} className="text-center text-sm text-slate-400 py-8">No teammates yet — add them in the Users tab.</td></tr>
            )}
          </tbody>
        </table>
      </S.Card>
    </div>
  );
}

// Defined ONCE at module scope, not inside CompanyPanel's render body — an inline component
// definition gets a fresh function identity every keystroke, which makes React unmount+remount the
// underlying <input> and drop focus after every character (same bug class documented for
// ProjectMaster's TextF/NumF/etc. in shared.tsx; this was the Administration -> Company version of it).
const CompanyField = ({label, value, type, onChange, disabled}: any) => (
  <div className="flex flex-col gap-1">
    <label className="text-[10px] text-slate-400">{label}</label>
    <input type={type||'text'} value={value||''} disabled={disabled} onChange={e=>onChange(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
  </div>
);

// Text fields that save on every keystroke (via patchAdmin's own debounce) would otherwise spam the
// activity log with one entry per character. This coalesces rapid edits to the same field into a
// single log entry, fired ~1s after the user stops typing that field — mirrors the debounce comment
// on patchAdmin itself, just applied to the log write rather than the DB write.
function useDebouncedFieldLog(logActivity: any, module: string){
  const timers = React.useRef<Record<string, any>>({});
  return (field: string, action: string) => {
    if(timers.current[field]) clearTimeout(timers.current[field]);
    timers.current[field] = setTimeout(() => { logActivity({ module, action }); delete timers.current[field]; }, 1000);
  };
}

function CompanyPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const logField = useDebouncedFieldLog(logActivity, 'Company');
  const c = admin.company;
  const set = (k,v) => { if(!canEdit) return; patchAdmin('company', co => ({ ...co, [k]:v })); logField(k, `Updated Company "${k}"`); };
  return (
    <div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">You have view-only access here — ask a Super Admin for Edit access on Administration to change the company profile.</div>}
      <div className="text-sm text-slate-500 mb-4 max-w-2xl flex items-center gap-2"><S.Icon name="building" className="w-4 h-4 text-slate-400 shrink-0"/> Legal, contact and localization details used across invoices, exports and client-facing documents. Changes save instantly.</div>
      <S.Card className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <CompanyField label="Legal Name" value={c.legalName} disabled={!canEdit} onChange={v=>set('legalName',v)}/>
        <CompanyField label="Display Name" value={c.displayName} disabled={!canEdit} onChange={v=>set('displayName',v)}/>
        <CompanyField label="GSTIN" value={c.gstin} disabled={!canEdit} onChange={v=>set('gstin',v)}/>
        <CompanyField label="CIN" value={c.cin} disabled={!canEdit} onChange={v=>set('cin',v)}/>
        <CompanyField label="Website" value={c.website} disabled={!canEdit} onChange={v=>set('website',v)}/>
        <CompanyField label="Industry" value={c.industry} disabled={!canEdit} onChange={v=>set('industry',v)}/>
        <CompanyField label="Founded" value={c.founded} disabled={!canEdit} onChange={v=>set('founded',v)}/>
        <CompanyField label="Employee Count" value={c.employeeCount} disabled={!canEdit} onChange={v=>set('employeeCount',v)}/>
        <CompanyField label="Primary Contact" value={c.primaryContact} disabled={!canEdit} onChange={v=>set('primaryContact',v)}/>
        <CompanyField label="Support Email" type="email" value={c.supportEmail} disabled={!canEdit} onChange={v=>set('supportEmail',v)}/>
        <CompanyField label="Phone" value={c.phone} disabled={!canEdit} onChange={v=>set('phone',v)}/>
        <CompanyField label="Time Zone" value={c.timezone} disabled={!canEdit} onChange={v=>set('timezone',v)}/>
        <CompanyField label="Currency" value={c.currency} disabled={!canEdit} onChange={v=>set('currency',v)}/>
        <CompanyField label="Fiscal Year Start" value={c.fiscalYearStart} disabled={!canEdit} onChange={v=>set('fiscalYearStart',v)}/>
        <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-3">
          <label className="text-[10px] text-slate-400">Registered Address</label>
          <textarea value={c.address||''} disabled={!canEdit} onChange={e=>set('address',e.target.value)} rows={2} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
        </div>
      </S.Card>
    </div>
  );
}

function BillingPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  // Billing lives inside Administration for this panel (the Financials & Billing matrix module
  // instead gates the Payment Receipts / Billing Tracker sections inside a project in Project Master),
  // so this respects the Administration capability like the rest of these panels. Deliberately never
  // gated by the account-wide subscription lock itself (see App.tsx's isLockedRef) -- whoever can
  // reach this tab must always be able to resolve the lock, or it could never be cleared.
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const logField = useDebouncedFieldLog(logActivity, 'Billing');
  const b = admin.billing;
  const set = (k,v) => {
    if(!canEdit) return;
    patchAdmin('billing', (bl:any) => {
      // Changing the plan or the billing date recomputes cycleEnd from scratch (rather than leaving
      // a stale one around from whatever plan/date was picked before) and clears both dedupe guards
      // so the new cycle's reminder/overdue notices are free to fire again on their own schedule.
      const next = { ...bl, [k]: v };
      if (k==='plan' || k==='billingDate') {
        next.cycleEnd = S.billingCycleEnd(next.billingDate, next.plan);
        next.reminderSentForCycleEnd = '';
        next.dueSentForCycleEnd = '';
      }
      return next;
    });
    if(k==='plan') logActivity({ module:'Billing', action: `Changed plan to "${v}"` });
    else if(k==='billingDate') logActivity({ module:'Billing', action: `Set billing date to ${v}` });
    else logField(k, `Updated Billing "${k}"`);
  };
  const seatsUsed = S.billingSeatsUsed(admin);
  const pricePerSeat = S.billingPricePerSeat(b.plan);
  const totalDue = S.billingTotalDue(admin);
  const daysToCycleEnd = S.billingDaysToCycleEnd(admin);
  const locked = S.isAccountLocked(admin);
  const markPaymentReceived = () => {
    if (!canEdit) return;
    const amount = totalDue;
    const planAtPayment = b.plan;
    patchAdmin('billing', (bl:any) => {
      const advanced = S.billingAdvanceCycle(bl);
      const invoice = { id: S.uid('INV'), date: S.TODAY_ISO, amount, status: 'Paid', plan: planAtPayment, seats: seatsUsed };
      return { ...advanced, invoices: [invoice, ...(bl.invoices||[])] };
    });
    logActivity({ module:'Billing', action: `Recorded payment received (₹${S.fmt(amount)}, ${planAtPayment} plan, ${seatsUsed} seats) — next cycle started` });
  };
  return (
    <div className="space-y-4">
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">You have view-only access here — ask a Super Admin for Edit access on Administration to change billing.</div>}
      {locked && (
        <div className="text-sm rounded-lg px-3 py-2.5 flex items-center gap-2 bg-red-50 text-red-700 border border-red-200">
          <S.Icon name="ban" className="w-4 h-4 shrink-0"/>
          Payment is overdue — the rest of the app is read-only for every user until "Payment Received" is clicked below.
        </div>
      )}
      <S.Card className="p-4">
        <div className="font-semibold text-slate-800 mb-3">Plan</div>
        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 w-fit mb-4">
          {S.BILLING_PLANS.map(p=>(
            <button key={p} disabled={!canEdit} onClick={()=>set('plan',p)} className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors disabled:cursor-not-allowed ${b.plan===p?'bg-white text-brand-700 shadow-sm':'text-slate-500'}`}>{p}</button>
          ))}
        </div>
        {!b.plan ? (
          <div className="text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">Pick a plan above to start the subscription.</div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-3">
              <S.Card className="p-3"><div className="text-xs text-slate-500">Seats (active teammates)</div><div className="text-lg font-semibold text-slate-800 mt-0.5">{seatsUsed}</div></S.Card>
              <S.Card className="p-3"><div className="text-xs text-slate-500">Price / Seat{b.plan==='Forever' ? ' (one-time)' : ' / Month'}</div><div className="text-lg font-semibold text-slate-800 mt-0.5">₹{S.fmt(pricePerSeat)}</div></S.Card>
              <S.Card className="p-3"><div className="text-xs text-slate-500">{b.plan==='Forever' ? 'One-time Total' : 'Cycle Total'}</div><div className="text-lg font-semibold text-slate-800 mt-0.5">₹{S.fmt(totalDue)}</div></S.Card>
            </div>
            <div className="flex flex-col gap-1 mb-3 max-w-xs">
              <label className="text-[10px] text-slate-400">Billing Date {b.plan!=='Forever' && '(current cycle starts here)'}</label>
              <input type="date" value={b.billingDate||''} disabled={!canEdit} onChange={e=>set('billingDate', e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
            </div>
            {b.plan!=='Forever' && b.cycleEnd && (
              <div className={`text-sm rounded-lg px-3 py-2 flex items-center gap-2 mb-3 ${locked?'bg-red-50 text-red-700 border border-red-200':(daysToCycleEnd!==null && daysToCycleEnd<=10)?'bg-amber-50 text-amber-800 border border-amber-200':'bg-slate-50 text-slate-600 border border-slate-200'}`}>
                <S.Icon name="refresh" className="w-4 h-4 shrink-0"/>
                {locked
                  ? <>Cycle ended <b className="mx-1">{b.cycleEnd}</b> — payment overdue.</>
                  : <>{b.plan} plan renews on <b className="mx-1">{b.cycleEnd}</b> ({daysToCycleEnd}d away).</>}
              </div>
            )}
            {b.plan==='Forever' && (
              <div className="text-sm rounded-lg px-3 py-2 flex items-center gap-2 bg-emerald-50 text-emerald-800 border border-emerald-200 mb-3">
                <S.Icon name="checkcircle" className="w-4 h-4 shrink-0"/>
                {b.lastPaymentReceivedAt
                  ? <>Forever (perpetual) license — paid in full on {b.lastPaymentReceivedAt.slice(0,10)}. No renewal required.</>
                  : <>Forever (perpetual) license — one-time payment of ₹{S.fmt(totalDue)} due before the portal unlocks.</>}
              </div>
            )}
            <button disabled={!canEdit} onClick={markPaymentReceived} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed">
              <S.Icon name="checkcircle" className="w-4 h-4"/> Payment Received
            </button>
          </>
        )}
      </S.Card>

      <S.Card className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-slate-400">Payment Method</label>
          <input value={b.paymentMethod} disabled={!canEdit} onChange={e=>set('paymentMethod',e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-slate-400">Billing Contact</label>
          <input value={b.billingContact} disabled={!canEdit} onChange={e=>set('billingContact',e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
        </div>
      </S.Card>

      <S.Card className="overflow-hidden">
        <div className="px-4 pt-3 pb-1 font-semibold text-slate-800">Invoice History</div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Invoice</S.Th><S.Th>Date</S.Th><S.Th>Plan</S.Th><S.Th>Seats</S.Th><S.Th>Amount</S.Th><S.Th>Status</S.Th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {b.invoices.length===0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-slate-400 text-sm">No payments recorded yet.</td></tr>}
            {b.invoices.map((inv:any)=>(
              <tr key={inv.id}><S.Td className="font-mono text-xs">{inv.id}</S.Td><S.Td>{inv.date}</S.Td><S.Td>{inv.plan||'—'}</S.Td><S.Td>{inv.seats ?? '—'}</S.Td><S.Td>₹{S.fmt(inv.amount)}</S.Td><S.Td><S.Badge cls="bg-emerald-100 text-emerald-700">{inv.status}</S.Badge></S.Td></tr>
            ))}
          </tbody>
        </table>
      </S.Card>
    </div>
  );
}

// Administration -> Incentive Settings: the rates and rules the Team -> Incentives tab calculates from.
// Amounts are INDICATIVE placeholders until an administrator enters the real figures.
function IncentiveSettingsPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const { settings } = React.useContext(S.SettingsContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const cur: any = { pm: { ...S.DEFAULT_INCENTIVE_SETTINGS.pm, ...(admin.incentiveSettings?.pm||{}), rateByCategory: { ...(admin.incentiveSettings?.pm?.rateByCategory||{}) } }, associate: { ...S.DEFAULT_INCENTIVE_SETTINGS.associate, ...(admin.incentiveSettings?.associate||{}) }, head: { ...S.DEFAULT_INCENTIVE_SETTINGS.head, ...(admin.incentiveSettings?.head||{}) } };
  const set = (group: 'pm'|'associate'|'head', field: string, raw: string) => {
    if(!canEdit) return;
    const v = raw === '' ? 0 : Math.max(0, Number(raw) || 0);
    patchAdmin('incentiveSettings', (s: any) => ({ ...S.DEFAULT_INCENTIVE_SETTINGS, ...(s||{}), [group]: { ...S.DEFAULT_INCENTIVE_SETTINGS[group], ...((s||{})[group]||{}), [field]: v } }));
    logActivity({ module:'Administration', action:`Incentive Settings: ${group}.${field} set to ${v}` });
  };
  const setCatRate = (code: string, raw: string) => {
    if(!canEdit) return;
    const prev = cur.pm.rateByCategory?.[code];
    if((raw===''?undefined:Number(raw))===prev) return;
    patchAdmin('incentiveSettings', (s: any) => { const pm = { ...S.DEFAULT_INCENTIVE_SETTINGS.pm, ...((s||{}).pm||{}) }; const by = { ...(pm.rateByCategory||{}) }; if(raw==='') delete by[code]; else by[code] = Math.max(0, Number(raw)||0); return { ...S.DEFAULT_INCENTIVE_SETTINGS, ...(s||{}), pm: { ...pm, rateByCategory: by } }; });
    logActivity({ module:'Administration', action:`Incentive Settings: Project Manager rate for category ${code} ${raw===''?'cleared (uses default)':'set to '+raw}` });
  };
  const Field = ({ group, field, label, hint, prefix, suffix, step }: any) => (
    <label className="block">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <span className="mt-1 flex items-center rounded-lg border border-slate-200 bg-white focus-within:ring-2 focus-within:ring-violet-200 overflow-hidden">
        {prefix && <span className="px-2.5 text-sm text-slate-400 bg-slate-50 self-stretch flex items-center border-r border-slate-200">{prefix}</span>}
        <input type="number" min="0" step={step||1} disabled={!canEdit} defaultValue={cur[group][field]} key={`${group}.${field}.${cur[group][field]}`}
          onBlur={e=>{ if(Number(e.target.value)!==cur[group][field]) set(group, field, e.target.value); }}
          className="flex-1 min-w-0 px-2.5 py-2 text-sm focus:outline-none disabled:bg-slate-50 disabled:text-slate-400" />
        {suffix && <span className="px-2.5 text-xs text-slate-400">{suffix}</span>}
      </span>
      {hint && <span className="block text-[11px] text-slate-400 mt-1 leading-snug">{hint}</span>}
    </label>
  );
  const Rules = ({ items }: { items: string[] }) => <ul className="mt-3 space-y-1.5 text-xs text-slate-500 list-disc pl-4 marker:text-slate-300">{items.map((r,i)=><li key={i}>{r}</li>)}</ul>;
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-violet-100 bg-violet-50/60 px-4 py-3 text-xs text-slate-600">
        These drive the <span className="font-medium text-slate-800">Incentives</span> tab in Team Management. Amounts are <span className="font-medium">indicative</span> — a rate of 0 means “not set yet”.
        Each person only sees their own incentive; L1, HR and Accounts see everyone; L2 and L3 see everyone except L2 colleagues.
        {!canEdit && <span className="block mt-1 text-amber-700">You have view-only access to these settings.</span>}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <S.Card className="p-4">
          <div className="flex items-center justify-between mb-3"><div className="font-semibold text-slate-800">Project Manager</div><S.Badge cls="bg-violet-100 text-violet-700">Project closure</S.Badge></div>
          <div className="space-y-3">
            <Field group="pm" field="ratePerMonth" label="Default rate per month billed (indicative)" prefix="₹" hint="Used for every project category that has no rate of its own below — e.g. B and C." />
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-2.5 space-y-2.5">
              <div className="text-[11px] font-medium text-slate-500">Rate by project category <span className="font-normal text-slate-400">(Project Master → Category; leave blank to use the default)</span></div>
              {(settings.categories || S.DEFAULT_PROJECT_SETTINGS.categories).map((c: any) => (
                <label key={c.code} className="flex items-center gap-2">
                  <span className="w-24 shrink-0 text-xs text-slate-600"><span className="font-semibold">{c.code}</span> · {c.label}</span>
                  <span className="flex-1 flex items-center rounded-lg border border-slate-200 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-violet-200">
                    <span className="px-2 text-sm text-slate-400 bg-slate-50 self-stretch flex items-center border-r border-slate-200">₹</span>
                    <input type="number" min="0" disabled={!canEdit} placeholder={`Default (${cur.pm.ratePerMonth || 0})`} defaultValue={cur.pm.rateByCategory?.[c.code] ?? ''} key={`cat.${c.code}.${cur.pm.rateByCategory?.[c.code] ?? ''}`}
                      onBlur={e => setCatRate(c.code, e.target.value)} className="flex-1 min-w-0 px-2 py-1.5 text-sm focus:outline-none disabled:bg-slate-50 disabled:text-slate-400" />
                  </span>
                </label>
              ))}
            </div>
            <Field group="pm" field="windowDays" label="On-time window after the collection due date" suffix="days" hint="Due dates come from Project Master → Payment Receipts." />
            <Field group="pm" field="lateFactor" label="Late collections count as this share of a month" hint="0.5 = half a month's rate, same clause as Project Head." step="0.05" />
            <Field group="pm" field="payoutDays" label="Payout due after closure certificate" suffix="days" />
          </div>
          <Rules items={['Eligible when the project is marked Completed, every deliverable is delivered and the closure certificate is recorded.','Amount = the rate for the project\'s category × months of billing received, with due dates read from Project Master.','Same late clause as Project Head: a month collected within the window counts in full, a later one at the late share.','Due 30 days (or the days above) after the closure certificate date.','Confirmed by the Project Head or the Strategic Lead.']} />
        </S.Card>
        <S.Card className="p-4">
          <div className="flex items-center justify-between mb-3"><div className="font-semibold text-slate-800">Associate</div><S.Badge cls="bg-sky-100 text-sky-700">Monthly</S.Badge></div>
          <div className="space-y-3">
            <Field group="associate" field="ratePerProject" label="Rate per project per month (indicative)" prefix="₹" />
            <Field group="associate" field="minCompletionPct" label="Count a project once deliverables are at least" suffix="% done" />
            <Field group="associate" field="payByDay" label="Pay on or before day of next month" suffix="th" />
          </div>
          <Rules items={['Amount = rate × number of projects handled in the month.','A project counts only when its deliverables are at or above the % above.','Paid every month on or before the date above.','The Project Manager confirms, then the Strategic Lead approves.']} />
        </S.Card>
        <S.Card className="p-4">
          <div className="flex items-center justify-between mb-3"><div className="font-semibold text-slate-800">Project Head</div><S.Badge cls="bg-emerald-100 text-emerald-700">Collections</S.Badge></div>
          <div className="space-y-3">
            <Field group="head" field="pct" label="Incentive on collections" suffix="%" step="0.1" />
            <Field group="head" field="windowDays" label="On-time window after due date" suffix="days" />
            <Field group="head" field="lateFactor" label="Late collections earn this share of the rate" hint="0.5 = half of the rate above." step="0.05" />
            <Field group="head" field="minCollectionPct" label="Minimum collected in the month to be eligible" suffix="%" />
          </div>
          <Rules items={['Due dates are read from Project Master → Payment Receipts. Based on the amount collected in the month: full rate if received within the window, reduced rate if later.','Eligible only when at least the minimum % of what fell due that month was collected that month.']} />
        </S.Card>
      </div>
    </div>
  );
}

function NotificationsPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const CH: [S.NotifChannel, string][] = [['inApp','In-app'],['push','Push'],['email','Email']];
  const GROUPS: [S.NotifGroup, string][] = [['teammates','Teammates'],['clients','Clients']];
  const sections = React.useMemo(() => {
    const m = new Map<string, S.NotifEvent[]>();
    S.NOTIFICATION_EVENTS.forEach(e => { if(!m.has(e.group)) m.set(e.group, []); m.get(e.group)!.push(e); });
    return [...m.entries()];
  }, []);
  const val = (e: S.NotifEvent, g: S.NotifGroup, c: S.NotifChannel) => S.notifSetting(admin, e.key, g, c);
  const writeMany = (changes: { key: string; group: S.NotifGroup; channel: S.NotifChannel; value: boolean }[]) => {
    patchAdmin('notifications', (n: any) => {
      const events: any = { ...(n.events || {}) };
      for(const ch of changes){
        const ev = S.NOTIFICATION_EVENTS.find(x => x.key === ch.key)!;
        const cur = events[ch.key] || {};
        const entry: any = { teammates: { ...ev.defaults.teammates, ...(cur.teammates || {}) }, clients: { ...ev.defaults.clients, ...(cur.clients || {}) } };
        entry[ch.group] = { ...entry[ch.group], [ch.channel]: ch.value };
        events[ch.key] = entry;
      }
      return { ...n, events };
    });
  };
  const toggle = (e: S.NotifEvent, g: S.NotifGroup, c: S.NotifChannel) => {
    if(!canEdit) return;
    const next = !val(e, g, c);
    writeMany([{ key: e.key, group: g, channel: c, value: next }]);
    logActivity({ module:'Notifications', action: `${next?'Enabled':'Disabled'} ${c==='inApp'?'in-app':c} notifications for ${g} on "${e.label}"` });
  };
  const setColumn = (g: S.NotifGroup, c: S.NotifChannel) => {
    if(!canEdit) return;
    const rows = S.NOTIFICATION_EVENTS.filter(e => g === 'teammates' || e.clients);
    const next = !rows.every(e => val(e, g, c));
    writeMany(rows.map(e => ({ key: e.key, group: g, channel: c, value: next })));
    logActivity({ module:'Notifications', action: `${next?'Enabled':'Disabled'} ${c==='inApp'?'in-app':c} notifications for all ${g} notification types` });
  };
  const resetAll = () => {
    if(!canEdit) return;
    patchAdmin('notifications', (n: any) => { const { events, ...rest } = n; return rest; });
    logActivity({ module:'Notifications', action: 'Reset notification rules to defaults' });
  };
  return (
    <div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">You have view-only access here — ask a Super Admin for Edit access on Administration to change notification rules.</div>}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="text-sm text-slate-500 max-w-2xl">
          Choose exactly which activity reaches whom, and how. Each notification type has its own In-app (the bell), Push and Email switches, separately for <b className="text-slate-700">Teammates</b> and <b className="text-slate-700">Clients</b>. Only what is switched on here is delivered. Click a column name to switch that whole column on or off.
        </div>
        {canEdit && <button onClick={resetAll} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 whitespace-nowrap">Reset to defaults</button>}
      </div>
      <S.Card className="overflow-x-auto">
        <table className="w-full text-sm min-w-[760px]">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <th rowSpan={2} className="text-left px-3 py-2 font-medium uppercase tracking-wide">Notification</th>
              {GROUPS.map(([g,l],gi)=>(<th key={g} colSpan={3} className={`px-3 py-2 text-center font-semibold text-slate-700 ${gi===1?'border-l border-slate-200':''}`}>{l}</th>))}
            </tr>
            <tr className="bg-slate-50 border-b border-slate-200">
              {GROUPS.flatMap(([g],gi)=>CH.map(([c,cl],ci)=>(
                <th key={g+c} className={`px-2 py-1.5 text-center text-[11px] font-medium text-slate-500 ${gi===1&&ci===0?'border-l border-slate-200':''}`}>
                  <button disabled={!canEdit} onClick={()=>setColumn(g,c)} title="Switch this whole column on or off" className="hover:text-brand-600 disabled:cursor-default disabled:hover:text-slate-500">{cl}</button>
                </th>)))}
            </tr>
          </thead>
          <tbody>
            {sections.map(([group, evs])=>(
              <React.Fragment key={group}>
                <tr className="bg-slate-50/60"><td colSpan={7} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{group}</td></tr>
                {evs.map(e=>(
                  <tr key={e.key} className="border-t border-slate-100">
                    <td className="px-3 py-2"><div className="font-medium text-slate-800">{e.label}</div><div className="text-[11px] text-slate-400">{e.hint}</div></td>
                    {GROUPS.flatMap(([g],gi)=>CH.map(([c],ci)=>{
                      const na = g==='clients' && !e.clients;
                      return (
                        <td key={g+c} className={`px-2 py-2 text-center ${gi===1&&ci===0?'border-l border-slate-100':''}`}>
                          {na ? <span className="text-slate-300" title="Clients never receive this notification">—</span>
                              : <input type="checkbox" checked={val(e,g,c)} disabled={!canEdit} onChange={()=>toggle(e,g,c)} aria-label={`${e.label}: ${g} ${c}`}/>}
                        </td>
                      );
                    }))}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </S.Card>
      <div className="text-[11px] text-slate-400 mt-3 max-w-3xl">
        Switching In-app off hides that type from the bell for that audience, including earlier entries. Push also needs the person to have turned notifications on for their device. Email is sent only to people with a valid address, and each teammate can still reduce their own email alerts from their profile menu.
      </div>
    </div>
  );
}

// Flash Messages — Super Admin only (same S.isSuperAdmin gate as the Log Book tab below), lets a
// Super Admin post an announcement that every teammate (never a Client login -- see App.tsx's Shell,
// which only mounts FlashMessageGate for role!=='client') sees as a blocking pop-up the next time
// they land in the app, one at a time if more than one is still unseen. Deactivating a message here
// just stops it queuing for anyone who hasn't seen it yet -- it doesn't un-show it for people who
// already dismissed it, and history stays for reference (nothing is ever hard-deleted).
// Who a message with a given audience is even for -- drives both the "seen by X of Y" count below
// and, in App.tsx, whether a signed-in account sees it at all (S.pendingFlashMessages).
const FLASH_AUDIENCES = [
  { id:'teammates', label:'Teammates' },
  { id:'clients', label:'Clients' },
  { id:'all', label:'All' },
];
const flashAudienceLabel = (aud: string) => FLASH_AUDIENCES.find(a=>a.id===(aud||'teammates'))?.label || 'Teammates';

// How long/how often a message keeps showing -- see S.pendingFlashMessages/S.flashExpired for the
// full behavior each of these drives. 'repeat' additionally needs a day-of-month (repeatDay) and a
// number of monthly occurrences (repeatCount), gathered by the two extra inputs FlashMessagesPanel
// shows only when it's selected -- e.g. day 12, count 10 means "only on the 12th, for the next 10
// months," not "keep showing until someone's seen it 10 times."
const FLASH_EXPIRY_TYPES = [
  { id:'onetime', label:'One Time' },
  { id:'oneday', label:'One Day' },
  { id:'threeday', label:'3 Days' },
  { id:'repeat', label:'Repeat' },
];
const flashOrdinal = (n: number): string => {
  const s = ['th','st','nd','rd'], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};
const flashExpiryLabel = (m: any): string => {
  const et = m.expiryType || 'onetime';
  if (et === 'oneday') return 'One Day';
  if (et === 'threeday') return '3 Days';
  if (et === 'repeat') return `Repeat · ${flashOrdinal(m.repeatDay||1)} of the month · ${m.repeatCount||1}mo`;
  return 'One Time';
};

function FlashMessagesPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { profile, email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [draft, setDraft] = useState('');
  const [audience, setAudience] = useState<'teammates'|'clients'|'all'>('teammates');
  const [expiryType, setExpiryType] = useState<'onetime'|'oneday'|'threeday'|'repeat'>('onetime');
  const [repeatDay, setRepeatDay] = useState(S.TODAY_ISO ? Number(S.TODAY_ISO.slice(8,10)) : 1);
  const [repeatCount, setRepeatCount] = useState(3);
  const messages = [...(admin.flashMessages || [])].sort((a: any, b: any) => (a.createdAt < b.createdAt ? 1 : -1));
  // Who a given message is actually for, by its own stored audience -- a message with no audience
  // field at all predates the picker and was always teammates-only (see S.pendingFlashMessages), so
  // it's treated the same way here for a consistent "seen by X of Y" count.
  const activeUsers = (admin.users || []).filter((u: any) => u.status === 'Active');
  const audienceFor = (aud: string) => {
    const a = aud || 'teammates';
    if (a === 'all') return activeUsers;
    if (a === 'clients') return activeUsers.filter((u: any) => u.type === 'Client');
    return activeUsers.filter((u: any) => u.type !== 'Client');
  };
  // A Repeat message dismisses per occurrence month, not once overall (see App.tsx's
  // FlashMessageGate) -- "seen" here means "shown at least one of its scheduled months so far",
  // i.e. any dismissedFlashIds entry starting with this message's id.
  const seenCount = (m: any) => audienceFor(m.audience).filter((u: any) => {
    const ids: string[] = u.dismissedFlashIds || [];
    return (m.expiryType||'onetime')==='repeat' ? ids.some(id => id.startsWith(`${m.id}::`)) : ids.includes(m.id);
  }).length;

  const repeatValid = expiryType!=='repeat' || (repeatDay>=1 && repeatDay<=31 && repeatCount>=1);

  const post = () => {
    const text = draft.trim();
    if (!text || !repeatValid) return;
    const msg: any = { id: S.uid('FLASH'), text, audience, expiryType, createdBy: profile?.name || email, createdAt: new Date().toISOString(), active: true };
    if (expiryType === 'repeat') { msg.repeatDay = repeatDay; msg.repeatCount = repeatCount; }
    patchAdmin('flashMessages', (ms: any[]) => [...(ms || []), msg]);
    logActivity({ module: 'Administration', action: `Posted a flash message to ${flashAudienceLabel(audience)} (${flashExpiryLabel(msg)}): "${text.length > 60 ? text.slice(0, 60) + '…' : text}"` });
    setDraft('');
    setAudience('teammates');
    setExpiryType('onetime');
    setRepeatDay(Number(S.TODAY_ISO.slice(8,10)));
    setRepeatCount(3);
  };
  const setActive = (id: string, active: boolean) => {
    patchAdmin('flashMessages', (ms: any[]) => (ms || []).map((m: any) => m.id === id ? { ...m, active } : m));
    logActivity({ module: 'Administration', action: `${active ? 'Reactivated' : 'Deactivated'} a flash message` });
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-4">
        <S.Icon name="notifications" className="w-4 h-4 text-brand-600"/>
        <span className="text-sm font-semibold text-slate-700">Flash Messages</span>
        <S.Badge cls="bg-amber-50 text-amber-700">Super Admin only</S.Badge>
      </div>
      <S.Card className="p-4 mb-4">
        <div className="text-xs text-slate-500 mb-3">Whoever you send this to sees it as a pop-up at their next login — how long it keeps showing depends on the option you pick below.</div>
        <textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={3} placeholder="Write an announcement…" className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-200"/>
        <div className="mt-4 space-y-3">
          <div>
            <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1.5">Send to</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {FLASH_AUDIENCES.map(a=>(
                <button key={a.id} onClick={()=>setAudience(a.id as any)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${audience===a.id?'bg-brand-600 border-brand-600 text-white font-medium':'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
                  {a.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wide mb-1.5">Expiry</div>
            <div className="flex flex-wrap items-center gap-1.5">
              {FLASH_EXPIRY_TYPES.map(t=>(
                <button key={t.id} onClick={()=>setExpiryType(t.id as any)}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition-colors ${expiryType===t.id?'bg-brand-600 border-brand-600 text-white font-medium':'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {expiryType==='repeat' && (
          <div className="mt-3 bg-slate-50 border border-slate-200 rounded-lg p-3.5">
            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Day of month</label>
                <select value={repeatDay} onChange={e=>setRepeatDay(Number(e.target.value))}
                  className="border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-200">
                  {Array.from({length:31}, (_,i)=>i+1).map(d=><option key={d} value={d}>{flashOrdinal(d)}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Number of months</label>
                <input type="number" min={1} value={repeatCount} onChange={e=>setRepeatCount(Math.max(1, Number(e.target.value)||1))}
                  className="w-20 border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-200"/>
              </div>
            </div>
            <div className="text-[11px] text-slate-400 leading-relaxed mt-2.5">Shown only on the {flashOrdinal(repeatDay)} of each month, for the next {repeatCount} month{repeatCount===1?'':'s'} — not every day in between. A month shorter than day {repeatDay} shows it on that month's last day instead.</div>
          </div>
        )}
        <div className="flex justify-end mt-4">
          <button onClick={post} disabled={!draft.trim() || !repeatValid} className="bg-brand-600 hover:bg-brand-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg px-4 py-2">Post Flash Message</button>
        </div>
      </S.Card>
      <div className="text-xs font-medium text-slate-500 mb-2">History</div>
      <div className="space-y-2">
        {messages.map((m: any) => {
          const expired = S.flashExpired(m);
          return (
          <S.Card key={m.id} className={`p-3 ${(m.active===false || expired) ? 'opacity-60' : ''}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="text-sm text-slate-700 whitespace-pre-wrap flex-1">{m.text}</div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                <S.Badge cls="bg-slate-100 text-slate-600">{flashAudienceLabel(m.audience)}</S.Badge>
                <S.Badge cls="bg-violet-50 text-violet-700">{flashExpiryLabel(m)}</S.Badge>
                {expired
                  ? <S.Badge cls="bg-slate-100 text-slate-500">Expired</S.Badge>
                  : <S.Badge cls={m.active===false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}>{m.active===false ? 'Inactive' : 'Active'}</S.Badge>}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 mt-2 text-[11px] text-slate-400">
              <span>{m.createdBy} · {new Date(m.createdAt).toLocaleString()} · seen by {seenCount(m)} of {audienceFor(m.audience).length} {flashAudienceLabel(m.audience).toLowerCase()}</span>
              <button onClick={()=>setActive(m.id, m.active===false)} className="text-brand-600 hover:text-brand-700 font-medium whitespace-nowrap">{m.active===false ? 'Reactivate' : 'Deactivate'}</button>
            </div>
          </S.Card>
          );
        })}
        {messages.length===0 && <div className="text-sm text-slate-400">No flash messages posted yet.</div>}
      </div>
    </div>
  );
}



// Security -- idle sign-out time for everyone, plus how to switch on two-step sign-in.
function SecurityPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { role } = React.useContext(S.RoleContext);
  const canEdit = role === 'admin';
  return (
    <div className="max-w-xl space-y-4">
      <S.Card className="p-4">
        <div className="font-semibold text-slate-800 mb-1">Sign-in period</div>
        <div className="text-sm text-slate-500">People stay signed in for 7 days. After that they are signed out and must sign in again. There is no sign-out for inactivity.</div>
      </S.Card>
      <S.Card className="p-4">
        <div className="font-semibold text-slate-800 mb-1">Two-step sign-in</div>
        <div className="text-sm text-slate-500">Each person turns it on for themselves from the account menu (top right → Two-step sign-in): scan a QR code with an authenticator app, then every sign-in asks for a 6-digit code after the password. Strongly recommended for Admin and Super Admin accounts.</div>
      </S.Card>
    </div>
  );
}

// Error Log -- Super Admin only. Rows come from src/errorLog.ts (admin_data keys 'err:<hash>'), already in `admin`.
function ErrorLogPanel(){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const [showDone, setShowDone] = useState(false);
  const rows = Object.entries(admin || {}).filter(([k, v]: any) => k.startsWith('err:') && v && typeof v === 'object' && !v.removed)
    .map(([k, v]: any) => ({ key: k, ...v })).filter((r: any) => showDone || !r.resolved)
    .sort((a: any, b: any) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')));
  const fmt = (at: string) => at ? new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const mark = (r: any, resolved: boolean) => patchAdmin(r.key, (v: any) => ({ ...(v || {}), resolved }));
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-semibold text-slate-700">Error Log <span className="text-xs font-normal text-slate-400">· errors caught in teammates' browsers, grouped by cause</span></div>
        <label className="text-xs text-slate-500 flex items-center gap-1.5"><input type="checkbox" checked={showDone} onChange={(e)=>setShowDone(e.target.checked)}/> Show resolved</label>
      </div>
      {rows.length === 0 ? <S.Card className="p-6 text-sm text-slate-400 text-center">No errors recorded. 🎉</S.Card> : (
        <div className="space-y-2">
          {rows.map((r: any) => (
            <S.Card key={r.key} className="p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-slate-800 break-words">{r.msg}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{r.count}× · last {fmt(r.lastAt)} · first {fmt(r.firstAt)} · {r.where} · {r.url} · {(r.users || []).join(', ')}</div>
                  {r.stack && <pre className="mt-1.5 text-[11px] text-slate-500 bg-slate-50 rounded p-2 overflow-x-auto whitespace-pre-wrap">{r.stack}</pre>}
                </div>
                <button onClick={()=>mark(r, !r.resolved)} className="text-xs px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 shrink-0">{r.resolved ? 'Reopen' : 'Mark resolved'}</button>
              </div>
            </S.Card>
          ))}
        </div>
      )}
    </div>
  );
}

// User Login Log Book — last tab in Administration, Super Admin only (S.isSuperAdmin gates both the
// tab button itself in Admin() below and this panel's body, same defense-in-depth pattern the rest
// of this file uses e.g. canEditUsers/iAmSuperAdmin in UsersPanel). Two feeds, both fetched on demand
// (not part of the app's normal startup load — see db.ts's comment on fetchLoginLogs/fetchActivityLogs
// for why): Login History is one row per session start (App.tsx's recordLogin-equivalent write, see
// its own comment on why that's "session start" and not strictly "password submitted"); Changes Made
// is every logActivity() call fired from around the app (S.ActivityLogContext) as real actions
// actually commit — status changes, project/user/risk/issue edits, and so on, not raw keystrokes.
function LoginLogBookPanel(){
  const { admin } = React.useContext(S.AdminDataContext);
  const [logins, setLogins] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'logins'|'activity'>('logins');
  const [userFilter, setUserFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');

  const load = () => {
    setLoading(true); setErr('');
    Promise.all([db.fetchLoginLogs(), db.fetchActivityLogs()])
      .then(([l, a]) => { setLogins(l); setActivity(a); })
      .catch((e: any) => setErr(e.message || 'Could not load the log book.'))
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A row's own userName is stamped at write time (see App.tsx) so history stays readable even if
  // the account is later renamed/deactivated; falls back to a live Administration -> Users lookup by
  // email, then the raw email itself, for any older row written before that stamp existed.
  const nameFor = (email: string, stamped: string) => stamped || (admin.users || []).find((u: any) => (u.email || '').toLowerCase() === (email || '').toLowerCase())?.name || email;

  const modules = useMemo(() => Array.from(new Set(activity.map((a: any) => a.module))).sort() as string[], [activity]);

  const matchesUser = (email: string, stamped: string) => {
    if (!userFilter) return true;
    const q = userFilter.toLowerCase();
    return nameFor(email, stamped).toLowerCase().includes(q) || (email || '').toLowerCase().includes(q);
  };
  const filteredLogins = logins.filter((l: any) => matchesUser(l.userEmail, l.userName));
  const filteredActivity = activity.filter((a: any) => matchesUser(a.userEmail, a.userName) && (!moduleFilter || a.module === moduleFilter));

  const fmt = (at: string) => at ? new Date(at).toLocaleString() : '—';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <S.Icon name="shield" className="w-4 h-4 text-brand-600"/>
          <span className="text-sm font-semibold text-slate-700">User Login Log Book</span>
          <S.Badge cls="bg-amber-50 text-amber-700">Super Admin only</S.Badge>
        </div>
        <button onClick={load} disabled={loading} className="text-xs bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
          <S.Icon name="refresh" className="w-3.5 h-3.5"/> Refresh
        </button>
      </div>

      {err && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">{err}</div>}

      <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-0.5 mb-4 text-xs w-fit">
        <button onClick={()=>setView('logins')} className={`px-3 py-1.5 rounded-md font-medium transition-colors ${view==='logins'?'bg-white text-brand-700 shadow-sm':'text-slate-500'}`}>Login History</button>
        <button onClick={()=>setView('activity')} className={`px-3 py-1.5 rounded-md font-medium transition-colors ${view==='activity'?'bg-white text-brand-700 shadow-sm':'text-slate-500'}`}>Changes Made</button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <input value={userFilter} onChange={e=>setUserFilter(e.target.value)} placeholder="Filter by user name or email…" className="border border-slate-200 rounded-lg px-3 py-1.5 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-brand-500"/>
        {view==='activity' && (
          <select value={moduleFilter} onChange={e=>setModuleFilter(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="">All modules</option>
            {modules.map((m: string)=><option key={m}>{m}</option>)}
          </select>
        )}
      </div>

      {loading ? (
        <div className="text-sm text-slate-400 py-8 text-center">Loading…</div>
      ) : view==='logins' ? (
        <S.Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>User</S.Th><S.Th>Email</S.Th><S.Th>Login Time</S.Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogins.map((l: any)=>(
                <tr key={l.id}>
                  <S.Td className="font-medium text-slate-700 whitespace-nowrap">{nameFor(l.userEmail, l.userName)}</S.Td>
                  <S.Td className="text-slate-500">{l.userEmail}</S.Td>
                  <S.Td className="text-slate-400 whitespace-nowrap">{fmt(l.at)}</S.Td>
                </tr>
              ))}
              {filteredLogins.length===0 && <tr><td colSpan={3} className="text-center text-sm text-slate-400 py-8">No sign-ins recorded yet.</td></tr>}
            </tbody>
          </table>
        </S.Card>
      ) : (
        <S.Card className="overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>User</S.Th><S.Th>Module</S.Th><S.Th>Change</S.Th><S.Th>Project</S.Th><S.Th>Time</S.Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {filteredActivity.map((a: any)=>(
                <tr key={a.id}>
                  <S.Td className="font-medium text-slate-700 whitespace-nowrap">{nameFor(a.userEmail, a.userName)}</S.Td>
                  <S.Td><S.Badge cls="bg-slate-100 text-slate-600">{a.module}</S.Badge></S.Td>
                  <S.Td className="text-slate-600">{a.action}</S.Td>
                  <S.Td className="text-slate-400 whitespace-nowrap">{a.project || '—'}</S.Td>
                  <S.Td className="text-slate-400 whitespace-nowrap" title={fmt(a.at)}>{S.relativeTime(a.at)}</S.Td>
                </tr>
              ))}
              {filteredActivity.length===0 && <tr><td colSpan={5} className="text-center text-sm text-slate-400 py-8">No activity recorded yet.</td></tr>}
            </tbody>
          </table>
        </S.Card>
      )}
    </div>
  );
}

// Branch and Holiday Calendar editors each need their own draft-input state, so — same reasoning
// as TagListSetting/SimpleListEditor — they're standalone components rather than inline hooks
// inside a switch-case (which would violate the Rules of Hooks as `item` changes).
function BranchEditor({ branches, setExtras, canEdit=true }: any){
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [name,setName]=useState(''), [city,setCity]=useState('');
  const add=()=>{ if(!canEdit || !name.trim())return; setExtras('branches', b=>[...b,{id:S.uid('BR'),name:name.trim(),city:city.trim()}]); logActivity({ module:'Administration', action:`Added branch "${name.trim()}"` }); setName(''); setCity(''); };
  const remove=(id)=>{ if(!canEdit) return; const b=branches.find(x=>x.id===id); setExtras('branches', b=>b.filter(x=>x.id!==id)); logActivity({ module:'Administration', action:`Removed branch "${b?.name||id}"` }); };
  return (
    <div>
      <div className="space-y-1.5 mb-3">
        {branches.map(b=>(
          <div key={b.id} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="flex-1 text-sm text-slate-700">{b.name}</span><span className="text-xs text-slate-400">{b.city}</span>
            {canEdit && <button onClick={()=>remove(b.id)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}
          </div>
        ))}
      </div>
      {canEdit && (
        <div className="flex gap-1.5">
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Branch name" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
          <input value={city} onChange={e=>setCity(e.target.value)} placeholder="City" className="w-32 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
          <button onClick={add} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5">+ Add</button>
        </div>
      )}
    </div>
  );
}
function HolidayEditor({ holidays, setExtras, canEdit=true }: any){
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [date,setDate]=useState(''), [name,setName]=useState('');
  const add=()=>{ if(!canEdit || !date||!name.trim())return; setExtras('holidays', h=>[...h,{date,name:name.trim()}].sort((a,b)=>a.date.localeCompare(b.date))); logActivity({ module:'Administration', action:`Added holiday "${name.trim()}" (${date})` }); setDate(''); setName(''); };
  const remove=(idx)=>{ if(!canEdit) return; const h=holidays[idx]; setExtras('holidays', h=>h.filter((_,i)=>i!==idx)); logActivity({ module:'Administration', action:`Removed holiday "${h?.name||''}"` }); };
  return (
    <div>
      <div className="space-y-1.5 mb-3">
        {holidays.map((h,i)=>(
          <div key={i} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm">
            <span className="font-mono text-xs text-slate-400 w-24">{h.date}</span><span className="flex-1 text-slate-700">{h.name}</span>
            {canEdit && <button onClick={()=>remove(i)} className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5"/></button>}
          </div>
        ))}
      </div>
      {canEdit && (
        <div className="flex gap-1.5">
          <input type="date" value={date} onChange={e=>setDate(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Holiday name" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"/>
          <button onClick={add} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5">+ Add</button>
        </div>
      )}
    </div>
  );
}

// Overview > Departments: add, rename and delete departments. The list is the Department Master (which feeds Team Management's dropdown)
// plus any department a member already has. Renaming also moves the members; a department that still has members cannot be deleted.
function DepartmentEditor({ team, settings, setSettings, canEdit, logActivity, patchAdmin }: any){
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [val, setVal] = useState('');
  const [msg, setMsg] = useState('');
  const master: string[] = Array.isArray(settings.departments) && settings.departments.length ? settings.departments : S.DEFAULT_PROJECT_SETTINGS.departments;
  const counts: Record<string, number> = {}; (team || []).forEach((m: any) => { if (m.dept) counts[m.dept] = (counts[m.dept] || 0) + 1; });
  const names: string[] = [...master, ...Object.keys(counts).filter(d => !master.some(x => x.toLowerCase() === d.toLowerCase()))];
  const clash = (n: string, except?: string) => names.some(x => x.toLowerCase() === n.toLowerCase() && x !== except);
  const saveMaster = (next: string[]) => setSettings((st: any) => ({ ...st, departments: next }));
  const add = () => { if (!canEdit) return; const n = draft.trim(); if (!n) return; if (clash(n)) { setMsg(`"${n}" already exists.`); return; }
    saveMaster([...names, n]); logActivity({ module: 'Administration', action: `Added department "${n}"` }); setDraft(''); setMsg(''); };
  const rename = (old: string) => { if (!canEdit) return; const n = val.trim(); if (!n || n === old) { setEditing(null); return; }
    if (clash(n, old)) { setMsg(`"${n}" already exists.`); return; }
    saveMaster(names.map(x => x === old ? n : x));
    if (counts[old]) patchAdmin('users', (us: any[]) => (us || []).map(u => u.dept === old ? { ...u, dept: n } : u));
    logActivity({ module: 'Administration', action: `Renamed department "${old}" to "${n}"${counts[old] ? ` (${counts[old]} member${counts[old] === 1 ? '' : 's'} moved)` : ''}` }); setEditing(null); setMsg(''); };
  const del = (d: string) => { if (!canEdit) return;
    if (counts[d]) { setMsg(`"${d}" still has ${counts[d]} member${counts[d] === 1 ? '' : 's'}. Move them to another department in Team Management first.`); return; }
    if (!window.confirm(`Delete the department "${d}"?`)) return;
    saveMaster(names.filter(x => x !== d)); logActivity({ module: 'Administration', action: `Deleted department "${d}"` }); setMsg(''); };
  return (
    <div>
      <div className="text-xs text-slate-400 mb-2">These are the departments people can be placed in (Team Management). Renaming a department moves its members with it.</div>
      <div className="space-y-1.5 mb-2">
        {names.map(d => (
          <div key={d} className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm">
            {editing === d
              ? <input autoFocus value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); rename(d); } if (e.key === 'Escape') setEditing(null); }} className="flex-1 border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
              : <span className="flex-1 text-slate-700 truncate">{d}</span>}
            <S.Badge cls="bg-slate-100 text-slate-500">{counts[d] || 0} member{(counts[d] || 0) === 1 ? '' : 's'}</S.Badge>
            {canEdit && (editing === d
              ? <><button onClick={() => rename(d)} className="text-xs text-brand-600 hover:underline">Save</button><button onClick={() => { setEditing(null); setMsg(''); }} className="text-xs text-slate-400 hover:underline">Cancel</button></>
              : <><button onClick={() => { setEditing(d); setVal(d); setMsg(''); }} title="Rename" className="text-xs text-slate-400 hover:text-brand-600">Edit</button><button onClick={() => del(d)} title="Delete" className="text-slate-300 hover:text-red-500"><S.Icon name="trash" className="w-3.5 h-3.5" /></button></>)}
          </div>
        ))}
        {!names.length && <div className="text-xs text-slate-400">No departments yet.</div>}
      </div>
      {msg && <div className="text-xs text-red-600 mb-2">{msg}</div>}
      {canEdit && (
        <div className="flex gap-1.5">
          <input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="e.g. Legal" className="flex-1 border border-slate-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button onClick={add} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-1.5 whitespace-nowrap">+ Add</button>
        </div>
      )}
    </div>
  );
}

// Everything reachable from the Overview grouped list — each item now opens real, working content
// instead of a dead row. Shortcut items just switch the parent tab. This component itself must stay
// hook-free in its per-case branches (see BranchEditor/HolidayEditor above for why).
function AdminOverviewDetail({ item, setTab }: any){
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { settings, setSettings } = React.useContext(S.SettingsContext);
  const { team } = React.useContext(S.TeamDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const extras = admin.extras;
  const setExtras = (k, updater) => { if(!canEdit) return; patchAdmin('extras', ex => ({ ...ex, [k]: typeof updater==='function'?updater(ex[k]):updater })); };
  // Plain string list editors (SimpleListEditor for templates/masters) only hand back the whole new
  // array, so diff against the array we already have in hand to describe what actually changed.
  const logListDiff = (label: string, oldList: string[], newList: string[]) => {
    const added = (newList||[]).filter(v=>!(oldList||[]).includes(v));
    const removed = (oldList||[]).filter(v=>!(newList||[]).includes(v));
    added.forEach(v => logActivity({ module:'Administration', action: `Added "${v}" to ${label}` }));
    removed.forEach(v => logActivity({ module:'Administration', action: `Removed "${v}" from ${label}` }));
  };

  switch(item){
    case 'Company':
      return <div><div className="text-sm text-slate-500 mb-3">Full company profile lives in its own tab.</div><button onClick={()=>setTab('company')} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-2">Open Company Settings</button></div>;
    case 'Roles':
    case 'Permissions':
      return <div><div className="text-sm text-slate-500 mb-3">Designation-to-permission mapping and the full capability matrix live in their own tab.</div><button onClick={()=>setTab('roles')} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-2">Open Roles & Permissions</button></div>;
    case 'Notification Rules':
      return <div><div className="text-sm text-slate-500 mb-3">Per-category email / in-app rules live in their own tab.</div><button onClick={()=>setTab('notifications')} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-2">Open Notifications</button></div>;

    case 'Branch':
      return <BranchEditor branches={extras.branches} setExtras={setExtras} canEdit={canEdit}/>;
    case 'Departments':
      return <DepartmentEditor team={team} settings={settings} setSettings={setSettings} canEdit={canEdit} logActivity={logActivity} patchAdmin={patchAdmin}/>;
    case 'Holiday Calendar':
      return <HolidayEditor holidays={extras.holidays} setExtras={setExtras} canEdit={canEdit}/>;
    case 'Working Days': {
      const wd = extras.workingDays;
      const toggleDay = (d) => { setExtras('workingDays', w=>({...w, [d]:!w[d]})); logActivity({ module:'Administration', action: `${wd[d]?'Removed':'Added'} "${d}" ${wd[d]?'from':'to'} Working Days` }); };
      const setTime = (k,v) => { setExtras('workingDays', w=>({...w, [k]:v})); logActivity({ module:'Administration', action: `Set Working Days "${k}" time to ${v}` }); };
      return (
        <div>
          <div className="flex flex-wrap gap-2 mb-4">
            {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>(
              <button key={d} disabled={!canEdit} onClick={()=>toggleDay(d)} className={`w-12 py-2 rounded-lg text-xs font-medium border disabled:cursor-not-allowed ${wd[d]?'bg-brand-500 border-brand-500 text-white':'border-slate-200 text-slate-400 hover:bg-slate-50'}`}>{d}</button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-500">Working hours</span>
            <input type="time" value={wd.start} disabled={!canEdit} onChange={e=>setTime('start',e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"/>
            <span className="text-slate-400">to</span>
            <input type="time" value={wd.end} disabled={!canEdit} onChange={e=>setTime('end',e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1.5 text-sm disabled:bg-slate-50 disabled:text-slate-400"/>
          </div>
        </div>
      );
    }
    case 'Audit Logs':
      return (
        <div className="space-y-1.5">
          {extras.auditLogs.map((a,i)=>(
            <div key={i} className="flex items-start gap-3 text-sm bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
              <span className="text-xs text-slate-400 whitespace-nowrap w-32">{a.when}</span>
              <span className="font-medium text-slate-700 whitespace-nowrap">{a.user}</span>
              <span className="text-slate-500">{a.action}</span>
            </div>
          ))}
        </div>
      );
    case 'Project Templates': case 'Phase Templates': case 'Deliverable Templates': case 'Email Templates':
      return <SimpleListEditor list={extras.templates[item]} placeholder={`Add ${item.toLowerCase().slice(0,-1)}…`} onChange={v=>{ logListDiff(item, extras.templates[item], v); setExtras('templates', t=>({...t,[item]:v})); }} canEdit={canEdit}/>;
    case 'Status Master':
      return <SimpleListEditor list={settings.itemStatuses} placeholder="e.g. Blocked" onChange={v=>{ if(!canEdit) return; logListDiff('Status Master', settings.itemStatuses, v); setSettings(s=>({...s,itemStatuses:v})); }} canEdit={canEdit}/>;
    case 'Priority Master':
      return <SimpleListEditor list={settings.priorityLevels} placeholder="e.g. Critical" onChange={v=>{ if(!canEdit) return; logListDiff('Priority Master', settings.priorityLevels, v); setSettings(s=>({...s,priorityLevels:v})); }} canEdit={canEdit}/>;
    case 'Function Master':
      return <SimpleListEditor list={settings.functions} placeholder="e.g. Legal" onChange={v=>{ if(!canEdit) return; logListDiff('Function Master', settings.functions, v); setSettings(s=>({...s,functions:v})); }} canEdit={canEdit}/>;
    case 'Department Master':
      return <SimpleListEditor list={settings.departments} placeholder="e.g. Legal" onChange={v=>{ if(!canEdit) return; logListDiff('Department Master', settings.departments, v); setSettings(s=>({...s,departments:v})); }} canEdit={canEdit}/>;
    case 'Backup':
      return (
        <div>
          <div className="text-sm text-slate-500 mb-3">Last backup: <b className="text-slate-700">{extras.lastBackup}</b></div>
          {canEdit && <button onClick={()=>{ setExtras('lastBackup', ()=>new Date().toISOString().slice(0,16).replace('T',' ')); logActivity({ module:'Administration', action: 'Ran a manual backup' }); }} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-3 py-2 inline-flex items-center gap-1.5"><S.Icon name="refresh" className="w-3.5 h-3.5"/> Run Backup Now</button>}
        </div>
      );
    case 'Integrations':
      return (
        <div className="space-y-2">
          {extras.integrations.map((it,i)=>(
            <div key={it.name} className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2.5">
              <div><div className="text-sm font-medium text-slate-700">{it.name}</div><div className="text-xs text-slate-400">{it.desc}</div></div>
              <button disabled={!canEdit} onClick={()=>{ setExtras('integrations', arr=>arr.map((x,idx)=>idx===i?{...x,connected:!x.connected}:x)); logActivity({ module:'Administration', action: `${it.connected?'Disconnected':'Connected'} integration "${it.name}"` }); }}
                className={`text-xs rounded-lg px-3 py-1.5 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 ${it.connected?'bg-emerald-100 text-emerald-700 hover:bg-emerald-200':'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}>
                {it.connected?'Connected':'Connect'}
              </button>
            </div>
          ))}
        </div>
      );
    default:
      return <div className="text-sm text-slate-400">Select an item from the left.</div>;
  }
}

export default function Admin(){
  const [tab, setTab] = useState('overview');
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext);
  // User Login Log Book is the one tab in Administration gated on actual Super Admin permission
  // level (S.isSuperAdmin), not just the Administration capability matrix like every other tab here
  // -- per the request, nobody below Super Admin should even see this tab exists.
  const iAmSuperAdmin = S.isSuperAdmin(email, admin);
  // If permissions changed under someone currently sitting on this tab (e.g. their Super Admin
  // override was just revoked in another tab), fall back rather than leave them stranded on a panel
  // whose tab button no longer renders.
  React.useEffect(() => { if ((tab==='loginLogBook' || tab==='flashMessages' || tab==='errorLog') && !iAmSuperAdmin) setTab('overview'); }, [tab, iAmSuperAdmin]);
  const groups = {
    'Organization':['Company','Branch','Departments','Holiday Calendar','Working Days'],
    'Access':['Roles','Permissions','Audit Logs'],
    'Templates':['Project Templates','Phase Templates','Deliverable Templates','Email Templates'],
    'Masters':['Status Master','Priority Master','Function Master','Department Master','Notification Rules'],
    'System':['Backup','Integrations'],
  };
  const [selectedGroup, setSelectedGroup] = useState(Object.keys(groups)[0]);
  const [selectedItem, setSelectedItem] = useState(groups[Object.keys(groups)[0]][0]);
  const TABS = [
    ['overview','Overview'],
    ['company','Company'],
    ['billing','Billing'],
    ['roles','Roles & Permissions'],
    ['users','Users'],
    ['productivity','Team Productivity'],
    ['notifications','Notifications'],
    ['incentives','Incentive Settings'],
    ['projectSettings','Project Settings'],
    ['products','Products'],
    ['security','Security'],
    ...(iAmSuperAdmin ? [['flashMessages','Flash Messages'],['loginLogBook','User Login Log Book'],['errorLog','Error Log']] : []),
  ];
  return (
    <div>
      <S.SectionTitle sub="Company configuration, roles & permissions, users, billing and integrations">Administration</S.SectionTitle>
      <div className="flex gap-1 border-b border-slate-200 mb-4 pb-px overflow-x-auto">
        {TABS.map(([id,label]: any) =>(
          <button key={id} onClick={()=>setTab(id)}
            className={`px-4 py-2.5 text-sm rounded-t-lg border-b-2 -mb-px whitespace-nowrap transition-colors ${tab===id?'border-brand-500 text-brand-700 bg-white font-medium':'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </div>
      {tab==='overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <S.Card className="lg:col-span-1 p-0 overflow-hidden h-fit">
            {Object.entries(groups).map(([g,items]: any) =>(
              <div key={g} className="border-b border-slate-100 last:border-b-0">
                <button onClick={()=>setSelectedGroup(g)}
                  className={`w-full flex items-center justify-between px-4 py-3 text-left text-sm transition-colors ${selectedGroup===g?'bg-brand-50 text-brand-700 font-medium':'text-slate-600 hover:bg-slate-50'}`}>
                  <span>{g}</span>
                  <S.Badge cls="bg-slate-100 text-slate-500">{items.length}</S.Badge>
                </button>
                {selectedGroup===g && (
                  <div className="pb-1">
                    {items.map(it=>(
                      <button key={it} onClick={()=>setSelectedItem(it)}
                        className={`w-full text-left px-6 py-1.5 text-xs transition-colors ${selectedItem===it?'text-brand-700 font-medium bg-brand-50/60':'text-slate-500 hover:bg-slate-50'}`}>
                        {it}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </S.Card>
          <S.Card className="lg:col-span-3 p-4">
            <div className="font-semibold text-slate-800 mb-3">{selectedItem}</div>
            <AdminOverviewDetail item={selectedItem} setTab={setTab}/>
          </S.Card>
        </div>
      )}
      {tab==='company' && <CompanyPanel/>}
      {tab==='billing' && <BillingPanel/>}
      {tab==='roles' && <RolesPermissionsPanel/>}
      {tab==='users' && <UsersPanel/>}
      {tab==='productivity' && <ProductivityPanel/>}
      {tab==='notifications' && <NotificationsPanel/>}
      {tab==='incentives' && <IncentiveSettingsPanel/>}
      {tab==='projectSettings' && <ProjectSettingsPanel/>}
      {tab==='products' && <ProductsPanel/>}
      {tab==='flashMessages' && iAmSuperAdmin && <FlashMessagesPanel/>}
      {tab==='loginLogBook' && iAmSuperAdmin && <LoginLogBookPanel/>}
      {tab==='errorLog' && iAmSuperAdmin && <ErrorLogPanel/>}
      {tab==='security' && <SecurityPanel/>}
    </div>
  );
}

