import React, { useMemo, useState } from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import * as R from '../../crmReports';
import * as Charts from '../../chartWidgets';
import { fmtMoney, inputCls } from './CrmKit';

// CRM Reports, laid out like PMS Reports: report list on the left, the live report on the right.
// Every report can be changed (group, split, measure, period, filters), which gives every combination.
const PAGE = 25;
const sel = `${inputCls} !py-1.5`;

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[] }) {
  return (
    <label className="block min-w-0">
      <span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">{label}</span>
      <select className={sel} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
    </label>
  );
}

const Table = ({ head, children }: { head: string[]; children: React.ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm">
      <thead className="bg-slate-50 border-b border-slate-200"><tr>{head.map((h, i) => <S.Th key={`${h}-${i}`}>{h}</S.Th>)}</tr></thead>
      <tbody className="divide-y divide-slate-100">{children}</tbody>
    </table>
  </div>
);

const Tile = ({ label, value }: { label: string; value: string | number }) => (
  <div className="rounded-xl bg-slate-50 p-3 min-w-0"><div className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold truncate">{label}</div><div className="text-xl font-semibold text-slate-800 tabular-nums truncate">{value}</div></div>
);

export default function CrmReports() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const can = (section: string) => S.crmCan(email, admin, section, 'View');
  const list = (key: string) => (Array.isArray(admin?.[key]) ? admin[key] : []);

  // Only the reports whose data this login may see are offered.
  const allowed = (p: R.Preset) => p.kind === 'funnel' || p.kind === 'scorecard' ? can('leads') && can('opps') : p.key === 'custom' ? true : can(p.source === 'events' ? 'calendar' : p.source);
  const catalog = Object.entries(R.CRM_REPORT_CATALOG).map(([g, l]) => [g, l.filter(allowed)] as [string, R.Preset[]]).filter(([, l]) => l.length);
  const everyPreset = catalog.flatMap(([, l]) => l);

  const [openGroup, setOpenGroup] = useState<string | null>(catalog[0]?.[0] || null);
  const [key, setKey] = useState(everyPreset[0]?.key || 'custom');
  const preset = everyPreset.find(p => p.key === key) || everyPreset[0];
  const [edited, setEdited] = useState<{ key: string; cfg: R.Config; by: string } | null>(null);
  const [drill, setDrill] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [busy, setBusy] = useState(false);

  const base = preset ? R.configFor(preset) : R.configFor(R.CRM_REPORT_CATALOG['Custom Report'][0]);
  const live = edited && edited.key === key ? edited : null;
  const cfg: R.Config = live?.cfg || base;
  const by = live?.by || preset?.by || 'owner';

  const users = (admin?.users || []) as any[];
  const data: R.CrmData = {
    leads: list(C.CRM_KEYS.leads), opps: list(C.CRM_KEYS.opps), contacts: list(C.CRM_KEYS.contacts), clients: list(C.CRM_KEYS.clients),
    proposals: list(C.CRM_KEYS.proposals), mous: list(C.CRM_KEYS.mous), events: list(C.CRM_KEYS.events),
    nameOf: (e: string) => users.find(u => String(u.email || '').toLowerCase() === String(e).toLowerCase())?.name || e,
    eventStatus: (e: any) => S.crmEventStatus(e),
  };
  const sources = useMemo(() => R.buildSources(data, { [cfg.source]: cfg.dateField }), [admin, cfg.source, cfg.dateField]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (p: R.Preset) => { setKey(p.key); setEdited(null); setDrill(null); setShown(PAGE); };
  const change = (patch: Partial<R.Config>, nextBy = by) => { setEdited({ key, cfg: { ...cfg, ...patch }, by: nextBy }); setDrill(null); setShown(PAGE); };

  if (!preset) return <div className="text-sm text-slate-500">No CRM reports are available for your login.</div>;

  const kind = preset.kind || 'pivot';
  const sourceOptions = (Object.values(sources) as R.Source[]).filter(x => can(x.section));
  const src = kind === 'pivot' ? (sourceOptions.find(x => x.id === cfg.source) || sourceOptions[0]) : sources.leads;
  if (!src) return <div className="text-sm text-slate-500">No CRM reports are available for your login.</div>;

  const group = src.dims.find(d => d.id === cfg.group) || src.dims[0];
  const split = cfg.split && cfg.split !== group.id ? src.dims.find(d => d.id === cfg.split) || null : null;
  const measure = src.measures.find(m => m.id === cfg.measure) || src.measures[0];
  const show = (v: number) => measure.money ? fmtMoney(v) : measure.percent ? `${v}%` : v.toLocaleString('en-IN');

  const rows = R.applyConfig(src, cfg, S.TODAY_ISO);
  // Funnel and scorecard follow leads added in the period, and deals added in the same period.
  const oppRows = kind === 'pivot' ? [] : R.applyConfig(sources.opps, { ...cfg, source: 'opps', filters: cfg.filters.filter(f => f.dim === 'owner') }, S.TODAY_ISO);
  const allOpps = data.opps;
  const funnelRows = kind === 'funnel' ? R.funnel(rows, allOpps) : [];
  const scores = kind === 'scorecard' ? R.scorecard(rows, oppRows, sources.leads, sources.opps, by) : [];
  const byLabel = R.SCORE_BY.find(x => x.id === by)?.label || by;

  const pv = kind === 'pivot' ? R.pivot(rows, group, split, measure) : null;
  const records = drill === null ? rows : rows.filter(r => group.get(r) === drill);
  const color = (i: number, name: string) => name === R.OTHER || name === R.BLANK ? '#94a3b8' : Charts.CHART_COLORS[i % Charts.CHART_COLORS.length];
  const isTime = R.TIME_DIMS.includes(group.id);
  const additive = !measure.percent && !measure.id.startsWith('avg');
  const chartFormat = measure.money ? (v: any) => fmtMoney(v) : measure.percent ? (v: any) => `${v}%` : undefined;

  const dimsById = new Map(src.dims.map(d => [d.id, d]));
  const filterDims = kind === 'scorecard' ? src.dims.filter(d => d.id === 'owner') : src.dims.filter(d => !R.TIME_DIMS.includes(d.id));
  const addFilter = (dim: string) => { const d = dimsById.get(dim); if (!d) return; const first = R.valuesOf(src.rows, d).find(v => !cfg.filters.some(f => f.dim === dim && f.value === v)); if (first !== undefined) change({ filters: [...cfg.filters, { dim, value: first }] }); };

  const headline = (() => {
    if (!pv || !rows.length) return [] as any[];
    const out: any[] = [];
    const real = pv.rows.filter(r => r.key !== R.BLANK && r.total > 0);
    const top = [...real].sort((a, b) => b.total - a.total)[0];
    if (top) out.push({ icon: 'checkcircle', tone: 'emerald', text: `Highest ${measure.label.toLowerCase()}: ${top.key}, ${show(top.total)}${additive && pv.total ? ` (${Math.round(100 * top.total / pv.total)}% of the total)` : ''}.` });
    if (isTime && real.length > 1) { const [a, b] = real.slice(-2); out.push({ icon: 'calendar', tone: 'blue', text: `${b.key} is ${b.total === a.total ? 'level with' : b.total > a.total ? 'up on' : 'down on'} ${a.key}: ${show(b.total)} against ${show(a.total)}.` }); }
    const blank = pv.rows.find(r => r.key === R.BLANK);
    if (blank) out.push({ icon: 'alert', tone: 'amber', text: `${blank.rows.length} of ${rows.length} ${src.noun} have no ${group.label.toLowerCase()} recorded. Filling it in will make this report more accurate.` });
    return out;
  })();

  const exportExcel = async () => {
    setBusy(true);
    try {
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      const head = (v: string[]) => v.map(x => ({ value: x, fontWeight: 'bold' as const }));
      const cell = (v: any) => ({ value: typeof v === 'number' ? v : String(v ?? '') });
      let summary: any[][];
      if (kind === 'funnel') summary = [head(['Step', 'Count', '% of leads', '% of previous step']), ...funnelRows.map(f => [f.label, f.count, f.ofAll, f.ofPrev].map(cell))];
      else if (kind === 'scorecard') summary = [head([byLabel, 'Leads', 'Qualified', 'Opportunities', 'Open', 'Pipeline value', 'Won', 'Lost', 'Won value', 'Win rate %']), ...scores.map(x => [x.key, x.leads, x.qualified, x.opps, x.open, x.pipeline, x.won, x.lost, x.wonValue, x.winRate ?? ''].map(cell))];
      else summary = [head([group.label, ...pv!.columns, split ? 'Total' : measure.label]), ...pv!.rows.map(r => [r.key, ...pv!.columns.map(c => r.cells[c]), r.total].map(cell)), ['Total', ...pv!.columns.map(c => pv!.totals[c]), pv!.total].map(cell)];
      const detail = [head(src.columns.map(c => c.label)), ...(kind === 'pivot' ? records : rows).map(r => src.columns.map(c => cell(c.get(r))))];
      const title = `CRM ${preset.label} ${S.TODAY_ISO}`.replace(/[^\w -]/g, '');
      await writeExcelFile([{ data: summary, sheet: 'Summary' }, { data: detail, sheet: 'Records' }] as any).toFile(`${title}.xlsx`);
    } finally { setBusy(false); }
  };

  const chart = () => {
    if (!pv) return null;
    if (!rows.length) return null;
    const maxBars = isTime ? 36 : 20;
    const part = isTime ? pv.rows.slice(-maxBars) : pv.rows.slice(0, maxBars);
    const note = pv.rows.length > part.length ? `Chart shows ${part.length} of ${pv.rows.length}; the table below has them all.` : undefined;
    const title = `${measure.label} by ${group.label.toLowerCase()}${split ? `, split by ${split.label.toLowerCase()}` : ''}`;
    let body: React.ReactNode;
    if (split) body = <Charts.BarChartMini data={part.map(r => ({ name: r.key, ...r.cells }))} xKey="name" bars={pv.columns.map((c, i) => ({ key: c, color: color(i, c) }))} stacked={additive} format={chartFormat} height={300} />;
    else if (isTime) body = <Charts.BarChartMini data={part.map(r => ({ name: r.key, value: r.total }))} xKey="name" bars={[{ key: 'value', name: measure.label, color: Charts.CHART_COLORS[0] }]} format={chartFormat} height={260} />;
    else body = <Charts.HBarChartMini data={part.map(r => ({ name: r.key, value: r.total }))} xKey="name" barKey="value" name={measure.label} color={Charts.CHART_COLORS[0]} format={chartFormat} />;
    const donut = !split && !isTime && additive && part.length > 1 && part.length <= 6;
    return (
      <div className={donut ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : ''}>
        <Charts.ChartBlock title={title} sub={note}>{body}</Charts.ChartBlock>
        {donut && <Charts.ChartBlock title="Share"><Charts.DonutChartMini data={part.map((r, i) => ({ name: r.key, value: r.total, color: color(i, r.key) }))} /></Charts.ChartBlock>}
      </div>
    );
  };

  return (
    <div>
      <S.SectionTitle sub="Pick a report on the left, then change how it is grouped, split, measured or filtered">CRM Reports</S.SectionTitle>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <S.Card className="lg:col-span-1 p-0 overflow-hidden h-fit">
          {catalog.map(([g, reports]) => (
            <div key={g} className="border-b border-slate-100 last:border-b-0">
              <button onClick={() => setOpenGroup(o => o === g ? null : g)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50">
                <span className="font-semibold text-slate-800 text-sm">{g}</span>
                <span className="text-slate-400 text-xs">{openGroup === g ? '▼' : '▶'}</span>
              </button>
              {openGroup === g && (
                <div className="pb-2">
                  {reports.map(r => (
                    <button key={r.key} onClick={() => open(r)} className={`w-full text-left px-6 py-2 text-sm transition-colors ${preset.key === r.key ? 'bg-brand-50 text-brand-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`}>{r.label}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </S.Card>

        <div className="lg:col-span-3 space-y-4 min-w-0">
          <S.Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="font-semibold text-slate-800">{preset.label}</div>
              <div className="flex gap-2">
                {live && <button onClick={() => { setEdited(null); setDrill(null); }} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Reset</button>}
                <button onClick={exportExcel} disabled={busy || !rows.length} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 text-white disabled:opacity-40">{busy ? 'Preparing…' : 'Export to Excel'}</button>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
              {kind === 'pivot' && <>
                <Pick label="Report on" value={src.id} options={sourceOptions} onChange={v => { const next = sources[v as R.SourceId]; change({ source: next.id, group: next.dims[0].id, split: '', measure: 'count', dateField: next.dates[0].id, filters: [] }); }} />
                <Pick label="Group by" value={group.id} options={src.dims} onChange={v => change({ group: v, split: cfg.split === v ? '' : cfg.split })} />
                <Pick label="Split by" value={split?.id || ''} options={[{ id: '', label: 'No split' }, ...src.dims.filter(d => d.id !== group.id)]} onChange={v => change({ split: v })} />
                <Pick label="Show" value={measure.id} options={src.measures} onChange={v => change({ measure: v })} />
              </>}
              {kind === 'scorecard' && <Pick label="Compare by" value={by} options={R.SCORE_BY} onChange={v => change({}, v)} />}
              {kind === 'pivot' && src.dates.length > 1 && <Pick label="Date used" value={cfg.dateField} options={src.dates} onChange={v => change({ dateField: v })} />}
              <Pick label="Period" value={cfg.period} options={R.PERIODS} onChange={v => change({ period: v })} />
              {cfg.period === 'custom' && <>
                <label className="block"><span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">From</span><input type="date" className={sel} value={cfg.from} onChange={e => change({ from: e.target.value })} /></label>
                <label className="block"><span className="block text-[11px] uppercase tracking-wide text-slate-400 mb-1">To</span><input type="date" className={sel} value={cfg.to} onChange={e => change({ to: e.target.value })} /></label>
              </>}
              <Pick label="Filter" value="" options={[{ id: '', label: 'Add a filter…' }, ...filterDims]} onChange={addFilter} />
            </div>
            {kind !== 'pivot' && <div className="text-xs text-slate-400 mt-2">{kind === 'funnel' ? 'Follows the leads added in the period, however far each one has got.' : 'Counts leads and opportunities added in the period.'}</div>}
            {cfg.filters.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {cfg.filters.map((f, i) => { const d = dimsById.get(f.dim); if (!d) return null; return (
                  <span key={`${f.dim}-${i}`} className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 pl-3 pr-1.5 py-1 text-xs text-brand-700">
                    {d.label}:
                    <select className="bg-transparent outline-none font-medium max-w-[180px]" value={f.value} onChange={e => change({ filters: cfg.filters.map((x, k) => k === i ? { ...x, value: e.target.value } : x) })}>
                      {R.valuesOf(src.rows, d).map(v => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <button aria-label={`Remove ${d.label} filter`} onClick={() => change({ filters: cfg.filters.filter((_, k) => k !== i) })} className="w-4 h-4 rounded-full hover:bg-brand-100">×</button>
                  </span>
                ); })}
              </div>
            )}
          </S.Card>

          <S.Card className="p-4">
            {kind === 'pivot' && pv && (!rows.length ? <div className="text-sm text-slate-400">No {src.noun} match this report yet.</div> : <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                <Tile label={measure.label} value={show(pv.total)} />
                <Tile label={`${src.noun} counted`} value={rows.length} />
                <Tile label={`${group.label} values`} value={pv.rows.length} />
              </div>
              {chart()}
              <Table head={[group.label, ...pv.columns, split ? 'Total' : measure.label]}>
                {pv.rows.map(r => (
                  <tr key={r.key} onClick={() => { setDrill(drill === r.key ? null : r.key); setShown(PAGE); }} className={`cursor-pointer ${drill === r.key ? 'bg-brand-50' : 'hover:bg-slate-50'}`}>
                    <S.Td className="font-medium">{r.key}</S.Td>
                    {pv.columns.map(c => <S.Td key={c} className="tabular-nums">{show(r.cells[c])}</S.Td>)}
                    <S.Td className="tabular-nums font-semibold">{show(r.total)}</S.Td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-semibold">
                  <S.Td>Total</S.Td>
                  {pv.columns.map(c => <S.Td key={c} className="tabular-nums">{show(pv.totals[c])}</S.Td>)}
                  <S.Td className="tabular-nums">{show(pv.total)}</S.Td>
                </tr>
              </Table>
            </>)}

            {kind === 'funnel' && (!rows.length ? <div className="text-sm text-slate-400">No leads in this period.</div> : <>
              <div className="space-y-2 mb-4">
                {funnelRows.map((f, i) => (
                  <div key={f.label} className="flex items-center gap-3 text-sm">
                    <div className="w-44 shrink-0 text-slate-600">{f.label}</div>
                    <div className="flex-1 h-7 rounded-md bg-slate-100 overflow-hidden"><div className="h-full rounded-md transition-all duration-500" style={{ width: `${f.ofAll}%`, background: Charts.CHART_COLORS[0], opacity: 1 - i * 0.1 }} /></div>
                    <div className="w-12 text-right tabular-nums font-semibold text-slate-800">{f.count}</div>
                    <div className="w-12 text-right tabular-nums text-xs text-slate-400">{f.ofAll}%</div>
                  </div>
                ))}
              </div>
              <Table head={['Step', 'Count', '% of leads', '% of previous step']}>
                {funnelRows.map(f => <tr key={f.label}><S.Td className="font-medium">{f.label}</S.Td><S.Td>{f.count}</S.Td><S.Td>{f.ofAll}%</S.Td><S.Td>{f.ofPrev}%</S.Td></tr>)}
              </Table>
            </>)}

            {kind === 'scorecard' && (!scores.length ? <div className="text-sm text-slate-400">No leads or opportunities in this period.</div> : <>
              <Charts.ChartBlock title={`Pipeline and won value by ${byLabel.toLowerCase()}`}>
                <Charts.BarChartMini data={scores.slice(0, 12).map(x => ({ name: x.key, Pipeline: x.pipeline, Won: x.wonValue }))} xKey="name" bars={[{ key: 'Pipeline', color: Charts.CHART_COLORS[0] }, { key: 'Won', color: Charts.CHART_COLORS[1] }]} format={(v: any) => fmtMoney(v)} height={280} />
              </Charts.ChartBlock>
              <Table head={[byLabel, 'Leads', 'Qualified', 'Opps', 'Open', 'Pipeline', 'Won', 'Lost', 'Won value', 'Win rate']}>
                {scores.map(x => (
                  <tr key={x.key}>
                    <S.Td className="font-medium">{x.key}</S.Td><S.Td>{x.leads}</S.Td><S.Td>{x.qualified}</S.Td><S.Td>{x.opps}</S.Td><S.Td>{x.open}</S.Td>
                    <S.Td>{fmtMoney(x.pipeline)}</S.Td><S.Td>{x.won}</S.Td><S.Td>{x.lost}</S.Td><S.Td>{fmtMoney(x.wonValue)}</S.Td>
                    <S.Td>{x.winRate === null ? '—' : <S.Badge cls={x.winRate >= 50 ? 'bg-emerald-100 text-emerald-700' : x.winRate >= 25 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}>{x.winRate}%</S.Badge>}</S.Td>
                  </tr>
                ))}
              </Table>
            </>)}
          </S.Card>

          {kind === 'pivot' && rows.length > 0 && (
            <S.Card className="p-4">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <div className="font-semibold text-slate-800">Records ({records.length})</div>
                {drill !== null
                  ? <button onClick={() => setDrill(null)} className="text-xs px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200">{group.label}: {drill} ×</button>
                  : <span className="text-xs text-slate-400">Click a row in the table above to see only its records</span>}
              </div>
              <Table head={src.columns.map(c => c.label)}>
                {records.slice(0, shown).map((r, i) => (
                  <tr key={r.id || i}>{src.columns.map(c => <S.Td key={c.label} className="whitespace-nowrap">{c.money ? fmtMoney(c.get(r)) : c.get(r) || '—'}</S.Td>)}</tr>
                ))}
              </Table>
              {records.length > shown && <button onClick={() => setShown(shown + PAGE)} className="mt-3 text-sm text-brand-600 hover:underline">Show more ({records.length - shown} left)</button>}
            </S.Card>
          )}

          {headline.length > 0 && (
            <S.Card className="p-4 bg-gradient-to-br from-violet-50/60 to-white border border-violet-100">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center"><S.Icon name="sparkle" className="w-4 h-4 text-violet-500" /></span>
                <span className="font-semibold text-slate-800">Insights</span>
                <span className="text-xs text-slate-400">Worked out from the figures above</span>
              </div>
              <S.AIInsightsList insights={headline} />
            </S.Card>
          )}
        </div>
      </div>
    </div>
  );
}
