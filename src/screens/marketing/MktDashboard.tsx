import React from 'react';
import * as S from '../../shared';
import * as M from '../../marketing';
import { Donut } from '../mywork/Charts';
import * as D from '../../mktData';
import MktConnect from './MktConnect';
import { Panel, Segments, Problem, NoBrand, useMkt, Change, Spark, AreaChart, WeekBars, SortTable, num, short, day, brandName, channel, type Col } from './MktParts';

// Marketing results dashboard. Shows stored Meta figures; until there are any, clearly labelled sample figures.
const PERIODS = [7, 30, 90].map(p => ({ id: p, name: `${p} days` }));
const METRICS: { id: keyof M.Totals; label: string; color: string }[] = [{ id: 'followers', label: 'Followers', color: '#4f46e5' }, { id: 'reach', label: 'Reach', color: '#0891b2' }, { id: 'engagement', label: 'Engagement', color: '#059669' }, { id: 'posts', label: 'Posts published', color: '#d97706' }];
type PostRow = ReturnType<typeof M.postsIn>[number];

const Chan = ({ id }: { id: string }) => <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: channel(id).color }} />{channel(id).name}</span>;
const RateBar = ({ v, top }: { v: number | null; top: number }) => v === null ? <>—</> : (
  <span className="inline-flex items-center gap-2 justify-end"><span className="hidden sm:block w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden"><span className="block h-full rounded-full bg-indigo-500" style={{ width: `${v / (top || 1) * 100}%` }} /></span><b className="w-10">{v}%</b></span>);

