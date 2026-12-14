import React from 'react';
import * as S from '../../shared';
import * as C from '../../crm';
import { Modal, Btn, inputCls, openFile, uploadCrmFile, useStore } from './CrmKit';

export const fmtStamp = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso); if (isNaN(+d)) return iso;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// Adds a new version to the deal's proposal or MoU (creating the record on first upload). Versions are never removed.
export function useDocActions() {
  const proposals = useStore(C.CRM_KEYS.proposals), mous = useStore(C.CRM_KEYS.mous);
  const { profile } = React.useContext(S.CurrentUserContext) as any;
  const by = profile?.name || profile?.email || '';
  const meta = (note?: string) => ({ at: new Date().toISOString(), by, note });
  return {
    proposalOf: (oppId: string) => proposals.list.find(p => p.oppId === oppId),
    mouOf: (oppId: string) => mous.list.find(m => m.oppId === oppId),
    addProposal(opp: any, file: C.DocFile, note?: string) {
      const cur = proposals.list.find(p => p.oppId === opp.id);
      if (cur) { const out = { ...C.addDocVersion(cur, file, meta(note)), updatedAt: S.TODAY_ISO }; proposals.upsert(out); return out; }
      const out = C.addDocVersion({ id: S.uid('PRO'), title: `${opp.name} - Proposal`, oppId: opp.id, status: 'Sent', sentOn: S.TODAY_ISO, value: C.dealValue(opp), createdAt: S.TODAY_ISO }, file, meta(note));
      proposals.upsert(out); return out;
    },
    addMou(opp: any, file: C.DocFile, note: string | undefined, mouNo: string) {
      const cur = mous.list.find(m => m.oppId === opp.id);
      if (cur) { const out = { ...C.addDocVersion(cur, file, meta(note)), updatedAt: S.TODAY_ISO }; mous.upsert(out); return out; }
      const out = C.addDocVersion({ id: S.uid('MOU'), mouNo: mouNo.trim(), oppId: opp.id, status: 'Sent', monthlyFee: opp.monthlyFee || 0, billing: opp.billing || 'Monthly', startDate: opp.startDate || '', endDate: opp.endDate || '', createdAt: S.TODAY_ISO }, file, meta(note));
      mous.upsert(out); return out;
    },
    mouNoTaken: (no: string, exceptOpp: string) => mous.list.some(m => m.oppId !== exceptOpp && (m.mouNo || '').trim().toLowerCase() === no.trim().toLowerCase()),
  };
}

// Popup asking for the document when a deal reaches the Proposal / MoU stage, or when a new version is added later.
export function DocPrompt({ kind, opp, moved, onClose, onDone }: { kind: 'proposal' | 'mou'; opp: any; moved?: boolean; onClose: () => void; onDone?: (rec: any) => void }) {
  const A = useDocActions();
  const cur = kind === 'proposal' ? A.proposalOf(opp.id) : A.mouOf(opp.id);
  const next = (cur?.versions?.length || (cur?.file ? 1 : 0)) + 1;
  const [file, setFile] = React.useState<File | null>(null);
  const [note, setNote] = React.useState('');
  const [mouNo, setMouNo] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState('');
  const label = kind === 'proposal' ? 'Proposal' : 'MoU';
  const go = async () => {
    if (!file) { setErr(`Choose the ${label} file first.`); return; }
    if (kind === 'mou' && !cur) {
      if (!mouNo.trim()) { setErr('Enter the MoU No. (it becomes the project ID).'); return; }
      if (A.mouNoTaken(mouNo, opp.id)) { setErr('This MoU No. already exists.'); return; }
    }
    setBusy(true); setErr('');
    try {
      const f = await uploadCrmFile(file);
      const out = kind === 'proposal' ? A.addProposal(opp, f, note) : A.addMou(opp, f, note, mouNo);
      onDone?.(out); onClose();
    } catch (e: any) { setErr(e?.message || 'Upload failed.'); setBusy(false); }
  };
  return (
    <Modal title={moved ? `${opp.name} moved to ${kind === 'proposal' ? 'Proposal' : 'MoU'}: upload the ${label}` : `Upload ${cur ? 'a new version of the' : 'the'} ${label}`}
      sub={`This will be saved as v${next} with today's date and time. Earlier versions are kept and cannot be deleted.`} onClose={onClose}
      footer={<><Btn kind="ghost" onClick={onClose}>{moved ? 'Skip for now' : 'Cancel'}</Btn><Btn onClick={go} disabled={busy}>{busy ? 'Uploading…' : `Upload ${label} v${next}`}</Btn></>}>
      <div className="space-y-3">
        {kind === 'mou' && !cur && (
          <label className="block"><span className="block text-xs text-slate-500 mb-1">MoU No. <span className="text-red-500">*</span> <span className="text-slate-400">(becomes the project ID, must be unique)</span></span>
            <input className={inputCls} value={mouNo} onChange={e => setMouNo(e.target.value)} /></label>
        )}
        <label className="block"><span className="block text-xs text-slate-500 mb-1">{label} file <span className="text-red-500">*</span></span>
          <input type="file" onChange={e => setFile(e.target.files?.[0] || null)} className="text-sm text-slate-600" /></label>
        <label className="block"><span className="block text-xs text-slate-500 mb-1">What changed in this version (optional)</span>
          <input className={inputCls} value={note} onChange={e => setNote(e.target.value)} placeholder={next > 1 ? 'e.g. fee revised after discussion' : ''} /></label>
        {err && <div className="text-sm text-red-600">{err}</div>}
      </div>
    </Modal>
  );
}

// Read-only version history with download; the newest version is the live one.
export function DocHistory({ kind, rec, canUpload, onUpload }: { kind: 'proposal' | 'mou'; rec?: any; canUpload: boolean; onUpload: () => void }) {
  const label = kind === 'proposal' ? 'Proposal' : 'MoU';
  const versions: any[] = rec?.versions?.length ? [...rec.versions].reverse() : rec?.file?.path ? [{ n: 1, label: rec.version || 'v1', file: rec.file, at: rec.file.on || '', by: '', note: '' }] : [];
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}{rec?.mouNo ? ` · ${rec.mouNo}` : ''}</div>
        {canUpload && <button type="button" onClick={onUpload} className="text-xs text-brand-600 hover:underline">{versions.length ? '+ Upload new version' : `+ Upload ${label}`}</button>}
      </div>
      {!versions.length && <div className="text-xs text-slate-400">No {label} uploaded yet.</div>}
      <div className="space-y-1.5">
        {versions.map((v, i) => (
          <div key={v.n + v.label} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${i === 0 ? 'border-emerald-200 bg-emerald-50/50' : 'border-slate-200 bg-white'}`}>
            <span className="font-mono text-xs font-semibold text-slate-700">{v.label}</span>
            {i === 0 && <span className="text-[10px] uppercase tracking-wide bg-emerald-100 text-emerald-700 rounded-full px-1.5 py-0.5">Final</span>}
            <div className="flex-1 min-w-0"><div className="truncate text-slate-700">{v.file?.name}</div><div className="text-[11px] text-slate-400">{fmtStamp(v.at)}{v.by ? ` · ${v.by}` : ''}{v.note ? ` · ${v.note}` : ''}</div></div>
            <button type="button" onClick={() => openFile(v.file)} className="text-xs text-brand-600 hover:underline">Download</button>
          </div>
        ))}
      </div>
    </div>
  );
}
