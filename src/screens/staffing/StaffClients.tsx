import React from 'react';
import { useLocation } from 'react-router-dom';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Modal, Btn, MiniTiles, Toolbar, inputCls, fmtDate, L, H, FileBox, StatusPill, useStaffStore, useStaffCap, useActiveUsers, userName } from './StaffKit';

const rowBlank = (k: string) => k === 'contacts' ? { name: '', designation: '', phone: '', email: '' } : { name: '', location: '', state: T.STAFF_STATES[0] };

export default function StaffClients() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const store = useStaffStore(T.STAFF_KEYS.clients);
  const visitsAll: any[] = (admin as any)?.[T.STAFF_KEYS2.visits] || [];
  const cap = useStaffCap('clients');
  const users = useActiveUsers();
  const loc = useLocation() as any;
  const [search, setSearch] = React.useState('');
  const [chip, setChip] = React.useState('All');
  const [rec, setRec] = React.useState<any>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [statusFor, setStatusFor] = React.useState<any>(null);
  const [countsFor, setCountsFor] = React.useState<any>(null);
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);

  React.useEffect(() => { const id = loc?.state?.clientId; if (id) { const c = store.list.find(x => x.id === id); if (c) { setRec(JSON.parse(JSON.stringify(c))); setIsNew(false); } } }, [loc?.state?.clientId, store.list.length]); // eslint-disable-line

  const list = store.list;
  const q = search.trim().toLowerCase();
  const shown = list.filter(c => (chip === 'All' || c.status === chip) && (!q || `${c.name} ${c.gst} ${c.pan} ${(c.sites || []).map((s: any) => s.location).join(' ')}`.toLowerCase().includes(q)))
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  const counts: any = { All: list.length }; T.STAFF_STATUSES.forEach(s => { counts[s] = list.filter(c => c.status === s).length; });
  const active = list.filter(c => c.status === 'Active');
  const dep = active.reduce((a, c) => a + T.deptTotal(c, 'deployed'), 0), req = active.reduce((a, c) => a + T.deptTotal(c, 'required'), 0);
  const renewals = list.filter(c => ['d30', 'd60', 'ended'].includes(T.renewalState(c, today))).length;
  const due = list.filter(c => T.countsDue(c, today));

  const openNew = () => { setRec(T.blankStaffClient(S.uid('SCL'), today)); setIsNew(true); setErr(''); };
  const openRow = (c: any) => { setRec(JSON.parse(JSON.stringify(c))); setIsNew(false); setErr(''); };
  const close = () => { setRec(null); setErr(''); };
  const patch = (p: any) => setRec((r: any) => ({ ...r, ...p }));
  const setRow = (k: string, i: number, p: any) => patch({ [k]: rec[k].map((x: any, j: number) => j === i ? { ...x, ...p } : x) });

  const validate = (r: any): string => {
    if (!String(r.name || '').trim()) return 'Client name is required.';
    if (list.some(c => c.id !== r.id && String(c.name || '').trim().toLowerCase() === String(r.name).trim().toLowerCase())) return 'A client with this name already exists.';
    if (r.gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(r.gst).trim().toUpperCase())) return 'GST number should be 15 characters, like 32ABCDE1234F1Z5.';
    if (r.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(r.pan).trim().toUpperCase())) return 'PAN should be 10 characters, like ABCDE1234F.';
    if (r.contractStart && r.contractEnd && r.contractEnd < r.contractStart) return 'The contract end date is before the start date.';
    if (r.feeModel === T.FEE_MODELS[0]) {
      for (const k of ['payrollPct', 'otherPct']) { if (r[k] !== '' && !(Number(r[k]) >= 0 && Number(r[k]) <= 100)) return 'Fee percentages must be between 0 and 100.'; }
    } else if (r.perWorkerFee !== '' && !(Number(r.perWorkerFee) > 0)) return 'Enter the fixed amount per worker.';
    for (const k of ['cycleFrom', 'cycleTo']) { if (r[k] !== '' && !(Number(r[k]) >= 1 && Number(r[k]) <= 31)) return 'Payroll cycle days must be between 1 and 31.'; }
    const names = (r.depts || []).map((d: any) => String(d.name || '').trim().toLowerCase());
    if (names.some((n: string) => !n)) return 'Every department needs a name.';
    if (new Set(names).size !== names.length) return 'Two departments have the same name.';
    if ((r.depts || []).some((d: any) => Number(d.required) < 0 || Number(d.deployed) < 0)) return 'Numbers cannot be negative.';
    return '';
  };
  const save = () => {
    const bad = validate(rec); if (bad) { setErr(bad); return; }
    const out = { ...rec, name: String(rec.name).trim(), gst: String(rec.gst || '').trim().toUpperCase(), pan: String(rec.pan || '').trim().toUpperCase(), updatedAt: today };
    store.upsert(out);
    logActivity({ module: 'Staffing', action: `${isNew ? 'Added' : 'Updated'} client "${out.name}"` });
    close();
  };
  const del = () => {
    if (!window.confirm(`Delete the client "${rec.name}"? Its onboarding checklist stays only until it is cleaned up, and this cannot be undone.`)) return;
    store.remove(rec.id);
    logActivity({ module: 'Staffing', action: `Deleted client "${rec.name}"` });
    close();
  };

  // ---- status change with a reason ----
  const [stTo, setStTo] = React.useState(''); const [stWhy, setStWhy] = React.useState('');
  const stErr = statusFor ? T.statusChangeError(statusFor.status, stTo, stWhy) : '';
  const applyStatus = () => {
    if (!statusFor || stErr) return;
    const upd = { ...statusFor, status: stTo, updatedAt: today, statusLog: [...(statusFor.statusLog || []), { date: today, from: statusFor.status, to: stTo, reason: stWhy.trim(), by: me }] };
    store.upsert(upd);
    logActivity({ module: 'Staffing', action: `Client "${statusFor.name}" moved from ${statusFor.status} to ${stTo}: ${stWhy.trim()}` });
    if (rec && rec.id === statusFor.id) setRec(upd);
    setStatusFor(null); setStTo(''); setStWhy('');
  };

  // ---- weekly deployed counts ----
  const [draft, setDraft] = React.useState<Record<string, any>>({});
  const openCounts = (c: any) => { setCountsFor(c); setDraft(Object.fromEntries((c.depts || []).map((d: any) => [d.id, d.deployed ?? '']))); };
  const countsBad = countsFor ? (Object.values(draft).some(v => v === '' || !(Number(v) >= 0)) ? 'Enter a number (0 or more) for every department.' : '') : '';
  const saveCounts = () => {
    if (!countsFor || countsBad) return;
    const depts = (countsFor.depts || []).map((d: any) => ({ ...d, deployed: Number(draft[d.id]) || 0 }));
    const total = depts.reduce((a: number, d: any) => a + d.deployed, 0);
    const entry = { date: today, by: me, total, counts: Object.fromEntries(depts.map((d: any) => [d.id, d.deployed])) };
    store.upsert({ ...countsFor, depts, countsUpdatedOn: today, countsUpdatedBy: me, headLog: [...(countsFor.headLog || []), entry].slice(-80), updatedAt: today });
    logActivity({ module: 'Staffing', action: `Updated deployed counts for "${countsFor.name}": ${total} deployed` });
    setCountsFor(null);
  };

  const rn = (c: any) => c.status === 'Active' || c.status === 'On hold';
  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Contract staffing clients: contract, fee, departments and how many people are deployed.">Staffing Clients</S.SectionTitle>
        <div className="flex items-center gap-2">{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{cap.edit && <Btn onClick={openNew}>+ New Client</Btn>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Active clients', v: String(active.length), bar: 'bg-emerald-400' },
        { l: 'Deployed / required', v: `${dep} / ${req}`, bar: dep < req ? 'bg-amber-400' : 'bg-blue-400', sub: dep < req ? `${req - dep} short across active clients` : 'Fully deployed' },
        { l: 'Contracts ending (60 days)', v: String(renewals), bar: 'bg-red-300' },
        { l: 'Counts to update', v: String(due.length), bar: 'bg-amber-300', sub: 'Active clients not updated since Monday' },
      ]} />
      {due.length > 0 && cap.edit && <div className="mb-3 text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-800 px-3 py-2">Counts are updated every Monday. {due.length} active client{due.length === 1 ? '' : 's'} still need this week's numbers: {due.slice(0, 5).map(c => c.name).join(', ')}{due.length > 5 ? '…' : ''}.</div>}
      <Toolbar search={search} setSearch={setSearch} chips={T.STAFF_STATUSES} chip={chip} setChip={setChip} counts={counts} />
      <S.Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Client', 'Status', 'Deployed / required', 'Account owner', 'Fee', 'Contract ends', 'Client health', 'Weekly count'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((c, i) => {
                const d = T.deptTotal(c, 'deployed'), r = T.deptTotal(c, 'required'), rs = T.renewalState(c, today);
                return (
                  <tr key={c.id} onClick={() => openRow(c)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-top">
                    <S.Td><div className="font-medium text-slate-800">{c.name}</div><div className="text-xs text-slate-400">{Array.from(new Set((c.sites || []).map((s: any) => s.state).filter(Boolean))).join(', ') || '—'}</div></S.Td>
                    <S.Td><StatusPill v={c.status} /></S.Td>
                    <S.Td>{(c.depts || []).length ? <div><span className="tabular-nums font-medium text-slate-800">{d} / {r}</span>{d < r && <span className="ml-2 text-xs text-amber-600">short by {r - d}</span>}<div className="text-[11px] text-slate-400">{(c.depts || []).length} department{(c.depts || []).length === 1 ? '' : 's'}</div></div> : <span className="text-slate-300">—</span>}</S.Td>
                    <S.Td>{c.ownerEmail ? userName(admin, c.ownerEmail) : <span className="text-slate-300">—</span>}</S.Td>
                    <S.Td className="text-xs text-slate-600">{T.feeSummary(c)}</S.Td>
                    <S.Td>{c.contractEnd ? <div>{fmtDate(c.contractEnd)}{rn(c) && rs && <div className={`text-[11px] ${rs === 'ended' ? 'text-red-600' : rs === 'd30' ? 'text-red-500' : 'text-amber-600'}`}>{rs === 'ended' ? 'Contract date passed' : rs === 'd30' ? 'Ends within 30 days' : 'Ends within 60 days'}</div>}</div> : <span className="text-slate-300">—</span>}</S.Td>
                    <S.Td>{(() => { const h = T.latestHealth(visitsAll, c.id); return h ? <div><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.SAT_TONE[h.report.satisfaction]}`}>{h.report.satisfaction}</span><div className="text-[11px] text-slate-400">{fmtDate(h.date)}</div></div> : <span className="text-slate-300">—</span>; })()}</S.Td>
                    <S.Td>
                      {c.status === 'Active' || c.status === 'On hold'
                        ? <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>{T.countsDue(c, today) ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">Update due</span> : <span className="text-xs text-slate-500">{fmtDate(c.countsUpdatedOn)}</span>}{cap.edit && (c.depts || []).length > 0 && <button onClick={() => openCounts(c)} className="text-xs text-brand-600 hover:underline whitespace-nowrap">Update counts</button>}</div>
                        : <span className="text-slate-300">—</span>}
                    </S.Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!shown.length && <div className="px-4 py-10 text-center text-sm text-slate-400">{list.length ? 'Nothing matches these filters.' : 'No staffing clients yet. A won CRM deal with a Staffing product arrives here with "Push to Staffing", or use “+ New Client”.'}</div>}
        </div>
      </S.Card>

      {rec && (
        <Drawer wide title={isNew ? 'New staffing client' : rec.name || 'Client'} sub={isNew ? undefined : `Added ${fmtDate(rec.createdAt)}${rec.updatedAt && rec.updatedAt !== rec.createdAt ? ` · updated ${fmtDate(rec.updatedAt)}` : ''}`} onClose={close}
          footer={cap.edit ? <><Btn onClick={save}>{isNew ? 'Add' : 'Save changes'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn>{err && <span className="text-xs text-red-600 ml-2">{err}</span>}{!isNew && cap.del && <Btn kind="danger" className="ml-auto" onClick={del}>Delete</Btn>}</> : <><Btn kind="ghost" onClick={close}>Close</Btn><span className="text-xs text-slate-400 ml-2">View only</span></>}>
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <div className="flex items-center gap-3 mb-3"><StatusPill v={rec.status} />{!isNew && cap.edit && <button type="button" onClick={() => { setStatusFor(rec); setStTo(''); setStWhy(''); }} className="text-xs text-brand-600 hover:underline">Change status</button>}{rec.status === 'Onboarding' && !isNew && <span className="text-xs text-slate-400">Becomes Active when L1 approves the onboarding.</span>}</div>
            <div className="grid grid-cols-2 gap-3">
              <L t={<>Company name <span className="text-red-500">*</span></>} span><input className={inputCls} value={rec.name} onChange={e => patch({ name: e.target.value })} /></L>
              <L t="GST number"><input className={inputCls} value={rec.gst || ''} onChange={e => patch({ gst: e.target.value })} placeholder="32ABCDE1234F1Z5" /></L>
              <L t="PAN"><input className={inputCls} value={rec.pan || ''} onChange={e => patch({ pan: e.target.value })} placeholder="ABCDE1234F" /></L>
              <L t="Contract start"><input type="date" className={inputCls} value={rec.contractStart || ''} onChange={e => patch({ contractStart: e.target.value })} /></L>
              <L t="Contract end"><input type="date" className={inputCls} value={rec.contractEnd || ''} onChange={e => patch({ contractEnd: e.target.value })} /></L>
              <L t="Notice period (days)"><input type="number" min={0} className={inputCls} value={rec.noticeDays ?? ''} onChange={e => patch({ noticeDays: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
              <L t="Account owner (key accounts)"><select className={inputCls} value={rec.ownerEmail || ''} onChange={e => patch({ ownerEmail: e.target.value })}><option value="">—</option>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}</select></L>
              <L t="Agreement" span><FileBox value={rec.agreement} onChange={f => patch({ agreement: f })} disabled={!cap.edit} /></L>
            </div>

            <H>Management fee</H>
            <div className="grid grid-cols-2 gap-3">
              <L t="How we charge" span><select className={inputCls} value={rec.feeModel} onChange={e => patch({ feeModel: e.target.value })}>{T.FEE_MODELS.map(m => <option key={m}>{m}</option>)}</select></L>
              {rec.feeModel === T.FEE_MODELS[0] ? <>
                <L t="% on payroll cost"><input type="number" min={0} max={100} step="0.01" className={inputCls} value={rec.payrollPct ?? ''} onChange={e => patch({ payrollPct: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                <L t="% on other payments (bonus, expenses…)"><input type="number" min={0} max={100} step="0.01" className={inputCls} value={rec.otherPct ?? ''} onChange={e => patch({ otherPct: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
              </> : <L t="Amount per worker per month (₹)" span><input type="number" min={0} className={inputCls} value={rec.perWorkerFee ?? ''} onChange={e => patch({ perWorkerFee: e.target.value === '' ? '' : Number(e.target.value) })} /></L>}
              <L t="Payment terms (days)"><input type="number" min={0} className={inputCls} value={rec.paymentTermsDays ?? ''} onChange={e => patch({ paymentTermsDays: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
            </div>

            <H>Payroll cycle</H>
            <div className="grid grid-cols-2 gap-3">
              <L t="Cycle starts on day"><input type="number" min={1} max={31} className={inputCls} value={rec.cycleFrom ?? ''} onChange={e => patch({ cycleFrom: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="1, 25, 26…" /></L>
              <L t="Cycle ends on day" hint="A cycle like 26 to 25 runs from the 26th to the 25th of the next month."><input type="number" min={1} max={31} className={inputCls} value={rec.cycleTo ?? ''} onChange={e => patch({ cycleTo: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="30, 25…" /></L>
            </div>

            <H>Contact people at the client</H>
            {(rec.contacts || []).map((p: any, i: number) => (
              <div key={i} className="grid grid-cols-4 gap-2 mb-2">
                <input className={inputCls} placeholder="Name" value={p.name} onChange={e => setRow('contacts', i, { name: e.target.value })} />
                <input className={inputCls} placeholder="Designation" value={p.designation} onChange={e => setRow('contacts', i, { designation: e.target.value })} />
                <input className={inputCls} placeholder="Phone" value={p.phone} onChange={e => setRow('contacts', i, { phone: e.target.value })} />
                <div className="flex gap-1"><input className={inputCls} placeholder="Email" value={p.email} onChange={e => setRow('contacts', i, { email: e.target.value })} />{cap.edit && <button type="button" title="Remove" onClick={() => patch({ contacts: rec.contacts.filter((_: any, j: number) => j !== i) })} className="text-slate-400 hover:text-red-500 px-1">×</button>}</div>
              </div>))}
            {cap.edit && <button type="button" onClick={() => patch({ contacts: [...(rec.contacts || []), rowBlank('contacts')] })} className="text-xs text-brand-600 hover:underline">+ Add contact</button>}

            <H>Sites and locations</H>
            {(rec.sites || []).map((p: any, i: number) => (
              <div key={i} className="grid grid-cols-3 gap-2 mb-2">
                <input className={inputCls} placeholder="Site name" value={p.name} onChange={e => setRow('sites', i, { name: e.target.value })} />
                <input className={inputCls} placeholder="Location / address" value={p.location} onChange={e => setRow('sites', i, { location: e.target.value })} />
                <div className="flex gap-1"><select className={inputCls} value={p.state} onChange={e => setRow('sites', i, { state: e.target.value })}>{T.STAFF_STATES.map(s => <option key={s}>{s}</option>)}</select>{cap.edit && <button type="button" title="Remove" onClick={() => patch({ sites: rec.sites.filter((_: any, j: number) => j !== i) })} className="text-slate-400 hover:text-red-500 px-1">×</button>}</div>
              </div>))}
            {cap.edit && <button type="button" onClick={() => patch({ sites: [...(rec.sites || []), rowBlank('sites')] })} className="text-xs text-brand-600 hover:underline">+ Add site</button>}

            <H>Escalation matrix</H>
            {(rec.escalation || []).map((p: any, i: number) => (
              <div key={i} className="mb-2">
                <div className="text-[11px] text-slate-400 mb-1">{T.ESCALATION_LEVELS[i]}</div>
                <div className="grid grid-cols-4 gap-2">
                  <input className={inputCls} placeholder="Name" value={p.name} onChange={e => patch({ escalation: rec.escalation.map((x: any, j: number) => j === i ? { ...x, name: e.target.value } : x) })} />
                  <input className={inputCls} placeholder="Designation" value={p.designation} onChange={e => patch({ escalation: rec.escalation.map((x: any, j: number) => j === i ? { ...x, designation: e.target.value } : x) })} />
                  <input className={inputCls} placeholder="Phone" value={p.phone} onChange={e => patch({ escalation: rec.escalation.map((x: any, j: number) => j === i ? { ...x, phone: e.target.value } : x) })} />
                  <input className={inputCls} placeholder="Email" value={p.email} onChange={e => patch({ escalation: rec.escalation.map((x: any, j: number) => j === i ? { ...x, email: e.target.value } : x) })} />
                </div>
              </div>))}

            <H>Departments and headcount</H>
            <div className="text-[11px] text-slate-400 mb-2">The client's own departments. Required is what the contract needs; deployed is what is on site now. Deployed is updated every Monday (use “Update counts” on the list).</div>
            {(rec.depts || []).map((d: any, i: number) => (
              <div key={d.id} className="grid grid-cols-[1fr_7rem_7rem_1.5rem] gap-2 mb-2 items-center">
                <input className={inputCls} placeholder="Department (e.g. Housekeeping)" value={d.name} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, name: e.target.value } : x) })} />
                <input type="number" min={0} className={inputCls} placeholder="Required" value={d.required ?? ''} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, required: e.target.value === '' ? '' : Number(e.target.value) } : x) })} />
                <input type="number" min={0} className={inputCls} placeholder="Deployed" value={d.deployed ?? ''} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, deployed: e.target.value === '' ? '' : Number(e.target.value) } : x) })} />
                {cap.edit && <button type="button" title="Remove" onClick={() => patch({ depts: rec.depts.filter((_: any, j: number) => j !== i) })} className="text-slate-400 hover:text-red-500">×</button>}
              </div>))}
            {cap.edit && <button type="button" onClick={() => patch({ depts: [...(rec.depts || []), { id: S.uid('DPT'), name: '', required: '', deployed: '' }] })} className="text-xs text-brand-600 hover:underline">+ Add department</button>}
            {(rec.depts || []).length > 0 && <div className="text-xs text-slate-500 mt-2">Total: {T.deptTotal(rec, 'deployed')} deployed of {T.deptTotal(rec, 'required')} required</div>}

            <H>Notes</H>
            <textarea rows={3} className={inputCls} value={rec.notes || ''} onChange={e => patch({ notes: e.target.value })} />

            {!isNew && (rec.statusLog || []).length > 0 && <>
              <H>Status history</H>
              <div className="space-y-1.5">{[...rec.statusLog].reverse().map((l: any, i: number) => <div key={i} className="text-xs text-slate-600"><span className="text-slate-400">{fmtDate(l.date)}</span> · {l.from ? `${l.from} → ` : ''}<b>{l.to}</b>{l.by ? ` · ${l.by}` : ''}<div className="text-slate-500">{l.reason}</div></div>)}</div>
            </>}
            {!isNew && (rec.headLog || []).length > 0 && <>
              <H>Recent weekly counts</H>
              <div className="space-y-1">{[...rec.headLog].reverse().slice(0, 6).map((l: any, i: number) => <div key={i} className="text-xs text-slate-600"><span className="text-slate-400">{fmtDate(l.date)}</span> · {l.total} deployed · {l.by}</div>)}</div>
            </>}
          </fieldset>
        </Drawer>
      )}

      {statusFor && (
        <Modal title="Change status" sub={statusFor.name} onClose={() => setStatusFor(null)}
          footer={<>{stErr && stTo && <span className="text-xs text-red-600 mr-auto">{stErr}</span>}<Btn kind="ghost" onClick={() => setStatusFor(null)}>Cancel</Btn><Btn disabled={!!stErr} onClick={applyStatus}>Change status</Btn></>}>
          <div className="text-sm text-slate-600 mb-3">Now: <StatusPill v={statusFor.status} /></div>
          <L t="New status"><select className={inputCls} value={stTo} onChange={e => setStTo(e.target.value)}><option value="">Pick…</option>{T.STAFF_STATUSES.filter(s => s !== statusFor.status && s !== 'Onboarding').map(s => <option key={s}>{s}</option>)}</select></L>
          <div className="mt-3"><L t="Reason (required)"><textarea rows={3} className={inputCls} value={stWhy} onChange={e => setStWhy(e.target.value)} placeholder="Why is the status changing?" /></L></div>
        </Modal>
      )}

      {countsFor && (
        <Modal title="Update deployed counts" sub={`${countsFor.name} · from your HRMS, as on ${fmtDate(today)}`} onClose={() => setCountsFor(null)}
          footer={<>{countsBad && <span className="text-xs text-red-600 mr-auto">{countsBad}</span>}<Btn kind="ghost" onClick={() => setCountsFor(null)}>Cancel</Btn><Btn disabled={!!countsBad} onClick={saveCounts}>Save counts</Btn></>}>
          <div className="space-y-2">
            {(countsFor.depts || []).map((d: any) => (
              <div key={d.id} className="grid grid-cols-[1fr_6rem_8rem] gap-3 items-center">
                <div className="text-sm text-slate-700">{d.name}</div>
                <div className="text-xs text-slate-400">Required {d.required || 0}</div>
                <input type="number" min={0} className={inputCls} value={draft[d.id] ?? ''} onChange={e => setDraft(x => ({ ...x, [d.id]: e.target.value }))} />
              </div>))}
          </div>
          <div className="text-xs text-slate-500 mt-3">Total deployed: {Object.values(draft).reduce((a: number, v: any) => a + (Number(v) || 0), 0)}</div>
        </Modal>
      )}
    </div>
  );
}
