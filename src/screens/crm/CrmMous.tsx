import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, Pill, Btn, fmtMoney, fmtDate, openFile, useStore } from './CrmKit';
import PushDeal, { useIsStaffingDeal, useNoOnboardingDeal } from './PushDeal';
import { DocPrompt, DocHistory } from './DocVersions';
import * as P from '../../products';

export default function CrmMous() {
  const opps = useStore(C.CRM_KEYS.opps);
  const clients = useStore(C.CRM_KEYS.clients);
  const [conv, setConv] = React.useState<any>(null);
  const isStaffing = useIsStaffingDeal();
  const noOnb = useNoOnboardingDeal();
  const [convMou, setConvMou] = React.useState<any>(null);
  const [up, setUp] = React.useState<any>(null);
  const nameOf = (id: string) => opps.list.find(o => o.id === id)?.name || '—';
  // Recruitment / staffing deals are paid as an agreed % of the fee after the service, so their MoU has no monthly fee or billing cycle.
  const { admin: adm } = React.useContext(S.AdminDataContext) as any;
  const prods: P.Product[] = Array.isArray(adm?.[P.PRODUCTS_KEY]) ? adm[P.PRODUCTS_KEY] : [];
  const feeOnlyOpp = (oppId: string) => { const o = opps.list.find(x => x.id === oppId); return !!o && P.isFeeOnlyProduct(prods.find(x => x.id === o.productId)); };
  const pctOf = (r: any) => { const o = opps.list.find(x => x.id === r.oppId); const v = r.agreedPercent !== undefined && r.agreedPercent !== '' ? r.agreedPercent : o?.agreedPercent; return v === undefined || v === '' ? '—' : `${v}%`; };
  return (
    <>
      <CrmList title="MoU" sub="Every MoU version is kept with its date and time. The newest version is the final one. The MoU number becomes the project ID." storeKey={C.CRM_KEYS.mous} monthFilter prefix="MOU" addLabel="+ New MoU" noun="MoU"
        statusKey="status" statuses={C.MOU_STATUS} label={r => r.mouNo} searchText={r => `${r.mouNo} ${nameOf(r.oppId)}`}
        blank={() => ({ id: S.uid('MOU'), createdAt: S.TODAY_ISO, status: 'Draft', billing: 'Monthly' })}
        beforeSave={(r, isNew, ctx) => { if (feeOnlyOpp(r.oppId)) { r.billing = 'After service'; r.monthlyFee = ''; if (r.agreedPercent === undefined || r.agreedPercent === '') r.agreedPercent = opps.list.find(x => x.id === r.oppId)?.agreedPercent ?? ''; } const dup = ((ctx.admin?.[C.CRM_KEYS.mous] || []) as any[]).some(m => m.id !== r.id && (m.mouNo || '').trim().toLowerCase() === (r.mouNo || '').trim().toLowerCase()); return dup ? 'This MoU No. already exists.' : ''; }}
        afterSave={(r) => { const op = opps.list.find(o => o.id === r.oppId); if (r.keyAccount && op?.clientId) clients.set(l => l.map(c => c.id === op.clientId ? { ...c, keyAccount: r.keyAccount } : c)); if (r.status === 'Signed' && r.oppId) opps.set(l => l.map(o => o.id === r.oppId && o.stage !== 'Won' && o.stage !== 'Lost' ? { ...o, stage: 'MoU', probability: C.STAGE_PROB.MoU } : o)); }}
        tiles={list => [
          { l: 'MoUs', v: String(list.length), bar: 'bg-slate-300' },
          { l: 'Out for signature', v: String(list.filter(m => m.status === 'Sent' || m.status === 'Negotiating').length), bar: 'bg-blue-400' },
          { l: 'Signed', v: String(list.filter(m => m.status === 'Signed').length), bar: 'bg-emerald-400' },
          { l: 'Signed, no project yet', v: String(list.filter(m => m.status === 'Signed' && !opps.list.find(o => o.id === m.oppId)?.projectId).length), bar: 'bg-amber-400' },
        ]}
        fields={[
          { k: 'mouNo', label: 'MoU No.', required: true, hint: 'Becomes the project ID. Must be unique.' },
          { k: 'oppId', label: 'Opportunity', type: 'select', required: true, options: () => opps.list.map(o => ({ v: o.id, l: `${o.name} · ${o.company || ''}` })) },
          { k: 'status', label: 'Status', type: 'select', options: C.MOU_STATUS }, { k: 'signedOn', label: 'Signed on', type: 'date' },
          { k: 'startDate', label: 'Start date', type: 'date' }, { k: 'endDate', label: 'End date', type: 'date' },
          { k: 'expiryDate', label: 'MoU expiry date', type: 'date', required: true, hint: 'Required. A renewal reminder shows one month before this date.' },
          { k: 'keyAccount', label: 'Key account manager', type: 'select', options: ctx => ((ctx.team || []) as any[]).filter(m => !m.status || m.status === 'Active').map(m => m.name).filter(Boolean).sort().map((n: string) => ({ v: n, l: n })), hint: 'Due within 7 days of winning the client. Also saved on the client.' },
          { k: 'monthlyFee', label: 'Monthly fee (₹)', type: 'number', show: r => !feeOnlyOpp(r.oppId) }, { k: 'billing', label: 'Billing', type: 'select', options: C.BILLING_TYPES, show: r => !feeOnlyOpp(r.oppId) },
          { k: 'agreedPercent', label: 'Agreed fee (% of the fee base)', type: 'number', show: r => feeOnlyOpp(r.oppId), hint: 'Billed after the service is delivered (post service). Starts from the % agreed on the deal.' },
          { k: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        cols={[
          { h: 'MoU No.', render: r => <span className="font-mono text-xs">{r.mouNo}</span> }, { h: 'Opportunity', render: r => nameOf(r.oppId) },
          { h: 'Client', render: r => clients.list.find(c => c.id === r.clientId)?.name || '—' },
          { h: 'Fee', render: r => feeOnlyOpp(r.oppId) ? `${pctOf(r)} · after service` : r.monthlyFee ? fmtMoney(r.monthlyFee) + '/mo' : '—', cls: 'whitespace-nowrap' },
          { h: 'Expiry', render: r => r.expiryDate ? <span className={r.expiryDate < S.TODAY_ISO ? 'text-red-600' : r.expiryDate <= C.addMonths(S.TODAY_ISO, 1) ? 'text-amber-600' : ''}>{fmtDate(r.expiryDate)}</span> : <span className="text-slate-300">—</span>, cls: 'whitespace-nowrap' },
          { h: 'Period', render: r => r.startDate ? `${fmtDate(r.startDate)} to ${fmtDate(r.endDate)}` : '—', cls: 'whitespace-nowrap' },
          { h: 'Status', render: r => <Pill v={r.status} /> }, { h: 'Signed', render: r => fmtDate(r.signedOn), cls: 'whitespace-nowrap' },
          { h: 'File', render: r => r.file?.path ? <button onClick={e => { e.stopPropagation(); openFile(r.file); }} className="text-brand-600 hover:underline text-xs">Open</button> : <span className="text-slate-300">—</span> },
        ]}
        extra={(rec, api) => {
          const o = opps.list.find(x => x.id === rec.oppId);
          if (!o) return null;
          return <div className="mt-5 space-y-4"><DocHistory kind="mou" rec={rec} canUpload onUpload={() => setUp({ opp: o, api })} /><div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
            {o.staffClientId ? <div className="text-sm text-slate-600">This deal was pushed to Staffing.</div> : o.projectId ? <div className="text-sm text-slate-600">Project <b>{o.projectId}</b> already created from this deal.</div>
              : o.stage === 'Won' && noOnb(o) ? <div className="text-sm text-slate-600">Deal won. This service has no onboarding step, so nothing is pushed.</div>
              : o.stage === 'Won' ? <><div className="text-sm text-slate-600 mb-2">Deal won. Push it to {isStaffing(o) ? 'Staffing' : 'onboarding'} using this MoU.</div><Btn onClick={() => { setConv(o); setConvMou(rec); }}>{isStaffing(o) ? 'Push to Staffing' : 'Push to onboarding'}</Btn></>
              : <div className="text-sm text-slate-600">Once the deal is marked Won, use Push to onboarding on the Opportunities page.</div>}
          </div></div>;
        }}
      />
      {up && <DocPrompt kind="mou" opp={up.opp} onClose={() => setUp(null)} onDone={r => up.api.setRec({ versions: r.versions, file: r.file, version: r.version })} />}
      {conv && <PushDeal opp={conv} mou={convMou} onClose={() => { setConv(null); setConvMou(null); }} />}
    </>
  );
}
