import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, StagePicker, Btn, fmtMoney, fmtDate, useStore } from './CrmKit';
import ImportLeads, { downloadLeadTemplate } from './ImportLeads';

export default function CrmLeads() {
  const opps = useStore(C.CRM_KEYS.opps);
  const contacts = useStore(C.CRM_KEYS.contacts);
  const leads = useStore(C.CRM_KEYS.leads);
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { team } = React.useContext(S.TeamDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [importing, setImporting] = React.useState(false);

  // Locations come from the saved list (admin_data 'crm:locations'); the first visit saves the starting list:
  // the 14 Kerala districts plus Karnataka and Tamil Nadu.
  const savedLocs = admin?.[C.LOCATIONS_KEY];
  React.useEffect(() => { if (!Array.isArray(savedLocs) || !savedLocs.length) patchAdmin(C.LOCATIONS_KEY, C.DEFAULT_LOCATIONS); }, []); // eslint-disable-line
  const locations: string[] = Array.isArray(savedLocs) && savedLocs.length ? savedLocs : C.DEFAULT_LOCATIONS;
  // Lead owners: the active teammates in Trace.
  const owners: string[] = React.useMemo(() => (team || []).filter((m: any) => !m.status || m.status === 'Active').map((m: any) => m.name).filter(Boolean).sort((a: string, b: string) => a.localeCompare(b)), [team]);

  const changeStage = (r: any, stage: string) => {
    if (stage === r.stage) return;
    let lostReason = r.lostReason;
    if (stage === 'Lost') { const why = window.prompt(`Why was "${r.name}" lost? (a short reason)`); if (why === null) return; lostReason = why.trim(); }
    leads.upsert({ ...r, stage, lostReason, updatedAt: S.TODAY_ISO });
    logActivity({ module: 'CRM', action: `Lead "${r.name}" moved to ${stage}` });
  };
  const convert = (lead: any, api: any) => {
    const today = S.TODAY_ISO;
    let cid = lead.contactId;
    if (lead.contactName && !cid) {
      cid = S.uid('CON');
      contacts.upsert({ id: cid, name: lead.contactName, designation: lead.designation || '', email: lead.email || '', phone: lead.phone || '', company: lead.name, leadId: lead.id, createdAt: today });
    }
    const oid = S.uid('OPP');
    opps.upsert({ id: oid, name: `${lead.name} - Consulting`, company: lead.name, leadId: lead.id, industry: lead.industry || '', stage: 'Discovery', probability: C.STAGE_PROB.Discovery, monthlyFee: Number(lead.estValue) || 0, months: 12, owner: lead.owner || '', contactIds: cid ? [cid] : [], createdAt: today });
    api.save({ ...lead, stage: 'Qualified', oppId: oid, contactId: cid || '' });
  };
  return (
    <>
    <CrmList title="Leads" sub="People and companies you may work with. Qualify a lead, then convert it to an opportunity." storeKey={C.CRM_KEYS.leads} prefix="LEAD" addLabel="+ New Lead" noun="lead"
      headerRight={<><Btn kind="ghost" onClick={() => downloadLeadTemplate()}>Template</Btn><Btn kind="ghost" onClick={() => setImporting(true)}>Import from Excel</Btn></>}
      statusKey="stage" statuses={C.LEAD_STAGES} label={r => r.name} searchText={r => `${r.name} ${r.contactName} ${r.email} ${r.phone} ${r.industry} ${r.owner} ${r.source}`}
      blank={() => ({ id: S.uid('LEAD'), createdAt: S.TODAY_ISO, stage: 'New', source: 'Referral' })}
      tiles={list => [
        { l: 'Leads', v: String(list.length), bar: 'bg-slate-300' },
        { l: 'Open (new / contacted)', v: String(list.filter(l => l.stage === 'New' || l.stage === 'Contacted').length), bar: 'bg-blue-400' },
        { l: 'Qualified', v: String(list.filter(l => l.stage === 'Qualified').length), bar: 'bg-emerald-400', sub: list.length ? `${Math.round(list.filter(l => l.stage === 'Qualified').length / list.length * 100)}% of all leads` : '' },
        { l: 'Est. monthly value (open)', v: fmtMoney(list.filter(l => l.stage !== 'Lost' && l.stage !== 'Qualified').reduce((a, l) => a + (Number(l.estValue) || 0), 0)), bar: 'bg-amber-400' },
      ]}
      fields={[
        { k: 'name', label: 'Company / lead name', required: true, span: 2 },
        { k: 'contactName', label: 'Contact person' }, { k: 'designation', label: 'Designation' },
        { k: 'email', label: 'Email', type: 'email' }, { k: 'phone', label: 'Phone', type: 'tel' },
        { k: 'source', label: 'Source', type: 'select', options: C.LEAD_SOURCES }, { k: 'stage', label: 'Stage', type: 'select', options: C.LEAD_STAGES },
        { k: 'industry', label: 'Industry' },
        { k: 'location', label: 'Location', type: 'select', options: ctx => locations.map(l => ({ v: l, l })) },
        { k: 'website', label: 'Website' }, { k: 'estValue', label: 'Estimated monthly fee (₹)', type: 'number' },
        { k: 'owner', label: 'Lead owner', type: 'select', options: ctx => owners.map(o => ({ v: o, l: o })) },
        { k: 'lostReason', label: 'Why was it lost?', type: 'textarea', show: r => r.stage === 'Lost' },
        { k: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      cols={[
        { h: 'Lead', render: r => <div><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{r.industry || '—'}</div></div> },
        { h: 'Contact', render: r => <div className="text-xs leading-relaxed"><div>{r.contactName || '—'}</div><div className="text-slate-400">{r.email || r.phone || ''}</div></div> },
        { h: 'Source', render: r => r.source || '—' },
        { h: 'Est. fee / mo', render: r => r.estValue ? fmtMoney(r.estValue) : '—', cls: 'whitespace-nowrap' },
        { h: 'Location', render: r => r.location || '—' },
        { h: 'Owner', render: r => r.owner || '—' },
        { h: 'Status', render: r => <StagePicker value={r.stage} options={C.LEAD_STAGES} onChange={v => changeStage(r, v)} /> },
        { h: 'Added', render: r => fmtDate(r.createdAt), cls: 'whitespace-nowrap' },
      ]}
      extra={(rec, api) => (
        <div className="mt-5 rounded-xl border border-slate-200 p-4 bg-slate-50">
          {rec.oppId ? <div className="text-sm text-slate-600">This lead has been converted to an opportunity. Find it on the Opportunities page.</div>
            : rec.stage === 'Lost' ? <div className="text-sm text-slate-500">A lost lead cannot be converted.</div>
            : <><div className="text-sm text-slate-600 mb-2">Ready to pursue? This creates an opportunity and a contact from this lead and marks the lead Qualified.</div><Btn onClick={() => convert(rec, api)}>Convert to opportunity</Btn></>}
        </div>
      )}
    />
    {importing && <ImportLeads owners={owners} locations={locations} onClose={() => setImporting(false)} />}
    </>
  );
}
