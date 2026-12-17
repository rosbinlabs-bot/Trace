import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import * as P from '../../products';
import { crmReminders, missingKeyAccounts } from '../../crmReminders';
import { MiniTiles, Pill, fmtMoney, fmtDate, useStore, useLeadSync } from './CrmKit';

const dayDiff = (a: string, b: string) => Math.round((+new Date(a) - +new Date(b)) / 86400000);
// One calm blue family plus greys, to match the other CRM pages.
const PALETTE = ['#3b5bdb', '#5b8bff', '#8eb2ff', '#bcd1ff', '#64748b', '#94a3b8', '#cbd5e1', '#e2e8f0'];
const DOT: Record<string, string> = { 'text-emerald-700': 'bg-emerald-400', 'text-amber-700': 'bg-amber-400', 'text-violet-700': 'bg-brand-400', 'text-red-600': 'bg-red-400', 'text-slate-600': 'bg-slate-300' };
const TYPE_DOT: Record<string, string> = { 'Follow-up': 'bg-blue-500', Meeting: 'bg-violet-500', 'Proposal due': 'bg-amber-500', 'MoU signing': 'bg-emerald-500', 'Deal close': 'bg-slate-500', Other: 'bg-slate-400' };

// ---- small visual pieces (plain SVG / CSS, no chart library) ----
function Donut({ rows, centre }: { rows: { l: string; v: number }[]; centre: string }) {
  const total = rows.reduce((a, r) => a + r.v, 0);
  if (!total) return <div className="text-xs text-slate-400 py-8 text-center">Nothing to show yet.</div>;
  const R = 42, CIR = 2 * Math.PI * R; let acc = 0;
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0 -rotate-90">
        <circle cx="60" cy="60" r={R} fill="none" stroke="currentColor" className="text-slate-100" strokeWidth="14" />
        {rows.map((r, i) => { const len = (r.v / total) * CIR; const el = <circle key={r.l} cx="60" cy="60" r={R} fill="none" stroke={PALETTE[i % PALETTE.length]} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 1.5)} ${CIR}`} strokeDashoffset={-acc} style={{ transition: 'stroke-dasharray .7s' }} />; acc += len; return el; })}
        <g className="rotate-90" style={{ transformOrigin: '60px 60px' }}><text x="60" y="58" textAnchor="middle" className="fill-slate-800" fontSize="20" fontWeight="600">{total}</text><text x="60" y="73" textAnchor="middle" className="fill-slate-400" fontSize="8">{centre}</text></g>
      </svg>
      <div className="min-w-0 flex-1 space-y-1.5">
        {rows.map((r, i) => <div key={r.l} className="flex items-center gap-2 text-xs"><span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: PALETTE[i % PALETTE.length] }} /><span className="text-slate-600 truncate flex-1">{r.l}</span><span className="text-slate-500 tabular-nums">{r.v}</span><span className="text-slate-300 tabular-nums w-9 text-right">{Math.round(r.v / total * 100)}%</span></div>)}
      </div>
    </div>
  );
}
function Funnel({ rows }: { rows: { l: string; v: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={r.l} className="flex items-center gap-3">
          <div className="w-28 text-xs text-slate-500 text-right shrink-0">{r.l}</div>
          <div className="flex-1 flex justify-center"><div className="h-7 rounded-md flex items-center justify-center text-xs font-medium text-white" style={{ width: `${Math.max(12, (r.v / max) * 100)}%`, background: r.color, transition: 'width .7s cubic-bezier(.2,.8,.2,1)', transitionDelay: `${i * 70}ms` }}>{r.v}</div></div>
        </div>
      ))}
    </div>
  );
}
function Columns({ rows }: { rows: { l: string; v: number; sub: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  if (rows.every(r => !r.v)) return <div className="text-xs text-slate-400 py-8 text-center">No deals yet.</div>;
  return (
    <div className="flex items-end gap-2 h-44">
      {rows.map((r, i) => (
        <div key={r.l} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
          <div className="text-[10px] text-slate-500 mb-1 tabular-nums whitespace-nowrap">{r.v ? fmtMoney(r.v) : ''}</div>
          <div className="w-full rounded-t-lg" style={{ height: `${r.v ? Math.max(6, (r.v / max) * 100) : 2}%`, background: '#5b8bff', transition: 'height .7s cubic-bezier(.2,.8,.2,1)', transitionDelay: `${i * 60}ms` }} />
          <div className="text-[10px] text-slate-600 mt-1.5 truncate w-full text-center">{r.l}</div><div className="text-[9px] text-slate-400">{r.sub}</div>
        </div>
      ))}
    </div>
  );
}
function HeatRows({ rows }: { rows: { l: string; v: number }[] }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  if (!rows.length) return <div className="text-xs text-slate-400 py-6 text-center">Nothing to show yet.</div>;
  return <div className="flex flex-wrap gap-2">{rows.map(r => <span key={r.l} className="inline-flex items-center gap-2 rounded-full pl-3 pr-1.5 py-1 text-xs text-slate-700 border border-slate-200" style={{ background: `rgba(59,91,219,${0.04 + (r.v / max) * 0.16})` }}>{r.l}<span className="bg-white/80 text-slate-600 rounded-full px-1.5 tabular-nums">{r.v}</span></span>)}</div>;
}
const Panel = ({ title, sub, children, i = 0, right, className = '' }: { title: string; sub?: string; children: React.ReactNode; i?: number; right?: React.ReactNode; className?: string }) => (
  <S.Card className={`p-4 ${className}`} style={{ animation: `dash-rise .5s ${i * 70}ms both cubic-bezier(.2,.8,.2,1)` } as any}>
    <div className="flex items-start justify-between mb-3"><div><div className="text-sm font-semibold text-slate-800">{title}</div>{sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}</div>{right}</div>{children}
  </S.Card>
);
export default function CrmDashboard() {
  const navigate = useNavigate();
  const { profile: meProfile, email: myEmail } = React.useContext(S.CurrentUserContext) as any;
  const { admin: adminData } = React.useContext(S.AdminDataContext) as any;
  useLeadSync();
  const allLeads = useStore(C.CRM_KEYS.leads).list, allOpps = useStore(C.CRM_KEYS.opps).list, allProposals = useStore(C.CRM_KEYS.proposals).list, allMous = useStore(C.CRM_KEYS.mous).list, events = useStore(C.CRM_KEYS.events).list;
  const [funnelView, setFunnelView] = React.useState<'total' | 'now'>('total');
  const [month, setMonth] = React.useState('');   // '' = all time, else 'YYYY-MM'
  const monthOf = (r: any) => String(r.createdAt || '').slice(0, 7);
  const months = React.useMemo(() => {
    const now = S.TODAY_ISO.slice(0, 7);
    const all = [...allLeads, ...allOpps, ...allProposals, ...allMous].map(monthOf).filter(Boolean).concat(now);
    const first = all.sort()[0]; const out: string[] = [];
    let [y, m] = first.split('-').map(Number);
    while (`${y}-${String(m).padStart(2, '0')}` <= now) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
    return out.reverse();
  }, [allLeads, allOpps, allProposals, allMous]);
  const label = (ym: string) => new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const inM = (r: any) => !month || monthOf(r) === month;
  const leads = allLeads.filter(inM), opps = allOpps.filter(inM), proposals = allProposals.filter(inM), mous = allMous.filter(inM);
  const { projects } = React.useContext(S.ProjectsDataContext) as any;
  const today = S.TODAY_ISO;
  const hasProject = (o: any) => o.projectId && (projects || []).some((p: any) => p.id === o.projectId);

  const open = opps.filter(C.openOpp), mouDeals = opps.filter(o => o.stage === 'MoU'), won = opps.filter(o => o.stage === 'Won'), lost = opps.filter(o => o.stage === 'Lost');
  const qualified = leads.filter(l => l.stage === 'Qualified').length;
  const closed = won.length + lost.length;
  const sum = (l: any[]) => l.reduce((a, o) => a + C.dealValue(o), 0);

  const count = (arr: any[], k: string) => { const m: Record<string, number> = {}; arr.forEach(x => { const v = (x[k] || '').toString().trim() || 'Not set'; m[v] = (m[v] || 0) + 1; }); return Object.entries(m).map(([l, v]) => ({ l, v })).sort((a, b) => b.v - a.v); };
  const attention: { text: string; go: string; tone: string }[] = [];
  allOpps.filter(o => o.stage === 'Won').filter(o => !hasProject(o) && !o.staffClientId && !((Array.isArray(adminData?.products) ? adminData.products : []).some((p: any) => p.id === o.productId && (p.kind === 'Staffing' || P.productDept(p) !== 'PMS')))).forEach(o => attention.push({ text: `${o.name} is Won but not pushed to onboarding`, go: '/crmopps', tone: 'text-emerald-700' }));
  allProposals.filter(p => p.status === 'Sent' && p.sentOn && dayDiff(today, p.sentOn) >= 7).forEach(p => attention.push({ text: `Proposal "${p.title}" sent ${dayDiff(today, p.sentOn)} days ago, no reply yet`, go: '/crmproposals', tone: 'text-amber-700' }));
  allMous.filter(m => m.status === 'Sent' || m.status === 'Negotiating').forEach(m => attention.push({ text: `MoU ${m.mouNo} is waiting for signature`, go: '/crmmous', tone: 'text-violet-700' }));
  allOpps.filter(C.openOpp).filter(o => o.expectedClose && o.expectedClose < today).forEach(o => attention.push({ text: `${o.name} passed its expected close date (${fmtDate(o.expectedClose)})`, go: '/crmopps', tone: 'text-red-600' }));
  allLeads.filter(l => (l.stage === 'New' || l.stage === 'Contacted') && l.createdAt && dayDiff(today, l.createdAt) >= 14).forEach(l => attention.push({ text: `Lead ${l.name} has been ${l.stage.toLowerCase()} for ${dayDiff(today, l.createdAt)} days`, go: '/crmleads', tone: 'text-slate-600' }));

  // Reminders: Delivery Status due, key account manager missing, MoU renewals (also shown in a pop-up at sign-in).
  crmReminders(adminData, myEmail).forEach(r => attention.unshift({ text: `${r.text} · ${r.overdue ? 'overdue since' : 'due'} ${fmtDate(r.due)}`, go: r.go, tone: r.overdue ? 'text-red-600' : 'text-amber-700' }));
  const noKey = missingKeyAccounts(adminData);
  const upcoming = C.calendarEvents({ events, opps: allOpps, proposals: allProposals, mous: allMous }).filter(e => e.date && e.date >= today && dayDiff(e.date, today) <= 14 && (!e.own || S.crmEventStatus(e) === 'Upcoming')).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const dealStages = C.OPP_STAGES.filter(s => s !== 'Lost' && s !== 'Future prospects').map(s => { const l = opps.filter(o => o.stage === s); return { l: s, v: sum(l), sub: `${l.length} deal${l.length === 1 ? '' : 's'}` }; });

  const sourceRows = count(leads, 'source').slice(0, 7);
  // Reached MoU = the deal is at MoU stage, or has an MoU on record. A deal moved straight to Won did not go through MoU.
  const reachedMou = opps.filter(o => o.stage === 'MoU' || allMous.some(m => m.oppId === o.id)).length;

  return (
    <div className="page-crm">
      <div className="flex items-start justify-between gap-3 mb-3">
        <S.SectionTitle sub={month ? `Showing records added in ${label(month)}. Needs attention and Coming up are always live.` : 'A quick read on leads, deals, documents and what needs your attention.'}>CRM Dashboard</S.SectionTitle>
        <select value={month} onChange={e => setMonth(e.target.value)} className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-700 outline-none focus:border-brand-400 shrink-0">
          <option value="">All time</option>
          {months.map(m => <option key={m} value={m}>{label(m)}</option>)}
        </select>
      </div>
      <MiniTiles tiles={[
        { l: 'Leads', v: String(leads.length), bar: 'bg-slate-300', sub: `${qualified} qualified${leads.length ? ` (${Math.round(qualified / leads.length * 100)}%)` : ''}` },
        { l: 'Open deals', v: String(open.length), bar: 'bg-blue-400', sub: `Total value ${fmtMoney(sum(open))}` },
        { l: 'MoU value', v: fmtMoney(sum(mouDeals)), bar: 'bg-violet-400', sub: `${mouDeals.length} deal(s) at MoU stage` },
        { l: 'Won deals', v: String(won.length), bar: 'bg-emerald-500', sub: closed ? `Win rate ${Math.round(won.length / closed * 100)}%` : 'No closed deals yet' },
        { l: 'Won value', v: fmtMoney(sum(won)), bar: 'bg-emerald-400', sub: `${won.length} won` },
        { l: 'Missing key accounts', v: String(noKey.length), bar: noKey.length ? 'bg-red-400' : 'bg-slate-300', sub: noKey.length ? noKey.slice(0, 4).map(c => c.name).join(', ') : 'Every won client has one' },
      ]} />

      <div className="grid lg:grid-cols-5 gap-3 mb-3">
        <Panel i={0} className="lg:col-span-3" title="Sales funnel" sub={funnelView === 'total' ? 'Cumulative: everything that reached each step' : 'Where things stand right now'}
          right={<div className="flex rounded-lg border border-slate-200 overflow-hidden text-[11px]">{([['total', 'Cumulative'], ['now', 'Right now']] as const).map(([k, t]) => <button key={k} onClick={() => setFunnelView(k)} className={`px-2.5 py-1 ${funnelView === k ? 'bg-slate-800 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>{t}</button>)}</div>}>
          <Funnel rows={funnelView === 'total' ? [
            { l: 'Leads', v: leads.length, color: '#8eb2ff' }, { l: 'Qualified', v: qualified, color: '#5b8bff' }, { l: 'Deals', v: opps.length, color: '#3b5bdb' }, { l: 'Reached MoU', v: reachedMou, color: '#324bbd' }, { l: 'Won', v: won.length, color: '#28399a' }] : [
            { l: 'Open leads', v: leads.filter(l => l.stage === 'New' || l.stage === 'Contacted').length, color: '#8eb2ff' }, { l: 'Deals in progress', v: open.filter(o => o.stage !== 'MoU').length, color: '#3b5bdb' }, { l: 'At MoU', v: mouDeals.length, color: '#324bbd' }, { l: 'Won', v: won.length, color: '#28399a' }]} />
        </Panel>
        <Panel i={1} className="lg:col-span-2" title="Lead stages" sub="Where your leads stand today"><Donut centre="leads" rows={C.LEAD_STAGES.map(s => ({ l: s, v: leads.filter(l => l.stage === s).length })).filter(r => r.v).map(r => ({ ...r }))} /></Panel>
      </div>

      <div className="grid lg:grid-cols-5 gap-3 mb-3">
        <Panel i={2} className="lg:col-span-3" title="Deal value by stage" sub="Monthly fee × months for each deal"><Columns rows={dealStages} /></Panel>
        <Panel i={3} className="lg:col-span-2" title="Leads by source"><Donut centre="by source" rows={sourceRows} /></Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-3 mb-3">
        <Panel i={4} title="Needs attention" sub={attention.length ? `${attention.length} item${attention.length === 1 ? '' : 's'}` : undefined}>
          {!attention.length ? <div className="text-center py-8"><div className="text-2xl">✓</div><div className="text-xs text-slate-400 mt-1">All clear.</div></div> : (
            <div className="space-y-0.5 max-h-72 overflow-y-auto -mx-1.5">{attention.slice(0, 12).map((a, i) => (
              <button key={i} onClick={() => navigate(a.go)} className="flex w-full items-start gap-2.5 text-left text-[13px] rounded-lg px-2 py-2 hover:bg-slate-50 text-slate-700"><span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${DOT[a.tone] || 'bg-slate-400'}`} /><span>{a.text}</span></button>))}</div>)}
        </Panel>
        <Panel i={5} title="Coming up" sub="Next 14 days from the CRM calendar" right={<button onClick={() => navigate('/crmcalendar')} className="text-xs text-brand-600 hover:underline">Open calendar</button>}>
          {!upcoming.length ? <div className="text-xs text-slate-400 py-8 text-center">Nothing scheduled.</div> : (
            <div className="space-y-1.5 max-h-72 overflow-y-auto -mx-1.5">{upcoming.map(e => { const d = new Date(e.date + 'T00:00:00'); return (
              <button key={e.id} onClick={() => navigate('/crmcalendar')} className="flex w-full items-center gap-3 text-left rounded-xl px-2 py-1.5 hover:bg-slate-50">
                <span className="w-11 shrink-0 rounded-lg bg-slate-100 text-center py-1"><span className="block text-[9px] uppercase text-slate-400 leading-none">{d.toLocaleDateString('en-GB', { month: 'short' })}</span><span className="block text-base font-semibold text-slate-700 leading-tight">{d.getDate()}</span></span>
                <span className="min-w-0 flex-1"><span className="block text-[13px] text-slate-800 truncate">{e.title}</span><span className="flex items-center gap-1.5 text-[11px] text-slate-400"><span className={`w-1.5 h-1.5 rounded-full ${TYPE_DOT[e.type] || 'bg-slate-400'}`} />{e.type}{S.crmEventTimeText(e) ? ` · ${S.crmEventTimeText(e)}` : ''}</span></span>
              </button>); })}</div>)}
        </Panel>
        <Panel i={6} title="Documents" sub="Proposals and MoUs">
          <div className="grid grid-cols-2 gap-2.5">
            {[['Proposals out', proposals.filter(p => p.status === 'Sent' || p.status === 'Negotiating').length], ['Proposals accepted', proposals.filter(p => p.status === 'Accepted').length], ['MoUs out for signature', mous.filter(m => m.status === 'Sent' || m.status === 'Negotiating').length], ['MoUs signed', mous.filter(m => m.status === 'Signed').length]].map(([l, v]) => (
              <div key={l as string} className="rounded-lg bg-slate-50 py-2.5 text-center"><div className="text-lg font-semibold text-slate-800 tabular-nums">{v}</div><div className="text-[11px] text-slate-500">{l}</div></div>))}
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-5 gap-3">
        <Panel i={7} className="lg:col-span-2" title="Leads by location"><HeatRows rows={count(leads, 'location').slice(0, 14)} /></Panel>
        <Panel i={8} className="lg:col-span-3" title="Latest deals" right={<button onClick={() => navigate('/crmopps')} className="text-xs text-brand-600 hover:underline">All deals</button>}>
          {!opps.length ? <div className="text-xs text-slate-400 py-6 text-center">No deals yet.</div> : (
            <div className="grid sm:grid-cols-2 gap-2">{[...opps].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))).slice(0, 6).map(o => (
              <button key={o.id} onClick={() => navigate('/crmopps')} className="text-left rounded-xl border border-slate-100 hover:border-brand-300 hover:shadow-sm transition-all px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2"><span className="text-[13px] font-medium text-slate-800 truncate">{o.name}</span><Pill v={o.stage} /></div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1"><span className="truncate">{o.company || '—'}</span><span className="tabular-nums text-slate-600">{fmtMoney(C.dealValue(o))}</span></div>
              </button>))}</div>)}
        </Panel>
      </div>
    </div>
  );
}
