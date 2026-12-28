import React from 'react';
import { useLocation } from 'react-router-dom';
import * as S from '../../shared';
import * as T from '../../staffing';
import ProcessFlow from './ProcessFlow';
import { Drawer, Modal, Btn, ErrChip, Section, Grid, Seg, Money, AddLink, XBtn, MiniTiles, Toolbar, inputCls, fmtDate, L, FileBox, StatusPill, useStaffStore, useStaffCap, useActiveUsers, userName } from './StaffKit';
import PortalLogins from './PortalLogins';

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
        <Drawer wide icon="building" title={isNew ? 'New staffing client' : rec.name || 'Client'} sub={isNew ? 'Company, contract, fees, people and headcount. Only the company name is required.' : `Added ${fmtDate(rec.createdAt)}${rec.updatedAt && rec.updatedAt !== rec.createdAt ? ` · updated ${fmtDate(rec.updatedAt)}` : ''}`} onClose={close}
          footer={cap.edit ? <><Btn onClick={save}>{isNew ? 'Add client' : 'Save changes'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn><ErrChip>{err}</ErrChip>{!isNew && cap.del && <Btn kind="danger" className="ml-auto" onClick={del}>Delete</Btn>}</> : <><Btn kind="ghost" onClick={close}>Close</Btn><span className="text-xs text-slate-400 ml-2">View only</span></>}>
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <div className="flex items-center gap-3 mb-4"><StatusPill v={rec.status} />{!isNew && cap.edit && <button type="button" onClick={() => { setStatusFor(rec); setStTo(''); setStWhy(''); }} className="text-xs font-medium text-brand-600 hover:underline">Change status</button>}{rec.status === 'Onboarding' && !isNew && <span className="text-xs text-slate-400">Becomes Active when L1 approves the onboarding.</span>}</div>

            <Section title="Company and contract" icon="building">
              <Grid>
                <L t="Company name *" span><input className={inputCls} value={rec.name} onChange={e => patch({ name: e.target.value })} placeholder="Registered name of the client" /></L>
                <L t="GST number"><input className={inputCls} value={rec.gst || ''} onChange={e => patch({ gst: e.target.value })} placeholder="32ABCDE1234F1Z5" /></L>
                <L t="PAN"><input className={inputCls} value={rec.pan || ''} onChange={e => patch({ pan: e.target.value })} placeholder="ABCDE1234F" /></L>
                <L t="Contract start"><input type="date" className={inputCls} value={rec.contractStart || ''} onChange={e => patch({ contractStart: e.target.value })} /></L>
                <L t="Contract end"><input type="date" className={inputCls} value={rec.contractEnd || ''} onChange={e => patch({ contractEnd: e.target.value })} /></L>
                <L t="Notice period (days)"><input type="number" min={0} className={inputCls} value={rec.noticeDays ?? ''} onChange={e => patch({ noticeDays: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                <L t="Account owner (key accounts)"><select className={inputCls} value={rec.ownerEmail || ''} onChange={e => patch({ ownerEmail: e.target.value })}><option value="">—</option>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}</select></L>
                <L t="Agreement" span><FileBox value={rec.agreement} onChange={f => patch({ agreement: f })} disabled={!cap.edit} /></L>
              </Grid>
            </Section>

            <Section title="Management fee and payroll cycle" icon="money" hint="How we charge, and when the client's payroll month runs">
              <Grid>
                <L t="How we charge" span><Seg options={T.FEE_MODELS} value={rec.feeModel} onChange={v => patch({ feeModel: v })} /></L>
                {rec.feeModel === T.FEE_MODELS[0] ? <>
                  <L t="% on payroll cost"><input type="number" min={0} max={100} step="0.01" className={inputCls} value={rec.payrollPct ?? ''} onChange={e => patch({ payrollPct: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                  <L t="% on other payments" hint="Bonus, expenses and so on"><input type="number" min={0} max={100} step="0.01" className={inputCls} value={rec.otherPct ?? ''} onChange={e => patch({ otherPct: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                </> : <L t="Amount per worker per month" span><Money value={rec.perWorkerFee} onChange={(v: any) => patch({ perWorkerFee: v })} /></L>}
                <L t="Payment terms (days)"><input type="number" min={0} className={inputCls} value={rec.paymentTermsDays ?? ''} onChange={e => patch({ paymentTermsDays: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                <span />
                <L t="Payroll cycle starts on day"><input type="number" min={1} max={31} className={inputCls} value={rec.cycleFrom ?? ''} onChange={e => patch({ cycleFrom: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="1, 25, 26…" /></L>
                <L t="Payroll cycle ends on day" hint="A cycle of 26 to 25 runs from the 26th to the 25th of the next month."><input type="number" min={1} max={31} className={inputCls} value={rec.cycleTo ?? ''} onChange={e => patch({ cycleTo: e.target.value === '' ? '' : Number(e.target.value) })} placeholder="30, 25…" /></L>
              </Grid>
            </Section>

            <Section title="Terms and conditions" icon="shield" hint="The client reads this in their portal">
              <textarea rows={5} aria-label="Terms and conditions shown to the client" className={inputCls} value={rec.portalTerms || ''} onChange={e => patch({ portalTerms: e.target.value })} placeholder="Scope of service, replacement period, billing and notice terms…" />
            </Section>

            {!isNew && <Section title="Client Portal logins" icon="user" hint="People at the client who can sign in">
              <PortalLogins client={rec} />
            </Section>}

            <Section title="Contact people at the client" icon="user" right={cap.edit && <AddLink onClick={() => patch({ contacts: [...(rec.contacts || []), rowBlank('contacts')] })}>Add contact</AddLink>}>
              {(rec.contacts || []).map((p: any, i: number) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_1fr_1.3fr_1.75rem] gap-2 mb-2">
                  <input className={inputCls} placeholder="Name" value={p.name} onChange={e => setRow('contacts', i, { name: e.target.value })} />
                  <input className={inputCls} placeholder="Designation" value={p.designation} onChange={e => setRow('contacts', i, { designation: e.target.value })} />
                  <input className={inputCls} placeholder="Phone" value={p.phone} onChange={e => setRow('contacts', i, { phone: e.target.value })} />
                  <input className={inputCls} placeholder="Email" value={p.email} onChange={e => setRow('contacts', i, { email: e.target.value })} />
                  {cap.edit ? <XBtn onClick={() => patch({ contacts: rec.contacts.filter((_: any, j: number) => j !== i) })} /> : <span />}
                </div>))}
              {!(rec.contacts || []).length && <div className="text-xs text-slate-400">No contacts added.</div>}
            </Section>

            <Section title="Escalation matrix" icon="shield" hint="Who to call, in order">
              {(rec.escalation || []).map((p: any, i: number) => (
                <div key={i} className="mb-3 last:mb-0 flex gap-3">
                  <div className="flex flex-col items-center pt-1"><span className="w-6 h-6 rounded-full bg-brand-500 text-white text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>{i < (rec.escalation.length - 1) && <span className="flex-1 w-px bg-brand-200 mt-1" />}</div>
                  <div className="flex-1 min-w-0"><div className="text-[11px] font-medium text-slate-500 mb-1">{T.ESCALATION_LEVELS[i]}</div>
                    <div className="grid grid-cols-4 gap-2">
                      {(['name', 'designation', 'phone', 'email'] as const).map(f => <input key={f} className={inputCls} placeholder={f[0].toUpperCase() + f.slice(1)} value={p[f]} onChange={e => patch({ escalation: rec.escalation.map((x: any, j: number) => j === i ? { ...x, [f]: e.target.value } : x) })} />)}
                    </div></div>
                </div>))}
            </Section>

            <Section title="Sites and locations" icon="pin" right={cap.edit && <AddLink onClick={() => patch({ sites: [...(rec.sites || []), rowBlank('sites')] })}>Add site</AddLink>}>
              {(rec.sites || []).map((p: any, i: number) => (
                <div key={i} className="grid grid-cols-[1fr_1.2fr_9rem_1.75rem] gap-2 mb-2">
                  <input className={inputCls} placeholder="Site name" value={p.name} onChange={e => setRow('sites', i, { name: e.target.value })} />
                  <input className={inputCls} placeholder="Location / address" value={p.location} onChange={e => setRow('sites', i, { location: e.target.value })} />
                  <select className={inputCls} value={p.state} onChange={e => setRow('sites', i, { state: e.target.value })}>{T.STAFF_STATES.map(s => <option key={s}>{s}</option>)}</select>
                  {cap.edit ? <XBtn onClick={() => patch({ sites: rec.sites.filter((_: any, j: number) => j !== i) })} /> : <span />}
                </div>))}
              {!(rec.sites || []).length && <div className="text-xs text-slate-400">No sites added.</div>}
            </Section>

            <Section title="Departments and headcount" icon="users" hint="Required is the contract need; deployed is on site now"
              right={cap.edit && <AddLink onClick={() => patch({ depts: [...(rec.depts || []), { id: S.uid('DPT'), name: '', required: '', deployed: '' }] })}>Add department</AddLink>}>
              {(rec.depts || []).length > 0 && <div className="grid grid-cols-[1fr_6.5rem_6.5rem_1.75rem] gap-2 mb-1 text-[11px] text-slate-400 px-1"><span>Department</span><span>Required</span><span>Deployed</span><span /></div>}
              {(rec.depts || []).map((d: any, i: number) => (
                <div key={d.id} className="grid grid-cols-[1fr_6.5rem_6.5rem_1.75rem] gap-2 mb-2 items-center">
                  <input className={inputCls} placeholder="e.g. Housekeeping" value={d.name} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, name: e.target.value } : x) })} />
                  <input type="number" min={0} className={inputCls} placeholder="0" value={d.required ?? ''} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, required: e.target.value === '' ? '' : Number(e.target.value) } : x) })} />
                  <input type="number" min={0} className={inputCls} placeholder="0" value={d.deployed ?? ''} onChange={e => patch({ depts: rec.depts.map((x: any, j: number) => j === i ? { ...x, deployed: e.target.value === '' ? '' : Number(e.target.value) } : x) })} />
                  {cap.edit ? <XBtn onClick={() => patch({ depts: rec.depts.filter((_: any, j: number) => j !== i) })} /> : <span />}
                </div>))}
              {(rec.depts || []).length > 0 ? (() => { const dp = T.deptTotal(rec, 'deployed'), rq = T.deptTotal(rec, 'required'); return <div className="mt-2"><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full rounded-full ${dp >= rq ? 'bg-emerald-400' : 'bg-brand-400'}`} style={{ width: `${rq ? Math.min(100, dp / rq * 100) : 0}%` }} /></div><div className="text-xs text-slate-500 mt-1">{dp} deployed of {rq} required{rq > dp ? ` · short by ${rq - dp}` : ''}. Deployed is updated every Monday with “Update counts” on the list.</div></div>; })() : <div className="text-xs text-slate-400">No departments added.</div>}
            </Section>

            {!isNew && <ProcessFlow client={rec} users={users} canEdit={cap.edit && S.staffCan(email, admin, 'onboarding', 'Edit')} onSave={flow => { const cur = store.list.find(x => x.id === rec.id); if (cur) { store.upsert({ ...cur, flow, updatedAt: today }); patch({ flow }); } }} />}

            <Section title="Notes" icon="note"><textarea rows={3} className={inputCls} value={rec.notes || ''} onChange={e => patch({ notes: e.target.value })} placeholder="Anything the team should know about this client" /></Section>

            {!isNew && ((rec.statusLog || []).length > 0 || (rec.headLog || []).length > 0) && <Section title="History" icon="clock">
              {(rec.statusLog || []).length > 0 && <><div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Status changes</div><div className="space-y-1.5 mb-3">{[...rec.statusLog].reverse().map((l: any, i: number) => <div key={i} className="text-xs text-slate-600"><span className="text-slate-400">{fmtDate(l.date)}</span> · {l.from ? `${l.from} → ` : ''}<b>{l.to}</b>{l.by ? ` · ${l.by}` : ''}<div className="text-slate-500">{l.reason}</div></div>)}</div></>}
              {(rec.headLog || []).length > 0 && <><div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1">Recent weekly counts</div><div className="space-y-1">{[...rec.headLog].reverse().slice(0, 6).map((l: any, i: number) => <div key={i} className="text-xs text-slate-600"><span className="text-slate-400">{fmtDate(l.date)}</span> · {l.total} deployed · {l.by}</div>)}</div></>}
            </Section>}
          </fieldset>
        </Drawer>
      )}

      {statusFor && (
        <Modal icon="swap" tone="amber" title="Change status" sub={statusFor.name} onClose={() => setStatusFor(null)}
          footer={<>{stErr && stTo && <span className="text-xs text-red-600 mr-auto">{stErr}</span>}<Btn kind="ghost" onClick={() => setStatusFor(null)}>Cancel</Btn><Btn disabled={!!stErr} onClick={applyStatus}>Change status</Btn></>}>
          <div className="text-sm text-slate-600 mb-3">Now: <StatusPill v={statusFor.status} /></div>
          <L t="New status"><select className={inputCls} value={stTo} onChange={e => setStTo(e.target.value)}><option value="">Pick…</option>{T.STAFF_STATUSES.filter(s => s !== statusFor.status && s !== 'Onboarding').map(s => <option key={s}>{s}</option>)}</select></L>
          <div className="mt-3"><L t="Reason (required)"><textarea rows={3} className={inputCls} value={stWhy} onChange={e => setStWhy(e.target.value)} placeholder="Why is the status changing?" /></L></div>
        </Modal>
      )}

      {countsFor && (
        <Modal icon="users" tone="emerald" title="Update deployed counts" sub={`${countsFor.name} · from your HRMS, as on ${fmtDate(today)}`} onClose={() => setCountsFor(null)}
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
