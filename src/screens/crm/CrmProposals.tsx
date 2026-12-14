import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, Pill, fmtMoney, fmtDate, openFile, useStore } from './CrmKit';

export default function CrmProposals() {
  const opps = useStore(C.CRM_KEYS.opps);
  const nameOf = (id: string) => opps.list.find(o => o.id === id)?.name || '—';
  return (
    <CrmList title="Proposals" sub="Track each proposal you send, its versions and the signed-off file." storeKey={C.CRM_KEYS.proposals} prefix="PRO" addLabel="+ New Proposal" noun="proposal"
      statusKey="status" statuses={C.PROPOSAL_STATUS} label={r => r.title} searchText={r => `${r.title} ${nameOf(r.oppId)} ${r.version}`}
      blank={() => ({ id: S.uid('PRO'), createdAt: S.TODAY_ISO, status: 'Draft', version: 'v1' })}
      tiles={list => [
        { l: 'Proposals', v: String(list.length), bar: 'bg-slate-300' },
        { l: 'Out with client', v: String(list.filter(p => p.status === 'Sent' || p.status === 'Negotiating').length), bar: 'bg-blue-400' },
        { l: 'Accepted', v: String(list.filter(p => p.status === 'Accepted').length), bar: 'bg-emerald-400' },
        { l: 'Open value', v: fmtMoney(list.filter(p => p.status === 'Sent' || p.status === 'Negotiating').reduce((a, p) => a + (Number(p.value) || 0), 0)), bar: 'bg-amber-400' },
      ]}
      fields={[
        { k: 'title', label: 'Proposal title', required: true, span: 2 },
        { k: 'oppId', label: 'Opportunity', type: 'select', required: true, options: () => opps.list.map(o => ({ v: o.id, l: `${o.name} · ${o.company || ''}` })) },
        { k: 'version', label: 'Version' }, { k: 'status', label: 'Status', type: 'select', options: C.PROPOSAL_STATUS }, { k: 'value', label: 'Proposal value (₹)', type: 'number' },
        { k: 'sentOn', label: 'Sent on', type: 'date' }, { k: 'validUntil', label: 'Valid until', type: 'date' },
        { k: 'file', label: 'Proposal file', type: 'file' }, { k: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      afterSave={(r, _n, ctx) => {
        // A proposal going out moves a deal that is still in Discovery on to the Proposal stage.
        if ((r.status === 'Sent' || r.status === 'Negotiating') && r.oppId) opps.set(l => l.map(o => o.id === r.oppId && o.stage === 'Discovery' ? { ...o, stage: 'Proposal', probability: C.STAGE_PROB.Proposal } : o));
      }}
      cols={[
        { h: 'Proposal', render: r => <div><div className="font-medium text-slate-800">{r.title}</div><div className="text-xs text-slate-400">{r.version || ''}</div></div> },
        { h: 'Opportunity', render: r => nameOf(r.oppId) }, { h: 'Value', render: r => r.value ? fmtMoney(r.value) : '—', cls: 'whitespace-nowrap' },
        { h: 'Status', render: r => <Pill v={r.status} /> }, { h: 'Sent', render: r => fmtDate(r.sentOn), cls: 'whitespace-nowrap' }, { h: 'Valid until', render: r => fmtDate(r.validUntil), cls: 'whitespace-nowrap' },
        { h: 'File', render: r => r.file?.path ? <button onClick={e => { e.stopPropagation(); openFile(r.file); }} className="text-brand-600 hover:underline text-xs">Open</button> : <span className="text-slate-300">—</span> },
      ]}
    />
  );
}
