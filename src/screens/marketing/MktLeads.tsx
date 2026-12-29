import React from 'react';
import * as D from '../../mktData';
import { Hero, Stat, Panel, Segments, BrandPick, NoBrand, Problem, Nothing, SortTable, useMkt, brandName, day, type Col } from './MktParts';

const SOURCE: Record<string, string> = { ad_form: 'Ad form', whatsapp: 'WhatsApp' };
type Lead = { id: string; brand: string; source: string; name: string; phone: string; email: string; details: any; received_at: string; crm_lead_id: string | null };

export default function MktLeads() {
  const { mine } = useMkt('leads');
  const [brand, setBrand] = React.useState('all');
  const [source, setSource] = React.useState('all');
  const [find, setFind] = React.useState('');
  const leads = D.useLoad(() => D.rows<Lead>('mkt_leads', q => q.order('received_at', { ascending: false })), 60000);
  if (!mine.length) return <NoBrand />;
  const brands = mine.includes(brand) ? [brand] : mine;
  const all = (leads.data || []).filter(l => brands.includes(l.brand));
  const want = find.trim().toLowerCase();
  const shown = all.filter(l => (source === 'all' || l.source === source) && (!want || [l.name, l.phone, l.email, l.details?.company].join(' ').toLowerCase().includes(want)));
  const week = Date.now() - 7 * 86400000;
  const cols: Col<Lead>[] = [
    { key: 'received_at', label: 'Received', value: l => l.received_at, show: l => day(l.received_at.slice(0, 10)) },
    { key: 'name', label: 'Name', value: l => l.name || '', show: l => <span className="flex flex-col"><b className="text-slate-800">{l.name || 'No name'}</b><span className="text-slate-400">{l.details?.company}</span></span> },
    { key: 'phone', label: 'Phone', value: l => l.phone || '', show: l => l.phone ? <a className="text-indigo-600 hover:underline" href={`tel:${l.phone}`}>{l.phone}</a> : '—' },
    { key: 'email', label: 'Email', value: l => l.email || '', show: l => l.email || '—' },
    { key: 'brand', label: 'Brand', value: l => l.brand, show: l => brandName(l.brand) },
    { key: 'source', label: 'Came from', value: l => l.source, show: l => <span className="flex flex-col"><span>{SOURCE[l.source] || l.source}</span><span className="text-slate-400">{l.details?.campaign || l.details?.form}</span></span> },
    { key: 'crm', label: 'CRM', value: l => l.crm_lead_id || '', show: l => l.crm_lead_id ? <span className="rounded-full bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5">In CRM</span> : <span className="rounded-full bg-amber-50 text-amber-800 px-2 py-0.5">Not yet</span> },
  ];
  return (
    <div className="space-y-4">
      <Hero title="Leads from Meta" note="Ad form answers and new WhatsApp enquiries. Each one is added to CRM; the same phone number is not added twice.">
        <BrandPick mine={mine} value={brand} onChange={setBrand} />
      </Hero>
      {leads.error && <Problem>{leads.error}</Problem>}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="All leads" value={all.length} />
        <Stat i={1} label="Last 7 days" value={all.filter(l => Date.parse(l.received_at) >= week).length} />
        <Stat i={2} label="From WhatsApp" value={all.filter(l => l.source === 'whatsapp').length} />
      </div>
      <Panel title="Leads" sub={`${shown.length} shown`} right={<div className="flex flex-wrap gap-2">
        <input aria-label="Search leads" value={find} onChange={e => setFind(e.target.value)} placeholder="Search name or phone" className="text-xs rounded-xl border border-slate-200 px-3 py-2" />
        <Segments label="Source" value={source} onChange={setSource} options={[{ id: 'all', name: 'All' }, { id: 'ad_form', name: 'Ad form' }, { id: 'whatsapp', name: 'WhatsApp' }]} /></div>}>
        {!leads.loading && !all.length ? <Nothing title="No leads yet">They appear here when someone fills in an ad form or writes to the company WhatsApp number.</Nothing>
          : <SortTable cols={cols} rows={shown} start="received_at" limit={25} rowKey={l => l.id} empty="Nothing matches." />}
      </Panel>
    </div>);
}
