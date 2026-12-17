import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, Pill, Btn, fmtMoney, useStore, useLeadSync } from './CrmKit';
import { clientWonOn } from '../../crmReminders';
import PushDeal, { useIsStaffingDeal, useNoOnboardingDeal } from './PushDeal';

export default function CrmClients() {
  const navigate = useNavigate();
  const contacts = useStore(C.CRM_KEYS.contacts);
  const opps = useStore(C.CRM_KEYS.opps);
  const [conv, setConv] = React.useState<any>(null);
  useLeadSync();
  const isStaffing = useIsStaffingDeal();
  const noOnb = useNoOnboardingDeal();
  return (
    <>
      <CrmList title="Clients" sub="Companies you have won. Created when an opportunity is converted, or added by hand." storeKey={C.CRM_KEYS.clients} monthFilter tilesAllMonths prefix="CLI" addLabel="+ New Client" noun="client"
        statusKey="status" statuses={['Active', 'Inactive']} label={r => r.name} searchText={r => `${r.name} ${r.industry} ${r.location} ${r.website}`}
        blank={() => ({ id: S.uid('CLI'), createdAt: S.TODAY_ISO, status: 'Active', software: [] })}
        beforeSave={(r, isNew, ctx) => {
          const old = (ctx.admin?.[C.CRM_KEYS.clients] || []).find((x: any) => x.id === r.id);
          if ((old?.deliveryStatus || '') !== (r.deliveryStatus || '')) {
            const me = String(ctx.email || '').toLowerCase(); const owner = String(r.ownerEmail || r.addedByEmail || '').toLowerCase();
            const bdId = S.deptMapOf(ctx.admin).departments.find((d: any) => d.kind === 'bd')?.id || 'bd';
            const ok = ctx.isL1 || !owner || owner === me || S.deptManagerOf(owner, ctx.admin, bdId)?.email === me;
            if (!ok) return 'Delivery Status is updated by the person who added the lead (or their reporting manager).';
            r.deliveryDoneOn = r.deliveryStatus ? S.TODAY_ISO : '';
          }
        }}
        sort={(a, b) => String(a.name || '').localeCompare(String(b.name || ''))}
        tiles={list => [
          { l: 'Clients', v: String(list.length), bar: 'bg-slate-300' },
          { l: 'Active', v: String(list.filter(c => c.status !== 'Inactive').length), bar: 'bg-emerald-400' },
          { l: 'With a project', v: String(list.filter(c => opps.list.some(o => o.clientId === c.id && o.projectId)).length), bar: 'bg-blue-400' },
          { l: 'Monthly fees won', v: fmtMoney(opps.list.filter(o => o.projectId).reduce((a, o) => a + (Number(o.monthlyFee) || 0), 0)), bar: 'bg-amber-400' },
        ]}
        fields={[
          { k: 'name', label: 'Client name', required: true, span: 2 }, { k: 'industry', label: 'Industry', type: 'select', options: ctx => C.crmSettings(ctx.admin).industries.map((i: string) => ({ v: i, l: i })) }, { k: 'clientType', label: 'Client Type', type: 'select', options: ctx => C.crmSettings(ctx.admin).clientTypes.map(t => ({ v: t.id, l: `${t.id} · ${t.desc}` })) }, { k: 'companySize', label: 'Company size', type: 'select', options: C.COMPANY_SIZES }, { k: 'location', label: 'Location' },
          { k: 'contactName', label: 'Contact person' }, { k: 'designation', label: 'Designation' }, { k: 'phone', label: 'Phone', type: 'tel' }, { k: 'email', label: 'Email', type: 'email' },
          { k: 'website', label: 'Website' }, { k: 'status', label: 'Status', type: 'select', options: ['Active', 'Inactive'] },
          { k: 'deliveryStatus', label: 'Delivery Status', type: 'select', options: ['Yes', 'No'], hint: 'Yes = service delivered. No = the client dropped out and no revenue was realised. Due 90 days after the client is won.' },
          { k: 'keyAccount', label: 'Key account manager', type: 'select', options: ctx => ((ctx.team || []) as any[]).filter(m => !m.status || m.status === 'Active').map(m => m.name).filter(Boolean).sort().map((n: string) => ({ v: n, l: n })), hint: 'Name the key account manager within 7 days of winning the client.' },
          { k: 'software', label: 'Software they use', type: 'list', span: 2 },
          { k: 'ownerContactId', label: 'Client owner (main contact)', type: 'select', span: 2, options: ctx => ((ctx.admin?.[C.CRM_KEYS.contacts] || []) as any[]).map(c => ({ v: c.id, l: `${c.name}${c.company ? ' · ' + c.company : ''}` })) },
          { k: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        cols={[
          { h: 'Client', render: r => <div><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{r.industry || '—'}</div></div> },
          { h: 'Type', render: r => r.clientType ? <span className="font-medium">{r.clientType}</span> : <span className="text-slate-300">—</span> },
          { h: 'Delivery', render: r => r.deliveryStatus ? <span className={r.deliveryStatus === 'Yes' ? 'text-emerald-600' : 'text-red-600'}>{r.deliveryStatus}</span> : clientWonOn(r, opps.list) ? <span className={S.TODAY_ISO > C.addDays(clientWonOn(r, opps.list), 90) ? 'text-red-600 text-xs' : 'text-slate-400 text-xs'}>Due {C.addDays(clientWonOn(r, opps.list), 90).split('-').reverse().join('-')}</span> : <span className="text-slate-300">—</span> },
          { h: 'Key account', render: r => r.keyAccount || (clientWonOn(r, opps.list) ? <span className="text-amber-600 text-xs">Missing</span> : <span className="text-slate-300">—</span>) },
          { h: 'Location', render: r => r.location || '—' },
          { h: 'Contacts', render: r => contacts.list.filter(c => c.clientId === r.id).length },
          { h: 'Projects', render: r => { const m = opps.list.filter(o => o.clientId === r.id && o.projectId).map(o => o.projectId); return m.length ? m.join(', ') : <span className="text-slate-300">—</span>; } },
          { h: 'Status', render: r => <Pill v={r.status || 'Active'} /> },
        ]}
        extra={(rec) => {
          const mine = opps.list.filter(o => o.clientId === rec.id);
          const cons = contacts.list.filter(c => c.clientId === rec.id);
          return (
            <div className="mt-5 space-y-4">
              <div><div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Contacts</div>
                {cons.length ? cons.map(c => <div key={c.id} className="text-sm text-slate-700">{c.name}{c.designation ? ` · ${c.designation}` : ''}{c.email ? ` · ${c.email}` : ''}</div>) : <div className="text-xs text-slate-400">No contacts linked yet. Link them from the Contacts page.</div>}</div>
              <div><div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Deals and projects</div>
                {mine.length ? mine.map(o => (
                  <div key={o.id} className="flex items-center gap-2 py-1.5 border-b border-slate-100 last:border-0">
                    <span className="flex-1 text-sm text-slate-700 truncate">{o.name}</span><Pill v={o.stage} />
                    {o.staffClientId ? <span className="text-xs text-emerald-600">In Staffing</span> : o.projectId ? <Btn kind="ghost" onClick={() => navigate('/projects', { state: { projectId: o.projectId } })}>Open {o.projectId}</Btn> : noOnb(o) ? <span className="text-xs text-slate-400">No onboarding</span> : <Btn kind="ghost" onClick={() => setConv(o)}>{isStaffing(o) ? 'Push to Staffing' : 'Create project'}</Btn>}
                  </div>)) : <div className="text-xs text-slate-400">No deals yet.</div>}</div>
            </div>
          );
        }}
      />
      {conv && <PushDeal opp={conv} onClose={() => setConv(null)} />}
    </>
  );
}
