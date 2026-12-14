import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import ProcessFlow from './ProcessFlow';
import { Drawer, Modal, Btn, Section, AddLink, XBtn, Ico, MiniTiles, inputCls, fmtDate, L, FileBox, StatusPill, useStaffStore, useStaffCap, useActiveUsers, useDefaultSteps, userName } from './StaffKit';

const stepTone: Record<string, string> = { Pending: 'bg-slate-100 text-slate-600', 'In progress': 'bg-blue-100 text-blue-700', Done: 'bg-emerald-100 text-emerald-700' };

export default function StaffOnboarding() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), onb = useStaffStore(T.STAFF_KEYS.onboarding);
  const capOnb = useStaffCap('onboarding'), capCli = useStaffCap('clients');
  const users = useActiveUsers();
  const defaults = useDefaultSteps();
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const l1 = S.isL1(email, admin);
  const [openId, setOpenId] = React.useState<string>('');
  const [draft, setDraft] = React.useState<any>(null);
  const [err, setErr] = React.useState('');
  const [sendBack, setSendBack] = React.useState(false); const [note, setNote] = React.useState('');
  const [editDefaults, setEditDefaults] = React.useState<T.StepDef[] | null>(null);

  const inOnb = clients.list.filter(c => c.status === 'Onboarding').sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  const rec = (id: string) => onb.list.find(o => o.id === id);

  // Every client in Onboarding gets its checklist (from the default list) the first time someone with Edit opens this page.
  React.useEffect(() => {
    if (!capOnb.edit) return;
    const missing = inOnb.filter(c => !rec(c.id));
    if (missing.length) onb.set(l => [...l, ...missing.filter(c => !l.some(o => o.id === c.id)).map(c => T.newOnboarding(c.id, defaults, today))]);
  }, [inOnb.length, onb.list.length, capOnb.edit]); // eslint-disable-line

  const open = (c: any) => { const o = rec(c.id); if (!o) return; setOpenId(c.id); setDraft(JSON.parse(JSON.stringify(o))); setErr(''); };
  const close = () => { setOpenId(''); setDraft(null); setErr(''); setSendBack(false); setNote(''); };
  const client = clients.list.find(c => c.id === openId);
  const state = draft ? T.onboardingState(draft) : 'draft';
  const locked = state !== 'draft';
  const setStep = (id: string, p: any) => setDraft((d: any) => ({ ...d, steps: d.steps.map((s: any) => s.id === id ? { ...s, ...p, ...(p.status === 'Done' ? { doneOn: today } : p.status ? { doneOn: '' } : {}) } : s) }));
  const persist = (next: any, what: string) => { onb.upsert(next); setDraft(next); logActivity({ module: 'Staffing', action: `Onboarding of "${client?.name}": ${what}` }); };

  const save = () => { persist(draft, 'checklist saved'); setErr(''); };
  const submitBad = draft && client ? T.submitError(draft, client) : '';
  const submit = () => {
    if (submitBad) { setErr(submitBad); return; }
    const next = { ...draft, submittedOn: today, submittedBy: me, returnNote: '' };
    persist(next, 'submitted to L1 for approval');
  };
  const approve = () => {
    if (!capCli.edit) { setErr('You need Edit on the Clients page to approve (it changes the client to Active).'); return; }
    const next = { ...draft, approvedOn: today, approvedBy: me };
    onb.upsert(next);
    clients.upsert({ ...client, status: 'Active', updatedAt: today, statusLog: [...(client.statusLog || []), { date: today, from: 'Onboarding', to: 'Active', reason: 'Onboarding approved by L1', by: me }] });
    logActivity({ module: 'Staffing', action: `Onboarding of "${client.name}" approved by ${me}; client is now Active` });
    close();
  };
  const reject = () => {
    if (!note.trim()) return;
    persist({ ...draft, submittedOn: '', submittedBy: '', returnNote: `${me}: ${note.trim()}` }, 'sent back by L1');
    setSendBack(false); setNote('');
  };
  const addStep = () => { const t = window.prompt('Name of the new step?'); if (t && t.trim()) setDraft((d: any) => ({ ...d, steps: [...d.steps, { id: S.uid('s'), title: t.trim(), required: true, owner: '', due: '', status: 'Pending', remarks: '', file: null }] })); };
  const saveDefaults = () => {
    if (!editDefaults) return;
    const steps = editDefaults.map(s => ({ title: s.title.trim(), required: s.required })).filter(s => s.title);
    if (!steps.length) return;
    patchAdmin(T.STAFF_KEYS.config, { steps });
    logActivity({ module: 'Staffing', action: 'Changed the default onboarding checklist' });
    setEditDefaults(null);
  };

  const waiting = inOnb.filter(c => T.onboardingState(rec(c.id)) === 'submitted').length;
  const overdue = inOnb.reduce((a, c) => a + T.overdueSteps(rec(c.id), today), 0);
  const doneThisMonth = onb.list.filter(o => o.approvedOn && o.approvedOn.slice(0, 7) === today.slice(0, 7)).length;

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Every new client goes through a checklist. When L1 approves it, the client becomes Active.">Onboarding</S.SectionTitle>
        <div className="flex items-center gap-2">{!capOnb.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{capOnb.del && <Btn kind="ghost" onClick={() => setEditDefaults(defaults.map(d => ({ ...d })))}>Default checklist</Btn>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'In onboarding', v: String(inOnb.length), bar: 'bg-blue-400' },
        { l: 'Waiting for L1 approval', v: String(waiting), bar: 'bg-amber-400' },
        { l: 'Overdue steps', v: String(overdue), bar: 'bg-red-300' },
        { l: 'Made Active this month', v: String(doneThisMonth), bar: 'bg-emerald-400' },
      ]} />
      {!inOnb.length && <S.Card className="p-8 text-center text-sm text-slate-400">No client is in onboarding. A won CRM deal with a Staffing product arrives here after “Push to Staffing”.</S.Card>}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
        {inOnb.map((c, i) => {
          const o = rec(c.id); const pr = T.stepsProgress(o); const st = T.onboardingState(o); const od = T.overdueSteps(o, today);
          const pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;
          return (
            <button key={c.id} onClick={() => open(c)} style={{ animation: `dash-rise .45s ${Math.min(i, 9) * 50}ms both cubic-bezier(.2,.8,.2,1)` }} className="bento text-left bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md transition-all">
              <div className="flex items-start justify-between gap-2"><div className="font-medium text-slate-800 truncate">{c.name}</div>{st === 'submitted' ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">Waiting for L1</span> : <StatusPill v="Onboarding" />}</div>
              <div className="text-xs text-slate-400 mt-0.5">{c.ownerEmail ? `Owner: ${userName(admin, c.ownerEmail)}` : 'No account owner yet'}{c.contractStart ? ` · contract from ${fmtDate(c.contractStart)}` : ''}</div>
              <div className="mt-3 h-1.5 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-brand-500 transition-all" style={{ width: `${pct}%` }} /></div>
              <div className="flex justify-between text-xs mt-1.5"><span className="text-slate-500">{o ? `${pr.done} of ${pr.total} required steps done` : 'Setting up checklist…'}</span>{od > 0 && <span className="text-red-500">{od} overdue</span>}</div>
              {o?.returnNote && st === 'draft' && <div className="text-[11px] text-amber-700 bg-amber-50 rounded-md px-2 py-1 mt-2">Sent back: {o.returnNote}</div>}
            </button>
          );
        })}
      </div>

      {draft && client && (
        <Drawer wide icon="clipboard" title={`Onboarding: ${client.name}`} sub={locked ? (state === 'submitted' ? `Submitted ${fmtDate(draft.submittedOn)} by ${draft.submittedBy}, waiting for L1` : `Approved ${fmtDate(draft.approvedOn)} by ${draft.approvedBy}`) : 'Work through the steps, then submit for L1 approval.'} onClose={close}
          footer={<>
            {state === 'draft' && capOnb.edit && <><Btn onClick={save}>Save</Btn><Btn kind="ghost" onClick={submit}>Submit for L1 approval</Btn></>}
            {state === 'submitted' && l1 && <><Btn onClick={approve}>Approve and make Active</Btn><Btn kind="ghost" onClick={() => setSendBack(true)}>Send back</Btn></>}
            {state === 'submitted' && !l1 && <span className="text-xs text-slate-500">Only L1 can approve.</span>}
            <Btn kind="ghost" onClick={close}>Close</Btn>
            {err && <span className="text-xs text-red-600 ml-2">{err}</span>}
          </>}>
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600 mb-4 grid grid-cols-2 gap-1.5">
            <div>Fee: <b>{T.feeSummary(client)}</b></div><div>Payroll cycle: <b>{T.cycleLabel(client)}</b></div>
            <div>Contract: <b>{fmtDate(client.contractStart)} to {fmtDate(client.contractEnd)}</b></div><div>Departments listed: <b>{(client.depts || []).length}</b></div>
            <div className="col-span-2 text-slate-400">Fee, payroll cycle, sites and departments are filled in on the Clients page.</div>
          </div>
          {draft.returnNote && state === 'draft' && <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-3">Sent back by L1: {draft.returnNote}</div>}
          <fieldset disabled={locked || !capOnb.edit} className="min-w-0 border-0 p-0 m-0 space-y-3">
            {draft.steps.map((s: any, i: number) => (
              <div key={s.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2 mb-2"><span className="text-xs text-slate-400 w-5">{i + 1}.</span><div className="flex-1 text-sm font-medium text-slate-800">{s.title}{s.required && <span className="text-red-500"> *</span>}{!s.required && <span className="text-xs text-slate-400 font-normal"> (optional)</span>}</div>
                  <select value={s.status} onChange={e => setStep(s.id, { status: e.target.value })} className={`text-xs font-medium rounded-full px-2 py-1 border-0 ${stepTone[s.status]}`}>{T.STEP_STATUSES.map(x => <option key={x}>{x}</option>)}</select>
                  {!locked && capOnb.edit && <button type="button" title="Remove step" onClick={() => setDraft((d: any) => ({ ...d, steps: d.steps.filter((x: any) => x.id !== s.id) }))} className="text-slate-300 hover:text-red-500">×</button>}</div>
                <div className="grid grid-cols-3 gap-2">
                  <select className={inputCls} value={s.owner || ''} onChange={e => setStep(s.id, { owner: e.target.value })}><option value="">Owner…</option>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}</option>)}</select>
                  <input type="date" className={`${inputCls} ${s.status !== 'Done' && s.due && s.due < today ? 'border-red-300' : ''}`} value={s.due || ''} onChange={e => setStep(s.id, { due: e.target.value })} title="Due date" />
                  <input className={inputCls} placeholder="Remarks" value={s.remarks || ''} onChange={e => setStep(s.id, { remarks: e.target.value })} />
                </div>
                <div className="mt-2"><FileBox value={s.file} onChange={f => setStep(s.id, { file: f })} disabled={locked || !capOnb.edit} /></div>
                {s.status === 'Done' && s.doneOn && <div className="text-[11px] text-slate-400 mt-1">Done on {fmtDate(s.doneOn)}</div>}
              </div>))}
            {!locked && capOnb.edit && <button type="button" onClick={addStep} className="text-xs text-brand-600 hover:underline">+ Add a step for this client</button>}
          </fieldset>
          <div className="mt-5"><ProcessFlow client={client} users={users} canEdit={capOnb.edit && capCli.edit} onSave={flow => { clients.upsert({ ...client, flow, updatedAt: today }); logActivity({ module: 'Staffing', action: `Process flow saved for ${client.name}` }); }} /></div>
        </Drawer>
      )}

      {sendBack && (
        <Modal icon="swap" tone="amber" title="Send back to the team" sub="Say what is missing. The checklist opens up for changes again." onClose={() => setSendBack(false)}
          footer={<><Btn kind="ghost" onClick={() => setSendBack(false)}>Cancel</Btn><Btn disabled={!note.trim()} onClick={reject}>Send back</Btn></>}>
          <L t="What needs fixing? (required)"><textarea rows={3} className={inputCls} value={note} onChange={e => setNote(e.target.value)} /></L>
        </Modal>
      )}

      {editDefaults && (
        <Modal icon="clipboard" title="Default onboarding checklist" sub="New clients start with these steps. Existing clients keep their own list." onClose={() => setEditDefaults(null)}
          footer={<><span className="mr-auto text-xs text-slate-400">{editDefaults.length} steps · {editDefaults.filter(x => x.required).length} required</span><Btn kind="ghost" onClick={() => setEditDefaults(null)}>Cancel</Btn><Btn onClick={saveDefaults}>Save checklist</Btn></>}>
          <Section title="Steps in order" icon="list" right={<AddLink onClick={() => setEditDefaults(l => [...l!, { title: '', required: true }])}>Add step</AddLink>}>
            <div className="space-y-2">
              {editDefaults.map((s, i) => (
                <div key={i} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-2 py-1.5">
                  <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-[11px] font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                  <input className={inputCls + ' !border-transparent !shadow-none bg-transparent'} placeholder="Step name" value={s.title} onChange={e => setEditDefaults(l => l!.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} />
                  <button type="button" onClick={() => setEditDefaults(l => l!.map((x, j) => j === i ? { ...x, required: !x.required } : x))} className={`text-[11px] px-2 py-1 rounded-full whitespace-nowrap border ${s.required ? 'bg-brand-50 text-brand-700 border-brand-200' : 'bg-white text-slate-400 border-slate-200'}`}>{s.required ? 'Required' : 'Optional'}</button>
                  <div className="flex flex-col"><button type="button" disabled={i === 0} onClick={() => setEditDefaults(l => { const n = [...l!]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; })} className="text-[10px] leading-3 text-slate-400 hover:text-slate-700 disabled:opacity-20">▲</button><button type="button" disabled={i === editDefaults.length - 1} onClick={() => setEditDefaults(l => { const n = [...l!]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; })} className="text-[10px] leading-3 text-slate-400 hover:text-slate-700 disabled:opacity-20">▼</button></div>
                  <XBtn onClick={() => setEditDefaults(l => l!.filter((_, j) => j !== i))} />
                </div>))}
            </div>
            {!editDefaults.length && <div className="text-xs text-slate-400">No steps. Add the first one.</div>}
          </Section>
        </Modal>
      )}
    </div>
  );
}
