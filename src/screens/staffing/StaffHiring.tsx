import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { MonthNav, Drawer, Btn, ErrChip, Section, Grid, Seg, Callout, MiniTiles, Toolbar, inputCls, fmtDate, L, useStaffStore, useStaffCap, useActiveUsers, userName } from './StaffKit';

const blank = (today: string, me: string) => ({ id: S.uid('OPN'), createdAt: today, clientId: '', dept: '', position: '', needed: '', filled: 0, dateNeeded: '', owner: me, status: 'Open', remarks: '', updatedOn: today, closedOn: '', log: [] as any[] });

export default function StaffHiring() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const ops = useStaffStore(T.STAFF_KEYS2.openings), clients = useStaffStore(T.STAFF_KEYS.clients), moves = useStaffStore(T.STAFF_KEYS2.moves);
  const cap = useStaffCap('hiring'), capCli = useStaffCap('clients'), capDep = useStaffCap('deployment');
  const users = useActiveUsers();
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const [month, setMonth] = React.useState(T.monthOf(S.TODAY_ISO));
  const [search, setSearch] = React.useState(''); const [chip, setChip] = React.useState('All'); const [client, setClient] = React.useState('');
  const [rec, setRec] = React.useState<any>(null); const [isNew, setIsNew] = React.useState(false); const [err, setErr] = React.useState('');
  const cn = (id: string) => clients.list.find(c => c.id === id)?.name || '—';
  const usable = clients.list.filter(c => c.status !== 'Contract ended').sort((a, b) => String(a.name).localeCompare(String(b.name)));

  const list = ops.list.filter(o => T.openingInMonth(o, month));
  const shown = list.filter(o => (chip === 'All' || o.status === chip) && (!client || o.clientId === client) && (!search.trim() || `${cn(o.clientId)} ${o.dept} ${o.position}`.toLowerCase().includes(search.trim().toLowerCase())))
    .sort((a, b) => Number(T.openingLive(b)) - Number(T.openingLive(a)) || String(a.dateNeeded || '9').localeCompare(String(b.dateNeeded || '9')));
  const counts: any = { All: list.length }; T.HIRING_STATUSES.forEach(s => { counts[s] = list.filter(o => o.status === s).length; });
  const live = list.filter(T.openingLive);

  const open = (o: any) => { setRec(JSON.parse(JSON.stringify(o))); setIsNew(false); setErr(''); };
  const openNew = () => { setRec(blank(today, email)); setIsNew(true); setErr(''); };
  const close = () => { setRec(null); setErr(''); };
  const patch = (p: any) => setRec((r: any) => ({ ...r, ...p }));
  const rc = rec ? clients.list.find(c => c.id === rec.clientId) : null;

  const save = () => {
    const bad = T.openingError(rec); if (bad) { setErr(bad); return; }
    const old = isNew ? null : ops.list.find(o => o.id === rec.id);
    const status = T.autoOpeningStatus({ ...rec, filled: Number(rec.filled) || 0, needed: Number(rec.needed) });
    const out = { ...rec, needed: Number(rec.needed), filled: Number(rec.filled) || 0, status, updatedOn: today, closedOn: T.openingLive({ status }) ? '' : (rec.closedOn || today), dept: String(rec.dept).trim(), position: String(rec.position).trim(),
      log: (!old || old.status !== status || Number(old.filled) !== (Number(rec.filled) || 0)) ? [...(rec.log || []), { date: today, by: me, status, filled: Number(rec.filled) || 0 }].slice(-40) : (rec.log || []) };
    ops.upsert(out);
    logActivity({ module: 'Staffing', action: `${isNew ? 'Added' : 'Updated'} opening "${out.position}" at ${cn(out.clientId)} (${out.filled}/${out.needed} filled)` });
    // Filled positions can be added to the client's deployed count (with confirmation).
    const added = out.filled - (old ? Number(old.filled) || 0 : 0);
    const c = clients.list.find(x => x.id === out.clientId); const d = (c?.depts || []).find((x: any) => String(x.name).trim().toLowerCase() === out.dept.toLowerCase());
    if (added > 0 && c && d && capCli.edit && capDep.edit && window.confirm(`${added} position${added === 1 ? '' : 's'} filled. Add ${added} to the deployed count of ${d.name} at ${c.name}?`)) {
      clients.upsert(T.withHeadLog(c, { ...c, depts: c.depts.map((x: any) => x.id === d.id ? { ...x, deployed: (Number(x.deployed) || 0) + added } : x), updatedAt: today }, today, me));
      moves.upsert({ id: S.uid('MOV'), clientId: c.id, deptId: d.id, type: 'Joined', count: added, date: today, note: `Opening filled: ${out.position}`, by: me });
      logActivity({ module: 'Staffing', action: `Added ${added} to deployed count of ${d.name} at ${c.name} (opening filled)` });
    }
    close();
  };
  const del = () => { if (!window.confirm('Delete this opening? This cannot be undone.')) return; ops.remove(rec.id); logActivity({ module: 'Staffing', action: `Deleted opening "${rec.position}" at ${cn(rec.clientId)}` }); close(); };

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Positions to fill at each client. Updated every Monday by the key accounts person. No candidate names.">Opening &amp; Hiring</S.SectionTitle>
        <div className="flex items-center gap-2 flex-wrap justify-end"><MonthNav month={month} setMonth={setMonth} />{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{cap.edit && <Btn onClick={openNew}>+ New Opening</Btn>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Positions still open', v: String(live.reduce((a, o) => a + T.openingLeft(o), 0)), bar: 'bg-blue-400', sub: `${live.length} openings` },
        { l: 'Overdue', v: String(live.filter(o => T.openingOverdue(o, today)).length), bar: 'bg-red-300', sub: 'Past the date they are needed' },
        { l: 'Filled in the month', v: String(list.filter(o => o.status === 'Filled' && String(o.closedOn).slice(0, 7) === month).length), bar: 'bg-emerald-400' },
        { l: 'Update due this week', v: String(live.filter(o => T.openingUpdateDue(o, today)).length), bar: 'bg-amber-300', sub: 'Not updated since Monday' },
      ]} />
      <Toolbar search={search} setSearch={setSearch} chips={T.HIRING_STATUSES} chip={chip} setChip={setChip} counts={counts}
        right={<select value={client} onChange={e => setClient(e.target.value)} className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700"><option value="">All clients</option>{usable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>} />
      <S.Card className="overflow-hidden"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Client', 'Department', 'Position', 'Filled / needed', 'Status', 'Needed by', 'Days open', 'Owner', 'Updated'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((o, i) => (
              <tr key={o.id} onClick={() => open(o)} style={{ animation: `dash-row .35s ${Math.min(i, 12) * 35}ms both ease-out` }} className="hover:bg-slate-50 cursor-pointer align-top">
                <S.Td className="font-medium text-slate-800">{cn(o.clientId)}</S.Td><S.Td>{o.dept}</S.Td><S.Td>{o.position}</S.Td>
                <S.Td className="tabular-nums">{o.filled} / {o.needed}</S.Td>
                <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${T.HIRING_TONE[o.status]}`}>{o.status}</span></S.Td>
                <S.Td>{o.dateNeeded ? <span className={T.openingOverdue(o, today) ? 'text-red-600' : ''}>{fmtDate(o.dateNeeded)}{T.openingOverdue(o, today) && <div className="text-[11px]">Overdue</div>}</span> : '—'}</S.Td>
                <S.Td className="tabular-nums">{T.openingDaysOpen(o, today)}</S.Td>
                <S.Td>{userName(admin, o.owner) || '—'}</S.Td>
                <S.Td>{T.openingUpdateDue(o, today) ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">Update due</span> : <span className="text-xs text-slate-500">{fmtDate(o.updatedOn)}</span>}</S.Td>
              </tr>))}
          </tbody>
        </table>
        {!shown.length && <div className="px-4 py-10 text-center text-sm text-slate-400">{list.length ? 'Nothing matches these filters.' : 'No openings yet. Use “+ New Opening” to add the first one.'}</div>}
      </div></S.Card>

      {rec && (
        <Drawer icon="users" title={isNew ? 'New opening' : `${rec.position} · ${cn(rec.clientId)}`} sub={isNew ? 'A position the client needs filled.' : `Added ${fmtDate(rec.createdAt)} · updated ${fmtDate(rec.updatedAt || rec.updatedOn)}`} onClose={close}
          footer={cap.edit ? <><Btn onClick={save}>{isNew ? 'Add opening' : 'Save changes'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn><ErrChip>{err}</ErrChip>{!isNew && cap.del && <Btn kind="danger" className="ml-auto" onClick={del}>Delete</Btn>}</> : <><Btn kind="ghost" onClick={close}>Close</Btn><span className="text-xs text-slate-400 ml-2">View only</span></>}>
          <fieldset disabled={!cap.edit} className="min-w-0 border-0 p-0 m-0">
            <Section title="Where and what" icon="building">
              <Grid>
                <L t="Client *" span><select className={inputCls} value={rec.clientId} onChange={e => { const c = clients.list.find(x => x.id === e.target.value); patch({ clientId: e.target.value, dept: '', owner: rec.owner || c?.ownerEmail || '' }); }}><option value="">Select client</option>{usable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
                <L t="Department *"><input className={inputCls} list="staff-depts" value={rec.dept} onChange={e => patch({ dept: e.target.value })} placeholder="Pick or type" /></L>
                <datalist id="staff-depts">{(rc?.depts || []).map((d: any) => <option key={d.id} value={d.name} />)}</datalist>
                <L t="Position *"><input className={inputCls} value={rec.position} onChange={e => patch({ position: e.target.value })} placeholder="e.g. Housekeeping staff" /></L>
              </Grid>
            </Section>
            <Section title="Numbers and timing" icon="clock">
              <Grid>
                <L t="People needed *"><input type="number" min={1} className={inputCls} value={rec.needed} onChange={e => patch({ needed: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                <L t="Positions filled so far"><input type="number" min={0} className={inputCls} value={rec.filled} onChange={e => patch({ filled: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
                <div className="col-span-full"><div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${Number(rec.needed) ? Math.min(100, (Number(rec.filled) || 0) / Number(rec.needed) * 100) : 0}%` }} /></div><div className="text-[11px] text-slate-400 mt-1">{Number(rec.needed) ? `${Math.max(0, Number(rec.needed) - (Number(rec.filled) || 0))} still to fill` : 'Enter how many are needed'}</div></div>
                <L t="Needed by"><input type="date" className={inputCls} value={rec.dateNeeded || ''} onChange={e => patch({ dateNeeded: e.target.value })} /></L>
                <L t="Handled by"><select className={inputCls} value={rec.owner || ''} onChange={e => patch({ owner: e.target.value })}><option value="">—</option>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}</option>)}</select></L>
              </Grid>
            </Section>
            <Section title="Status" icon="flag" hint="Set from the numbers when you save">
              <Seg options={['Open', 'In progress', 'Cancelled']} value={['Open', 'In progress', 'Cancelled'].includes(rec.status) ? rec.status : 'In progress'} onChange={v => patch({ status: v })} />
              <div className="mt-2"><Callout>Filled and Partly filled are set automatically from the numbers above. Pick In progress while hiring is under way, or Cancelled to close it without filling.</Callout></div>
              <div className="mt-3"><L t="Remarks (targets, blockers)"><textarea rows={3} className={inputCls} value={rec.remarks || ''} onChange={e => patch({ remarks: e.target.value })} /></L></div>
            </Section>
            {!isNew && (rec.log || []).length > 0 && <Section title="History" icon="clock">{[...rec.log].reverse().slice(0, 8).map((l: any, i: number) => <div key={i} className="text-xs text-slate-600"><span className="text-slate-400">{fmtDate(l.date)}</span> · {l.status} · {l.filled} filled · {l.by}</div>)}</Section>}
          </fieldset>
        </Drawer>
      )}
    </div>
  );
}
