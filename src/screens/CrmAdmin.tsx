import React from 'react';
import * as S from '../shared';
import * as C from '../crm';

// Administration -> CRM Setup (industries, client Types, reminder settings) and CRM Client Transfer.
const inp = 'w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm outline-none focus:border-brand-400';
const btn = 'text-xs px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-brand-300';
const btnP = 'text-xs px-3.5 py-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-40';

export function CrmSetupPanel() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const cur = C.crmSettings(admin);
  const save = (patch: Partial<C.CrmSettings>) => patchAdmin(C.CRM_SETTINGS_KEY, (v: any) => ({ ...(v && !Array.isArray(v) ? v : {}), industries: cur.industries, clientTypes: cur.clientTypes, reminders: cur.reminders, ...patch }));
  const [newInd, setNewInd] = React.useState(''); const [newType, setNewType] = React.useState({ id: '', desc: '' });

  // Renaming an industry also renames it on existing leads, deals and clients so nothing is left behind.
  const renameInd = (old: string, nw: string) => {
    const v = nw.trim(); if (!v || v === old) return;
    if (cur.industries.some(x => x !== old && x.toLowerCase() === v.toLowerCase())) { window.alert('That industry is already in the list.'); return; }
    save({ industries: cur.industries.map(x => x === old ? v : x) });
    [C.CRM_KEYS.leads, C.CRM_KEYS.opps, C.CRM_KEYS.clients].forEach(k => patchAdmin(k, (l: any) => (Array.isArray(l) ? l : []).map((r: any) => r.industry === old ? { ...r, industry: v } : r)));
    logActivity({ module: 'CRM', action: `Renamed industry "${old}" to "${v}"` });
  };
  const delInd = (x: string) => { if (!window.confirm(`Remove "${x}" from the list? Records that already use it keep their value.`)) return; save({ industries: cur.industries.filter(i => i !== x) }); logActivity({ module: 'CRM', action: `Removed industry "${x}"` }); };
  const addInd = () => { const v = newInd.trim(); if (!v || cur.industries.some(x => x.toLowerCase() === v.toLowerCase())) return; save({ industries: [...cur.industries, v] }); setNewInd(''); logActivity({ module: 'CRM', action: `Added industry "${v}"` }); };
  const setType = (i: number, p: any) => save({ clientTypes: cur.clientTypes.map((t, j) => j === i ? { ...t, ...p } : t) });
  const setRem = (p: any) => save({ reminders: { ...cur.reminders, ...p } });
  const num = (k: keyof typeof C.DEFAULT_REMINDERS, label: string, hint: string) => (
    <label className="block"><span className="block text-xs text-slate-500 mb-1">{label}</span>
      <input type="number" min={0} className={inp} value={cur.reminders[k] as number} onChange={e => setRem({ [k]: Math.max(0, Number(e.target.value) || 0) })} />
      <span className="block text-[11px] text-slate-400 mt-0.5">{hint}</span></label>
  );
  return (
    <div className="space-y-4">
      <S.Card className="p-5">
        <div className="flex items-center justify-between mb-1"><div className="text-sm font-semibold text-slate-800">Industries</div>
          <button className={btn} onClick={() => { if (window.confirm('Replace the list with the default top industries in India?')) save({ industries: C.DEFAULT_INDUSTRIES }); }}>Reset to default</button></div>
        <div className="text-xs text-slate-400 mb-3">Shown as the Industry dropdown on leads, deals and clients. Renaming one also updates existing records.</div>
        <div className="grid sm:grid-cols-2 gap-2">
          {cur.industries.map(x => (
            <div key={x} className="flex items-center gap-2">
              <input key={x} defaultValue={x} className={inp} onBlur={e => renameInd(x, e.target.value)} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
              <button className="text-red-500 text-sm px-1.5" title="Remove" onClick={() => delInd(x)}>✕</button>
            </div>))}
        </div>
        <div className="flex gap-2 mt-3 max-w-md"><input className={inp} placeholder="Add an industry" value={newInd} onChange={e => setNewInd(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addInd(); }} /><button className={btnP} onClick={addInd} disabled={!newInd.trim()}>Add</button></div>
      </S.Card>

      <S.Card className="p-5">
        <div className="flex items-center justify-between mb-1"><div className="text-sm font-semibold text-slate-800">Client Type (category)</div>
          <button className={btn} onClick={() => { if (window.confirm('Reset to A+, A, B and C?')) save({ clientTypes: C.DEFAULT_CLIENT_TYPES }); }}>Reset to default</button></div>
        <div className="text-xs text-slate-400 mb-3">Asked when a deal is won. By default A+ is 1000+ employees, A is 500 to 1000, B is 100 to 500 and C is below 100.</div>
        <div className="space-y-2 max-w-2xl">
          {cur.clientTypes.map((t, i) => (
            <div key={i} className="flex items-center gap-2">
              <input className={inp + ' !w-24 font-medium'} defaultValue={t.id} onBlur={e => { const v = e.target.value.trim(); if (v && v !== t.id) { setType(i, { id: v }); patchAdmin(C.CRM_KEYS.clients, (l: any) => (Array.isArray(l) ? l : []).map((r: any) => r.clientType === t.id ? { ...r, clientType: v } : r)); patchAdmin(C.CRM_KEYS.opps, (l: any) => (Array.isArray(l) ? l : []).map((r: any) => r.clientType === t.id ? { ...r, clientType: v } : r)); } }} />
              <input className={inp} defaultValue={t.desc} placeholder="What it means" onBlur={e => setType(i, { desc: e.target.value })} />
              <button className="text-red-500 text-sm px-1.5" title="Remove" onClick={() => { if (window.confirm(`Remove type ${t.id}?`)) save({ clientTypes: cur.clientTypes.filter((_, j) => j !== i) }); }}>✕</button>
            </div>))}
          <div className="flex items-center gap-2"><input className={inp + ' !w-24'} placeholder="Type" value={newType.id} onChange={e => setNewType({ ...newType, id: e.target.value })} /><input className={inp} placeholder="What it means" value={newType.desc} onChange={e => setNewType({ ...newType, desc: e.target.value })} />
            <button className={btnP} disabled={!newType.id.trim() || cur.clientTypes.some(t => t.id.toLowerCase() === newType.id.trim().toLowerCase())} onClick={() => { save({ clientTypes: [...cur.clientTypes, { id: newType.id.trim(), desc: newType.desc.trim() }] }); setNewType({ id: '', desc: '' }); }}>Add</button></div>
        </div>
      </S.Card>

      <S.Card className="p-5">
        <div className="text-sm font-semibold text-slate-800 mb-1">Reminder settings</div>
        <div className="text-xs text-slate-400 mb-3">For CRM users: shown on the CRM dashboard, on the MoU menu and in a pop-up when they sign in.</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {num('deliveryDays', 'Delivery Status due (days after Won)', 'Default 90')}
          {num('deliveryOverdueDays', 'Overdue goes to the reporting manager after (days)', 'Default 7')}
          {num('keyAccountDays', 'Key account due (days after Won)', 'Default 7')}
          {num('mouRenewalMonths', 'MoU renewal reminder (months before expiry)', 'Default 1')}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600 mt-4"><input type="checkbox" checked={!!cur.reminders.loginPopup} onChange={e => setRem({ loginPopup: e.target.checked })} /> Show the reminders pop-up when a CRM user signs in (once a day)</label>
      </S.Card>
    </div>
  );
}

