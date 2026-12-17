import React from 'react';
import * as P from '../../products';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import * as T from '../../staffing';
import { Modal, Btn, inputCls, useStore } from './CrmKit';
import { useStaffStore, useStaffCap, useActiveUsers } from '../staffing/StaffKit';
import ConvertDeal from './ConvertDeal';

// Is this deal for a Staffing product (Administration -> Products, type "Staffing")? Those go to the Staffing section, not Project Master.
export function useIsStaffingDeal() {
  const { admin } = React.useContext(S.AdminDataContext);
  const prods: any[] = Array.isArray(admin?.products) ? admin.products : [];
  return (o: any) => !!o?.productId && prods.some(p => p.id === o.productId && p.kind === 'Staffing');
}

// Only PMS deals create a Project Master project and Staffing deals go to Staffing. Other services (HPO, e.g. Recruitment) have no onboarding step.
export function useNoOnboardingDeal() {
  const { admin } = React.useContext(S.AdminDataContext);
  const prods: any[] = Array.isArray(admin?.products) ? admin.products : [];
  return (o: any) => { const p = o?.productId ? prods.find(x => x.id === o.productId) : null; return !!p && p.kind !== 'Staffing' && P.productDept(p) !== 'PMS'; };
}

const L = ({ t, children }: any) => <label><span className="block text-xs text-slate-500 mb-1">{t}</span>{children}</label>;

