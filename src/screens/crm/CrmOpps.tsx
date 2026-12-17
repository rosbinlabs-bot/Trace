import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, Pill, Btn, Modal, fmtMoney, fmtDate, useStore, useLeadSync, useCrmCap, useCrmCanPush } from './CrmKit';
import { DocPrompt, DocHistory } from './DocVersions';
import { OppForm, suggestedType } from './Forms';
import PushDeal, { useIsStaffingDeal, useNoOnboardingDeal } from './PushDeal';
import * as P from '../../products';

export default function CrmOpps() {
  const navigate = useNavigate();
  const contacts = useStore(C.CRM_KEYS.contacts);
  const proposals = useStore(C.CRM_KEYS.proposals);
  const mous = useStore(C.CRM_KEYS.mous);
  const [view, setView] = React.useState<'table' | 'board'>('board');
  const [conv, setConv] = React.useState<any>(null);
  const [dragId, setDragId] = React.useState('');
  const [overStage, setOverStage] = React.useState('');
  const [prompt, setPrompt] = React.useState<any>(null);
  const oppsStore = useStore(C.CRM_KEYS.opps);
  const [wonAsk, setWonAsk] = React.useState<{ o: any; type: string } | null>(null);
  useLeadSync();
  const canEdit = useCrmCap('opps').edit;
  const canPush = useCrmCanPush();
  const canProposal = useCrmCap('proposals').edit, canMou = useCrmCap('mous').edit, delProposal = useCrmCap('proposals').del, delMou = useCrmCap('mous').del;
  const { team } = React.useContext(S.TeamDataContext);
  const ownerNames: string[] = React.useMemo(() => (team || []).filter((m: any) => !m.status || m.status === 'Active').map((m: any) => m.name).filter(Boolean).sort((a: string, b: string) => a.localeCompare(b)), [team]);
  const { projects, setProjects } = React.useContext(S.ProjectsDataContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  // Recruitment-style deals (HPO, % fee) have no monthly fee: show the agreed fee % instead (the standard % until one is agreed).
  const { admin: adminData } = React.useContext(S.AdminDataContext) as any;
  const productList: P.Product[] = Array.isArray(adminData?.[P.PRODUCTS_KEY]) ? adminData[P.PRODUCTS_KEY] : [];
  const feePct = (o: any): string | null => { const pr = productList.find(x => x.id === o.productId); if (!P.isFeeOnlyProduct(pr)) return null; const v = o.agreedPercent !== undefined && o.agreedPercent !== '' ? o.agreedPercent : pr!.percent; return v === '' || v === undefined ? '% to agree' : `${v}%`; };
  // A deal counts as pushed only while its project still exists in Project Master.
  const linked = (o: any) => !!o.projectId && (projects || []).some((p: any) => p.id === o.projectId);
  const isStaffing = useIsStaffingDeal();
  const noOnb = useNoOnboardingDeal();
  const staffed = (o: any) => !!o.staffClientId;
  const pushWord = (o: any) => isStaffing(o) ? 'Push to Staffing' : 'Push to onboarding';
  const unlinkProject = (rec: any, api: any) => {
    if (!window.confirm(`Remove project ${rec.projectId} from Project Master?\n\nThis also removes its invoices, phase data and monthly plan. The deal stays Won and can be pushed to onboarding again. This cannot be undone.`)) return;
    setProjects((rs: any[]) => rs.filter(p => p.id !== rec.projectId));
    api.store.upsert({ ...rec, projectId: '', updatedAt: S.TODAY_ISO });
    logActivity({ module: 'CRM', action: `Removed project ${rec.projectId} from Project Master (deal "${rec.name}")` });
    api.close();
  };
  // Remember each deal's stage as of the last render, so a stage change made in the form can be recognised after saving.
  const snap = React.useRef<Record<string, string>>({});
  snap.current = Object.fromEntries(useStore(C.CRM_KEYS.opps).list.map(o => [o.id, o.stage]));
  const askDoc = (o: any, was?: string) => { if (o.stage !== was && ((o.stage === 'Proposal' && canProposal) || (o.stage === 'MoU' && canMou))) setPrompt({ kind: o.stage === 'Proposal' ? 'proposal' : 'mou', opp: o }); };

  const toggle = (
    <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs bg-white">
      {(['board', 'table'] as const).map(v => <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 capitalize ${view === v ? 'bg-brand-500 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{v}</button>)}
    </div>
  );

  const board = (list: any[], api: any) => (
    <div className="grid gap-3 overflow-x-auto pb-2" style={{ gridTemplateColumns: `repeat(${C.OPP_STAGES.length}, minmax(210px, 1fr))` }}>
      {C.OPP_STAGES.map((st, ci) => {
        const col = list.filter(o => o.stage === st);
        return (
          <div key={st} style={{ animation: `dash-rise .5s ${ci * 60}ms both cubic-bezier(.2,.8,.2,1)` }}
            onDragOver={e => { e.preventDefault(); setOverStage(st); }} onDragLeave={() => setOverStage('')}
            onDrop={() => {
              setOverStage(''); const o = api.store.list.find((x: any) => x.id === dragId); setDragId('');
              if (!canEdit || !o || o.stage === st) return;
              if (st === 'Won') { setWonAsk({ o, type: o.clientType || suggestedType({ admin: adminData }, o) }); return; }
              const moved = { ...o, stage: st, probability: C.STAGE_PROB[st] ?? o.probability, updatedAt: S.TODAY_ISO };
              api.store.upsert(moved); askDoc(moved, o.stage);
            }}
            className={`rounded-xl border p-2 min-h-[160px] transition-colors ${overStage === st ? 'border-brand-400 bg-brand-50/40' : 'border-slate-200 bg-slate-50/60'}`}>
            <div className="flex items-center justify-between px-1.5 py-1 mb-1.5">
              <Pill v={st} /><span className="text-xs text-slate-400 tabular-nums">{col.length} · {fmtMoney(col.reduce((a, o) => a + C.dealValue(o), 0))}</span>
            </div>
            <div className="space-y-2">
              {col.map((o, i) => (
                <div key={o.id} draggable={canEdit} onDragStart={() => setDragId(o.id)} onClick={() => api.openRow(o)} style={{ animation: `cell-in .35s ${Math.min(i, 8) * 40}ms both` }}
                  className="bento bg-white rounded-lg border border-slate-200 p-2.5 cursor-grab active:cursor-grabbing hover:shadow-md transition-shadow">
                  <div className="text-sm font-medium text-slate-800 leading-snug">{o.name}</div>
                  <div className="text-xs text-slate-400 truncate">{o.company}</div>
                  <div className="flex items-center justify-between mt-2 text-xs"><span className="text-slate-700 font-medium">{feePct(o) ? <>{feePct(o)}<span className="text-slate-400 font-normal"> fee</span></> : <>{fmtMoney(o.monthlyFee)}<span className="text-slate-400 font-normal">/mo</span></>}</span><span className="text-slate-400">{o.probability ?? 0}%</span></div>
                  {o.expectedClose && <div className="text-[11px] text-slate-400 mt-0.5">Close {fmtDate(o.expectedClose)}</div>}
                  {linked(o) && <div className="text-[11px] text-emerald-600 mt-1">Project {o.projectId}</div>}{staffed(o) && <div className="text-[11px] text-emerald-600 mt-1">In Staffing</div>}
                  {canPush && o.stage === 'Won' && !linked(o) && !staffed(o) && !noOnb(o) && <button onClick={e => { e.stopPropagation(); setConv(o); }} className="mt-2 w-full text-xs font-medium bg-brand-500 text-white rounded-lg py-1 hover:bg-brand-600">{pushWord(o)}</button>}
                </div>
              ))}
              {!col.length && <div className="text-xs text-slate-300 text-center py-6">Drop here</div>}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <CrmList title="Opportunities" sub="Qualified leads arrive here automatically in Discovery. Type to find a deal; drag a card to change its stage. Moving to Proposal or MoU asks for the document; a Won deal gets a Push to onboarding button."
        storeKey={C.CRM_KEYS.opps} prefix="OPP" addLabel="+ New Opportunity" noAdd noun="opportunity" statusKey="stage" statuses={C.OPP_STAGES}
        label={r => r.name} searchText={r => `${r.name} ${r.company} ${r.category} ${r.owner} ${r.industry}`} viewToggle={toggle}
        renderBody={view === 'board' ? board : undefined}
        blank={() => ({ id: S.uid('OPP'), createdAt: S.TODAY_ISO, stage: 'Discovery', probability: C.STAGE_PROB.Discovery, months: 12, billing: 'Monthly', contactIds: [] })}
        afterSave={r => askDoc(r, snap.current[r.id])}
        deleteGuard={r => {
          if (staffed(r)) return { block: 'This deal was pushed to Staffing. Remove the client there first (a Staffing user with Full rights), then delete the deal.' };
          if (linked(r)) return { block: `This deal was pushed to onboarding as project ${r.projectId}. Use "Remove from Project Master" first, then delete the deal.` };
          const ps = proposals.list.filter(p => p.oppId === r.id), ms = mous.list.filter(m => m.oppId === r.id);
          if ((ps.length && !delProposal) || (ms.length && !delMou)) return { block: 'This deal has proposals or MoUs that you do not have the right to delete, so the deal cannot be deleted.' };
          return {
            extra: ps.length || ms.length ? `Its ${ps.length} proposal(s) and ${ms.length} MoU(s) will be deleted too.` : '',
            after: () => { ps.forEach(p => proposals.remove(p.id)); ms.forEach(m => mous.remove(m.id)); },
          };
        }}
        beforeSave={(r) => { if (r.stage === 'Won') { r.probability = 100; if (!r.clientType) return 'Choose the Client Type (A+, A, B or C) before marking this deal Won.'; if (!r.wonOn) r.wonOn = S.TODAY_ISO; } if (r.stage === 'Lost') r.probability = 0; }}
        tiles={list => {
          const open = list.filter(C.openOpp);
          return [
            { l: 'Open deals', v: String(open.length), bar: 'bg-blue-400' },
            { l: 'MoU value', v: fmtMoney(list.filter(o => o.stage === 'MoU').reduce((a, o) => a + C.dealValue(o), 0)), bar: 'bg-violet-400', sub: `${list.filter(o => o.stage === 'MoU').length} deal(s) at MoU stage` },
            { l: 'Future prospects', v: String(list.filter(o => o.stage === 'Future prospects').length), bar: 'bg-cyan-400', sub: `Potential value ${fmtMoney(list.filter(o => o.stage === 'Future prospects').reduce((a, o) => a + C.dealValue(o), 0))}` },
            { l: 'Won value', v: fmtMoney(list.filter(o => o.stage === 'Won').reduce((a, o) => a + C.dealValue(o), 0)), bar: 'bg-emerald-400', sub: `${list.filter(o => o.stage === 'Won').length} won · ${list.filter(o => o.stage === 'Lost').length} lost` },
          ];
        }}
        wide renderForm={(rec, setRec, ctx) => <OppForm rec={rec} setRec={setRec} ctx={ctx} owners={ownerNames} />}
        fields={[
          { k: 'name', label: 'Opportunity name', required: true, span: 2 }, { k: 'company', label: 'Company', required: true }, { k: 'industry', label: 'Industry', type: 'select', options: ctx => C.crmSettings(ctx.admin).industries.map((i: string) => ({ v: i, l: i })) },
          { k: 'category', label: 'Service', type: 'select', options: ctx => ((ctx.settings?.consultingCategories?.length ? ctx.settings.consultingCategories : []) as string[]).map(c => ({ v: c, l: c })) },
          { k: 'engagement', label: 'Engagement type', type: 'select', options: ctx => ((ctx.settings?.engagementTypes || ['Fixed Scope', 'Retainer']) as string[]).map(c => ({ v: c, l: c })) },
          { k: 'stage', label: 'Stage', type: 'select', options: C.OPP_STAGES }, { k: 'clientType', label: 'Client Type', type: 'select', options: ctx => C.crmSettings(ctx.admin).clientTypes.map(t => ({ v: t.id, l: `${t.id} · ${t.desc}` })), show: r => r.stage === 'Won' }, { k: 'probability', label: 'Win probability (%)', type: 'number' },
          { k: 'monthlyFee', label: 'Monthly fee (₹)', type: 'number' }, { k: 'months', label: 'Duration (months)', type: 'number' },
          { k: 'billing', label: 'Billing', type: 'select', options: C.BILLING_TYPES }, { k: 'expectedClose', label: 'Expected close', type: 'date' },
          { k: 'startDate', label: 'Planned start', type: 'date' }, { k: 'endDate', label: 'Planned end', type: 'date' },
          { k: 'owner', label: 'Deal owner (Rosbin)', span: 2 },
          { k: 'lostReason', label: 'Why was it lost?', type: 'textarea', show: r => r.stage === 'Lost' },
          { k: 'revisitOn', label: 'Revisit on', type: 'date', show: r => r.stage === 'Future prospects' },
          { k: 'notes', label: 'Notes', type: 'textarea' },
        ]}
        cols={[
          { h: 'Opportunity', render: r => <div><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{r.company}</div></div> },
          { h: 'Category', render: r => r.category || '—' },
          { h: 'Fee / mo', render: r => feePct(r) ? `${feePct(r)} fee` : fmtMoney(r.monthlyFee), cls: 'whitespace-nowrap' },
          { h: 'Deal value', render: r => feePct(r) ? '—' : fmtMoney(C.dealValue(r)), cls: 'whitespace-nowrap' },
          { h: 'Prob.', render: r => `${r.probability ?? 0}%` },
          { h: 'Stage', render: r => <Pill v={r.stage} /> },
          { h: 'Expected close', render: r => fmtDate(r.expectedClose), cls: 'whitespace-nowrap' },
          { h: 'Onboarding', render: r => linked(r) ? <span className="text-emerald-600 text-xs">Project {r.projectId}</span> : staffed(r) ? <span className="text-emerald-600 text-xs">In Staffing</span> : r.stage === 'Won' && noOnb(r) ? <span className="text-slate-400 text-xs">Not needed</span> : r.stage === 'Won' && canPush ? <button onClick={e => { e.stopPropagation(); setConv(r); }} className="text-xs font-medium bg-brand-500 text-white rounded-lg px-2.5 py-1 hover:bg-brand-600 whitespace-nowrap">{pushWord(r)}</button> : <span className="text-slate-300">—</span> },
        ]}
        extra={(rec, api) => {
          const linkedContacts = (rec.contactIds || []).map((id: string) => contacts.list.find(c => c.id === id)).filter(Boolean);
          const free = contacts.list.filter(c => !(rec.contactIds || []).includes(c.id));
          return (
            <div className="mt-5 space-y-4">
              <div><div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Contacts on this deal</div>
                {linkedContacts.map((c: any) => <div key={c.id} className="flex items-center text-sm text-slate-700 py-0.5"><span className="flex-1 truncate">{c.name}{c.designation ? ` · ${c.designation}` : ''}</span><button className="text-xs text-slate-400 hover:text-red-600" onClick={() => api.setRec({ contactIds: rec.contactIds.filter((x: string) => x !== c.id) })}>Remove</button></div>)}
                {!linkedContacts.length && <div className="text-xs text-slate-400 mb-1">None yet.</div>}
                <select className="mt-1 text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white" value="" onChange={e => e.target.value && api.setRec({ contactIds: [...(rec.contactIds || []), e.target.value] })}>
                  <option value="">+ Add a contact…</option>{free.map(c => <option key={c.id} value={c.id}>{c.name}{c.company ? ` · ${c.company}` : ''}</option>)}
                </select>
                <div className="text-[11px] text-slate-400 mt-1">Press Save changes to keep contact changes.</div></div>
              <DocHistory kind="proposal" rec={proposals.list.find(p => p.oppId === rec.id)} canUpload onUpload={() => setPrompt({ kind: 'proposal', opp: rec, manual: true })} />
              <DocHistory kind="mou" rec={mous.list.find(m => m.oppId === rec.id)} canUpload onUpload={() => setPrompt({ kind: 'mou', opp: rec, manual: true })} />
              <div className="rounded-xl border border-slate-200 p-4 bg-slate-50">
                {staffed(rec) ? <div className="text-sm text-slate-600">This deal was pushed to <b>Staffing</b>. Manage the client and its onboarding there.</div> : linked(rec) ? <div className="flex items-center gap-3"><span className="text-sm text-slate-600 flex-1">Project <b>{rec.projectId}</b> was created in Project Master.</span><Btn kind="ghost" onClick={() => navigate('/projects', { state: { projectId: rec.projectId } })}>Open project</Btn>{canPush && <Btn kind="danger" onClick={() => unlinkProject(rec, api)}>Remove from Project Master</Btn>}</div>
                  : rec.stage !== 'Won' ? <div className="text-sm text-slate-500">{rec.stage === 'Lost' ? 'A lost deal cannot be pushed to onboarding.' : 'Once this deal is Won, a Push to onboarding button appears here and in the table.'}</div>
                  : noOnb(rec) ? <div className="text-sm text-slate-600">Deal won. This service has no onboarding step, so there is nothing to push. The client is on the Clients page.</div>
                  : <><div className="text-sm text-slate-600 mb-2">{isStaffing(rec) ? 'Deal won. Push it to Staffing to create the client and start its onboarding. No Project Master project is created.' : 'Deal won. Push it to onboarding to create the client and the project, with all details captured here, in Project Master.'}</div>{canPush ? <Btn onClick={() => setConv(rec)}>{pushWord(rec)}</Btn> : <div className="text-xs text-slate-400">You do not have the Push to onboarding right.</div>}</>}
              </div>
            </div>
          );
        }}
      />
      {wonAsk && (
        <Modal title="Deal won: choose the client Type" sub={wonAsk.o.name} onClose={() => setWonAsk(null)}
          footer={<><Btn kind="ghost" onClick={() => setWonAsk(null)}>Cancel</Btn><Btn disabled={!wonAsk.type} onClick={() => { const o = wonAsk.o; oppsStore.upsert({ ...o, stage: 'Won', probability: 100, clientType: wonAsk.type, wonOn: o.wonOn || S.TODAY_ISO, updatedAt: S.TODAY_ISO }); setWonAsk(null); }}>Mark as Won</Btn></>}>
          <div className="text-sm text-slate-600 mb-3">Type is needed before a deal can be won. It starts from the lead's company size when known.</div>
          <select className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm" value={wonAsk.type} onChange={e => setWonAsk({ ...wonAsk, type: e.target.value })}>
            <option value="">Select</option>{C.crmSettings(adminData).clientTypes.map(t => <option key={t.id} value={t.id}>{t.id} · {t.desc}</option>)}
          </select>
        </Modal>)}
      {prompt && <DocPrompt kind={prompt.kind} opp={prompt.opp} moved={!prompt.manual} onClose={() => setPrompt(null)} />}
      {conv && <PushDeal opp={conv} onClose={() => setConv(null)} />}
    </>
  );
}
