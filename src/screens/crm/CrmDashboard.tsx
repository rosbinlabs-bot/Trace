import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { Pill, fmtMoney, fmtDate, useStore, useLeadSync } from './CrmKit';

const dayDiff = (a: string, b: string) => Math.round((+new Date(a) - +new Date(b)) / 86400000);
const PALETTE = ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444', '#64748b'];
const DOT: Record<string, string> = { 'text-emerald-700': 'bg-emerald-500', 'text-amber-700': 'bg-amber-500', 'text-violet-700': 'bg-violet-500', 'text-red-600': 'bg-red-500', 'text-slate-600': 'bg-slate-400' };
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
          <div className="flex-1 flex justify-center"><div className="h-8 rounded-lg flex items-center justify-center text-xs font-semibold text-white shadow-sm" style={{ width: `${Math.max(12, (r.v / max) * 100)}%`, background: r.color, transition: 'width .7s cubic-bezier(.2,.8,.2,1)', transitionDelay: `${i * 70}ms` }}>{r.v}</div></div>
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
          <div className="w-full rounded-t-lg" style={{ height: `${r.v ? Math.max(6, (r.v / max) * 100) : 2}%`, background: `linear-gradient(180deg, ${PALETTE[(i + 5) % PALETTE.length]}, ${PALETTE[i % PALETTE.length]}cc)`, transition: 'height .7s cubic-bezier(.2,.8,.2,1)', transitionDelay: `${i * 60}ms` }} />
          <div className="text-[10px] text-slate-600 mt-1.5 truncate w-full text-center">{r.l}</div><div className="text-[9px] text-slate-400">{r.sub}</div>
        </div>
      ))}
    </div>
  );
}
function HeatRows({ rows }: { rows: { l: string; v: number }[] }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  if (!rows.length) return <div className="text-xs text-slate-400 py-6 text-center">Nothing to show yet.</div>;
  return <div className="flex flex-wrap gap-2">{rows.map(r => <span key={r.l} className="inline-flex items-center gap-2 rounded-full pl-3 pr-1.5 py-1 text-xs text-slate-700 border border-slate-200" style={{ background: `rgba(99,102,241,${0.05 + (r.v / max) * 0.22})` }}>{r.l}<span className="bg-white/80 text-slate-600 rounded-full px-1.5 tabular-nums">{r.v}</span></span>)}</div>;
}
const Panel = ({ title, sub, children, i = 0, right, className = '' }: { title: string; sub?: string; children: React.ReactNode; i?: number; right?: React.ReactNode; className?: string }) => (
  <S.Card className={`p-5 ${className}`} style={{ animation: `dash-rise .5s ${i * 70}ms both cubic-bezier(.2,.8,.2,1)` } as any}>
    <div className="flex items-start justify-between mb-4"><div><div className="text-sm font-semibold text-slate-800">{title}</div>{sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}</div>{right}</div>{children}
  </S.Card>
);
function Kpi({ label, value, sub, color, i }: { label: string; value: string; sub?: string; color: string; i: number }) {
  return (
    <S.Card className="p-4 relative overflow-hidden" style={{ animation: `dash-rise .5s ${i * 60}ms both cubic-bezier(.2,.8,.2,1)` } as any}>
      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full opacity-15" style={{ background: color }} />
      <div className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full" style={{ background: color }} />
      <div className="pl-2"><div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div><div className="text-2xl font-semibold text-slate-800 mt-1 tabular-nums">{value}</div>{sub && <div className="text-[11px] text-slate-400 mt-1">{sub}</div>}</div>
    </S.Card>
  );
}

