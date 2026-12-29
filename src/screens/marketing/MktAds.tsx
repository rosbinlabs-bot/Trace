import React from 'react';
import * as S from '../../shared';
import * as M from '../../marketing';
import * as D from '../../mktData';
import { Hero, Stat, Panel, Segments, BrandPick, NoBrand, Problem, Nothing, Change, DayBars, SortTable, useMkt, num, brandName, type Col } from './MktParts';

const PERIODS = [7, 30, 90].map(p => ({ id: p, name: `${p} days` }));
type Campaign = ReturnType<typeof M.adSummary>['campaigns'][number];

export default function MktAds() {
  const { mine } = useMkt('ads');
  const [brand, setBrand] = React.useState('all');
  const [period, setPeriod] = React.useState(30);
  const ads = D.useLoad(async () => ({
    rows: await D.rows<M.AdRow>('mkt_ads', q => q.gte('date', M.addDays(S.TODAY_ISO, -180)).order('date', { ascending: false }), 20000),
    accounts: await D.rows('mkt_accounts').catch(() => []),
  }));
  if (!mine.length) return <NoBrand />;
  const brands = mine.includes(brand) ? [brand] : mine;
  const s = M.adSummary(ads.data?.rows || [], brands, period, S.TODAY_ISO);
  // Money from accounts in different currencies cannot be added up.
  const currencies = [...new Set((ads.data?.accounts || []).filter((a: any) => brands.includes(a.brand) && a.currency).map((a: any) => a.currency as string))];
  const mixed = currencies.length > 1;
  const money = (n: number) => mixed ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: currencies[0] || 'INR', maximumFractionDigits: 0 }).format(n);
  const cols: Col<Campaign>[] = [
    { key: 'campaign', label: 'Campaign', value: c => c.campaign, show: c => <b className="font-medium text-slate-800">{c.campaign || 'Unnamed'}</b> },
    { key: 'brand', label: 'Brand', value: c => c.brand, show: c => brandName(c.brand) },
    { key: 'spend', label: 'Spend', right: true, value: c => c.spend, show: c => money(c.spend) },
    { key: 'impressions', label: 'Views', right: true, value: c => c.impressions, show: c => num(c.impressions) },
    { key: 'clicks', label: 'Clicks', right: true, value: c => c.clicks, show: c => num(c.clicks) },
    { key: 'ctr', label: 'Click rate', right: true, value: c => c.ctr || 0, show: c => c.ctr === null ? '—' : `${c.ctr}%` },
    { key: 'leads', label: 'Leads', right: true, value: c => c.leads, show: c => <b>{c.leads}</b> },
    { key: 'costPerLead', label: 'Cost per lead', right: true, value: c => c.costPerLead ?? Number.MAX_SAFE_INTEGER, show: c => c.costPerLead === null ? '—' : money(c.costPerLead) },
  ];
  // For cost per lead, down is good, so the arrow is left uncoloured and explained in words.
  const cpl = s.change.costPerLead;
  return (
    <div className="space-y-4">
      <Hero title="Ad reports" note="What the ads cost and what came back, by campaign.">
        <BrandPick mine={mine} value={brand} onChange={setBrand} />
        <Segments dark label="Period" value={period} onChange={setPeriod} options={PERIODS} />
      </Hero>
      {ads.error && <Problem>{ads.error}</Problem>}
      {mixed && <Problem>The two ad accounts use different currencies. Choose one company to see money figures.</Problem>}
      {!ads.loading && !s.campaigns.length ? <Panel title="Campaigns"><Nothing title="No ad results for this period">Figures appear after the ad account is connected on the Results Dashboard and the first refresh from Meta.</Nothing></Panel> : <>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Spend" value={money(s.now.spend)} />
          <Stat i={1} label="Leads" value={num(s.now.leads)} change={<Change v={s.change.leads} />} />
          <Stat i={2} label="Cost per lead" value={s.now.costPerLead === null ? '—' : money(s.now.costPerLead)} change={cpl === null || mixed ? null : <span className="text-[11px] text-slate-500">{cpl > 0 ? `${cpl}% dearer` : cpl < 0 ? `${-cpl}% cheaper` : 'same'}</span>} />
          <Stat i={3} label="Click rate" value={s.now.ctr === null ? '—' : `${s.now.ctr}%`} change={<Change v={s.change.ctr} />} />
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          {!mixed && <Panel title="Spend by day"><DayBars rows={s.series.map(d => ({ date: d.date, value: d.spend }))} color="#4f46e5" format={money} /></Panel>}
          <Panel title="Leads by day" i={1}><DayBars rows={s.series.map(d => ({ date: d.date, value: d.leads }))} color="#059669" format={num} /></Panel>
        </div>
        <Panel title="Campaigns" sub="Click a heading to sort"><SortTable cols={cols} rows={s.campaigns} start="spend" rowKey={c => c.key} limit={10} /></Panel>
      </>}
    </div>);
}
