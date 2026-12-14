import React from 'react';
import { useNavigate } from 'react-router-dom';
import * as S from '../../shared';
import * as C from '../../crm';
import { MiniTiles, Pill, fmtMoney, fmtDate, useStore, useLeadSync } from './CrmKit';

const dayDiff = (a: string, b: string) => Math.round((+new Date(a) - +new Date(b)) / 86400000);

function Bars({ rows, tone = 'bg-brand-400', fmt }: { rows: { l: string; v: number; sub?: string; tone?: string }[]; tone?: string; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map(r => r.v));
  if (!rows.length || rows.every(r => !r.v)) return <div className="text-xs text-slate-400 py-6 text-center">Nothing to show yet.</div>;
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={r.l}>
          <div className="flex justify-between text-xs mb-0.5"><span className="text-slate-600 truncate pr-2">{r.l}</span><span className="text-slate-500 tabular-nums whitespace-nowrap">{fmt ? fmt(r.v) : r.v}{r.sub ? ` · ${r.sub}` : ''}</span></div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className={`h-full rounded-full ${r.tone || tone}`} style={{ width: `${Math.max(r.v ? 3 : 0, (r.v / max) * 100)}%`, transition: 'width .6s cubic-bezier(.2,.8,.2,1)', transitionDelay: `${i * 40}ms` }} /></div>
        </div>
      ))}
    </div>
  );
}
const Panel = ({ title, sub, children, i = 0 }: { title: string; sub?: string; children: React.ReactNode; i?: number }) => (
  <S.Card className="p-4" style={{ animation: `dash-rise .5s ${i * 70}ms both cubic-bezier(.2,.8,.2,1)` } as any}>
    <div className="mb-3"><div className="text-sm font-semibold text-slate-800">{title}</div>{sub && <div className="text-xs text-slate-400">{sub}</div>}</div>{children}
  </S.Card>
);

export default function CrmDashboard() {
  const navigate = useNavigate();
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

  const upcoming = C.calendarEvents({ events, opps: allOpps, proposals: allProposals, mous: allMous }).filter(e => e.date && e.date >= today && dayDiff(e.date, today) <= 14).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const dealStages = C.OPP_STAGES.filter(s => s !== 'Lost').map(s => { const l = opps.filter(o => o.stage === s); return { l: s, v: sum(l), sub: `${l.length} deal${l.length === 1 ? '' : 's'}` }; });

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
        { l: 'Won value', v: fmtMoney(sum(won)), bar: 'bg-emerald-400', sub: `${won.length} won${closed ? ` · win rate ${Math.round(won.length / closed * 100)}%` : ''}` },
      ]} />
      <div className="grid lg:grid-cols-2 gap-3">
        <Panel i={0} title="Lead stages" sub="Where your leads stand today"><Bars rows={C.LEAD_STAGES.map(s => ({ l: s, v: leads.filter(l => l.stage === s).length, tone: s === 'Lost' ? 'bg-red-300' : s === 'Qualified' ? 'bg-emerald-400' : 'bg-blue-300' }))} /></Panel>
        <Panel i={1} title="Deal value by stage" sub="Monthly fee × months for each deal"><Bars rows={dealStages} fmt={fmtMoney} tone="bg-violet-400" /></Panel>
        <Panel i={2} title="Leads by source"><Bars rows={count(leads, 'source').slice(0, 8)} /></Panel>
        <Panel i={3} title="Leads by location"><Bars rows={count(leads, 'location').slice(0, 8)} tone="bg-amber-400" /></Panel>
        <Panel i={4} title="Needs attention" sub={attention.length ? `${attention.length} item${attention.length === 1 ? '' : 's'}` : undefined}>
          {!attention.length ? <div className="text-xs text-slate-400 py-6 text-center">All clear.</div> : (
            <div className="space-y-1 max-h-72 overflow-y-auto">{attention.slice(0, 12).map((a, i) => <button key={i} onClick={() => navigate(a.go)} className={`block w-full text-left text-sm rounded-lg px-2.5 py-1.5 hover:bg-slate-50 ${a.tone}`}>{a.text}</button>)}</div>)}
        </Panel>
        <Panel i={5} title="Coming up (next 14 days)" sub="From the CRM calendar">
          {!upcoming.length ? <div className="text-xs text-slate-400 py-6 text-center">Nothing scheduled.</div> : (
            <div className="space-y-1">{upcoming.map(e => <button key={e.id} onClick={() => navigate('/crmcalendar')} className="flex w-full items-center gap-3 text-left text-sm rounded-lg px-2.5 py-1.5 hover:bg-slate-50"><span className="text-xs text-slate-400 w-16 shrink-0 tabular-nums">{fmtDate(e.date)}</span><span className="flex-1 truncate text-slate-700">{e.title}</span><span className="text-[11px] text-slate-400">{e.type}</span></button>)}</div>)}
        </Panel>
        <Panel i={6} title="Documents" sub="Proposals and MoUs">
          <div className="grid grid-cols-2 gap-2 text-center">
            {[['Proposals out', proposals.filter(p => p.status === 'Sent' || p.status === 'Negotiating').length], ['Proposals accepted', proposals.filter(p => p.status === 'Accepted').length], ['MoUs out for signature', mous.filter(m => m.status === 'Sent' || m.status === 'Negotiating').length], ['MoUs signed', mous.filter(m => m.status === 'Signed').length]].map(([l, v]) => (
              <div key={l as string} className="rounded-lg bg-slate-50 py-2.5"><div className="text-lg font-semibold text-slate-800">{v}</div><div className="text-[11px] text-slate-500">{l}</div></div>))}
          </div>
        </Panel>
        <Panel i={7} title="Latest deals">
          {!opps.length ? <div className="text-xs text-slate-400 py-6 text-center">No deals yet.</div> : (
            <div className="space-y-1">{[...opps].sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''))).slice(0, 6).map(o => <button key={o.id} onClick={() => navigate('/crmopps')} className="flex w-full items-center gap-3 text-left text-sm rounded-lg px-2.5 py-1.5 hover:bg-slate-50"><span className="flex-1 truncate text-slate-700">{o.name}</span><span className="text-xs text-slate-400 tabular-nums">{fmtMoney(C.dealValue(o))}</span><Pill v={o.stage} /></button>)}</div>)}
        </Panel>
      </div>
    </div>
  );
}
