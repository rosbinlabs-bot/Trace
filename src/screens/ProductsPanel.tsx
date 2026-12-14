import React from 'react';
import { createPortal } from 'react-dom';
import * as S from '../shared';
import * as P from '../products';

const inputCls = 'w-full text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white text-slate-800 outline-none focus:border-brand-400 disabled:bg-slate-50';
const L = ({ t, children, hint, span }: { t: string; children: React.ReactNode; hint?: string; span?: boolean }) => (
  <label className={`block ${span ? 'col-span-2' : ''}`}><span className="block text-xs text-slate-500 mb-1">{t}</span>{children}{hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}</label>
);

// Administration -> Products: the catalogue of products and services the company sells, with how each is priced,
// billed, how long it stays valid and when it is paid. Stored in admin_data key 'products'.
export default function ProductsPanel() {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { settings } = React.useContext(S.SettingsContext);
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const list: P.Product[] = Array.isArray(admin?.[P.PRODUCTS_KEY]) ? admin[P.PRODUCTS_KEY] : [];
  const [rec, setRec] = React.useState<P.Product | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [q, setQ] = React.useState('');
  const set = (patch: Partial<P.Product>) => setRec(r => r ? { ...r, ...patch } : r);
  const categories: string[] = settings?.consultingCategories || [];

  const open = (p: P.Product | null) => { setErr(''); if (p) { setRec({ ...p }); setIsNew(false); } else { setRec(P.blankProduct(S.uid('PRD'))); setIsNew(true); } };
  const save = () => {
    if (!rec || !canEdit) return;
    const bad = P.validateProduct(rec, list); if (bad) { setErr(bad); return; }
    const out = { ...rec, name: rec.name.trim() };
    patchAdmin(P.PRODUCTS_KEY, (v: any) => { const a: P.Product[] = Array.isArray(v) ? v : []; return a.some(x => x.id === out.id) ? a.map(x => x.id === out.id ? out : x) : [...a, out]; });
    logActivity({ module: 'Products', action: `${isNew ? 'Added' : 'Updated'} ${out.kind.toLowerCase()} "${out.name}"` });
    setRec(null);
  };
  const remove = () => {
    if (!rec || !canEdit || isNew) return;
    if (!window.confirm(`Delete "${rec.name}"? This cannot be undone. Mark it inactive instead if you only want to stop offering it.`)) return;
    patchAdmin(P.PRODUCTS_KEY, (v: any) => (Array.isArray(v) ? v : []).filter((x: P.Product) => x.id !== rec.id));
    logActivity({ module: 'Products', action: `Deleted ${rec.kind.toLowerCase()} "${rec.name}"` });
    setRec(null);
  };
  const toggleActive = (p: P.Product) => { if (!canEdit) return; patchAdmin(P.PRODUCTS_KEY, (v: any) => (Array.isArray(v) ? v : []).map((x: P.Product) => x.id === p.id ? { ...x, active: !x.active } : x)); logActivity({ module: 'Products', action: `${p.active ? 'Deactivated' : 'Activated'} "${p.name}"` }); };

  const shown = list.filter(p => !q.trim() || `${p.name} ${p.category} ${p.kind}`.toLowerCase().includes(q.trim().toLowerCase()));
  const num = (v: string) => v === '' ? '' : Number(v);

  return (
    <div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">You have view-only access here. Ask a Super Admin for Edit access on Administration to change the catalogue.</div>}
      <div className="flex justify-between items-start mb-4 gap-3 flex-wrap">
        <div className="text-sm text-slate-500 max-w-2xl">Everything you sell, with how it is priced and billed, how long it stays valid and when payment is due. Add as many products and services as you need.</div>
        <div className="flex items-center gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white w-48" />
          {canEdit && <button onClick={() => open(null)} className="text-sm px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white whitespace-nowrap">+ Add product / service</button>}
        </div>
      </div>
      <S.Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Name', 'Type', 'Pricing', 'Model', 'Validity', 'Payment', 'Active'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map(p => (
                <tr key={p.id} onClick={() => open(p)} className={`cursor-pointer hover:bg-slate-50 ${p.active ? '' : 'opacity-60'}`}>
                  <S.Td><div className="font-medium text-slate-800">{p.name}</div>{p.category && <div className="text-xs text-slate-400">{p.category}</div>}</S.Td>
                  <S.Td>{p.kind}</S.Td>
                  <S.Td className="whitespace-nowrap">{P.priceSummary(p)}</S.Td>
                  <S.Td>{p.model}{p.model === 'Retainer' && Number(p.minMonths) > 0 ? <div className="text-xs text-slate-400">min {p.minMonths} months</div> : null}</S.Td>
                  <S.Td className="whitespace-nowrap">{P.validitySummary(p)}</S.Td>
                  <S.Td>{P.paymentSummary(p)}</S.Td>
                  <S.Td><button disabled={!canEdit} onClick={e => { e.stopPropagation(); toggleActive(p); }} className={`text-xs px-2 py-0.5 rounded-full ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{p.active ? 'Active' : 'Inactive'}</button></S.Td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan={7} className="text-center text-sm text-slate-400 py-10">{list.length ? 'No match.' : 'No products or services yet. Add your first one.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </S.Card>

      {rec && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[110] flex items-center justify-center p-4" onClick={() => setRec(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-base font-semibold text-slate-800">{isNew ? 'Add product / service' : rec.name || 'Edit'}</h3></div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              <fieldset disabled={!canEdit} className="grid grid-cols-2 gap-3">
                <L t="Name *" span><input className={inputCls} value={rec.name} onChange={e => set({ name: e.target.value })} /></L>
                <L t="Type"><select className={inputCls} value={rec.kind} onChange={e => set({ kind: e.target.value })}>{P.PRODUCT_KINDS.map(k => <option key={k}>{k}</option>)}</select></L>
                <L t="Category"><select className={inputCls} value={rec.category || ''} onChange={e => set({ category: e.target.value })}><option value="">—</option>{categories.map(c => <option key={c}>{c}</option>)}{rec.category && !categories.includes(rec.category) && <option>{rec.category}</option>}</select></L>
                <L t="Description" span><textarea rows={2} className={inputCls} value={rec.description || ''} onChange={e => set({ description: e.target.value })} /></L>

                <div className="col-span-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Pricing</div>
                <L t="Pricing"><select className={inputCls} value={rec.pricingType} onChange={e => set({ pricingType: e.target.value })}>{P.PRICING_TYPES.map(k => <option key={k}>{k}</option>)}</select></L>
                {rec.pricingType === 'Fixed price'
                  ? <L t="Price (₹) *"><input type="number" min={0} className={inputCls} value={rec.amount ?? ''} onChange={e => set({ amount: num(e.target.value) })} /></L>
                  : <><L t="Fee (% ) *"><input type="number" min={0} max={100} step="0.1" className={inputCls} value={rec.percent ?? ''} onChange={e => set({ percent: num(e.target.value) })} /></L>
                    <L t="Fee is a % of"><select className={inputCls} value={rec.percentBase || ''} onChange={e => set({ percentBase: e.target.value })}>{P.PERCENT_BASES.map(k => <option key={k}>{k}</option>)}</select></L></>}
                <L t="Model"><select className={inputCls} value={rec.model} onChange={e => set({ model: e.target.value })}>{P.MODELS.map(k => <option key={k}>{k}</option>)}</select></L>
                {rec.model === 'Retainer' && <>
                  <L t="Billed every"><select className={inputCls} value={rec.billingCycle || 'Monthly'} onChange={e => set({ billingCycle: e.target.value })}>{P.BILLING_CYCLES.map(k => <option key={k}>{k}</option>)}</select></L>
                  <L t="Minimum commitment (months)"><input type="number" min={0} className={inputCls} value={rec.minMonths ?? ''} onChange={e => set({ minMonths: num(e.target.value) })} /></L></>}
                <L t="Validity (months)" hint="How long it stays valid after it starts. Leave blank for no expiry."><input type="number" min={0} className={inputCls} value={rec.validityMonths ?? ''} onChange={e => set({ validityMonths: num(e.target.value) })} /></L>

                <div className="col-span-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Payment</div>
                <L t="Payment type"><select className={inputCls} value={rec.paymentType} onChange={e => set({ paymentType: e.target.value })}>{P.PAYMENT_TYPES.map(k => <option key={k}>{k}</option>)}</select></L>
                {rec.paymentType === 'Part advance' && <L t="Advance (%) *" hint="The rest is paid after the service."><input type="number" min={1} max={99} className={inputCls} value={rec.advancePct ?? ''} onChange={e => set({ advancePct: num(e.target.value) })} /></L>}
                <L t="Notes" span><textarea rows={2} className={inputCls} value={rec.notes || ''} onChange={e => set({ notes: e.target.value })} /></L>
                <label className="col-span-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={rec.active} onChange={e => set({ active: e.target.checked })} /> Active (currently offered)</label>
              </fieldset>
              <div className="mt-3 text-xs text-slate-500 bg-slate-50 rounded-lg px-3 py-2">Summary: <b>{P.priceSummary(rec)}</b> · {rec.model} · valid {P.validitySummary(rec).toLowerCase()} · {P.paymentSummary(rec).toLowerCase()}</div>
              {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-2">
              {canEdit && <button onClick={save} className="text-sm px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white">{isNew ? 'Add' : 'Save changes'}</button>}
              <button onClick={() => setRec(null)} className="text-sm px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">{canEdit ? 'Cancel' : 'Close'}</button>
              {canEdit && !isNew && <button onClick={remove} className="ml-auto text-sm px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50">Delete</button>}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
