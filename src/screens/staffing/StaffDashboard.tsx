import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as T from '../../staffing';
import { Ico, fmtDate } from './StaffKit';

const C = { brand: '#3b5bdb', brandL: '#8eb2ff', green: '#10b981', amber: '#f59e0b', red: '#ef4444', slate: '#cbd5e1', violet: '#8b5cf6', ink: '#0f172a' };
const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const short = (n: number) => { n = Math.round(Number(n) || 0); return n >= 1e7 ? `₹${(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)}L` : n >= 1e3 ? `₹${(n / 1e3).toFixed(0)}K` : `₹${n}`; };
const sum = (a: any[], f: (x: any) => number) => a.reduce((t, x) => t + (Number(f(x)) || 0), 0);

const Card = ({ title, sub, icon, right, children, className = '' }: any) => (
  <section className={`bento bg-white rounded-2xl border border-slate-200 shadow-sm shadow-slate-100 flex flex-col ${className}`}>
    <header className="flex items-center gap-2 px-4 pt-3.5 pb-1">
      {icon && <span className="w-6 h-6 rounded-lg bg-brand-100 text-brand-600 flex items-center justify-center"><Ico n={icon} className="w-3.5 h-3.5" /></span>}
      <div className="min-w-0"><h3 className="text-sm font-semibold text-slate-700">{title}</h3>{sub && <div className="text-[11px] text-slate-400 -mt-0.5">{sub}</div>}</div>
      {right && <div className="ml-auto">{right}</div>}
    </header>
    <div className="px-4 pb-4 pt-2 flex-1">{children}</div>
  </section>
);

function Donut({ data, size = 120, center, sub }: { data: { label: string; value: number; color: string }[]; size?: number; center?: any; sub?: string }) {
  const total = sum(data, d => d.value); const r = 42, c = 2 * Math.PI * r; let off = 0;
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90"><circle cx="50" cy="50" r={r} fill="none" stroke="#f1f5f9" strokeWidth="12" />
          {total > 0 && data.filter(d => d.value > 0).map((d, i) => { const len = d.value / total * c; const el = <circle key={i} cx="50" cy="50" r={r} fill="none" stroke={d.color} strokeWidth="12" strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-off} style={{ transition: 'stroke-dasharray .6s' }} />; off += len; return el; })}</svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center"><div className="text-xl font-semibold text-slate-800 leading-none">{center ?? total}</div>{sub && <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>}</div>
      </div>
      <div className="space-y-1.5 min-w-0">{data.map(d => <div key={d.label} className="flex items-center gap-2 text-xs text-slate-600"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: d.color }} /><span className="truncate">{d.label}</span><span className="ml-auto pl-3 tabular-nums font-medium text-slate-800">{d.value}</span></div>)}</div>
    </div>
  );
}

function Ring({ pct, color, size = 52 }: { pct: number; color: string; size?: number }) {
  const r = 20, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return <svg viewBox="0 0 50 50" width={size} height={size} className="-rotate-90 shrink-0"><circle cx="25" cy="25" r={r} fill="none" stroke="#f1f5f9" strokeWidth="6" /><circle cx="25" cy="25" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${p / 100 * c} ${c}`} style={{ transition: 'stroke-dasharray .6s' }} /></svg>;
}

function Spark({ values, color = C.brand, w = 90, h = 28 }: { values: number[]; color?: string; w?: number; h?: number }) {
  if (values.length < 2) return <div style={{ width: w, height: h }} />;
  const mx = Math.max(...values, 1), mn = Math.min(...values, 0); const pts = values.map((v, i) => `${i / (values.length - 1) * w},${h - 3 - (v - mn) / ((mx - mn) || 1) * (h - 6)}`).join(' ');
  return <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h}><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function Kpi({ label, value, sub, tone = 'brand', icon, visual, onClick, i }: any) {
  const bg: any = { brand: 'bg-brand-50 text-brand-600', green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600', red: 'bg-red-50 text-red-600', violet: 'bg-violet-50 text-violet-600' };
  return (
    <button type="button" onClick={onClick} style={{ animation: `dash-rise .5s ${i * 60}ms both cubic-bezier(.2,.8,.2,1)` }} className="bento text-left bg-white rounded-2xl border border-slate-200 p-3.5 hover:shadow-md transition-all flex items-center gap-3 min-w-0">
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg[tone]}`}><Ico n={icon} className="w-5 h-5" /></span>
      <div className="min-w-0 flex-1"><div className="text-xl font-semibold text-slate-900 tabular-nums leading-tight truncate">{value}</div><div className="text-[11px] text-slate-500 truncate">{label}</div>{sub && <div className="text-[11px] text-slate-400 truncate">{sub}</div>}</div>
      {visual}
    </button>
  );
}

