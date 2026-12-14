import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { Modal, Btn, useStore } from './CrmKit';

// Simple CSV reader (quotes, commas, new lines) for .csv files; .xlsx goes through read-excel-file.
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

export async function downloadLeadTemplate() {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const head = C.LEAD_IMPORT_COLUMNS.map(v => ({ value: v, fontWeight: 'bold' as const }));
  const sample = ['Acme Traders', 'Ravi Kumar', 'Managing Director', 'ravi@acme.com', '9876543210', 'Referral', 'New', 'Retail', 'Ernakulam', 'acme.com', 150000, '', 'Met at an event'].map(v => ({ value: v }));
  await writeExcelFile([head, sample]).toFile('Leads import template.xlsx');
}

export default function ImportLeads({ onClose, owners, locations }: { onClose: () => void; owners: string[]; locations: string[] }) {
  const leads = useStore(C.CRM_KEYS.leads);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [fileName, setFileName] = React.useState('');
  const [res, setRes] = React.useState<ReturnType<typeof C.parseLeadRows> | null>(null);
  const [done, setDone] = React.useState(0);

  const pick = async (f?: File) => {
    if (!f) return;
    setBusy(true); setErr(''); setRes(null); setFileName(f.name);
    try {
      let rows: any[][];
      if (/\.csv$/i.test(f.name)) rows = parseCsv(await f.text());
      else if (/\.xlsx$/i.test(f.name)) { const { readSheet } = await import('read-excel-file/browser'); rows = (await readSheet(f, { worker: false } as any)) as any[][]; }
      else throw new Error('Please choose an .xlsx or .csv file. (Older .xls files: open in Excel and save as .xlsx first.)');
      const r = C.parseLeadRows(rows.map(r => r.map(c => c instanceof Date ? c.toISOString().slice(0, 10) : c)), { owners, locations, existing: leads.list, today: S.TODAY_ISO, newId: () => S.uid('LEAD') });
      setRes(r);
    } catch (e: any) { setErr(e?.message || 'Could not read that file.'); }
    setBusy(false);
  };
  const doImport = () => {
    if (!res?.ready.length) return;
    leads.set(l => [...l, ...res.ready]);
    logActivity({ module: 'CRM', action: `Imported ${res.ready.length} leads from ${fileName}` });
    setDone(res.ready.length);
  };

  if (done) return (
    <Modal title="Import complete" onClose={onClose} footer={<Btn onClick={onClose}>Done</Btn>}>
      <p className="text-sm text-slate-600"><b>{done}</b> lead{done === 1 ? '' : 's'} added to the Leads page.</p>
    </Modal>
  );
  return (
    <Modal title="Import leads from Excel" sub="Use the template for the right columns. Only Company is required." onClose={onClose}
      footer={<><Btn kind="ghost" onClick={onClose}>Cancel</Btn><Btn disabled={!res?.ready.length} onClick={doImport}>{res?.ready.length ? `Import ${res.ready.length} lead${res.ready.length === 1 ? '' : 's'}` : 'Import'}</Btn></>}>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input type="file" accept=".xlsx,.csv" onChange={e => pick(e.target.files?.[0])} className="text-sm text-slate-600" />
        <button onClick={() => downloadLeadTemplate()} className="text-sm text-brand-600 hover:underline">Download template</button>
      </div>
      {busy && <div className="text-sm text-slate-400">Reading the file…</div>}
      {err && <div className="text-sm text-red-600 mb-3">{err}</div>}
      {res && (
        <div className="space-y-4" style={{ animation: 'pop-fade .25s both' }}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-emerald-50 p-2"><div className="text-lg font-semibold text-emerald-700">{res.ready.length}</div><div className="text-[11px] text-emerald-700">Ready to import</div></div>
            <div className="rounded-lg bg-amber-50 p-2"><div className="text-lg font-semibold text-amber-700">{res.warnings.length}</div><div className="text-[11px] text-amber-700">Notices</div></div>
            <div className="rounded-lg bg-red-50 p-2"><div className="text-lg font-semibold text-red-700">{res.skipped.length}</div><div className="text-[11px] text-red-700">Skipped</div></div>
          </div>
          {res.unknownHeaders.length > 0 && <div className="text-xs text-slate-500">These columns were not recognised and will be ignored: {res.unknownHeaders.join(', ')}</div>}
          {res.ready.length > 0 && (
            <div><div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Preview (first 6)</div>
              <div className="overflow-x-auto rounded-lg border border-slate-200"><table className="w-full text-xs"><thead className="bg-slate-50"><tr>{['Company', 'Contact', 'Email', 'Location', 'Owner', 'Stage'].map(h => <th key={h} className="text-left px-2 py-1.5 text-slate-500 font-medium">{h}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{res.ready.slice(0, 6).map(r => <tr key={r.id}><td className="px-2 py-1.5">{r.name}</td><td className="px-2 py-1.5">{r.contactName || '—'}</td><td className="px-2 py-1.5">{r.email || '—'}</td><td className="px-2 py-1.5">{r.location || '—'}</td><td className="px-2 py-1.5">{r.owner || '—'}</td><td className="px-2 py-1.5">{r.stage}</td></tr>)}</tbody></table></div></div>
          )}
          {res.skipped.length > 0 && <div><div className="text-xs font-semibold text-red-600 mb-1">Skipped rows</div><div className="text-xs text-slate-600 max-h-28 overflow-y-auto space-y-0.5">{res.skipped.slice(0, 30).map((s, i) => <div key={i}>Row {s.row}: {s.reason}</div>)}</div></div>}
          {res.warnings.length > 0 && <div><div className="text-xs font-semibold text-amber-600 mb-1">Notices (these rows are still imported)</div><div className="text-xs text-slate-600 max-h-28 overflow-y-auto space-y-0.5">{res.warnings.slice(0, 30).map((s, i) => <div key={i}>Row {s.row}: {s.text}</div>)}</div></div>}
        </div>
      )}
    </Modal>
  );
}