type Row = { key: string; kind: 'Client' | 'Lead' | 'Deal'; id: string; name: string; sub: string };
export function CrmTransferPanel() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext) as any;
  const { email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const users: any[] = ((admin?.users || []) as any[]).filter(u => u.type !== 'Client' && u.name);
  const nm = (x: any) => String(x || '').trim().toLowerCase();
  const [from, setFrom] = React.useState(''); const [to, setTo] = React.useState('');
  const [date, setDate] = React.useState(S.TODAY_ISO); const [sel, setSel] = React.useState<Set<string>>(new Set());
  const [done, setDone] = React.useState('');
  const leads: any[] = Array.isArray(admin?.[C.CRM_KEYS.leads]) ? admin[C.CRM_KEYS.leads] : [];
  const opps: any[] = Array.isArray(admin?.[C.CRM_KEYS.opps]) ? admin[C.CRM_KEYS.opps] : [];
  const clients: any[] = Array.isArray(admin?.[C.CRM_KEYS.clients]) ? admin[C.CRM_KEYS.clients] : [];
  const fromUser = users.find(u => u.email === from);
  const ownerOfClient = (c: any) => c.owner || leads.find(l => l.id === c.leadId)?.owner || '';
  const rows: Row[] = React.useMemo(() => {
    if (!fromUser) return [];
    const out: Row[] = [];
    clients.filter(c => nm(ownerOfClient(c)) === nm(fromUser.name) || (c.ownerEmail && nm(c.ownerEmail) === nm(fromUser.email)))
      .forEach(c => out.push({ key: 'c:' + c.id, kind: 'Client', id: c.id, name: c.name, sub: [c.clientType && `Type ${c.clientType}`, c.status].filter(Boolean).join(' · ') }));
    leads.filter(l => nm(l.owner) === nm(fromUser.name) && !l.clientId && l.stage !== 'Lost').forEach(l => out.push({ key: 'l:' + l.id, kind: 'Lead', id: l.id, name: l.name, sub: l.stage }));
    opps.filter(o => nm(o.owner) === nm(fromUser.name) && C.openOpp(o)).forEach(o => out.push({ key: 'o:' + o.id, kind: 'Deal', id: o.id, name: o.name, sub: o.stage }));
    return out;
  }, [from, admin]); // eslint-disable-line
  React.useEffect(() => { setSel(new Set()); setDone(''); }, [from]);
  const toUser = users.find(u => u.email === to);
  const all = rows.length > 0 && rows.every(r => sel.has(r.key));
  const toggle = (k: string) => setSel(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const go = () => {
    if (!fromUser || !toUser || !sel.size) return;
    if (!window.confirm(`Transfer ${sel.size} item${sel.size === 1 ? '' : 's'} from ${fromUser.name} to ${toUser.name} with effect from ${date.split('-').reverse().join('-')}?`)) return;
    const chosen = rows.filter(r => sel.has(r.key));
    const cIds = new Set(chosen.filter(r => r.kind === 'Client').map(r => r.id)); const lIds = new Set(chosen.filter(r => r.kind === 'Lead').map(r => r.id)); const oIds = new Set(chosen.filter(r => r.kind === 'Deal').map(r => r.id));
    const cLeadIds = new Set(clients.filter(c => cIds.has(c.id) && c.leadId).map(c => c.leadId));
    const stamp = { transferredFrom: fromUser.name, transferredOn: date, transferredBy: String(myEmail || '').toLowerCase() };
    patchAdmin(C.CRM_KEYS.clients, (l: any) => (Array.isArray(l) ? l : []).map((c: any) => cIds.has(c.id) ? { ...c, ...stamp, owner: toUser.name, ownerEmail: String(toUser.email).toLowerCase(), updatedAt: S.TODAY_ISO } : c));
    patchAdmin(C.CRM_KEYS.leads, (l: any) => (Array.isArray(l) ? l : []).map((x: any) => (lIds.has(x.id) || cLeadIds.has(x.id) || (x.clientId && cIds.has(x.clientId) && x.stage !== 'Lost')) ? { ...x, ...stamp, owner: toUser.name, createdByEmail: x.createdByEmail, updatedAt: S.TODAY_ISO } : x));
    patchAdmin(C.CRM_KEYS.opps, (l: any) => (Array.isArray(l) ? l : []).map((o: any) => (oIds.has(o.id) || (C.openOpp(o) && (cIds.has(o.clientId) || cLeadIds.has(o.leadId)))) ? { ...o, ...stamp, owner: toUser.name, updatedAt: S.TODAY_ISO } : o));
    patchAdmin(C.CRM_TRANSFERS_KEY, (v: any) => [{ id: S.uid('TRF'), date, from: fromUser.name, fromEmail: fromUser.email, to: toUser.name, toEmail: toUser.email, by: String(myEmail || '').toLowerCase(), items: chosen.map(r => ({ kind: r.kind, id: r.id, name: r.name })) }, ...(Array.isArray(v) ? v : [])]);
    logActivity({ module: 'CRM', action: `Transferred ${chosen.length} item(s) from ${fromUser.name} to ${toUser.name} (effective ${date})` });
    setDone(`${chosen.length} item${chosen.length === 1 ? '' : 's'} moved to ${toUser.name} from ${date.split('-').reverse().join('-')}.`); setSel(new Set());
  };
  const history: any[] = (Array.isArray(admin?.[C.CRM_TRANSFERS_KEY]) ? admin[C.CRM_TRANSFERS_KEY] : []).slice(0, 15);
  const userOpt = (u: any) => <option key={u.email} value={u.email}>{u.name}{u.status && u.status !== 'Active' ? ` (${u.status})` : ''}</option>;
  return (
    <div className="space-y-4">
      <div className="text-xs text-slate-500">When someone leaves, move their clients (with the leads and open deals behind them) to another person. Tick what to move, pick the new owner and the date it takes effect.</div>
      <div className="grid lg:grid-cols-5 gap-4">
        <S.Card className="p-5 lg:col-span-3">
          <label className="block text-xs text-slate-500 mb-1">Transfer from</label>
          <select className={inp + ' mb-3'} value={from} onChange={e => setFrom(e.target.value)}><option value="">Select a person</option>{users.map(userOpt)}</select>
          {fromUser && (rows.length === 0 ? <div className="text-sm text-slate-400 py-6 text-center">No clients, leads or open deals are owned by {fromUser.name}.</div> : (
            <>
              <label className="flex items-center gap-2 text-sm text-slate-700 py-1.5 border-b border-slate-100"><input type="checkbox" checked={all} onChange={() => setSel(all ? new Set() : new Set(rows.map(r => r.key)))} /> Select all ({rows.length})</label>
              <div className="max-h-96 overflow-y-auto">
                {rows.map(r => (
                  <label key={r.key} className="flex items-center gap-2 text-sm py-1.5 border-b border-slate-50 cursor-pointer hover:bg-slate-50 px-1">
                    <input type="checkbox" checked={sel.has(r.key)} onChange={() => toggle(r.key)} />
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${r.kind === 'Client' ? 'bg-emerald-50 text-emerald-700' : r.kind === 'Lead' ? 'bg-blue-50 text-blue-700' : 'bg-violet-50 text-violet-700'}`}>{r.kind}</span>
                    <span className="flex-1 truncate text-slate-800">{r.name}</span><span className="text-xs text-slate-400">{r.sub}</span>
                  </label>))}
              </div>
            </>))}
        </S.Card>
        <S.Card className="p-5 lg:col-span-2">
          <label className="block text-xs text-slate-500 mb-1">Transfer to</label>
          <select className={inp + ' mb-3'} value={to} onChange={e => setTo(e.target.value)}><option value="">Select a person</option>{users.filter(u => u.email !== from && (!u.status || u.status === 'Active')).map(userOpt)}</select>
          <label className="block text-xs text-slate-500 mb-1">Effective from</label>
          <input type="date" className={inp + ' mb-4'} value={date} onChange={e => setDate(e.target.value)} />
          <div className="text-xs text-slate-500 mb-3">{sel.size} selected{toUser ? ` · new owner ${toUser.name}` : ''}</div>
          <button className={btnP + ' w-full py-2'} disabled={!fromUser || !toUser || !sel.size || !date} onClick={go}>Transfer selected</button>
          {done && <div className="mt-3 text-xs text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2">{done}</div>}
        </S.Card>
      </div>
      <S.Card className="p-5">
        <div className="text-sm font-semibold text-slate-800 mb-2">Transfer history</div>
        {!history.length ? <div className="text-xs text-slate-400">No transfers yet.</div> : history.map(h => (
          <div key={h.id} className="text-sm text-slate-600 py-1.5 border-b border-slate-50 last:border-0">
            <span className="text-slate-400 text-xs mr-2">{String(h.date).split('-').reverse().join('-')}</span>{h.from} to <b>{h.to}</b> · {h.items.length} item{h.items.length === 1 ? '' : 's'}
            <span className="text-xs text-slate-400"> ({h.items.slice(0, 3).map((i: any) => i.name).join(', ')}{h.items.length > 3 ? '…' : ''})</span>
          </div>))}
      </S.Card>
    </div>
  );
}
