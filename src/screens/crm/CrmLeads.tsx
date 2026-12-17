import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, StagePicker, useLeadSync, Btn, fmtMoney, fmtDate, useStore } from './CrmKit';
import { LeadForm } from './Forms';
import ImportLeads, { downloadLeadTemplate } from './ImportLeads';

export default function CrmLeads() {
  const opps = useStore(C.CRM_KEYS.opps);
  const contacts = useStore(C.CRM_KEYS.contacts);
  const leads = useStore(C.CRM_KEYS.leads);
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { team } = React.useContext(S.TeamDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [importing, setImporting] = React.useState(false);
  // Only Strategic Leads and Project Heads (L1, L2) can delete a lead once it is added (a Super Admin can too).
  const { email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const meUser = ((admin?.users || []) as any[]).find(u => (u.email || '').toLowerCase() === (myEmail || '').toLowerCase());
  const myLevel = meUser?.level || S.designationHierarchyLevel(meUser?.designation, admin);
  const canDeleteLead = S.isSuperAdmin(myEmail, admin) || myLevel === 'L1' || myLevel === 'L2';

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
  useLeadSync();
  return (
    <>
    <CrmList title="Leads" sub="People and companies you may work with. Set a lead to Qualified and it moves to Opportunities (Discovery) automatically." storeKey={C.CRM_KEYS.leads} canDelete={() => canDeleteLead} prefix="LEAD" addLabel="+ New Lead" noun="lead"
      headerRight={<><Btn kind="ghost" onClick={() => downloadLeadTemplate()}>Template</Btn><Btn kind="ghost" onClick={() => setImporting(true)}>Import from Excel</Btn></>}
      statusKey="stage" statuses={C.LEAD_STAGES} label={r => r.name} searchText={r => `${r.name} ${r.contactName} ${r.email} ${r.phone} ${r.industry} ${r.owner} ${r.source}`}
      blank={() => ({ id: S.uid('LEAD'), createdAt: S.TODAY_ISO, stage: 'New', source: 'Referral', owner: meUser?.name || '', createdByEmail: String(myEmail || '').toLowerCase() })}
      beforeSave={(r) => {
        const ph = C.checkPhone(r.phone); if (!ph.ok) return ph.error;
        r.phone = ph.value;
        const clash = C.phoneClash(leads.list, r);
        if (clash) return `This phone number already belongs to the lead "${clash.name}" for the same product. Pick a different product, or open that lead instead.`;
      }}
      tiles={list => [
        { l: 'Leads', v: String(list.length), bar: 'bg-slate-300' },
        { l: 'Open (new / contacted)', v: String(list.filter(l => l.stage === 'New' || l.stage === 'Contacted').length), bar: 'bg-blue-400' },
        { l: 'Qualified', v: String(list.filter(l => l.stage === 'Qualified').length), bar: 'bg-emerald-400', sub: list.length ? `${Math.round(list.filter(l => l.stage === 'Qualified').length / list.length * 100)}% of all leads` : '' },
        { l: 'Est. monthly value (open)', v: fmtMoney(list.filter(l => l.stage !== 'Lost' && l.stage !== 'Qualified').reduce((a, l) => a + (Number(l.estValue) || 0), 0)), bar: 'bg-amber-400' },
      ]}
      fields={[
        { k: 'name', label: 'Company / lead name', required: true, span: 2 },
        { k: 'contactName', label: 'Contact person', required: true }, { k: 'designation', label: 'Designation', required: true },
        { k: 'email', label: 'Email', type: 'email' }, { k: 'phone', label: 'Phone', type: 'tel', required: true },
        { k: 'source', label: 'Source', type: 'select', options: C.LEAD_SOURCES }, { k: 'stage', label: 'Stage', type: 'select', options: C.LEAD_STAGES },
        { k: 'industry', label: 'Industry', type: 'select', options: ctx => C.crmSettings(ctx.admin).industries.map((i: string) => ({ v: i, l: i })) }, { k: 'companySize', label: 'Company size', type: 'select', options: C.COMPANY_SIZES },
        { k: 'location', label: 'Location', required: true, type: 'select', options: ctx => locations.map(l => ({ v: l, l })) },
        { k: 'website', label: 'Website', required: true }, { k: 'estValue', label: 'Estimated monthly fee (₹)', type: 'number' },
        { k: 'owner', label: 'Lead owner', type: 'select', options: ctx => owners.map(o => ({ v: o, l: o })) },
        { k: 'lostReason', label: 'Why was it lost?', type: 'textarea', show: r => r.stage === 'Lost' },
        { k: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      cols={[
        { h: 'Lead', render: r => <div><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{[r.industry, r.companySize ? r.companySize + ' staff' : ''].filter(Boolean).join(' · ') || '—'}</div>{C.isDuplicateLead(leads.list, r) && <span className="inline-block mt-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">Duplicate lead</span>}</div> },
        { h: 'Contact', render: r => <div className="text-xs leading-relaxed"><div>{r.contactName || '—'}</div><div className="text-slate-400">{r.email || r.phone || ''}</div></div> },
        { h: 'Source', render: r => r.source || '—' },
        { h: 'Est. fee / mo', render: r => r.estValue ? fmtMoney(r.estValue) : '—', cls: 'whitespace-nowrap' },
        { h: 'Location', render: r => r.location || '—' },
        { h: 'Owner', render: r => r.owner || '—' },
        { h: 'Status', render: r => <StagePicker value={r.stage} options={C.LEAD_STAGES} onChange={v => changeStage(r, v)} /> },
        { h: 'Added', render: r => fmtDate(r.createdAt), cls: 'whitespace-nowrap' },
      ]}
      wide renderForm={(rec, setRec, ctx) => <LeadForm rec={rec} setRec={setRec} ctx={ctx} owners={owners} locations={locations} />}
      extra={rec => (
        <div className="mt-5 rounded-xl border border-slate-200 p-4 bg-slate-50 text-sm text-slate-600">
          {rec.oppId ? 'This lead is Qualified, so its opportunity is already on the Opportunities page (Discovery stage).'
            : rec.stage === 'Lost' ? 'This lead is Lost.'
            : 'When this lead is set to Qualified, an opportunity is created automatically in the Discovery stage.'}
        </div>
      )}
    />
    {importing && <ImportLeads owners={owners} locations={locations} onClose={() => setImporting(false)} />}
    </>
  );
}
