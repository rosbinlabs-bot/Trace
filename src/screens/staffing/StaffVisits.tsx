import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { MonthNav, Drawer, Modal, Btn, ErrChip, Section, Grid, Seg, Callout, Facts, Ico, MiniTiles, inputCls, fmtDate, L, useStaffStore, useStaffCap, useActiveUsers, userName } from './StaffKit';

const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function StaffVisits() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const visits = useStaffStore(T.STAFF_KEYS2.visits), plans = useStaffStore(T.STAFF_KEYS2.visitplans);
  const clients = useStaffStore(T.STAFF_KEYS.clients), openings = useStaffStore(T.STAFF_KEYS2.openings);
  const cap = useStaffCap('visits');
  const users = useActiveUsers();
  const today = S.TODAY_ISO;
  const me = String(profile?.name || userName(admin, email) || email);
  const l1 = S.isL1(email, admin), inCharge = S.staffIsInCharge(email, admin);
  const [month, setMonth] = React.useState(T.monthOf(today));
  const [rec, setRec] = React.useState<any>(null); const [isNew, setIsNew] = React.useState(false); const [err, setErr] = React.useState('');
  const [report, setReport] = React.useState<any>(null); const [move, setMove] = React.useState<any>(null); const [ask, setAsk] = React.useState<any>(null);

  const plan = plans.list.find(p => p.id === month); const stage = T.planStage(plan);
  const canPlan = cap.edit && (stage === 'draft' || l1);
  const active = clients.list.filter(c => c.status === 'Active').sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const cn = (id: string) => clients.list.find(c => c.id === id)?.name || '—';
  const mv = visits.list.filter(v => v.month === month).sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const missing = T.clientsWithoutVisit(clients.list, visits.list, month);
  const pending = T.reportsPending(visits.list, email, today);
  const late = T.planLate(plan, month, today);

  const savePlan = (p: any, what: string) => { plans.upsert({ ...(plan || { id: month }), ...p }); logActivity({ module: 'Staffing', action: `Visit schedule ${T.monthLabel(month)}: ${what}` }); };
  const suggest = () => {
    const ids = missing.filter(c => c.status === 'Active').map(c => c.id); if (!ids.length) return;
    const dates = T.suggestVisitDates(ids, month, month === T.monthOf(today) && today > month + '-01' ? today : month + '-01');
    visits.set(l => [...l, ...ids.filter(id => dates[id]).map(id => ({ id: S.uid('VIS'), clientId: id, date: dates[id], month: T.monthOf(dates[id]), visitor: email, status: 'Planned', note: '', report: null, createdAt: today }))]);
    logActivity({ module: 'Staffing', action: `Suggested ${ids.length} visit date(s) for ${T.monthLabel(month)}` });
  };
  const confirm = () => { if (missing.length) { window.alert(`Every active client needs at least one visit this month. Missing: ${missing.map(c => c.name).join(', ')}.`); return; } savePlan({ confirmedOn: today, confirmedBy: me }, 'confirmed by the in-charge'); };
  const freeze = () => savePlan({ frozenOn: today, frozenBy: me }, 'confirmed by L1 and frozen');
  const back = () => { const why = window.prompt('Why is it being sent back to draft?'); if (why && why.trim()) savePlan({ confirmedOn: '', confirmedBy: '', frozenOn: '', frozenBy: '', log: [...(plan?.log || []), { date: today, by: me, note: why.trim() }] }, `sent back to draft (${why.trim()})`); };

  const openNew = (date?: string) => { setRec({ id: S.uid('VIS'), clientId: '', date: date || (month === T.monthOf(today) ? today : month + '-01'), visitor: email, status: 'Planned', note: '', report: null, createdAt: today }); setIsNew(true); setErr(''); };
  const openVisit = (v: any) => { setRec(JSON.parse(JSON.stringify(v))); setIsNew(false); setErr(''); };
  const closeRec = () => { setRec(null); setErr(''); };
  const saveVisit = () => {
    if (!rec.clientId) { setErr('Pick the client.'); return; } if (!rec.date) { setErr('Pick the date.'); return; }
    if (!isNew && !canPlan) { visits.upsert(rec); closeRec(); return; }
    visits.upsert({ ...rec, month: T.monthOf(rec.date) }); logActivity({ module: 'Staffing', action: `${isNew ? 'Planned' : 'Updated'} a visit to ${cn(rec.clientId)} on ${fmtDate(rec.date)}` }); closeRec();
  };
  const delVisit = () => { if (!l1) return; if (!window.confirm('Delete this visit?')) return; visits.remove(rec.id); closeRec(); };

  const openReport = (v: any) => {
    const c = clients.list.find(x => x.id === v.clientId);
    setReport({ visit: v, r: v.report || { count: T.deptTotal(c, 'deployed'), openings: openings.list.filter(o => o.clientId === v.clientId && T.openingLive(o)).reduce((a, o) => a + T.openingLeft(o), 0), issues: '', actions: '', satisfaction: '', contactMet: '', nextAction: '', remarks: '' } });
    setErr('');
  };
  const saveReport = () => {
    const bad = T.reportError(report.r); if (bad) { setErr(bad); return; }
    visits.upsert({ ...report.visit, status: 'Completed', report: { ...report.r, count: Number(report.r.count), openings: Number(report.r.openings), reportedOn: today, by: me }, log: [...(report.visit.log || []), T.statusEntry(report.visit.status, 'Completed', report.r.remarks, me, today)] });
    logActivity({ module: 'Staffing', action: `Visit report for ${cn(report.visit.clientId)}: ${report.r.satisfaction}` }); setReport(null); setErr('');
  };
  const doMove = () => {
    if (!move.date || !T.remarkOk(move.remark)) return; if (move.date <= today && move.date === move.visit.date) return;
    const nv = { ...move.visit, id: S.uid('VIS'), date: move.date, month: T.monthOf(move.date), status: 'Planned', report: null, movedFrom: move.visit.id, createdAt: today };
    visits.set(l => [...l.map(x => x.id === move.visit.id ? { ...x, status: 'Rescheduled', movedTo: move.date, log: [...(x.log || []), T.statusEntry(x.status, 'Rescheduled', move.remark, me, today)] } : x), { ...nv, log: [{ ...T.statusEntry('', 'Planned', `Moved from ${fmtDate(move.visit.date)}: ${move.remark}`, me, today) }] }]);
    logActivity({ module: 'Staffing', action: `Visit to ${cn(move.visit.clientId)} moved from ${fmtDate(move.visit.date)} to ${fmtDate(move.date)}` }); setMove(null); closeRec();
  };
  const doCancel = () => {
    if (!T.remarkOk(ask.why)) return;
    visits.upsert({ ...ask.visit, status: 'Cancelled', cancelReason: ask.why.trim(), log: [...(ask.visit.log || []), T.statusEntry(ask.visit.status, 'Cancelled', ask.why, me, today)] }); logActivity({ module: 'Staffing', action: `Cancelled visit to ${cn(ask.visit.clientId)} (${ask.why.trim()})` }); setAsk(null); closeRec();
  };

  // month grid (Monday first)
  const first = new Date(month + '-01T00:00:00Z'); const lead = (first.getUTCDay() + 6) % 7; const dim = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)]; while (cells.length % 7) cells.push(null);
  const stageTone = stage === 'frozen' ? 'bg-emerald-100 text-emerald-700' : stage === 'confirmed' ? 'bg-violet-100 text-violet-700' : late ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700';
  const stageText = stage === 'frozen' ? `Frozen${plan?.frozenBy ? ` by ${plan.frozenBy}` : ''}` : stage === 'confirmed' ? `With L1 for confirmation (confirmed by ${plan?.confirmedBy || 'in-charge'})` : late ? 'Draft, late (was due on the 5th)' : `Draft, due on the 5th (${fmtDate(T.planDueDate(month))})`;
  const rcan = (v: any) => cap.edit && v.status === 'Planned' && v.date <= today;
  const canAct = (v: any) => cap.edit && v.status === 'Planned' && (canPlan || v.date < today); // a visit whose date has passed can always be updated by someone who can edit

  return (
    <div className="page-crm">
      <div className="flex justify-between items-center mb-4 gap-3">
        <S.SectionTitle sub="Every active client gets at least one visit a month. Plan by the 5th; the in-charge confirms, then L1, then it is frozen.">Visit Schedules</S.SectionTitle>
        <div className="flex items-center gap-2 flex-wrap justify-end"><MonthNav month={month} setMonth={setMonth} />{!cap.edit && <span className="text-[11px] px-2 py-1 rounded-full bg-slate-100 text-slate-500">View only</span>}{canPlan && <Btn onClick={() => openNew()}>+ Add visit</Btn>}</div>
      </div>
      <MiniTiles tiles={[
        { l: 'Visits this month', v: String(mv.filter(v => v.status === 'Planned' || v.status === 'Completed').length), bar: 'bg-blue-400' },
        { l: 'Clients not scheduled', v: String(missing.length), bar: 'bg-amber-400', sub: missing.slice(0, 4).map(c => c.name).join(', ') },
        { l: 'Completed', v: String(mv.filter(v => v.status === 'Completed').length), bar: 'bg-emerald-400' },
        { l: 'Reports waiting (you)', v: String(pending.length), bar: 'bg-red-300' },
      ]} />
      {pending.length > 0 && <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex flex-wrap items-center gap-2">Fill the report for: {pending.map(v => <button key={v.id} onClick={() => openReport(v)} className="underline font-medium">{cn(v.clientId)} ({fmtDate(v.date)})</button>)}</div>}
      <S.Card className="p-3 mb-3 flex flex-wrap items-center gap-2">
        <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${stageTone}`}>{stageText}</span>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {stage === 'draft' && cap.edit && missing.length > 0 && <Btn kind="ghost" onClick={suggest}>Suggest dates for {missing.length} client{missing.length === 1 ? '' : 's'}</Btn>}
          {stage === 'draft' && inCharge && <Btn onClick={confirm}>Confirm schedule (in-charge)</Btn>}
          {stage === 'confirmed' && l1 && <Btn onClick={freeze}>Confirm and freeze (L1)</Btn>}
          {stage === 'confirmed' && (l1 || inCharge) && <Btn kind="ghost" onClick={back}>Send back to draft</Btn>}
          {stage === 'frozen' && l1 && <Btn kind="ghost" onClick={back}>Unlock (L1)</Btn>}
        </div>
      </S.Card>
      <S.Card className="p-3 mb-4">
        <div className="grid grid-cols-7 gap-1 text-[11px] text-slate-400 mb-1">{WD.map(d => <div key={d} className="px-1">{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => d ? (
            <div key={i} onClick={() => canPlan && openNew(d)} className={`min-h-[78px] rounded-lg border p-1 ${T.offDay(d) ? 'border-red-200 bg-red-50/30' : 'border-slate-200'} ${canPlan ? 'cursor-pointer hover:bg-slate-50' : ''} ${d === today ? 'ring-1 ring-brand-400' : ''}`}>
              <div className="flex items-center justify-between"><span className={`text-[11px] ${T.offDay(d) ? 'text-red-300' : 'text-slate-500'}`}>{Number(d.slice(8))}</span>{T.offDay(d) && <span className="text-[9px] text-red-300">Off</span>}</div>
              {mv.filter(v => v.date === d).map(v => <button key={v.id} onClick={e => { e.stopPropagation(); openVisit(v); }} className={`block w-full text-left truncate text-[11px] rounded px-1 py-0.5 mt-0.5 ${T.VISIT_TONE[T.visitStatus(v, today)]}`} title={`${cn(v.clientId)} · ${T.visitStatus(v, today)}`}>{cn(v.clientId)}</button>)}
            </div>) : <div key={i} />)}
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 mt-2">{[['Planned', 'Upcoming'], ['Completed', 'Completed'], ['Rescheduled', 'Rescheduled'], ['Cancelled', 'Cancelled'], ['Pending', 'Pending (no update yet)']].map(([s, label]) => <span key={s} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded ${T.VISIT_TONE[s].split(' ').slice(0, 1)}`} />{label}</span>)}<span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded border border-red-200" />Non-working day</span></div>
      </S.Card>
      <S.Card className="overflow-hidden"><div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Date', 'Client', 'Visitor', 'Status', 'Client mood', 'Report', ''].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {mv.map(v => (
              <tr key={v.id} onClick={() => openVisit(v)} className="hover:bg-slate-50 cursor-pointer align-top">
                <S.Td>{fmtDate(v.date)}</S.Td><S.Td className="font-medium text-slate-800">{cn(v.clientId)}</S.Td><S.Td>{userName(admin, v.visitor) || '—'}</S.Td>
                <S.Td><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.VISIT_TONE[T.visitStatus(v, today)].replace('line-through', '')}`}>{T.visitStatus(v, today) === 'Planned' ? 'Upcoming' : T.visitStatus(v, today)}</span></S.Td>
                <S.Td>{v.report?.satisfaction ? <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.SAT_TONE[v.report.satisfaction]}`}>{v.report.satisfaction}</span> : '—'}</S.Td>
                <S.Td className="text-xs text-slate-500 max-w-xs truncate">{v.report ? `${v.report.count} deployed · ${v.report.openings} openings · ${v.report.issues}` : v.status === 'Planned' && v.date < today ? <span className="text-red-600 font-semibold animate-pulse">Pending: update needed</span> : '—'}</S.Td>
                <S.Td onClick={(e: any) => e.stopPropagation()}>{rcan(v) && <button onClick={e => { e.stopPropagation(); openReport(v); }} className="text-xs text-brand-600 hover:underline whitespace-nowrap">Fill report</button>}</S.Td>
              </tr>))}
          </tbody>
        </table>
        {!mv.length && <div className="px-4 py-10 text-center text-sm text-slate-400">No visits planned for {T.monthLabel(month)}. {cap.edit && stage === 'draft' ? 'Use “Suggest dates” or click a day on the calendar.' : ''}</div>}
      </div></S.Card>

      {rec && (
        <Drawer icon="calendar" tone={rec.status === 'Completed' ? 'emerald' : rec.status === 'Cancelled' ? 'rose' : 'brand'} title={isNew ? 'Add visit' : `Visit to ${cn(rec.clientId)}`} sub={isNew ? 'Plan a client visit for the month.' : `${fmtDate(rec.date)} · ${T.visitStatus(rec, today) === 'Planned' ? 'Upcoming' : T.visitStatus(rec, today)}`} onClose={closeRec}
          footer={<>{(isNew || canPlan) && rec.status === 'Planned' && <Btn onClick={saveVisit}>{isNew ? 'Add visit' : 'Save'}</Btn>}
            {!isNew && canAct(rec) && <><Btn kind="ghost" onClick={() => setMove({ visit: rec, date: rec.date, remark: '' })}>Reschedule</Btn><Btn kind="ghost" onClick={() => setAsk({ visit: rec, why: '' })}>Cancel visit</Btn></>}
            {!isNew && rcan(rec) && <Btn kind="ghost" onClick={() => { const v = rec; closeRec(); openReport(v); }}>Fill report</Btn>}
            <Btn kind="ghost" onClick={closeRec}>Close</Btn><ErrChip>{err}</ErrChip>
            {!isNew && l1 && cap.edit && <Btn kind="danger" className="ml-auto" onClick={delVisit}>Delete</Btn>}</>}>
          <fieldset disabled={!(isNew || (canPlan && rec.status === 'Planned'))} className="min-w-0 border-0 p-0 m-0">
            <Section title="Visit" icon="pin">
              <Grid>
                <L t="Client *" span><select className={inputCls} value={rec.clientId} onChange={e => setRec({ ...rec, clientId: e.target.value })}><option value="">Select client</option>{active.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></L>
                <L t="Date *"><input type="date" className={inputCls} value={rec.date} onChange={e => setRec({ ...rec, date: e.target.value })} /></L>
                <L t="Visitor"><select className={inputCls} value={rec.visitor} onChange={e => setRec({ ...rec, visitor: e.target.value })}>{users.map((u: any) => <option key={u.email} value={u.email}>{u.name}</option>)}</select></L>
                <L t="Purpose / note" span><input className={inputCls} value={rec.note || ''} onChange={e => setRec({ ...rec, note: e.target.value })} placeholder="Optional" /></L>
              </Grid>
              {rec.date && T.offDay(rec.date) && <div className="mt-3"><Callout tone="warn">This date is marked as a non-working day.</Callout></div>}
            </Section>
          </fieldset>
          {!isNew && T.visitStatus(rec, today) === 'Pending' && <Callout tone="bad"><span className="font-semibold animate-pulse">Pending.</span> The visit date has passed. Complete it (Fill report), reschedule it or cancel it, each with a proper remark.</Callout>}
          {rec.cancelReason && <Callout tone="bad">Cancelled: {rec.cancelReason}</Callout>}
          {rec.movedTo && <Callout tone="warn">Moved to {fmtDate(rec.movedTo)}</Callout>}
          {!!(rec.log || []).length && <Section title="Status history" icon="note"><div className="space-y-1.5 text-sm text-slate-700">{(rec.log || []).map((e: any, i: number) => <div key={i}><span className="text-xs text-slate-400">{fmtDate(e.on)} · {e.by} · {e.from ? `${e.from} → ` : ''}{e.to}</span><div>{e.remark}</div></div>)}</div></Section>}
          {rec.report && <Section title="Visit report" icon="note" tone="emerald" right={<span className={`px-2 py-0.5 rounded-full text-xs font-medium ${T.SAT_TONE[rec.report.satisfaction]}`}>{rec.report.satisfaction}</span>}>
            <Facts items={[{ l: 'Latest count', v: rec.report.count }, { l: 'Openings listed', v: rec.report.openings }, { l: 'Reported on', v: fmtDate(rec.report.reportedOn) }, { l: 'By', v: rec.report.by }]} />
            <div className="space-y-2 text-sm text-slate-700">
              {rec.report.contactMet && <div><span className="text-xs text-slate-400 block">Client person met</span>{rec.report.contactMet}</div>}
              <div><span className="text-xs text-slate-400 block">Major issues and concerns</span>{rec.report.issues}</div>
              <div><span className="text-xs text-slate-400 block">Actions taken</span>{rec.report.actions}</div>
              {rec.report.nextAction && <div><span className="text-xs text-slate-400 block">Next action</span>{rec.report.nextAction}</div>}
            </div>
          </Section>}
        </Drawer>
      )}

      {report && (
        <Modal wide icon="note" tone="emerald" title="Visit report" sub={`${cn(report.visit.clientId)} · visit on ${fmtDate(report.visit.date)}`} onClose={() => { setReport(null); setErr(''); }}
          footer={<><span className="mr-auto"><ErrChip>{err}</ErrChip></span><Btn kind="ghost" onClick={() => { setReport(null); setErr(''); }}>Cancel</Btn><Btn onClick={saveReport}>Save report</Btn></>}>
          <Section title="How is the client feeling?" icon="eye">
            <div className="flex gap-2">{T.SATISFACTION.map(s => { const on = report.r.satisfaction === s; const c = s === 'Green' ? 'bg-emerald-500' : s === 'Amber' ? 'bg-amber-400' : 'bg-red-500'; return <button type="button" key={s} onClick={() => setReport({ ...report, r: { ...report.r, satisfaction: s } })} className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border-2 text-sm transition ${on ? 'border-slate-800 bg-white font-semibold shadow-sm' : 'border-slate-200 text-slate-500 hover:bg-white'}`}><span className={`w-3 h-3 rounded-full ${c}`} />{s}</button>; })}</div>
            <div className="text-[11px] text-slate-400 mt-1.5">Green: happy · Amber: some concerns · Red: at risk</div>
          </Section>
          <Section title="Numbers" icon="users">
            <Grid>
              <L t="Latest headcount deployed *"><input type="number" min={0} className={inputCls} value={report.r.count} onChange={e => setReport({ ...report, r: { ...report.r, count: e.target.value === '' ? '' : Number(e.target.value) } })} /></L>
              <L t="Openings listed *"><input type="number" min={0} className={inputCls} value={report.r.openings} onChange={e => setReport({ ...report, r: { ...report.r, openings: e.target.value === '' ? '' : Number(e.target.value) } })} /></L>
            </Grid>
          </Section>
          <Section title="What came up" icon="note">
            <Grid>
              <L t="Major issues and concerns *" span><textarea rows={3} className={inputCls} value={report.r.issues} onChange={e => setReport({ ...report, r: { ...report.r, issues: e.target.value } })} /></L>
              <L t="Actions taken *" span><textarea rows={3} className={inputCls} value={report.r.actions} onChange={e => setReport({ ...report, r: { ...report.r, actions: e.target.value } })} /></L>
              <L t="Client person met"><input className={inputCls} value={report.r.contactMet} onChange={e => setReport({ ...report, r: { ...report.r, contactMet: e.target.value } })} /></L>
              <L t="Next action"><input className={inputCls} value={report.r.nextAction} onChange={e => setReport({ ...report, r: { ...report.r, nextAction: e.target.value } })} /></L>
              <L t={`Remarks for completing this visit * (at least ${T.MIN_REMARK} characters)`} span><textarea rows={2} className={inputCls} value={report.r.remarks || ''} onChange={e => setReport({ ...report, r: { ...report.r, remarks: e.target.value } })} /></L>
            </Grid>
          </Section>
        </Modal>
      )}
      {move && <Modal icon="calendar" tone="amber" title="Reschedule visit" sub={`${cn(move.visit.clientId)} · now ${fmtDate(move.visit.date)}`} onClose={() => setMove(null)} footer={<><Btn kind="ghost" onClick={() => setMove(null)}>Cancel</Btn><Btn disabled={!move.date || move.date === move.visit.date || !T.remarkOk(move.remark)} onClick={doMove}>Move visit</Btn></>}><L t="New date"><input type="date" className={inputCls} value={move.date} onChange={e => setMove({ ...move, date: e.target.value })} /></L><div className="mt-3"><L t={`Remarks (required, at least ${T.MIN_REMARK} characters)`}><textarea rows={3} className={inputCls} value={move.remark || ''} onChange={e => setMove({ ...move, remark: e.target.value })} placeholder="Why is the visit being rescheduled?" /></L></div></Modal>}
      {ask && <Modal icon="flag" tone="rose" title="Cancel visit" sub={cn(ask.visit.clientId)} onClose={() => setAsk(null)} footer={<><Btn kind="ghost" onClick={() => setAsk(null)}>Back</Btn><Btn kind="danger" disabled={!T.remarkOk(ask.why)} onClick={doCancel}>Cancel visit</Btn></>}><L t={`Remarks (required, at least ${T.MIN_REMARK} characters)`}><textarea rows={3} className={inputCls} value={ask.why} onChange={e => setAsk({ ...ask, why: e.target.value })} /></L></Modal>}
    </div>
  );
}
