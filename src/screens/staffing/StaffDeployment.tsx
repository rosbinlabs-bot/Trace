import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Btn, ErrChip, Section, Grid, Seg, Callout, MiniTiles, inputCls, fmtDate, L, useStaffStore, useStaffCap, userName } from './StaffKit';

export default function StaffDeployment() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const clients = useStaffStore(T.STAFF_KEYS.clients), moves = useStaffStore(T.STAFF_KEYS2.moves);
  const cap = useStaffCap('deployment');
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const usable = clients.list.filter(c => c.status === 'Active' || c.status === 'On hold' || c.status === 'Onboarding').sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const [cid, setCid] = React.useState('');
  const [fy, setFy] = React.useState(T.fyStartOf(today));
  const [rec, setRec] = React.useState<any>(null); const [err, setErr] = React.useState('');
  const client = clients.list.find(c => c.id === (cid || usable[0]?.id));
  const months = T.fyMonths(fy);
  const depts: any[] = client?.depts || [];
  const cm = (m: string) => { const v = depts.map(d => T.closingAt(client, d.id, m)); return v.every(x => x === null) ? null : v.reduce((a: number, x) => a + (x || 0), 0); };
  const mv = (m: string, t?: string) => client ? T.movesIn(moves.list, client.id, m, t) : 0;
  const req = T.deptTotal(client, 'required');
  const short = clients.list.filter(c => c.status === 'Active' && T.deptTotal(c, 'deployed') < T.deptTotal(c, 'required'));
  const fyList = Array.from(new Set([T.fyStartOf(today), fy, ...clients.list.flatMap(c => (c.headLog || []).map((l: any) => T.fyStartOf(l.date))), ...moves.list.map(m => T.fyStartOf(m.date))])).sort((a, b) => b - a);

  const openNew = () => { setRec({ id: S.uid('MOV'), clientId: client?.id || '', deptId: '', type: 'Joined', count: '', date: today, note: '', by: me }); setErr(''); };
  const save = () => {
    if (!rec.clientId) { setErr('Pick the client.'); return; } if (!rec.deptId) { setErr('Pick the department.'); return; }
    if (!(Number(rec.count) > 0)) { setErr('Enter how many people.'); return; } if (!rec.date) { setErr('Enter the date.'); return; }
    moves.upsert({ ...rec, count: Number(rec.count), by: me });
    logActivity({ module: 'Staffing', action: `Recorded ${rec.count} ${rec.type.toLowerCase()} at ${clients.list.find(c => c.id === rec.clientId)?.name}` });
    setRec(null);
  };
  const delMove = (m: any) => { if (!window.confirm('Delete this entry?')) return; moves.remove(m.id); logActivity({ module: 'Staffing', action: 'Deleted a deployment movement entry' }); };
  const recent = client ? moves.list.filter(m => m.clientId === client.id && months.includes(T.monthOf(m.date))).sort((a, b) => String(b.date).localeCompare(String(a.date))) : [];
  const cellCls = 'px-2 py-1.5 text-right tabular-nums whitespace-nowrap';
  const rc = rec ? clients.list.find(c => c.id === rec.clientId) : null;

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Month-wise headcount for a financial year: joined, left, replaced and the count at each month end.">Deployment</S.SectionTitle>
        <div className="flex items-center gap-2">{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{cap.edit && <Btn onClick={openNew}>+ Record movement</Btn>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Deployed now', v: String(T.deptTotal(client, 'deployed')), bar: 'bg-blue-400', sub: client?.name },
        { l: 'Required', v: String(req), bar: 'bg-slate-300' },
        { l: 'Shortfall', v: String(Math.max(0, req - T.deptTotal(client, 'deployed'))), bar: 'bg-amber-400' },
        { l: 'Clients short of people', v: String(short.length), bar: 'bg-red-300', sub: short.slice(0, 4).map(c => c.name).join(', ') },
      ]} />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <select value={client?.id || ''} onChange={e => setCid(e.target.value)} className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 min-w-[14rem]">{usable.map(c => <option key={c.id} value={c.id}>{c.name} ({c.status})</option>)}</select>
        <select value={fy} onChange={e => setFy(Number(e.target.value))} className="text-sm border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-700">{fyList.map(y => <option key={y} value={y}>{T.fyLabel(y)} (Apr {y} to Mar {y + 1})</option>)}</select>
        <span className="text-xs text-slate-400">Month-end counts come from the Monday updates on the Clients page; movements are recorded here or when a hiring opening is filled.</span>
      </div>
      {!client ? <S.Card className="p-8 text-center text-sm text-slate-400">No staffing clients yet.</S.Card> : <>
        <S.Card className="overflow-hidden mb-4"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>All departments</S.Th>{months.map(m => <S.Th key={m} className="text-right">{T.monthLabel(m)}</S.Th>)}<S.Th className="text-right">Year</S.Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              <tr><td className="px-3 py-1.5 text-slate-600">Required</td>{months.map(m => <td key={m} className={cellCls + ' text-slate-400'}>{req || '—'}</td>)}<td className={cellCls}>—</td></tr>
              <tr><td className="px-3 py-1.5 text-slate-600">Opening</td>{months.map(m => { const v = cm(T.addMonth(m, -1)); return <td key={m} className={cellCls}>{v ?? '—'}</td>; })}<td className={cellCls}>{cm(T.addMonth(months[0], -1)) ?? '—'}</td></tr>
              {(['Joined', 'Left', 'Replaced'] as const).map(t => <tr key={t}><td className="px-3 py-1.5 text-slate-600">{t}</td>{months.map(m => { const v = mv(m, t); return <td key={m} className={cellCls + (v ? (t === 'Left' ? ' text-red-600' : t === 'Joined' ? ' text-emerald-700' : ' text-amber-700') : ' text-slate-300')}>{v || '·'}</td>; })}<td className={cellCls + ' font-medium'}>{months.reduce((a, m) => a + mv(m, t), 0) || '·'}</td></tr>)}
              <tr className="bg-slate-50/70"><td className="px-3 py-1.5 font-medium text-slate-800">Closing (month end)</td>{months.map(m => { const v = m > today.slice(0, 7) ? null : cm(m); return <td key={m} className={cellCls + ' font-medium'}>{v ?? '—'}</td>; })}<td className={cellCls + ' font-medium'}>{cm(months[11] > today.slice(0, 7) ? today.slice(0, 7) : months[11]) ?? '—'}</td></tr>
              <tr><td className="px-3 py-1.5 text-slate-600">Shortfall</td>{months.map(m => { const v = m > today.slice(0, 7) ? null : cm(m); const s = v === null || !req ? null : req - v; return <td key={m} className={cellCls + (s && s > 0 ? ' text-red-600' : ' text-slate-300')}>{s === null ? '—' : s > 0 ? s : '·'}</td>; })}<td className={cellCls}></td></tr>
            </tbody>
          </table>
        </div></S.Card>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">By department (count at month end)</div>
        <S.Card className="overflow-hidden mb-4"><div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Department</S.Th><S.Th className="text-right">Required</S.Th>{months.map(m => <S.Th key={m} className="text-right">{T.monthLabel(m)}</S.Th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {depts.map(d => <tr key={d.id}><td className="px-3 py-1.5 text-slate-700">{d.name}</td><td className={cellCls + ' text-slate-400'}>{d.required || 0}</td>{months.map(m => { const v = m > today.slice(0, 7) ? null : T.closingAt(client, d.id, m); const low = v !== null && Number(d.required) > 0 && v < Number(d.required); return <td key={m} className={cellCls + (low ? ' text-red-600 font-medium' : '')}>{v ?? '—'}</td>; })}</tr>)}
              {!depts.length && <tr><td colSpan={14} className="px-3 py-6 text-center text-xs text-slate-400">This client has no departments yet. Add them on the Clients page.</td></tr>}
            </tbody>
          </table>
        </div></S.Card>
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Movements in {T.fyLabel(fy)}</div>
        <S.Card className="overflow-hidden"><div className="overflow-x-auto">
          <table className="w-full text-sm"><thead className="bg-slate-50 border-b border-slate-200"><tr>{['Date', 'Type', 'Department', 'People', 'Note', 'By', ''].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{recent.map(m => <tr key={m.id}><S.Td>{fmtDate(m.date)}</S.Td><S.Td>{m.type}</S.Td><S.Td>{depts.find(d => d.id === m.deptId)?.name || '—'}</S.Td><S.Td className="tabular-nums">{m.count}</S.Td><S.Td className="text-slate-500">{m.note || '—'}</S.Td><S.Td className="text-slate-500">{m.by}</S.Td><S.Td>{cap.del && <button onClick={() => delMove(m)} className="text-xs text-slate-300 hover:text-red-500">Delete</button>}</S.Td></tr>)}</tbody></table>
          {!recent.length && <div className="px-4 py-6 text-center text-xs text-slate-400">No movements recorded for this client in this year.</div>}
        </div></S.Card></>}

      {rec && (
        <Drawer icon="swap" title="Record movement" sub="Joined, left or replaced. The deployed count itself is updated every Monday on the Clients page." onClose={() => setRec(null)}
          footer={<><Btn onClick={save}>Save movement</Btn><Btn kind="ghost" onClick={() => setRec(null)}>Cancel</Btn><ErrChip>{err}</ErrChip></>}>
          <Section title="What happened" icon="swap">
            <Seg options={T.MOVE_TYPES as any} value={rec.type} onChange={v => setRec({ ...rec, type: v })} tones={{ Joined: 'bg-emerald-100 text-emerald-700 shadow-sm', Left: 'bg-red-100 text-red-700 shadow-sm', Replaced: 'bg-amber-100 text-amber-700 shadow-sm' }} />
            <div className="mt-3"><Grid>
              <L t="How many people *"><input type="number" min={1} className={inputCls} value={rec.count} onChange={e => setRec({ ...rec, count: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
              <L t="Date *"><input type="date" className={inputCls} value={rec.date} onChange={e => setRec({ ...rec, date: e.target.value })} /></L>
            </Grid></div>
          </Section>
          <Section title="Where" icon="building">
            <Grid>
              <L t="Client *" span><select className={inputCls} value={rec.clientId} onChange={e => setRec({ ...rec, clientId: e.target.value, deptId: '' })}>{usable.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
              <L t="Department *" span><select className={inputCls} value={rec.deptId} onChange={e => setRec({ ...rec, deptId: e.target.value })}><option value="">Select department</option>{(rc?.depts || []).map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></L>
              <L t="Note" span><input className={inputCls} value={rec.note} onChange={e => setRec({ ...rec, note: e.target.value })} placeholder="Optional" /></L>
            </Grid>
          </Section>
        </Drawer>
      )}
    </div>
  );
}
