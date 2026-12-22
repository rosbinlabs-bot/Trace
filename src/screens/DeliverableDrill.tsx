import * as S from '../shared';
import type { Deliv } from '../incentives';

const day = (iso: string) => iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

// Drill-down behind the monthly incentive: every deliverable planned for the month, and whether it counted.
export default function DeliverableDrill({ items }: { items: Deliv[] }) {
  if (!items.length) return <div className="text-[11px] text-slate-400 py-2">No deliverable is planned for this month.</div>;
  const rows = [...items].sort((a, b) => Number(a.counted) - Number(b.counted) || a.deadline.localeCompare(b.deadline));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[11px]">
        <thead><tr className="text-slate-400 text-left"><th className="py-1 pr-3 font-medium">Deliverable</th><th className="pr-3 font-medium">Due</th><th className="pr-3 font-medium">Status</th><th className="pr-3 font-medium">Completed on</th><th className="font-medium">Counting</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((d) => (
            <tr key={d.id} className="align-top">
              <td className="py-1.5 pr-3 text-slate-700">{d.name || 'Unnamed'}<div className="text-[10px] text-slate-400">{[d.type, d.phase, d.parent].filter(Boolean).join(' · ')}</div></td>
              <td className="pr-3 py-1.5 text-slate-500 whitespace-nowrap">{day(d.movedFrom || d.deadline)}{d.movedFrom && <div className="text-[10px] text-amber-600">moved to {day(d.deadline)}</div>}</td>
              <td className="pr-3 py-1.5"><S.Badge cls={S.statusColor(d.status)}>{d.status}</S.Badge></td>
              <td className="pr-3 py-1.5 text-slate-500 whitespace-nowrap">{day(d.doneOn)}</td>
              <td className={`py-1.5 ${d.counted ? 'text-emerald-600' : 'text-amber-600'}`}>{d.counted ? '✓ ' : '✕ '}{d.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
