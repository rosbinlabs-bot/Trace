import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { Modal, Btn, inputCls, useStore, useCrmCap } from './CrmKit';
import * as P from '../../products';

// "Convert to client & create project": the single hand-off from CRM to Project Master.
// Everything captured on the lead, opportunity, client, contacts and MoU is carried into the new project.
const L = ({ t, children, span }: any) => <label className={span ? 'col-span-2' : ''}><span className="block text-xs text-slate-500 mb-1">{t}</span>{children}</label>;

export default function ConvertDeal({ opp, mou, onClose, onDone }: { opp: any; mou?: any; onClose: () => void; onDone?: () => void }) {
  const navigate = useNavigate();
  const dO = useCrmCap('opps'), dP = useCrmCap('proposals'), dM = useCrmCap('mous');
  const canDelDeal = dO.del && dP.del && dM.del;
  const { projects, setProjects } = React.useContext(S.ProjectsDataContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const leads = useStore(C.CRM_KEYS.leads), opps = useStore(C.CRM_KEYS.opps), contacts = useStore(C.CRM_KEYS.contacts), clients = useStore(C.CRM_KEYS.clients), mous = useStore(C.CRM_KEYS.mous), proposals = useStore(C.CRM_KEYS.proposals);
  const lead = leads.list.find(l => l.id === opp.leadId);
  const { admin: adm } = React.useContext(S.AdminDataContext) as any;
  // Recruitment / staffing deals are paid as an agreed % after the service: no monthly fee or billing cycle to enter.
  const feeOnly = P.isFeeOnlyProduct((Array.isArray(adm?.[P.PRODUCTS_KEY]) ? adm[P.PRODUCTS_KEY] : []).find((x: any) => x.id === opp.productId));
  const client0 = clients.list.find(c => c.id === opp.clientId);
  const linkedMou = mou || mous.list.filter(m => m.oppId === opp.id).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
  const cands = contacts.list.filter(c => (opp.contactIds || []).includes(c.id) || (client0 && c.clientId === client0.id));
  const [f, setF] = React.useState<any>(() => ({
    mouNo: String(linkedMou?.mouNo ?? ''), projectName: String(opp.projectName || opp.name || ''),
    start: linkedMou?.startDate || opp.startDate || S.TODAY_ISO, end: linkedMou?.endDate || opp.endDate || C.addMonths(linkedMou?.startDate || opp.startDate || S.TODAY_ISO, Number(opp.months) || 0),
    monthlyFee: linkedMou?.monthlyFee ?? opp.monthlyFee ?? 0, billing: [linkedMou?.billing, opp.billing].find(b => b && b !== 'After service') || (opp.billing === 'After service' || linkedMou?.billing === 'After service' ? 'One Time' : 'Monthly'),
    clientName: String(client0?.name || opp.company || lead?.name || ''), industry: client0?.industry || opp.industry || lead?.industry || '',
    location: client0?.location || lead?.location || '', website: client0?.website || lead?.website || '', software: Array.isArray(client0?.software) ? client0.software : [],
    contactIds: cands.map(c => c.id), ownerId: client0?.ownerContactId || cands[0]?.id || '',
  }));
  const set = (p: any) => setF((x: any) => ({ ...x, ...p }));
  const [done, setDone] = React.useState<string>('');
  const blocker = C.pushBlockers(opp, f.mouNo, (projects || []).map((p: any) => p.id)) || (!String(f.clientName || '').trim() ? 'Client name is required.' : !String(f.projectName || '').trim() ? 'Project name is required.' : '');

  const deleteDeal = () => {
    if ((opp.projectId && (projects || []).some((p: any) => p.id === opp.projectId))) { window.alert(`This deal is already a project (${opp.projectId}) in Project Master. Use "Remove from Project Master" on the deal first.`); return; }
    const ps = proposals.list.filter(p => p.oppId === opp.id), ms = mous.list.filter(m => m.oppId === opp.id);
    if (!window.confirm(`Delete the deal "${opp.name}"?${ps.length || ms.length ? ` Its ${ps.length} proposal(s) and ${ms.length} MoU(s) will be deleted too.` : ''} This cannot be undone.`)) return;
    opps.remove(opp.id); ps.forEach(p => proposals.remove(p.id)); ms.forEach(m => mous.remove(m.id));
    logActivity({ module: 'CRM', action: `Deleted opportunity "${opp.name}"` });
    onClose(); onDone?.();
  };

  const confirm = () => {
    if (blocker) return;
    const today = S.TODAY_ISO;
    const clientId = client0?.id || S.uid('CLI');
    const chosen = cands.filter(c => f.contactIds.includes(c.id));
    const client = { ...(client0 || { id: clientId, createdAt: today, leadId: opp.leadId || '' }), name: String(f.clientName).trim(), industry: f.industry, location: f.location, website: f.website, software: f.software, status: 'Active', ownerContactId: f.ownerId || '', updatedAt: today };
    clients.upsert({ ...client, wonOn: client.wonOn || opp.wonOn || today, clientType: client.clientType || opp.clientType || '', owner: client.owner || opp.owner || '' });
    contacts.set(l => l.map(c => f.contactIds.includes(c.id) ? { ...c, clientId, company: client.name } : c));
    const project = C.buildProjectFromDeal({ opp: { ...opp, projectName: String(f.projectName).trim(), startDate: f.start, endDate: f.end, monthlyFee: f.monthlyFee, billing: f.billing }, client, contacts: chosen, mou: linkedMou && { ...linkedMou, startDate: f.start, endDate: f.end, monthlyFee: f.monthlyFee, billing: f.billing }, mouNo: f.mouNo, defaults: { today, engagement: (settings.engagementTypes && settings.engagementTypes[0]) || 'Fixed Scope' }, key: S.uid('KEY') });
    setProjects((rs: any[]) => [...rs, project]);
    opps.upsert({ ...opp, stage: 'Won', probability: 100, clientId, projectId: project.id, wonOn: today, startDate: f.start, endDate: f.end, monthlyFee: f.monthlyFee, billing: f.billing, updatedAt: today });
    if (opp.leadId) leads.set(l => l.map(x => x.id === opp.leadId ? { ...x, clientId, stage: 'Qualified' } : x));
    mous.set(l => l.map(m => m.oppId === opp.id ? { ...m, clientId } : m));
    logActivity({ module: 'CRM', action: `Converted "${opp.name}" to client "${client.name}" and created project ${project.id}`, project: project.name });
    setDone(project.id);
  };

  if (done) return (
    <Modal title="Done: client and project created" onClose={() => { onClose(); onDone?.(); }}
      footer={<><Btn kind="ghost" onClick={() => { onClose(); onDone?.(); }}>Close</Btn><Btn onClick={() => navigate('/projects', { state: { projectId: done } })}>Open in Project Master</Btn></>}>
      <p className="text-sm text-slate-600">Project <b>{done}</b> is now in Project Master with the details from the lead, opportunity, client and contacts. Check it there and add the team before confirming it.</p>
    </Modal>
  );

  return (
    <Modal title="Convert to client & create project" sub={`From opportunity: ${opp.name}`} onClose={onClose}
      footer={<>{canDelDeal && <Btn kind="danger" onClick={deleteDeal}>Delete deal</Btn>}{blocker ? <span className="text-xs text-red-600 mr-auto ml-3">{blocker}</span> : <span className="mr-auto" />}<Btn kind="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!!blocker} onClick={confirm}>Create client & project</Btn></>}>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Project</div>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <L t="MoU No. (becomes the project ID) *"><input className={inputCls} value={f.mouNo} onChange={e => set({ mouNo: e.target.value })} /></L>
        <L t="Project name *"><input className={inputCls} value={f.projectName} onChange={e => set({ projectName: e.target.value })} /></L>
        <L t="Start date"><input type="date" className={inputCls} value={f.start} onChange={e => set({ start: e.target.value })} /></L>
        <L t="End date"><input type="date" className={inputCls} value={f.end} onChange={e => set({ end: e.target.value })} /></L>
        {feeOnly
          ? <div className="col-span-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">Fee: <b>{(linkedMou?.agreedPercent ?? opp.agreedPercent) !== undefined && (linkedMou?.agreedPercent ?? opp.agreedPercent) !== '' ? `${linkedMou?.agreedPercent ?? opp.agreedPercent}% agreed fee` : 'agreed % not set yet'}</b>, billed after the service. No monthly fee applies.</div>
          : <>
        <L t="Monthly fee (₹)"><input type="number" className={inputCls} value={f.monthlyFee} onChange={e => set({ monthlyFee: Number(e.target.value) })} /></L>
        <L t="Billing"><select className={inputCls} value={f.billing} onChange={e => set({ billing: e.target.value })}>{C.BILLING_TYPES.map(b => <option key={b}>{b}</option>)}</select></L>
          </>}
      </div>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Client</div>
      <div className="grid grid-cols-2 gap-3 mb-4">
        <L t="Client name *"><input className={inputCls} value={f.clientName} onChange={e => set({ clientName: e.target.value })} /></L>
        <L t="Industry"><input className={inputCls} value={f.industry} onChange={e => set({ industry: e.target.value })} /></L>
        <L t="Location"><input className={inputCls} value={f.location} onChange={e => set({ location: e.target.value })} /></L>
        <L t="Website"><input className={inputCls} value={f.website} onChange={e => set({ website: e.target.value })} /></L>
      </div>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Client contacts that go to the project</div>
      {!cands.length && <div className="text-xs text-slate-400 mb-3">No contacts are linked to this opportunity yet. You can add them in Project Master afterwards.</div>}
      <div className="space-y-1.5 mb-4">
        {cands.map(c => (
          <div key={c.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.contactIds.includes(c.id)} onChange={e => set({ contactIds: e.target.checked ? [...f.contactIds, c.id] : f.contactIds.filter((x: string) => x !== c.id) })} />
            <span className="flex-1 truncate">{c.name}{c.designation ? ` · ${c.designation}` : ''}{c.email ? ` · ${c.email}` : ''}</span>
            <label className="text-xs text-slate-500 flex items-center gap-1"><input type="radio" name="owner" checked={f.ownerId === c.id} disabled={!f.contactIds.includes(c.id)} onChange={() => set({ ownerId: c.id })} />Client owner</label>
          </div>
        ))}
      </div>
      <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-500">
        The project is created as <b>Yet to Start</b> and not confirmed, with no team yet. The opportunity is marked <b>Won</b> and the client is added to the Clients page.
      </div>
    </Modal>
  );
}
