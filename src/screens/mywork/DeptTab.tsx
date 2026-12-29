import React from 'react';
import { Card, Donut, Legend, Bars, ItemRow, Stat, PRI_HEX, PRIS, type Item } from './Charts';

const AREA_HEX = ['#7c3aed', '#0284c7', '#059669', '#f59e0b', '#db2777', '#4f46e5', '#0d9488', '#ea580c'];

// The Staffing and CRM sub tabs: the same frame, each with its own extra charts passed in as children.
export default function DeptTab({ dept, items, byClient, children }: { dept: string; items: Item[]; byClient?: boolean; children?: React.ReactNode }) {
  const [area, setArea] = React.useState(''); const [client, setClient] = React.useState(''); const [pri, setPri] = React.useState('');
  const areas = Array.from(new Set(items.map(i => i.area))).map((a, i) => ({ label: a, value: items.filter(x => x.area === a).length, color: AREA_HEX[i % AREA_HEX.length] }));
  const clients = Array.from(new Set(items.map(i => i.client).filter(Boolean) as string[]));
  const shown = items.filter(i => (!area || i.area === area) && (!client || i.client === client) && (!pri || i.pri === pri));
  const clientRows = clients.map(c => ({ key: c, label: c, segments: PRIS.map(p => ({ value: items.filter(i => i.client === c && i.pri === p).length, color: PRI_HEX[p], label: p })) }))
    .sort((a, b) => b.segments.reduce((n, s) => n + s.value, 0) - a.segments.reduce((n, s) => n + s.value, 0)).slice(0, 8);
  const filtering = area || client || pri;
  const count = (p: string) => items.filter(i => i.pri === p).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat i={0} label={`${dept} items`} value={items.length} sub="waiting on you" />
        {['Critical', 'High', 'Normal'].map((p, i) => <Stat key={p} i={i + 1} label={p} value={count(p)} tone={p === 'Critical' && count(p) ? 'text-red-600' : p === 'High' && count(p) ? 'text-amber-600' : 'text-slate-800'} sub={pri === p ? 'filtering' : 'tap to filter'} onClick={() => setPri(pri === p ? '' : p)} />)}
      </div>
      {children}
      {items.length > 0 && <div className={`grid gap-4 ${byClient && clientRows.length ? 'md:grid-cols-2' : ''}`}>
        <Card i={1} title="By area" sub="Tap a slice to filter.">
          <div className="flex items-center gap-4">
            <Donut parts={areas} picked={area} onPick={a => setArea(area === a ? '' : a)} centre={items.length} caption="items" />
            <Legend parts={areas} picked={area} onPick={(a: string) => setArea(area === a ? '' : a)} />
          </div>
        </Card>
        {byClient && clientRows.length > 0 && <Card i={2} title="By client" sub="Coloured by urgency. Tap to filter.">
          <Bars wide rows={clientRows} picked={client} onPick={c => setClient(client === c ? '' : c)} />
        </Card>}
      </div>}
      <Card i={3} title="What needs you" sub={filtering ? [area, client, pri].filter(Boolean).join(' · ') : 'Most urgent first.'}
        right={filtering ? <button type="button" onClick={() => { setArea(''); setClient(''); setPri(''); }} className="text-xs text-slate-500 underline">Clear filters</button> : <span className="text-xs text-slate-400">{items.length} items</span>}>
        {!shown.length && <p className="text-sm text-slate-400 py-6 text-center">{filtering ? 'Nothing matches.' : `Nothing in ${dept} needs you right now.`}</p>}
        {shown.map(i => <ItemRow key={i.key} it={i} />)}
      </Card>
    </div>
  );
}