export default function MktDashboard() {
  const { mine, full } = useMkt('dashboard');
  const live = D.useLoad(async () => {
    const since = M.addDays(S.TODAY_ISO, -180);
    const [days, posts, log] = await Promise.all([
      D.rows<M.DailyRec>('mkt_daily', q => q.gte('date', since).order('date')),
      D.rows<M.Post>('mkt_posts', q => q.gte('date', since).order('date', { ascending: false })),
      D.rows('mkt_sync_log'),
    ]);
    return { days, posts, log };
  });
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const [connect, setConnect] = React.useState(false);
  const refresh = async () => {
    setBusy(true); setFailed('');
    try { await D.call('mkt-sync', { action: 'sync' }); await live.reload(); } catch (e: any) { setFailed(e.message); }
    setBusy(false);
  };
  const [brand, setBrand] = React.useState('all');
  const [period, setPeriod] = React.useState(30);
  const [metric, setMetric] = React.useState<'reach' | 'engagement'>('reach');
  const [only, setOnly] = React.useState('all');
  const brands = mine.includes(brand) ? [brand] : mine;
  const real = !!live.data?.days.some(r => mine.includes(r.brand));
  const data = React.useMemo(() => real ? M.liveData(live.data!.days, live.data!.posts) : M.sampleData(S.TODAY_ISO), [real, live.data]);

  if (!mine.length) return <NoBrand />;

  const s = M.summarize(data, brands, period, S.TODAY_ISO);
  const trends = M.daily(data, brands, period, S.TODAY_ISO);
  const accounts = M.accounts(data, brands, period, S.TODAY_ISO);
  const posts = M.postsIn(data, brands, period, S.TODAY_ISO);
  const shownPosts = posts.filter(p => only === 'all' || p.channel === only);
  const engRate = M.rate(s.now.engagement, s.now.reach);
  const byChannel = M.CHANNELS.map(c => ({ label: c.name, color: c.color, value: accounts.filter(a => a.channel === c.id).reduce((x, a) => x + a.reach, 0) }));
  const reachTotal = byChannel.reduce((a, p) => a + p.value, 0);
  const topRate = Math.max(1, ...posts.map(p => p.rate || 0)), topAccRate = Math.max(1, ...accounts.map(a => a.rate || 0));
  const log = (live.data?.log || []).filter((l: any) => brands.includes(l.brand));
  const synced = log.map((l: any) => l.ran_at).sort().pop();
  const reachNote = s.change.reach === null ? 'No earlier period to compare with yet.' : s.change.reach === 0 ? `Reach is level with the ${period} days before.` : `Reach is ${s.change.reach > 0 ? 'up' : 'down'} ${Math.abs(s.change.reach)}% on the ${period} days before.`;

  const accountCols: Col<M.Account>[] = [
    { key: 'name', label: 'Account', value: a => brandName(a.brand) + a.channel, show: a => <span className="flex flex-col"><b className="text-slate-800">{brandName(a.brand)}</b><span className="text-slate-400"><Chan id={a.channel} /></span></span> },
    { key: 'followers', label: 'Followers', right: true, value: a => a.followers, show: a => <span className="inline-flex items-center gap-2">{num(a.followers)}<Change v={a.followersChange} /></span> },
    { key: 'reach', label: 'Reach', right: true, value: a => a.reach, show: a => <span className="inline-flex items-center gap-2">{num(a.reach)}<Change v={a.reachChange} /></span> },
    { key: 'engagement', label: 'Engagement', right: true, value: a => a.engagement, show: a => num(a.engagement) },
    { key: 'rate', label: 'Engagement rate', right: true, value: a => a.rate || 0, show: a => <RateBar v={a.rate} top={topAccRate} /> },
    { key: 'posts', label: 'Posts', right: true, value: a => a.posts, show: a => a.posts },
    { key: 'trend', label: 'Reach trend', value: a => a.reach, show: a => <Spark values={a.trend} color={channel(a.channel).color} className="h-7 w-24" /> },
  ];
  const postCols: Col<PostRow>[] = [
    { key: 'title', label: 'Post', value: p => p.title, show: p => <b className="text-slate-800 font-medium">{p.title}</b> },
    { key: 'brand', label: 'Brand', value: p => p.brand, show: p => brandName(p.brand) },
    { key: 'channel', label: 'Channel', value: p => p.channel, show: p => <Chan id={p.channel} /> },
    { key: 'date', label: 'Date', value: p => p.date, show: p => day(p.date) },
    { key: 'reach', label: 'Reach', right: true, value: p => p.reach, show: p => num(p.reach) },
    { key: 'engagement', label: 'Engagement', right: true, value: p => p.engagement, show: p => num(p.engagement) },
    { key: 'rate', label: 'Rate', right: true, value: p => p.rate || 0, show: p => <RateBar v={p.rate} top={topRate} /> },
  ];

  return (
    <div className="space-y-4">
      <div className="cp-in relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-800 text-white p-5 sm:p-6">
        <div aria-hidden className="absolute -top-24 -right-16 w-72 h-72 rounded-full bg-fuchsia-500/20 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold">Marketing results</h1>
            <p className="text-sm text-white/70 mt-1">{reachNote}</p>
            {live.loading ? null : real
              ? <span className="inline-block mt-3 rounded-full bg-white/15 text-[11px] font-medium px-2.5 py-1">{synced ? `Updated ${new Date(synced).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Live figures'}</span>
              : <span className="inline-block mt-3 rounded-full bg-amber-300 text-amber-950 text-[11px] font-semibold px-2.5 py-1">Sample figures: no Meta figures yet</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {mine.length > 1 ? <Segments dark label="Brand" value={brand} onChange={setBrand} options={[{ id: 'all', name: 'Both' }, ...mine.map(id => ({ id, name: brandName(id) }))]} />
              : <span className="self-center text-sm font-medium">{brandName(mine[0])}</span>}
            <Segments dark label="Period" value={period} onChange={setPeriod} options={PERIODS} />
            <button type="button" disabled={busy} onClick={refresh} className="text-xs font-medium rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 disabled:opacity-60">{busy ? 'Refreshing…' : 'Refresh from Meta'}</button>
            {full && <button type="button" aria-expanded={connect} onClick={() => setConnect(!connect)} className="text-xs font-semibold rounded-xl bg-white text-slate-900 px-3 py-2">Accounts</button>}
          </div>
        </div>
      </div>

      {(failed || live.error) && <Problem>{failed || live.error}</Problem>}
      {log.filter((l: any) => !l.ok).map((l: any) => <Problem key={l.brand}><b>{brandName(l.brand)}:</b> some figures could not be read. {l.note}</Problem>)}
      {connect && <MktConnect brands={mine} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {METRICS.map((m, i) => (
          <div key={m.id} style={{ animationDelay: `${i * 60}ms` }} className="cp-in cp-btn rounded-2xl border border-slate-200/70 bg-white shadow-sm overflow-hidden">
            <div className="px-4 pt-3">
              <div className="flex items-center justify-between gap-2"><span className="text-xs text-slate-500">{m.label}</span><Change v={s.change[m.id]} /></div>
              <div className="text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-slate-900 mt-1">{num(s.now[m.id])}</div>
            </div>
            <Spark values={m.id === 'posts' ? trends.posts.reduce<number[]>((a, v) => [...a, (a[a.length - 1] || 0) + v], []) : trends[m.id]} color={m.color} />
          </div>))}
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Daily trend" sub={`Last ${period} days`} className="lg:col-span-2" right={<Segments label="Measure" value={metric} onChange={setMetric} options={[{ id: 'reach', name: 'Reach' }, { id: 'engagement', name: 'Engagement' }]} />}>
          <AreaChart series={s.series} metric={metric} />
        </Panel>
        <Panel title="Where reach comes from" sub="Share by channel" i={1}>
          <div className="flex flex-col items-center gap-4">
            <Donut size={160} parts={byChannel} centre={short(reachTotal)} caption="total reach" />
            <ul className="w-full space-y-1.5">{byChannel.map(p => <li key={p.label} className="flex items-center gap-2 text-xs"><span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} /><span className="flex-1 text-slate-600">{p.label}</span><b className="tabular-nums text-slate-800">{reachTotal ? Math.round(p.value / reachTotal * 100) : 0}%</b><span className="w-14 text-right tabular-nums text-slate-400">{num(p.value)}</span></li>)}</ul>
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Best day to post" sub="Average engagement per post">
          <WeekBars rows={M.byWeekday(data, brands, period, S.TODAY_ISO)} />
        </Panel>
        <Panel title="Engagement rate" sub="Engagement as a share of reach" i={1}>
          <div className="flex items-baseline gap-2 mb-4"><span className="text-4xl font-semibold text-slate-900 tabular-nums">{engRate === null ? '—' : `${engRate}%`}</span><span className="text-xs text-slate-400">overall</span></div>
          <ul className="space-y-3">{accounts.map(a => (
            <li key={a.brand + a.channel} className="text-xs">
              <div className="flex justify-between mb-1"><span className="text-slate-600">{brandName(a.brand)} · {channel(a.channel).name}</span><b className="tabular-nums text-slate-800">{a.rate === null ? '—' : `${a.rate}%`}</b></div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden"><div className="cp-bar h-full rounded-full" style={{ width: `${(a.rate || 0) / topAccRate * 100}%`, background: channel(a.channel).color }} /></div>
            </li>))}</ul>
        </Panel>
      </div>

      <Panel title="Accounts" sub="Every Page and Instagram account, with change against the period before. Click a heading to sort.">
        <SortTable cols={accountCols} rows={accounts} start="reach" rowKey={a => a.brand + a.channel} />
      </Panel>

      <Panel title="Posts" sub={`${posts.length} published in the last ${period} days`} right={<Segments label="Channel" value={only} onChange={setOnly} options={[{ id: 'all', name: 'All' }, ...M.CHANNELS.map(c => ({ id: c.id, name: c.name }))]} />}>
        <SortTable cols={postCols} rows={shownPosts} start="engagement" limit={8} rowKey={(p, i) => p.brand + p.channel + p.date + i} empty="No posts in this period." />
      </Panel>
    </div>);
}
