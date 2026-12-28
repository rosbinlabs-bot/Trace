import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Drawer, Btn, ErrChip, Section, Callout, Ico, MiniTiles, inputCls, fmtDate, L, Grid, userName } from './StaffKit';

const STATE_PILL: Record<string, string> = { Pending: 'bg-red-100 text-red-700', Submitted: 'bg-amber-100 text-amber-700', Reviewed: 'bg-emerald-100 text-emerald-700' };
const StatePill = ({ st }: { st: string }) => <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${STATE_PILL[st]} ${st === 'Pending' ? 'animate-pulse' : ''}`}>{st === 'Pending' ? 'Pending' : st === 'Submitted' ? 'Awaiting review' : 'Reviewed'}</span>;
const FLAG_TONE = 'bg-red-50 border-red-200 text-red-700';
// Shown beside the status when the reporting person has left a remark; the dot means the sender has not opened it yet.
const RemarkIcon = ({ rec, me }: { rec: any; me: string }) => {
  const rv = rec?.review; if (!rv?.note) return null;
  const unread = rec.email === me && !rv.seenOn && rv.byEmail !== me;
  const label = `${unread ? 'New remark' : 'Remark'} from ${rv.by}`;
  return <span title={label} aria-label={label} className="relative inline-flex ml-2 align-middle text-brand-600"><Ico n="message" className="w-4 h-4" />{unread && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white" />}</span>;
};
// Opening your own report marks its remark as read, on every device.
const useMarkRemarkRead = (rec: any, me: string, today: string, upsert: (r: any) => void) => {
  React.useEffect(() => {
    if (rec?.email === me && rec.review?.note && !rec.review.seenOn) upsert({ ...rec, review: { ...rec.review, seenOn: today } });
  }, [rec?.id, rec?.review?.on]); // eslint-disable-line react-hooks/exhaustive-deps
};

export default function StaffWorkSummary() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { email, profile } = React.useContext(S.CurrentUserContext) as any;
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const today = S.TODAY_ISO; const me = String(email || '').toLowerCase();
  const myName = String(profile?.name || userName(admin, email) || email);
  const required = S.workRequired(email, admin);
  const team = React.useMemo(() => S.workTeam(email, admin), [admin, email]);
  const weeks = React.useMemo(() => T.workWeeks(today, 12), [today]);
  const [week, setWeek] = React.useState(weeks[0]);
  const [tab, setTab] = React.useState<'mine' | 'team'>(required ? 'mine' : 'team');
  const [openEmail, setOpenEmail] = React.useState('');
  const [genEmail, setGenEmail] = React.useState('');
  const genRequired = S.workGeneralRequired(email, admin);
  const genTeam = React.useMemo(() => S.workGeneralTeam(email, admin), [admin, email]);
  const genPeople = [...(genRequired ? [me] : []), ...genTeam.filter(e => e !== me)];
  const genRecOf = (em: string) => records.find(r => r.id === T.workGenId(em, week));
  const records = S.workRecords(admin);
  const recOf = (em: string, w = week) => records.find(r => r.id === T.workId(em, w));
  const allClients: any[] = Array.isArray(admin?.['staff:clients']) ? admin['staff:clients'] : [];
  const duty = S.workDuty(email, admin, today);

  const upsert = (rec: any) => patchAdmin(T.WORK_KEY, (v: any) => { const l: any[] = Array.isArray(v) ? v : []; return l.some(x => x.id === rec.id) ? l.map(x => x.id === rec.id ? rec : x) : [...l, rec]; });

  // Everyone whose report this login can see for the chosen week.
  const people = [...(required ? [me] : []), ...team.filter(e => e !== me)];
  const rowsFor = tab === 'mine' ? (required ? [me] : []) : team;
  const data = rowsFor.map(em => { const rec = recOf(em); const u = (admin?.users || []).find((x: any) => String(x.email).toLowerCase() === em); return { em, u, rec, st: T.workState(rec), rows: (rec?.rows || []) as T.WorkRow[], reviewer: S.workReviewerOf(em, admin) }; });
  const tiles = (() => {
    const scope = (tab === 'mine' ? [me] : team).filter(Boolean); const recs = scope.map(em => recOf(em)); const sub = recs.filter(r => r?.submittedOn);
    const rows = sub.flatMap(r => r.rows || []) as T.WorkRow[]; const t = T.workTotals(rows);
    return [
      { l: 'Submitted', v: `${sub.length} / ${scope.length}`, bar: sub.length === scope.length && scope.length ? 'bg-emerald-500' : 'bg-brand-400', sub: 'Reports in for this week' },
      { l: 'Pending', v: String(scope.length - sub.length), bar: scope.length - sub.length ? 'bg-red-500' : 'bg-emerald-500', sub: 'Not submitted yet' },
      { l: 'Awaiting review', v: String(sub.filter(r => !r.review?.on).length), bar: 'bg-amber-400', sub: 'Submitted, not yet acknowledged' },
      { l: 'Vacancies / filled', v: `${t.vacancies} / ${t.filled}`, bar: 'bg-violet-400', sub: 'Across all reported clients' },
    ];
  })();

  const openRec = openEmail ? { em: openEmail, rec: recOf(openEmail), u: (admin?.users || []).find((x: any) => String(x.email).toLowerCase() === openEmail) } : null;

  return (
    <div className="page-crm">
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <S.SectionTitle sub="Every Monday, each Staffing teammate reports on their assigned clients. L2 and L3 also file one general report. HRM, BD and Accounts do not report. The reporting person reviews and acknowledges it. L1 is exempt.">Work Summary</S.SectionTitle>
        <div className="flex items-center gap-2">{genRequired && <button type="button" onClick={() => setGenEmail(me)} className="text-sm px-3.5 py-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-medium shadow-sm shadow-brand-200 inline-flex items-center gap-1.5"><span className="text-base leading-none">+</span>General report</button>}
          <select value={week} onChange={e => setWeek(e.target.value)} className="text-sm border border-slate-200 rounded-xl px-3 py-1.5 bg-white text-slate-700">{weeks.map(w => <option key={w} value={w}>{T.workWeekLabel(w)}{w === weeks[0] ? ' (this week)' : ''}</option>)}</select>
        </div>
      </div>


      {duty.pendingWeeks.length > 0 && <div className="mb-3"><Callout tone="bad">Your report is <span className="font-semibold animate-pulse">Pending</span> for {duty.pendingWeeks.map(w => T.workWeekLabel(w)).join(', ')}.{' '}{duty.pendingWeeks.filter(w => w !== week).length > 0 && <button type="button" className="underline font-medium" onClick={() => { setWeek(duty.pendingWeeks[duty.pendingWeeks.length - 1]); setTab('mine'); }}>Go to the oldest one</button>}</Callout></div>}

      {duty.newRemarks.length > 0 && <div className="mb-3"><Callout>Your reporting person has added a remark on {duty.newRemarks.map((r: any) => <button key={r.id} type="button" className="underline font-medium mr-2" onClick={() => { setWeek(r.week); if (r.kind === 'general') setGenEmail(me); else { setTab('mine'); setOpenEmail(me); } }}>{r.kind === 'general' ? 'General report, ' : ''}{T.workWeekLabel(r.week)}</button>)}</Callout></div>}

      <div className="flex items-center gap-2 mb-3">
        {required && <button type="button" onClick={() => setTab('mine')} className={`text-sm px-3.5 py-1.5 rounded-full border transition ${tab === 'mine' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>My report</button>}
        {team.length > 0 && <button type="button" onClick={() => setTab('team')} className={`text-sm px-3.5 py-1.5 rounded-full border transition ${tab === 'team' ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>Team reports{duty.toReview.length > 0 && <span className="ml-1.5 text-[11px] px-1.5 rounded-full bg-amber-100 text-amber-700">{duty.toReview.length} to review</span>}</button>}
      </div>

      {people.length === 0 && genPeople.length === 0 && <S.Card className="p-6 text-sm text-slate-500">There is no Work Summary for you. It applies to Staffing teammates below L1 who have assigned clients, and to the people they report to.</S.Card>}

      {duty.pendingGeneral.length > 0 && <div className="mb-3"><Callout tone="bad">Your general report is <span className="font-semibold animate-pulse">Pending</span> for {duty.pendingGeneral.map(w => T.workWeekLabel(w)).join(', ')}. Use the General report button.</Callout></div>}

      {people.length > 0 && <>
        <MiniTiles tiles={tiles} />
        <S.Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200"><tr><S.Th>Teammate</S.Th><S.Th>Clients</S.Th><S.Th>Vacancies</S.Th><S.Th>Filled</S.Th><S.Th>Flags</S.Th><S.Th>Reviewer</S.Th><S.Th>Status</S.Th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.map(d => { const t = T.workTotals(d.rows); const nm = d.u?.name || userName(admin, d.em); const rv = d.rec?.review?.by || (d.reviewer ? userName(admin, d.reviewer) : 'Any L1');
                  return (
                    <tr key={d.em} onClick={() => setOpenEmail(d.em)} className="hover:bg-slate-50 cursor-pointer align-top">
                      <S.Td><div className="font-medium text-slate-800">{nm}{d.em === me ? ' (you)' : ''}</div><div className="text-[11px] text-slate-400">{d.u?.designation || ''}</div></S.Td>
                      <S.Td>{d.st === 'Pending' ? S.workClients(d.em, admin).length : d.rows.length}</S.Td>
                      <S.Td className="tabular-nums">{d.st === 'Pending' ? '—' : t.vacancies}</S.Td>
                      <S.Td className="tabular-nums">{d.st === 'Pending' ? '—' : t.filled}</S.Td>
                      <S.Td>{d.st === 'Pending' ? '—' : t.flagged ? <span className="inline-flex items-center gap-1 text-xs text-red-600 font-medium"><Ico n="flag" className="w-3.5 h-3.5" />{t.flagged}{t.keyFlagged ? ` · ${t.keyFlagged} key` : ''}</span> : <span className="text-xs text-slate-400">None</span>}</S.Td>
                      <S.Td className="text-xs">{rv}</S.Td>
                      <S.Td className="whitespace-nowrap"><StatePill st={d.st} /><RemarkIcon rec={d.rec} me={me} /></S.Td>
                    </tr>);
                })}
                {data.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-sm text-slate-400">No teammates report to you.</td></tr>}
              </tbody>
            </table>
          </div>
        </S.Card>
      </>}

      {genPeople.length > 0 && (
        <S.Card className="overflow-hidden mt-4">
          <div className="px-4 pt-3 pb-2 flex items-center gap-2"><span className="w-6 h-6 rounded-lg bg-violet-100 text-violet-600 flex items-center justify-center"><Ico n="doc" className="w-3.5 h-3.5" /></span><div><h3 className="text-sm font-semibold text-slate-700">General reports</h3><div className="text-[11px] text-slate-400 -mt-0.5">Overall weekly report from Staffing L2 and L3 · {T.workWeekLabel(week)}</div></div></div>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="bg-slate-50 border-y border-slate-200"><tr><S.Th>Teammate</S.Th><S.Th>Vacancies</S.Th><S.Th>Filled</S.Th><S.Th>Flags</S.Th><S.Th>Reviewer</S.Th><S.Th>Status</S.Th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {genPeople.map(em => { const rec = genRecOf(em); const st = T.workState(rec); const u = (admin?.users || []).find((x: any) => String(x.email).toLowerCase() === em); const rvm = S.workReviewerOf(em, admin);
                return (
                  <tr key={em} onClick={() => setGenEmail(em)} className="hover:bg-slate-50 cursor-pointer">
                    <S.Td><div className="font-medium text-slate-800">{u?.name || userName(admin, em)}{em === me ? ' (you)' : ''}</div><div className="text-[11px] text-slate-400">{u?.designation || ''}</div></S.Td>
                    <S.Td className="tabular-nums">{st === 'Pending' ? '—' : rec.vacancies}</S.Td><S.Td className="tabular-nums">{st === 'Pending' ? '—' : rec.filled}</S.Td>
                    <S.Td>{st === 'Pending' ? '—' : (rec.flags || []).length ? <span className="text-xs text-red-600 font-medium">⚑ {rec.flags.length}</span> : <span className="text-xs text-slate-400">None</span>}</S.Td>
                    <S.Td className="text-xs">{rec?.review?.by || (rvm ? userName(admin, rvm) : 'Any L1')}</S.Td><S.Td className="whitespace-nowrap"><StatePill st={st} /><RemarkIcon rec={rec} me={me} /></S.Td>
                  </tr>); })}
            </tbody></table></div>
        </S.Card>)}

      {genEmail && <GeneralDrawer key={genEmail + week} em={genEmail} week={week} rec={genRecOf(genEmail)} onClose={() => setGenEmail('')} upsert={upsert} logActivity={logActivity} admin={admin} me={me} myName={myName} today={today} />}
      {openRec && <ReportDrawer key={openRec.em + week} em={openRec.em} u={openRec.u} week={week} rec={openRec.rec} allClients={allClients} onClose={() => setOpenEmail('')} upsert={upsert} logActivity={logActivity} admin={admin} me={me} myName={myName} today={today} />}
    </div>
  );
}

function ReportDrawer({ em, u, week, rec, allClients, onClose, upsert, logActivity, admin, me, myName, today }: any) {
  const isOwner = em === me;
  const clients: any[] = S.workClients(em, admin);
  const locked = !!rec?.review?.on;
  const canEdit = isOwner && !locked;
  const canReview = S.canReviewWork(me, em, admin);
  const reviewer = S.workReviewerOf(em, admin);
  const prevRec = (admin?.[T.WORK_KEY] || []).filter((r: any) => r.email === em && r.week < week).sort((a: any, b: any) => b.week.localeCompare(a.week))[0];
  const initial = (): T.WorkRow[] => clients.map(c => rec?.rows?.find((r: any) => r.clientId === c.id) || T.workBlankRow(c.id, prevRec?.rows?.find((r: any) => r.clientId === c.id)));
  const [rows, setRows] = React.useState<T.WorkRow[]>(initial);
  const [note, setNote] = React.useState(rec?.review?.note || '');
  const [err, setErr] = React.useState('');
  const set = (id: string, patch: Partial<T.WorkRow>) => setRows(l => l.map(r => r.clientId === id ? { ...r, ...patch } : r));
  const toggleFlag = (id: string, f: string) => setRows(l => l.map(r => r.clientId === id ? { ...r, flags: r.flags.includes(f) ? r.flags.filter(x => x !== f) : [...r.flags, f] } : r));
  const shown: any[] = canEdit ? rows : (rec?.rows || []);
  const tot = T.workTotals(shown);
  const st = T.workState(rec);
  const nm = u?.name || userName(admin, em);
  const submit = () => {
    const e = T.workError(rows, clients); if (e) { setErr(e); return; }
    const named = rows.map(r => ({ ...r, vacancies: Number(r.vacancies), filled: Number(r.filled), clientName: clients.find(c => c.id === r.clientId)?.name || '' }));
    upsert({ id: T.workId(em, week), email: em, name: myName, week, rows: named, submittedOn: rec?.submittedOn || today, updatedOn: today, reviewer, review: null });
    logActivity({ module: 'Staffing', action: `Work Summary ${T.workWeekLabel(week)}: submitted by ${myName}` }); setErr(''); onClose();
  };
  const acknowledge = () => {
    if (note.trim().length < T.WORK_MIN_TEXT) { setErr('Add a short remark before you acknowledge.'); return; }
    upsert({ ...rec, review: { by: myName, byEmail: me, on: today, note: note.trim() } });
    logActivity({ module: 'Staffing', action: `Work Summary ${T.workWeekLabel(week)} of ${nm}: acknowledged` }); setErr(''); onClose();
  };
  useMarkRemarkRead(rec, me, today, upsert);
  const reopen = () => { upsert({ ...rec, review: null }); logActivity({ module: 'Staffing', action: `Work Summary ${T.workWeekLabel(week)} of ${nm}: review reopened` }); onClose(); };

  return (
    <Drawer wide icon="doc" tone={st === 'Reviewed' ? 'emerald' : 'brand'} title={`Work Summary · ${nm}`} sub={`${T.workWeekLabel(week)} · ${u?.designation || ''}`} onClose={onClose}
      footer={<>
        {canEdit && <Btn onClick={submit}>{rec?.submittedOn ? 'Update report' : 'Submit report'}</Btn>}
        {canReview && st === 'Submitted' && <Btn onClick={acknowledge}>Acknowledge</Btn>}
        {st === 'Reviewed' && (canReview || S.isSuperAdmin(me, admin)) && <Btn kind="ghost" onClick={reopen}>Reopen review</Btn>}
        <Btn kind="ghost" onClick={onClose}>Close</Btn><ErrChip>{err}</ErrChip></>}>
      <div className="flex items-center gap-2 flex-wrap mb-3">
        <StatePill st={st} />
        {rec?.submittedOn && <span className="text-xs text-slate-500">Submitted on {fmtDate(rec.submittedOn)}</span>}
        <span className="text-xs text-slate-400 ml-auto">Reviewer: {reviewer ? userName(admin, reviewer) : 'Any L1'}</span>
      </div>
      {st === 'Pending' && !canEdit && <Callout tone="bad">{nm} has not submitted this week's report yet. It shows as Pending.</Callout>}
      {(canEdit || rec?.submittedOn) && <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 mt-2">
        {[{ l: 'Vacancies', v: tot.vacancies, c: 'text-slate-800' }, { l: 'Filled', v: tot.filled, c: 'text-emerald-600' }, { l: 'Clients with flags', v: tot.flagged, c: tot.flagged ? 'text-red-600' : 'text-slate-800' }, { l: 'Key accounts flagged', v: `${tot.keyFlagged} / ${tot.keyAccounts}`, c: tot.keyFlagged ? 'text-red-600' : 'text-slate-800' }].map(x => <div key={x.l} className="rounded-xl bg-white border border-slate-200 px-3 py-2"><div className={`text-lg font-semibold tabular-nums ${x.c}`}>{x.v}</div><div className="text-[11px] text-slate-400">{x.l}</div></div>)}
      </div>}
      {shown.map((r: any) => {
        const c = clients.find(x => x.id === r.clientId); const name = r.clientName || c?.name || 'Client';
        return (
          <Section key={r.clientId} icon="building" title={name} tone={r.keyAccount && r.flags?.length ? 'amber' : undefined}
            right={canEdit ? <label className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer"><input type="checkbox" checked={!!r.keyAccount} onChange={e => set(r.clientId, { keyAccount: e.target.checked })} />Key account</label> : r.keyAccount ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">Key account</span> : null}>
            <Grid cols={2}>
              <L t="No. of vacancies *"><input type="number" min={0} disabled={!canEdit} className={inputCls + ' tabular-nums'} value={r.vacancies} onChange={e => set(r.clientId, { vacancies: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
              <L t="No. filled *"><input type="number" min={0} disabled={!canEdit} className={inputCls + ' tabular-nums'} value={r.filled} onChange={e => set(r.clientId, { filled: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
            </Grid>
            <div className="mt-3 space-y-3">
              <L t="Major issues at the site *" hint={canEdit ? 'Write "None" if there are none.' : undefined}><textarea rows={2} disabled={!canEdit} className={inputCls} value={r.issues} onChange={e => set(r.clientId, { issues: e.target.value })} /></L>
              <L t="Major recommendations by the client *" hint={canEdit ? 'Write "None" if there are none.' : undefined}><textarea rows={2} disabled={!canEdit} className={inputCls} value={r.recommendations} onChange={e => set(r.clientId, { recommendations: e.target.value })} /></L>
              <div>
                <div className="text-[12px] font-medium text-slate-600 mb-1">Issue flags</div>
                <div className="flex flex-wrap gap-1.5">
                  {canEdit ? T.WORK_FLAGS.map(f => { const on = (r.flags || []).includes(f); return <button type="button" key={f} onClick={() => toggleFlag(r.clientId, f)} className={`text-xs px-2.5 py-1 rounded-full border transition ${on ? FLAG_TONE + ' font-semibold' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{on ? '⚑ ' : ''}{f}</button>; })
                    : (r.flags || []).length ? r.flags.map((f: string) => <span key={f} className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${FLAG_TONE}`}>⚑ {f}</span>) : <span className="text-xs text-slate-400">No flags</span>}
                </div>
              </div>
            </div>
          </Section>);
      })}
      {st === 'Reviewed' && <Section title="Remark from reporting person" icon="check" tone="emerald"><div className="text-sm text-slate-700">{rec.review.note}</div><div className="text-xs text-slate-400 mt-1">Acknowledged by {rec.review.by} on {fmtDate(rec.review.on)}</div></Section>}
      {canReview && st === 'Submitted' && <Section title="Your remark" icon="check" hint="Required before you acknowledge"><textarea rows={3} className={inputCls} placeholder="Comments, follow-ups or decisions on this report" value={note} onChange={e => setNote(e.target.value)} /></Section>}
      {clients.length === 0 && <Callout>No assigned clients for this teammate.</Callout>}
    </Drawer>
  );
}

function GeneralDrawer({ em, week, rec, onClose, upsert, logActivity, admin, me, myName, today }: any) {
  const isOwner = em === me; const locked = !!rec?.review?.on; const canEdit = isOwner && !locked && S.workGeneralRequired(me, admin);
  const canReview = S.canReviewWork(me, em, admin); const reviewer = S.workReviewerOf(em, admin);
  const [f, setF] = React.useState<any>({ vacancies: rec?.vacancies ?? '', filled: rec?.filled ?? '', summary: rec?.summary || '', issues: rec?.issues || '', recommendations: rec?.recommendations || '', keyAccounts: rec?.keyAccounts || '', flags: rec?.flags || [] });
  const [note, setNote] = React.useState(rec?.review?.note || ''); const [err, setErr] = React.useState('');
  const st = T.workState(rec); const nm = userName(admin, em); const set = (p: any) => setF((x: any) => ({ ...x, ...p }));
  const submit = () => { const e = T.workGeneralError(f); if (e) { setErr(e); return; }
    upsert({ id: T.workGenId(em, week), kind: 'general', email: em, name: myName, week, ...f, vacancies: Number(f.vacancies), filled: Number(f.filled), submittedOn: rec?.submittedOn || today, updatedOn: today, reviewer, review: null });
    logActivity({ module: 'Staffing', action: `General Work Summary ${T.workWeekLabel(week)}: submitted by ${myName}` }); onClose(); };
  const acknowledge = () => { if (note.trim().length < T.WORK_MIN_TEXT) { setErr('Add a short remark before you acknowledge.'); return; }
    upsert({ ...rec, review: { by: myName, byEmail: me, on: today, note: note.trim() } }); logActivity({ module: 'Staffing', action: `General Work Summary ${T.workWeekLabel(week)} of ${nm}: acknowledged` }); onClose(); };
  useMarkRemarkRead(rec, me, today, upsert);
  const reopen = () => { upsert({ ...rec, review: null }); onClose(); };
  const ro = !canEdit; const v = ro ? (rec || f) : f;
  return (
    <Drawer wide icon="doc" tone={st === 'Reviewed' ? 'emerald' : 'brand'} title={`General Work Summary · ${nm}`} sub={T.workWeekLabel(week)} onClose={onClose}
      footer={<>{canEdit && <Btn onClick={submit}>{rec?.submittedOn ? 'Update report' : 'Submit report'}</Btn>}{canReview && st === 'Submitted' && <Btn onClick={acknowledge}>Acknowledge</Btn>}
        {st === 'Reviewed' && (canReview || S.isSuperAdmin(me, admin)) && <Btn kind="ghost" onClick={reopen}>Reopen review</Btn>}<Btn kind="ghost" onClick={onClose}>Close</Btn><ErrChip>{err}</ErrChip></>}>
      <div className="flex items-center gap-2 flex-wrap mb-3"><StatePill st={st} />{rec?.submittedOn && <span className="text-xs text-slate-500">Submitted on {fmtDate(rec.submittedOn)}</span>}<span className="text-xs text-slate-400 ml-auto">Reviewer: {reviewer ? userName(admin, reviewer) : 'Any L1'}</span></div>
      {st === 'Pending' && ro && <Callout tone="bad">{nm} has not submitted the general report for this week.</Callout>}
      {(canEdit || rec?.submittedOn) && <Section title="Overall position" icon="users">
        <Grid cols={2}>
          <L t="Total vacancies *"><input type="number" min={0} disabled={ro} className={inputCls + ' tabular-nums'} value={v.vacancies} onChange={e => set({ vacancies: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
          <L t="Total filled *"><input type="number" min={0} disabled={ro} className={inputCls + ' tabular-nums'} value={v.filled} onChange={e => set({ filled: e.target.value === '' ? '' : Number(e.target.value) })} /></L>
        </Grid>
        <div className="mt-3 space-y-3">
          <L t="Overall summary of the week *"><textarea rows={3} disabled={ro} className={inputCls} value={v.summary} onChange={e => set({ summary: e.target.value })} /></L>
          <L t="Major issues across sites *" hint={canEdit ? 'Write "None" if there are none.' : undefined}><textarea rows={2} disabled={ro} className={inputCls} value={v.issues} onChange={e => set({ issues: e.target.value })} /></L>
          <L t="Major recommendations by clients *" hint={canEdit ? 'Write "None" if there are none.' : undefined}><textarea rows={2} disabled={ro} className={inputCls} value={v.recommendations} onChange={e => set({ recommendations: e.target.value })} /></L>
          <L t="Key accounts needing attention"><textarea rows={2} disabled={ro} className={inputCls} value={v.keyAccounts} onChange={e => set({ keyAccounts: e.target.value })} /></L>
          <div><div className="text-[12px] font-medium text-slate-600 mb-1">Issue flags</div><div className="flex flex-wrap gap-1.5">
            {ro ? ((v.flags || []).length ? v.flags.map((x: string) => <span key={x} className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${FLAG_TONE}`}>⚑ {x}</span>) : <span className="text-xs text-slate-400">No flags</span>)
              : T.WORK_FLAGS.map(x => { const on = f.flags.includes(x); return <button type="button" key={x} onClick={() => set({ flags: on ? f.flags.filter((y: string) => y !== x) : [...f.flags, x] })} className={`text-xs px-2.5 py-1 rounded-full border transition ${on ? FLAG_TONE + ' font-semibold' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}`}>{on ? '⚑ ' : ''}{x}</button>; })}
          </div></div>
        </div>
      </Section>}
      {st === 'Reviewed' && <Section title="Remark from reporting person" icon="check" tone="emerald"><div className="text-sm text-slate-700">{rec.review.note}</div><div className="text-xs text-slate-400 mt-1">Acknowledged by {rec.review.by} on {fmtDate(rec.review.on)}</div></Section>}
      {canReview && st === 'Submitted' && <Section title="Your remark" icon="check" hint="Required before you acknowledge"><textarea rows={3} className={inputCls} placeholder="Comments, follow-ups or decisions on this report" value={note} onChange={e => setNote(e.target.value)} /></Section>}
    </Drawer>
  );
}