export default function CrmDashboard() {
  const navigate = useNavigate();
  const { profile: meProfile } = React.useContext(S.CurrentUserContext) as any;
  useLeadSync();
  const allLeads = useStore(C.CRM_KEYS.leads).list, allOpps = useStore(C.CRM_KEYS.opps).list, allProposals = useStore(C.CRM_KEYS.proposals).list, allMous = useStore(C.CRM_KEYS.mous).list, events = useStore(C.CRM_KEYS.events).list;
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
  allOpps.filter(o => o.stage === 'Won').filter(o => !hasProject(o)).forEach(o => attention.push({ text: `${o.name} is Won but not pushed to onboarding`, go: '/crmopps', tone: 'text-emerald-700' }));
  allProposals.filter(p => p.status === 'Sent' && p.sentOn && dayDiff(today, p.sentOn) >= 7).forEach(p => attention.push({ text: `Proposal "${p.title}" sent ${dayDiff(today, p.sentOn)} days ago, no reply yet`, go: '/crmproposals', tone: 'text-amber-700' }));
  allMous.filter(m => m.status === 'Sent' || m.status === 'Negotiating').forEach(m => attention.push({ text: `MoU ${m.mouNo} is waiting for signature`, go: '/crmmous', tone: 'text-violet-700' }));
  allOpps.filter(C.openOpp).filter(o => o.expectedClose && o.expectedClose < today).forEach(o => attention.push({ text: `${o.name} passed its expected close date (${fmtDate(o.expectedClose)})`, go: '/crmopps', tone: 'text-red-600' }));
  allLeads.filter(l => (l.stage === 'New' || l.stage === 'Contacted') && l.createdAt && dayDiff(today, l.createdAt) >= 14).forEach(l => attention.push({ text: `Lead ${l.name} has been ${l.stage.toLowerCase()} for ${dayDiff(today, l.createdAt)} days`, go: '/crmleads', tone: 'text-slate-600' }));

  const upcoming = C.calendarEvents({ events, opps: allOpps, proposals: allProposals, mous: allMous }).filter(e => e.date && e.date >= today && dayDiff(e.date, today) <= 14 && (!e.own || S.crmEventStatus(e) === 'Upcoming')).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const dealStages = C.OPP_STAGES.filter(s => s !== 'Lost').map(s => { const l = opps.filter(o => o.stage === s); return { l: s, v: sum(l), sub: `${l.length} deal${l.length === 1 ? '' : 's'}` }; });

  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = String(meProfile?.name || '').split(' ')[0];
  const sourceRows = count(leads, 'source').slice(0, 7);
  const reachedMou = opps.filter(o => o.stage === 'MoU' || o.stage === 'Won').length;

  return (
    <div className="page-crm">
      <div className="rounded-2xl p-6 mb-4 text-white relative overflow-hidden shadow-lg" style={{ background: 'linear-gradient(120deg,#4338ca 0%,#6366f1 45%,#0ea5e9 100%)', animation: 'dash-rise .5s both' }}>
        <div className="absolute -right-10 -top-16 w-64 h-64 rounded-full bg-white/10" /><div className="absolute right-24 -bottom-20 w-48 h-48 rounded-full bg-white/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-sm text-white/80">{greet}{firstName ? `, ${firstName}` : ''}</div>
            <div className="text-xs text-white/60 mt-0.5">{month ? `Records added in ${label(month)}` : 'All time'} · needs attention and coming up are always live</div>
            <div className="mt-4 text-[11px] uppercase tracking-wider text-white/70">Open pipeline value</div>
            <div className="text-4xl font-semibold tabular-nums">{fmtMoney(sum(open))}</div>
            <div className="text-xs text-white/70 mt-1">{open.length} open deal{open.length === 1 ? '' : 's'} across {leads.length} lead{leads.length === 1 ? '' : 's'}</div>
          </div>
          <div className="flex flex-col items-end gap-3">
            <select value={month} onChange={e => setMonth(e.target.value)} className="text-sm rounded-lg px-3 py-2 bg-white/15 text-white border border-white/30 outline-none backdrop-blur [&>option]:text-slate-800">
              <option value="">All time</option>{months.map(m => <option key={m} value={m}>{label(m)}</option>)}
            </select>
            <div className="flex gap-2.5">
              {[['Won', fmtMoney(sum(won))], ['At MoU', fmtMoney(sum(mouDeals))], ['Win rate', closed ? `${Math.round(won.length / closed * 100)}%` : '–']].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-white/15 backdrop-blur px-3.5 py-2 text-right min-w-[78px]"><div className="text-[10px] uppercase tracking-wide text-white/70">{l}</div><div className="text-base font-semibold tabular-nums">{v}</div></div>))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <Kpi i={0} color="#6366f1" label="Leads" value={String(leads.length)} sub={`${qualified} qualified${leads.length ? ` (${Math.round(qualified / leads.length * 100)}%)` : ''}`} />
        <Kpi i={1} color="#0ea5e9" label="Open deals" value={String(open.length)} sub={`Total value ${fmtMoney(sum(open))}`} />
        <Kpi i={2} color="#8b5cf6" label="MoU value" value={fmtMoney(sum(mouDeals))} sub={`${mouDeals.length} deal(s) at MoU stage`} />
        <Kpi i={3} color="#10b981" label="Won value" value={fmtMoney(sum(won))} sub={`${won.length} won${closed ? ` · win rate ${Math.round(won.length / closed * 100)}%` : ''}`} />
      </div>

      <div className="grid lg:grid-cols-5 gap-3 mb-3">
        <Panel i={0} className="lg:col-span-3" title="Sales funnel" sub="From first contact to a won deal"><Funnel rows={[
          { l: 'Leads', v: leads.length, color: '#818cf8' }, { l: 'Qualified', v: qualified, color: '#6366f1' }, { l: 'Deals', v: opps.length, color: '#0ea5e9' }, { l: 'Reached MoU', v: reachedMou, color: '#8b5cf6' }, { l: 'Won', v: won.length, color: '#10b981' }]} /></Panel>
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
            {[['Proposals out', proposals.filter(p => p.status === 'Sent' || p.status === 'Negotiating').length, '#0ea5e9'], ['Proposals accepted', proposals.filter(p => p.status === 'Accepted').length, '#10b981'], ['MoUs out for signature', mous.filter(m => m.status === 'Sent' || m.status === 'Negotiating').length, '#8b5cf6'], ['MoUs signed', mous.filter(m => m.status === 'Signed').length, '#f59e0b']].map(([l, v, c]) => (
              <div key={l as string} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-3 relative overflow-hidden"><span className="absolute left-0 top-0 bottom-0 w-1" style={{ background: c as string }} /><div className="text-2xl font-semibold text-slate-800 tabular-nums">{v}</div><div className="text-[11px] text-slate-500 leading-tight mt-0.5">{l}</div></div>))}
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