function Bars({ labels, a, b, aName, bName, colorA = C.brand, colorB = C.green }: { labels: string[]; a: number[]; b: number[]; aName: string; bName: string; colorA?: string; colorB?: string }) {
  const W = 640, H = 190, pl = 40, pb = 22, pt = 10; const mx = Math.max(...a, ...b, 1); const n = labels.length; const gw = (W - pl) / n;
  const nice = (() => { const e = Math.pow(10, Math.floor(Math.log10(mx))); const f = mx / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e; })();
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-48">
        {[0, .5, 1].map(t => { const y = pt + (1 - t) * (H - pb - pt); return <g key={t}><line x1={pl} x2={W} y1={y} y2={y} stroke="#eef2f7" /><text x={pl - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94a3b8">{short(nice * t)}</text></g>; })}
        {labels.map((l, i) => { const x = pl + i * gw; const bw = gw * 0.32; const hA = a[i] / nice * (H - pb - pt), hB = b[i] / nice * (H - pb - pt);
          return <g key={l}><rect x={x + gw * 0.14} y={H - pb - hA} width={bw} height={Math.max(0, hA)} rx="3" fill={colorA}><title>{`${l} ${aName}: ${inr(a[i])}`}</title></rect><rect x={x + gw * 0.14 + bw + 2} y={H - pb - hB} width={bw} height={Math.max(0, hB)} rx="3" fill={colorB}><title>{`${l} ${bName}: ${inr(b[i])}`}</title></rect><text x={x + gw / 2} y={H - 6} textAnchor="middle" fontSize="9" fill="#94a3b8">{l}</text></g>; })}
      </svg>
      <div className="flex gap-4 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded" style={{ background: colorA }} />{aName}</span><span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded" style={{ background: colorB }} />{bName}</span></div>
    </div>
  );
}

function Area({ labels, values, color = C.brand }: { labels: string[]; values: (number | null)[]; color?: string }) {
  const W = 640, H = 170, pl = 34, pb = 22, pt = 10; const pts = values.map((v, i) => v === null ? null : { i, v }).filter(Boolean) as { i: number; v: number }[];
  if (pts.length < 1) return <div className="h-40 flex items-center justify-center text-xs text-slate-400">Update the Monday counts to see the trend.</div>;
  const mx = Math.max(...pts.map(p => p.v), 1) * 1.1, mn = 0; const x = (i: number) => pl + (i + .5) / labels.length * (W - pl); const y = (v: number) => pt + (1 - (v - mn) / (mx - mn)) * (H - pb - pt);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)},${y(p.v)}`).join(' '); const area = `${line} L${x(pts[pts.length - 1].i)},${H - pb} L${x(pts[0].i)},${H - pb} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-44">
      <defs><linearGradient id="hcg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {[0, .5, 1].map(t => { const yy = pt + (1 - t) * (H - pb - pt); return <g key={t}><line x1={pl} x2={W} y1={yy} y2={yy} stroke="#eef2f7" /><text x={pl - 5} y={yy + 3} textAnchor="end" fontSize="9" fill="#94a3b8">{Math.round(mx * t)}</text></g>; })}
      <path d={area} fill="url(#hcg)" /><path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map(p => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r="3.5" fill="#fff" stroke={color} strokeWidth="2"><title>{`${labels[p.i]}: ${p.v} deployed`}</title></circle>)}
      {labels.map((l, i) => <text key={l} x={x(i)} y={H - 6} textAnchor="middle" fontSize="9" fill="#94a3b8">{l}</text>)}
    </svg>
  );
}