function PushToStaffing({ opp, mou, onClose, onDone }: { opp: any; mou?: any; onClose: () => void; onDone?: () => void }) {
  const navigate = useNavigate();
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const leads = useStore(C.CRM_KEYS.leads), opps = useStore(C.CRM_KEYS.opps), contacts = useStore(C.CRM_KEYS.contacts), clients = useStore(C.CRM_KEYS.clients), mous = useStore(C.CRM_KEYS.mous);
  const staff = useStaffStore(T.STAFF_KEYS.clients);
  const canStaff = useStaffCap('clients').edit;
  const users = useActiveUsers();
  const lead = leads.list.find(l => l.id === opp.leadId);
  const client0 = clients.list.find(c => c.id === opp.clientId);
  const linkedMou = mou || mous.list.filter(m => m.oppId === opp.id).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
  const cands = contacts.list.filter(c => (opp.contactIds || []).includes(c.id) || (client0 && c.clientId === client0.id));
  const [f, setF] = React.useState<any>(() => ({
    name: String(client0?.name || opp.company || lead?.name || ''),
    start: linkedMou?.startDate || opp.startDate || S.TODAY_ISO,
    end: linkedMou?.endDate || opp.endDate || C.addMonths(linkedMou?.startDate || opp.startDate || S.TODAY_ISO, Number(opp.months) || 0),
    contactIds: cands.map(c => c.id), ownerEmail: '',
  }));
  const set = (p: any) => setF((x: any) => ({ ...x, ...p }));
  const [doneId, setDoneId] = React.useState('');
  const dup = staff.list.some(c => String(c.name || '').trim().toLowerCase() === String(f.name || '').trim().toLowerCase());
  const blocker = !canStaff ? 'You need Edit on Staffing → Clients to push a deal there.' : !String(f.name).trim() ? 'Client name is required.' : dup ? 'A staffing client with this name already exists.' : f.start && f.end && f.end < f.start ? 'The contract end date is before the start date.' : '';

  const confirm = () => {
    if (blocker) return;
    const today = S.TODAY_ISO;
    const clientId = client0?.id || S.uid('CLI');
    const chosen = cands.filter(c => f.contactIds.includes(c.id));
    const sc: any = T.staffClientFromDeal({ id: S.uid('SCL'), today, opp, client: client0, lead, contacts: chosen, mou: linkedMou });
    sc.name = String(f.name).trim(); sc.contractStart = f.start; sc.contractEnd = f.end; sc.ownerEmail = f.ownerEmail; sc.crmClientId = clientId;
    sc.statusLog[0].by = String(S.TODAY_ISO && ((admin?.users || []).find((u: any) => (u.email || '').toLowerCase() === (email || '').toLowerCase())?.name || email));
    staff.upsert(sc);
    clients.upsert({ ...(client0 || { id: clientId, createdAt: today, leadId: opp.leadId || '' }), name: sc.name, status: 'Active', staffClientId: sc.id, updatedAt: today, wonOn: client0?.wonOn || opp.wonOn || today, clientType: client0?.clientType || opp.clientType || '', owner: client0?.owner || opp.owner || '' });
    contacts.set(l => l.map(c => f.contactIds.includes(c.id) ? { ...c, clientId, company: sc.name } : c));
    opps.upsert({ ...opp, stage: 'Won', probability: 100, clientId, staffClientId: sc.id, wonOn: opp.wonOn || today, startDate: f.start, endDate: f.end, updatedAt: today });
    if (opp.leadId) leads.set(l => l.map(x => x.id === opp.leadId ? { ...x, clientId, stage: 'Qualified' } : x));
    mous.set(l => l.map(m => m.oppId === opp.id ? { ...m, clientId } : m));
    logActivity({ module: 'CRM', action: `Pushed "${opp.name}" to Staffing as client "${sc.name}"` });
    setDoneId(sc.id);
  };

  if (doneId) return (
    <Modal title="Done: client sent to Staffing" onClose={() => { onClose(); onDone?.(); }}
      footer={<><Btn kind="ghost" onClick={() => { onClose(); onDone?.(); }}>Close</Btn>{S.staffCan(email, admin, 'clients', 'View') && <Btn onClick={() => navigate('/staffclients', { state: { clientId: doneId } })}>Open in Staffing</Btn>}</>}>
      <p className="text-sm text-slate-600">The client is now in <b>Staffing → Onboarding</b>. Fill in the fee, payroll cycle and departments on the Staffing Clients page, then work through the onboarding checklist. No Project Master project is created for staffing clients.</p>
    </Modal>
  );
  return (
    <Modal title="Push to Staffing" sub={`From opportunity: ${opp.name}`} onClose={onClose}
      footer={<>{blocker ? <span className="text-xs text-red-600 mr-auto">{blocker}</span> : <span className="mr-auto" />}<Btn kind="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!!blocker} onClick={confirm}>Create staffing client</Btn></>}>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="col-span-2"><L t="Client name *"><input className={inputCls} value={f.name} onChange={e => set({ name: e.target.value })} /></L></div>
        <L t="Contract start"><input type="date" className={inputCls} value={f.start} onChange={e => set({ start: e.target.value })} /></L>
        <L t="Contract end"><input type="date" className={inputCls} value={f.end} onChange={e => set({ end: e.target.value })} /></L>
        <div className="col-span-2"><L t="Account owner (key accounts)"><select className={inputCls} value={f.ownerEmail} onChange={e => set({ ownerEmail: e.target.value })}><option value="">Decide later</option>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}</select></L></div>
      </div>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Client contacts that go with it</div>
      {!cands.length && <div className="text-xs text-slate-400 mb-3">No contacts are linked to this opportunity yet. Add them on the Staffing Clients page.</div>}
      <div className="space-y-1.5 mb-4">{cands.map(c => (
        <label key={c.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.contactIds.includes(c.id)} onChange={e => set({ contactIds: e.target.checked ? [...f.contactIds, c.id] : f.contactIds.filter((x: string) => x !== c.id) })} /><span className="flex-1 truncate">{c.name}{c.designation ? ` · ${c.designation}` : ''}{c.email ? ` · ${c.email}` : ''}</span></label>))}</div>
      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">The client is created with status <b>Onboarding</b> in Staffing, and the opportunity is marked <b>Won</b>. No Project Master project is created.</div>
    </Modal>
  );
}

export default function PushDeal(props: { opp: any; mou?: any; onClose: () => void; onDone?: () => void }) {
  const isStaffing = useIsStaffingDeal();
  return isStaffing(props.opp) ? <PushToStaffing {...props} /> : <ConvertDeal {...props} />;
}
