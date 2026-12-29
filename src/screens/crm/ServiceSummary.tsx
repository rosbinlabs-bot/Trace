import React from 'react';
import * as S from '../../shared';
import { serviceSummary, PIPELINE_STAGES, type Figures } from '../../crmServices';
import type { Product } from '../../products';
import { fmtMoney } from './CrmKit';

const STAGE_COLOR: Record<string, string> = { Discovery: '#bcd1ff', Proposal: '#8eb2ff', Negotiation: '#5b8bff', MoU: '#3b5bdb' };
const th = 'px-3 py-2 font-medium text-slate-500 text-[11px] uppercase tracking-wide whitespace-nowrap';
const td = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap align-top';
const money = (v: number, feeOnly: boolean) => v ? fmtMoney(v) : feeOnly ? '% fee' : '—';

// The pipeline of one row as a single bar, one shade per stage, sized by number of open deals.
function StageBar({ f }: { f: Figures }) {
  if (!f.open) return null;
  return (
    <div className="flex h-1.5 w-28 ml-auto mt-1 rounded-full overflow-hidden gap-px bg-white">
      {PIPELINE_STAGES.map(s => f.stages[s].n ? <span key={s} title={`${s}: ${f.stages[s].n}`} style={{ width: `${(100 * f.stages[s].n) / f.open}%`, background: STAGE_COLOR[s] }} /> : null)}
    </div>
  );
}

function Cells({ f }: { f: Figures }) {
  return (
    <>
      <td className={td}>{f.leads || <span className="text-slate-300">0</span>}{f.qualified > 0 && <div className="text-[10px] text-slate-400">{f.qualified} qualified</div>}</td>
      {PIPELINE_STAGES.map(s => (
        <td key={s} className={td}>
          {f.stages[s].n ? <>{f.stages[s].n}{f.stages[s].value > 0 && <div className="text-[10px] text-slate-400">{fmtMoney(f.stages[s].value)}</div>}</> : <span className="text-slate-300">0</span>}
        </td>
      ))}
      <td className={`${td} font-semibold text-slate-800`}>{money(f.pipeline, f.feeOnly && f.open > 0)}<StageBar f={f} /></td>
      <td className={td}>{f.won || <span className="text-slate-300">0</span>}</td>
      <td className={`${td} text-emerald-700 font-medium`}>{money(f.wonValue, f.feeOnly && f.won > 0)}</td>
      <td className={td}>{f.winRate === null ? <span className="text-slate-300">—</span> : `${f.winRate}%`}</td>
    </>
  );
}

export default function ServiceSummary({ leads, opps, products, right }: { leads: any[]; opps: any[]; products: Product[]; right?: React.ReactNode }) {
  const { rows, total } = React.useMemo(() => serviceSummary(leads, opps, products), [leads, opps, products]);
  const [openRows, setOpenRows] = React.useState<string[]>([]);
  const toggle = (k: string) => setOpenRows(l => l.includes(k) ? l.filter(x => x !== k) : [...l, k]);
  const sticky = 'sticky left-0 z-10 text-left px-3 py-2.5 align-top';
  return (
    <S.Card className="p-4 mb-3" style={{ animation: 'dash-rise .5s both cubic-bezier(.2,.8,.2,1)' } as any}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <div className="text-sm font-semibold text-slate-800">Service-wise summary and pipeline</div>
          <div className="text-xs text-slate-400 mt-0.5">Click a service to see its products. Value is monthly fee × months.</div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {PIPELINE_STAGES.map(s => <span key={s} className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: STAGE_COLOR[s] }} />{s}</span>)}
          {right}
        </div>
      </div>
      {!rows.length ? <div className="text-xs text-slate-400 py-6 text-center">No products, leads or deals yet.</div> : (
        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-[13px] text-slate-700">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th scope="col" className={`${th} text-left sticky left-0 z-10 bg-slate-50`}>Service</th>
                {['Leads', ...PIPELINE_STAGES, 'Pipeline value', 'Won', 'Won value', 'Win rate'].map(h => <th key={h} scope="col" className={`${th} text-right`}>{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(r => {
                const isOpen = openRows.includes(r.key);
                return (
                  <React.Fragment key={r.key}>
                    <tr className="group hover:bg-slate-50 cursor-pointer" onClick={() => toggle(r.key)}>
                      <td className={`${sticky} bg-white group-hover:bg-slate-50`}>
                        <button type="button" aria-expanded={isOpen} className="flex items-start gap-2 text-left">
                          <span className="text-slate-400 text-[10px] mt-1 w-2.5">{r.products.length ? (isOpen ? '▼' : '▶') : ''}</span>
                          <span className="min-w-0"><span className="block font-medium text-slate-800 max-w-[220px]">{r.service}</span>{r.dept && <span className="block text-[10px] uppercase tracking-wide text-slate-400">{r.dept}</span>}</span>
                        </button>
                      </td>
                      <Cells f={r} />
                    </tr>
                    {isOpen && r.products.map(p => (
                      <tr key={`${r.key}-${p.key}`} className="bg-slate-50/60 text-slate-500">
                        <td className={`${sticky} bg-slate-50 pl-9 text-[12px]`}><span className="block max-w-[200px]">{p.name}</span></td>
                        <Cells f={p} />
                      </tr>
                    ))}
                  </React.Fragment>
                );
              })}
              <tr className="bg-slate-50 font-semibold border-t-2 border-slate-200">
                <td className={`${sticky} bg-slate-50`}><span className="pl-[18px]">All services</span></td>
                <Cells f={total} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </S.Card>
  );
}