const HBar = ({ label, value, max, color, right, sub }: any) => (
  <div className="mb-2.5 last:mb-0"><div className="flex items-baseline justify-between text-xs mb-1 gap-2"><span className="text-slate-700 truncate">{label}</span><span className="tabular-nums text-slate-500 whitespace-nowrap">{right}</span></div>
    <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="h-full rounded-full transition-all duration-700" style={{ width: `${max ? Math.min(100, value / max * 100) : 0}%`, background: color }} /></div>{sub && <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>}</div>
);

export default function StaffDashboard() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const wd = S.workDuty(email, admin);
  const nav = useNavigate();
  const today = S.TODAY_ISO; const month = T.monthOf(today);
  const [fy, setFy] = React.useState(T.fyStartOf(today));
  const can = (s: string) => S.staffCan(email, admin, s, 'View');
  const scope = S.staffClientIds(email, admin);
  const Ls = (k: string): any[] => { const a: any[] = Array.isArray(admin?.[k]) ? admin[k] : []; if (scope === null) return a; return a.filter(x => k === T.STAFF_KEYS.clients || k === T.STAFF_KEYS.onboarding ? scope.includes(x.id) : x.clientId ? scope.includes(x.clientId) : true); };
  const clients = Ls(T.STAFF_KEYS.clients), openings = Ls(T.STAFF_KEYS2.openings), visits = Ls(T.STAFF_KEYS2.visits), plans = Ls(T.STAFF_KEYS2.visitplans);
  const payrolls = Ls(T.STAFF_KEYS2.payrolls), invoices = Ls(T.STAFF_KEYS2.invoices), receipts = Ls(T.STAFF_KEYS2.receipts), onboarding = Ls(T.STAFF_KEYS.onboarding);
  const showBilling = can('billing'), showMargin = S.canSeeStaffMargin(email, admin);
  const months = T.fyMonths(fy);
  const cl = (id: string) => clients.find(c => c.id === id);
  const active = clients.filter(c => c.status === 'Active');

  const dep = sum(active, c => T.deptTotal(c, 'deployed')), req = sum(active, c => T.deptTotal(c, 'required')); const fill = req ? dep / req * 100 : 0;
  const live = openings.filter(T.openingLive); const openPos = sum(live, o => T.openingLeft(o)); const openOver = live.filter(o => T.openingOverdue(o, today)).length;
  const avgOpen = live.length ? Math.round(sum(live, o => T.openingDaysOpen(o, today)) / live.length) : 0;
  const statusCount = (s: string) => clients.filter(c => c.status === s).length;

  const billedBy = months.map(m => sum(invoices.filter(i => i.month === m), i => i.total));
  const recvBy = months.map(m => sum(receipts.filter(r => String(r.date).slice(0, 7) === m), r => r.amount));
  const billedFY = sum(billedBy, x => x), recvFY = sum(recvBy, x => x);
  const openInv = invoices.filter(i => T.invoiceOutstanding(i, receipts) > 0);
  const outstanding = sum(openInv, i => T.invoiceOutstanding(i, receipts));
  const overdueInv = openInv.filter(i => T.invoiceState(i, receipts, cl(i.clientId), today) === 'Overdue'); const overdueAmt = sum(overdueInv, i => T.invoiceOutstanding(i, receipts));
  const age: any = { cur: 0, a: 0, b: 0, c: 0, d: 0 }; openInv.forEach(i => { const k = T.ageingBucket(i, cl(i.clientId), today); const v = T.invoiceOutstanding(i, receipts); if (!k) age.cur += v; else if (k === '0-30') age.a += v; else if (k === '31-60') age.b += v; else if (k === '61-90') age.c += v; else age.d += v; });
  const feeFY = sum(invoices.filter(i => months.includes(i.month)), i => i.fee);
  const feeBy: Record<string, number> = {}; invoices.filter(i => months.includes(i.month)).forEach(i => { feeBy[i.clientId] = (feeBy[i.clientId] || 0) + (Number(i.fee) || 0); });
  const collectionPct = billedFY ? recvFY / billedFY * 100 : 0;

  const health = active.map(c => ({ c, h: T.latestHealth(visits, c.id) }));
  const hc = (s: string) => health.filter(x => x.h?.report?.satisfaction === s).length; const hNone = health.filter(x => !x.h).length;
  const happyPct = health.length - hNone > 0 ? Math.round(hc('Green') / (health.length - hNone) * 100) : 0;

  const trend = months.map(m => m > month ? null : (() => { const vals = active.flatMap(c => (c.depts || []).map((d: any) => T.closingAt(c, d.id, m, today))); return vals.every(v => v === null) ? null : vals.reduce((a: number, v: any) => a + (v || 0), 0); })());
  const trendVals = trend.filter(v => v !== null) as number[];

  const missingVisit = T.clientsWithoutVisit(clients, visits, month).filter(c => c.status === 'Active');
  const monthVisits = visits.filter(v => v.month === month); const plan = plans.find(p => p.id === month);
  const prev = T.addMonth(month, -1); const sd = T.statutoryDates(prev);
  const payRec = (id: string, m: string) => payrolls.find(p => p.id === `${id}:${m}`);
  const stage = (p: any) => p?.stat?.mailedOn ? 'mailed' : (p?.stat?.stage || 'draft');
  const statStages = ['draft', 'incharge', 'l1', 'approved', 'mailed'].map(k => ({ k, n: active.filter(c => stage(payRec(c.id, prev)) === k).length }));
  const statLate = active.filter(c => !payRec(c.id, prev)?.stat?.mailedOn && today > sd.mail).length;

  // insights
  const ins: { tone: 'bad' | 'warn' | 'ok' | 'info'; text: string; to?: string }[] = [];
  const shortList = active.map(c => ({ c, gap: T.deptTotal(c, 'required') - T.deptTotal(c, 'deployed') })).filter(x => x.gap > 0).sort((a, b) => b.gap - a.gap);
  if (shortList.length) ins.push({ tone: shortList[0].gap >= 10 ? 'bad' : 'warn', text: `${shortList.length} client${shortList.length > 1 ? 's are' : ' is'} short of people. Biggest gap: ${shortList[0].c.name} (${shortList[0].gap} short).`, to: '/staffdeployment' });
  const reds = health.filter(x => x.h?.report?.satisfaction === 'Red'); if (reds.length) ins.push({ tone: 'bad', text: `${reds.map(x => x.c.name).slice(0, 3).join(', ')} ${reds.length > 1 ? 'are' : 'is'} Red on the latest visit. Follow up on the actions taken.`, to: '/staffvisits' });
  const ambers = hc('Amber'); if (ambers) ins.push({ tone: 'warn', text: `${ambers} client${ambers > 1 ? 's are' : ' is'} Amber on the latest visit.`, to: '/staffvisits' });
  if (showBilling && overdueInv.length) { const by: Record<string, number> = {}; overdueInv.forEach(i => { by[i.clientId] = (by[i.clientId] || 0) + T.invoiceOutstanding(i, receipts); }); const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; ins.push({ tone: 'bad', text: `${overdueInv.length} invoice${overdueInv.length > 1 ? 's are' : ' is'} overdue, ${inr(overdueAmt)} in all. Most from ${cn(top[0])} (${inr(top[1])}).`, to: '/staffbilling' }); }
  if (showBilling && billedFY > 0) ins.push({ tone: collectionPct >= 85 ? 'ok' : 'warn', text: `${Math.round(collectionPct)}% of this year's billing has been collected (${inr(recvFY)} of ${inr(billedFY)}).`, to: '/staffbilling' });
  const ending = active.filter(c => c.contractEnd && T.daysBetween(today, c.contractEnd) <= 60); if (ending.length) ins.push({ tone: 'warn', text: `${ending.length} contract${ending.length > 1 ? 's end' : ' ends'} within 60 days: ${ending.map(c => c.name).slice(0, 3).join(', ')}.`, to: '/staffclients' });
  if (openOver) ins.push({ tone: 'warn', text: `${openOver} opening${openOver > 1 ? 's are' : ' is'} past the needed-by date. Positions open on average for ${avgOpen} days.`, to: '/staffhiring' });
  if (missingVisit.length) ins.push({ tone: 'warn', text: `${missingVisit.length} active client${missingVisit.length > 1 ? 's have' : ' has'} no visit planned in ${T.monthLabel(month)}.`, to: '/staffvisits' }); else if (active.length) ins.push({ tone: 'ok', text: `Every active client has a visit in ${T.monthLabel(month)}.`, to: '/staffvisits' });
  const due = active.filter(c => T.countsDue(c, today)); if (due.length) ins.push({ tone: 'info', text: `${due.length} client${due.length > 1 ? 's need' : ' needs'} this week's deployed count.`, to: '/staffclients' });
  if (statLate) ins.push({ tone: 'bad', text: `${statLate} statutory filing${statLate > 1 ? 's' : ''} for ${T.monthLabel(prev)} not yet mailed to the client.`, to: '/staffpayrolls' });
  const onbWait = onboarding.filter(o => o.submittedOn && !o.approvedOn).length; if (onbWait) ins.push({ tone: 'info', text: `${onbWait} onboarding${onbWait > 1 ? 's are' : ' is'} waiting for L1 approval.`, to: '/staffonboarding' });
  function cn(id: string) { return cl(id)?.name || 'a client'; }
  const order = { bad: 0, warn: 1, info: 2, ok: 3 } as const; ins.sort((a, b) => order[a.tone] - order[b.tone]);
  const IC: any = { bad: ['bg-red-500', 'text-red-700 bg-red-50 border-red-100'], warn: ['bg-amber-400', 'text-amber-800 bg-amber-50 border-amber-100'], info: ['bg-brand-400', 'text-slate-700 bg-brand-50/60 border-brand-100'], ok: ['bg-emerald-500', 'text-emerald-800 bg-emerald-50 border-emerald-100'] };

  const fyList = Array.from(new Set([T.fyStartOf(today), fy, ...invoices.map(i => T.fyStartOf(i.date))])).sort((a, b) => b - a);
  const gapRows = active.map(c => ({ c, d: T.deptTotal(c, 'deployed'), r: T.deptTotal(c, 'required') })).filter(x => x.r > 0).sort((a, b) => (b.r - b.d) - (a.r - a.d)).slice(0, 7);
  const hiringStatuses = T.HIRING_STATUSES.map(s => ({ s, n: openings.filter(o => o.status === s).length }));
  const payStepCounts = T.PAY_STEPS.map(s => ({ s, n: active.filter(c => payRec(c.id, month)?.steps?.[s.id]?.done).length }));

  return (
    <div className="page-crm">
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <S.SectionTitle sub={`How the contract staffing business is doing. As on ${fmtDate(today)}.`}>Staffing dashboard</S.SectionTitle>
        <select value={fy} onChange={e => setFy(Number(e.target.value))} className="text-sm border border-slate-200 rounded-xl px-3 py-1.5 bg-white text-slate-700">{fyList.map(y => <option key={y} value={y}>{T.fyLabel(y)} · Apr {y} to Mar {y + 1}</option>)}</select>
      </div>

      {(wd.pendingWeeks.length > 0 || wd.pendingGeneral.length > 0 || wd.toReview.length > 0) && (
        <button type="button" onClick={() => nav('/staffworksummary')} className="w-full text-left mb-3 rounded-2xl border border-red-200 bg-red-50/70 px-4 py-2.5 flex items-center gap-3 hover:bg-red-50 transition">
          <span className="w-8 h-8 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0"><Ico n="doc" className="w-4 h-4" /></span>
          <div className="min-w-0 text-sm text-slate-700">
            {wd.pendingWeeks.length > 0 && <div><span className="font-semibold text-red-600 animate-pulse">Pending work report</span> for {wd.pendingWeeks.map(w => T.workWeekLabel(w)).slice(0, 2).join(', ')}{wd.pendingWeeks.length > 2 ? ` and ${wd.pendingWeeks.length - 2} more` : ''}. Update it for your assigned clients.</div>}
            {wd.pendingGeneral.length > 0 && <div><span className="font-semibold text-red-600 animate-pulse">Pending general work report</span> for {wd.pendingGeneral.map(w => T.workWeekLabel(w)).slice(0, 2).join(', ')}.</div>}
            {wd.toReview.length > 0 && <div className="text-xs text-slate-500">{wd.toReview.length} teammate report{wd.toReview.length === 1 ? ' is' : 's are'} waiting for your review.</div>}
          </div>
          <span className="ml-auto text-xs font-medium text-brand-600 shrink-0">Open</span>
        </button>)}
      <div className="grid grid-cols-2 xl:grid-cols-3 gap-3 mb-4">
        <Kpi i={0} icon="building" tone="brand" label="Active clients" value={active.length} sub={`${clients.length} in all · ${statusCount('Onboarding')} onboarding`} onClick={() => nav('/staffclients')} />
        <Kpi i={1} icon="users" tone={fill >= 95 ? 'green' : fill >= 80 ? 'amber' : 'red'} label="People deployed" value={`${dep} / ${req}`} sub={req ? `${Math.round(fill)}% of the contract need` : 'No requirement set'} visual={<Ring pct={fill} color={fill >= 95 ? C.green : fill >= 80 ? C.amber : C.red} />} onClick={() => nav('/staffdeployment')} />
        <Kpi i={2} icon="clipboard" tone={openOver ? 'amber' : 'violet'} label="Positions to fill" value={openPos} sub={`${live.length} openings · ${openOver} overdue`} onClick={() => nav('/staffhiring')} />
        {showBilling ? <>
          <Kpi i={3} icon="money" tone="green" label="Billed this year" value={short(billedFY)} sub={`${short(recvFY)} received`} visual={<Spark values={billedBy.slice(0, Math.max(2, months.filter(m => m <= month).length))} color={C.green} />} onClick={() => nav('/staffbilling')} />
          <Kpi i={4} icon="receipt" tone={overdueAmt ? 'red' : 'amber'} label="Outstanding" value={short(outstanding)} sub={overdueAmt ? `${short(overdueAmt)} overdue` : 'Nothing overdue'} onClick={() => nav('/staffbilling')} />
        </> : <><Kpi i={3} icon="calendar" tone="brand" label="Visits this month" value={monthVisits.filter(v => v.status === 'Completed').length + ' / ' + monthVisits.filter(v => v.status === 'Planned' || v.status === 'Completed').length} sub="Completed / planned" onClick={() => nav('/staffvisits')} /><Kpi i={4} icon="shield" tone="violet" label="Filings mailed" value={`${statStages[4].n} / ${active.length}`} sub={T.monthLabel(prev)} onClick={() => nav('/staffpayrolls')} /></>}
        <Kpi i={5} icon="eye" tone={happyPct >= 70 ? 'green' : 'amber'} label="Clients rated Green" value={`${happyPct}%`} sub={`${hc('Green')} green · ${hc('Amber')} amber · ${hc('Red')} red`} visual={<Ring pct={happyPct} color={C.green} />} onClick={() => nav('/staffvisits')} />
      </div>

      <Card title="Insights" sub="What needs your attention, worked out from the data" icon="flag" className="mb-4">
        {ins.length ? <div className="grid md:grid-cols-2 gap-2">{ins.slice(0, 8).map((x, i) => <button key={i} type="button" onClick={() => x.to && nav(x.to)} className={`text-left flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-snug hover:shadow-sm transition ${IC[x.tone][1]}`}><span className={`w-2 h-2 rounded-full mt-1 shrink-0 ${IC[x.tone][0]}`} /><span className="flex-1">{x.text}</span><span className="text-slate-400">›</span></button>)}</div> : <div className="text-xs text-slate-400 py-4 text-center">Nothing to flag yet. Insights appear once clients, counts and visits are entered.</div>}
      </Card>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        {showBilling && <Card className="lg:col-span-2" title="Billed vs received" sub={`${T.fyLabel(fy)}, by month`} icon="money" right={<span className="text-xs text-slate-500">Collected <b className="text-slate-800">{Math.round(collectionPct)}%</b></span>}>
          <Bars labels={months.map(m => T.monthLabel(m).slice(0, 3))} a={billedBy} b={recvBy} aName="Billed (by payroll month)" bName="Received (by date)" />
        </Card>}
        <Card title="Clients by status" icon="building" className={showBilling ? '' : 'lg:col-span-1'}>
          <Donut data={T.STAFF_STATUSES.map((s, i) => ({ label: s, value: statusCount(s), color: [C.amber, C.green, C.slate, C.red][i] || C.slate }))} center={clients.length} sub="clients" />
          <div className="mt-4 pt-3 border-t border-slate-100"><div className="text-[11px] text-slate-400 mb-1.5">Client health (latest visit)</div>
            <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">{[['Green', C.green], ['Amber', C.amber], ['Red', C.red]].map(([k, col]) => { const n = hc(k as string); return n ? <div key={k} style={{ width: `${n / Math.max(1, health.length) * 100}%`, background: col as string }} title={`${k}: ${n}`} /> : null; })}</div>
            <div className="text-[11px] text-slate-500 mt-1.5">{hNone > 0 ? `${hNone} not yet rated` : 'All clients rated'}</div></div>
        </Card>
        {!showBilling && <Card className="lg:col-span-2" title="Deployed headcount" sub={`${T.fyLabel(fy)}, month end`} icon="chart"><Area labels={months.map(m => T.monthLabel(m).slice(0, 3))} values={trend} /></Card>}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        {showBilling && <Card className="lg:col-span-2" title="Deployed headcount" sub={`${T.fyLabel(fy)}, month end, active clients`} icon="chart"><Area labels={months.map(m => T.monthLabel(m).slice(0, 3))} values={trend} /></Card>}
        <Card title="Biggest staffing gaps" sub="Deployed against required" icon="users" className={showBilling ? '' : 'lg:col-span-1'}>
          {gapRows.length ? gapRows.map(x => <HBar key={x.c.id} label={x.c.name} value={x.d} max={x.r} color={x.d >= x.r ? C.green : x.d / x.r >= .8 ? C.amber : C.red} right={`${x.d} / ${x.r}`} />) : <div className="text-xs text-slate-400 py-6 text-center">Add departments and required numbers on the Clients page.</div>}
        </Card>
        {!showBilling && <Card title="Hiring pipeline" icon="clipboard"><div>{hiringStatuses.map(h => <HBar key={h.s} label={h.s} value={h.n} max={Math.max(1, ...hiringStatuses.map(x => x.n))} color={C.brand} right={h.n} />)}</div></Card>}
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        {showBilling && <Card title="Hiring pipeline" sub={`${openPos} positions still open`} icon="clipboard">
          {hiringStatuses.map(h => <HBar key={h.s} label={h.s} value={h.n} max={Math.max(1, ...hiringStatuses.map(x => x.n))} color={h.s === 'Filled' ? C.green : h.s === 'Cancelled' ? C.slate : C.brand} right={h.n} />)}
          <div className="text-[11px] text-slate-400 mt-2">Open positions average {avgOpen} days so far.</div>
        </Card>}
        {showBilling && <Card title="Money owed, by age" sub="Outstanding invoices" icon="receipt">
          {outstanding > 0 ? <>
            <div className="flex h-4 rounded-full overflow-hidden bg-slate-100 mb-3">{[[age.cur, C.brandL], [age.a, C.amber], [age.b, '#f97316'], [age.c, C.red], [age.d, '#991b1b']].map(([v, col], i) => v ? <div key={i} style={{ width: `${(v as number) / outstanding * 100}%`, background: col as string }} /> : null)}</div>
            {[['Not yet due', age.cur, C.brandL], ['1–30 days late', age.a, C.amber], ['31–60 days late', age.b, '#f97316'], ['61–90 days late', age.c, C.red], ['Over 90 days', age.d, '#991b1b']].map(([l, v, col]) => <div key={l as string} className="flex items-center gap-2 text-xs text-slate-600 py-0.5"><span className="w-2.5 h-2.5 rounded" style={{ background: col as string }} />{l}<span className="ml-auto tabular-nums font-medium text-slate-800">{inr(v as number)}</span></div>)}
          </> : <div className="text-xs text-slate-400 py-6 text-center">Nothing outstanding.</div>}
        </Card>}
        <Card title="Visits this month" sub={`${T.monthLabel(month)} · schedule ${T.planStage(plan)}`} icon="calendar">
          <div className="flex items-center gap-4"><Ring size={64} pct={monthVisits.length ? monthVisits.filter(v => v.status === 'Completed').length / monthVisits.filter(v => v.status !== 'Cancelled' && v.status !== 'Rescheduled').length * 100 || 0 : 0} color={C.brand} />
            <div className="text-xs text-slate-600 space-y-0.5"><div><b className="text-slate-900 text-base tabular-nums">{monthVisits.filter(v => v.status === 'Completed').length}</b> completed</div><div><b className="tabular-nums">{monthVisits.filter(v => v.status === 'Planned').length}</b> still to go</div><div><b className="tabular-nums">{missingVisit.length}</b> clients not scheduled</div></div></div>
          {missingVisit.length > 0 && <div className="mt-3 text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">Not scheduled: {missingVisit.slice(0, 4).map(c => c.name).join(', ')}{missingVisit.length > 4 ? '…' : ''}</div>}
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-4">
        <Card title="Payroll this month" sub={`${T.monthLabel(month)} · steps done across ${active.length} clients`} icon="money">
          {T.PAY_STEPS.map((s, i) => <HBar key={s.id} label={`${i + 1}. ${s.title}`} value={payStepCounts[i].n} max={Math.max(1, active.length)} color={s.id === 'salary' ? C.green : C.brand} right={`${payStepCounts[i].n} / ${active.length}`} />)}
        </Card>
        <Card title="Statutory filing" sub={`${T.monthLabel(prev)} · due ${fmtDate(sd.due)}`} icon="shield" right={statLate ? <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-100 text-red-700">{statLate} late</span> : null}>
          <div className="flex items-end gap-2 h-28 mb-2">{statStages.map((x, i) => { const mx = Math.max(1, ...statStages.map(y => y.n)); return <div key={x.k} className="flex-1 flex flex-col items-center justify-end h-full"><div className="text-xs font-medium text-slate-700 mb-1 tabular-nums">{x.n}</div><div className="w-full rounded-t-lg transition-all duration-700" style={{ height: `${Math.max(4, x.n / mx * 84)}%`, background: [C.amber, C.violet, C.violet, C.brand, C.green][i], opacity: x.n ? 1 : .25 }} /></div>; })}</div>
          <div className="flex gap-2 text-[10px] text-slate-400 text-center">{['Preparing', 'In-charge', 'L1', 'Approved', 'Mailed'].map(t => <div key={t} className="flex-1">{t}</div>)}</div>
        </Card>
        <Card title="Contract renewals" sub="Next 90 days" icon="calendar">
          {(() => { const r = active.filter(c => c.contractEnd && T.daysBetween(today, c.contractEnd) <= 90).sort((a, b) => String(a.contractEnd).localeCompare(String(b.contractEnd))); return r.length ? r.slice(0, 6).map(c => { const dd = T.daysBetween(today, c.contractEnd); return <div key={c.id} className="flex items-center gap-2 py-1.5 border-b border-slate-100 last:border-0 text-xs"><span className={`w-1.5 h-6 rounded-full ${dd < 0 ? 'bg-red-500' : dd <= 30 ? 'bg-red-300' : dd <= 60 ? 'bg-amber-400' : 'bg-brand-300'}`} /><div className="min-w-0 flex-1"><div className="text-slate-700 truncate">{c.name}</div><div className="text-[10px] text-slate-400">{fmtDate(c.contractEnd)}</div></div><span className={`tabular-nums ${dd < 0 ? 'text-red-600' : 'text-slate-500'}`}>{dd < 0 ? `${-dd}d ago` : `${dd}d`}</span></div>; }) : <div className="text-xs text-slate-400 py-6 text-center">No contracts ending in the next 90 days.</div>; })()}
        </Card>
      </div>

      {showMargin && <Card title="Our fee (margin)" sub={`${T.fyLabel(fy)} · visible to L1 and Accounts only`} icon="chart" right={<span className="text-xs text-slate-500">{inr(feeFY)} · {billedFY ? (feeFY / billedFY * 100).toFixed(1) : '0'}% of billing</span>}>
        {Object.keys(feeBy).length ? <div className="grid md:grid-cols-2 gap-x-8">{Object.entries(feeBy).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, v]) => <HBar key={id} label={cn(id)} value={v} max={Math.max(...Object.values(feeBy))} color={C.violet} right={inr(v)} />)}</div> : <div className="text-xs text-slate-400 py-4 text-center">No invoices with a fee in this year.</div>}
      </Card>}
    </div>
  );
}
