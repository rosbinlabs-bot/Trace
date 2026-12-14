import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Section, Btn, ErrChip, userName } from './StaffKit';

const ROLE_TONE: Record<string, string> = { L1: 'bg-violet-100 text-violet-700', L2: 'bg-indigo-100 text-indigo-700', L3: 'bg-sky-100 text-sky-700', L4: 'bg-emerald-100 text-emerald-700', L5: 'bg-amber-100 text-amber-700', BD: 'bg-pink-100 text-pink-700', ACC: 'bg-teal-100 text-teal-700', HRM: 'bg-slate-200 text-slate-700' };

// Onboarding section "Process flows": for this client, each role, who is named for it, and their responsibilities (check boxes).
export default function ProcessFlow({ client, users, canEdit, onSave }: { client: any; users: any[]; canEdit: boolean; onSave: (flow: any[]) => void }) {
  const { admin } = React.useContext(S.AdminDataContext);
  const [flow, setFlow] = React.useState(() => T.normalizeFlow(client.flow));
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => { setFlow(T.normalizeFlow(client.flow)); }, [client.id]); // eslint-disable-line
  const upd = (role: string, p: any) => { setSaved(false); setFlow(f => f.map(x => x.role === role ? { ...x, ...p } : x)); };
  const nameFor = (e: string) => userName(admin, e);
  return (
    <Section title="Process flows" icon="swap" hint="Who does what for this client"
      right={canEdit && <div className="flex items-center gap-2">{saved && <span className="text-xs text-emerald-600">Saved</span>}<Btn onClick={() => { onSave(flow); setSaved(true); }}>Save process flow</Btn></div>}>
      <div className="text-[11px] text-slate-400 mb-3">Bottom to top: Site Supervisor (L5) reports to Key Accounts Officer (L4), then Staffing In-charge (L3), Operations Manager (L2) and the COO (L1). BD, Accounts and HRM are involved from outside. Site Supervisors and Key Accounts Officers named here see this client. A client can have none or several Site Supervisors.</div>
      <div className="space-y-2.5">
        {flow.map(f => { const r = S.STAFF_ROLES.find(x => x.id === f.role)!; return (
          <div key={f.role} className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${ROLE_TONE[f.role]}`}>{r.short}</span><span className="text-sm font-medium text-slate-800">{r.label}</span>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                {f.people.map(p => <span key={p} className="inline-flex items-center gap-1 text-xs bg-slate-100 text-slate-700 rounded-full pl-2.5 pr-1.5 py-0.5">{nameFor(p)}{canEdit && <button type="button" onClick={() => upd(f.role, { people: f.people.filter(x => x !== p) })} className="text-slate-400 hover:text-red-500" aria-label="Remove">×</button>}</span>)}
                {!f.people.length && <span className="text-[11px] text-slate-400">{f.role === 'L5' ? 'No site supervisor' : 'Nobody named'}</span>}
                {canEdit && <select value="" onChange={e => e.target.value && upd(f.role, { people: [...f.people, e.target.value] })} className="text-xs border border-slate-200 rounded-lg px-1.5 py-1 bg-white max-w-[9rem]"><option value="">+ Add person</option>{users.filter((u: any) => !f.people.includes(u.email)).map((u: any) => <option key={u.email} value={u.email}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}</select>}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {S.STAFF_DUTIES.map(d => <label key={d.id} className={`flex items-center gap-1.5 text-xs ${f.duties[d.id] ? 'text-slate-800' : 'text-slate-400'}`}><input type="checkbox" disabled={!canEdit} checked={!!f.duties[d.id]} onChange={e => upd(f.role, { duties: { ...f.duties, [d.id]: e.target.checked } })} />{d.label}</label>)}
            </div>
          </div>); })}
      </div>
    </Section>
  );
}
