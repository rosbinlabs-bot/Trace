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
  const { settings, setSettings } = React.useContext(S.SettingsContext) as any;
  const { email } = React.useContext(S.CurrentUserContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const canEdit = S.capAtLeast(S.capabilityFor('Administration', email, admin), 'Edit');
  const list: P.Product[] = Array.isArray(admin?.[P.PRODUCTS_KEY]) ? admin[P.PRODUCTS_KEY] : [];
  const [rec, setRec] = React.useState<P.Product | null>(null);
  const [isNew, setIsNew] = React.useState(false);
  const [err, setErr] = React.useState('');
  const [q, setQ] = React.useState('');
  const set = (patch: Partial<P.Product>) => setRec(r => r ? { ...r, ...patch } : r);
  const [dept, setDept] = React.useState('PMS');
  const [svc, setSvc] = React.useState<string | null>(null);          // the service opened under the department
  const [svcRec, setSvcRec] = React.useState<any | null>(null);         // the service form
  const [svcIsNew, setSvcIsNew] = React.useState(false);
  const [svcErr, setSvcErr] = React.useState('');
  const infoMap: Record<string, any> = admin?.[P.SERVICE_INFO_KEY] && !Array.isArray(admin[P.SERVICE_INFO_KEY]) ? admin[P.SERVICE_INFO_KEY] : {};
  const infoOf = (d: string, n: string): Partial<P.ServiceInfo> => infoMap[P.serviceInfoKey(d, n)] || {};
  const servicesOf = (d: string): string[] => P.servicesFor(d, admin?.[P.SERVICES_KEY], settings?.consultingCategories || []);
  const DEPT_NOTE: Record<string, string> = {
    PMS: 'PMS services are the ones in Project Settings (shown there as Services). Each service holds its products.',
    Staffing: 'Staffing sells one service today: Contract Staffing.',
    HPO: 'HPO sells one service today: Recruitment Services.',
  };

  const open = (p: P.Product | null, service?: string) => {
    setErr('');
    if (p) { setRec({ ...p, dept: P.productDept(p), service: P.productService(p) }); setIsNew(false); }
    else { setRec({ ...P.blankProduct(S.uid('PRD')), dept, service: service ?? servicesOf(dept)[0] ?? '', kind: P.kindFor(dept) }); setIsNew(true); }
  };
  const deptId: Record<string, string> = { PMS: 'pms', Staffing: 'staffing' };
  const owners: string[] = React.useMemo(() => {
    const d = deptId[dept];
    return [...new Set((admin?.users || []).filter((u: any) => u.status === 'Active' && u.type !== 'Client' && u.name && (!d || S.inDept(u.email, admin, d))).map((u: any) => String(u.name)))].sort() as string[];
  }, [admin, dept]);
  const openService = (name: string | null) => {
    setSvcErr('');
    if (name) { setSvcRec({ ...P.blankServiceInfo(), ...infoOf(dept, name), name }); setSvcIsNew(false); }
    else { setSvcRec({ ...P.blankServiceInfo(), name: '' }); setSvcIsNew(true); }
  };
  const setSv = (patch: any) => setSvcRec((r: any) => r ? { ...r, ...patch } : r);
  const saveService = () => {
    if (!svcRec || !canEdit) return;
    const n = String(svcRec.name || '').trim();
    const bad = P.validateService(n, servicesOf(dept), svcIsNew); if (bad) { setSvcErr(bad); return; }
    if (svcIsNew) {
      if (dept === 'PMS') setSettings((s: any) => ({ ...s, consultingCategories: [...(s.consultingCategories || []), n] }));
      else patchAdmin(P.SERVICES_KEY, (v: any) => ({ ...(v && !Array.isArray(v) ? v : {}), [dept]: [...servicesOf(dept), n] }));
    }
    const info = { ...svcRec, name: n };
    patchAdmin(P.SERVICE_INFO_KEY, (v: any) => ({ ...(v && !Array.isArray(v) ? v : {}), [P.serviceInfoKey(dept, n)]: info }));
    logActivity({ module: 'Products', action: `${svcIsNew ? 'Added' : 'Updated'} ${dept} service "${n}"` });
    setSvcRec(null); if (svcIsNew) setSvc(n);
  };
  const removeService = () => {
    if (!svcRec || !canEdit || svcIsNew) return;
    const n = svcRec.name;
    if (list.some(p => P.productDept(p) === dept && P.productService(p) === n)) { setSvcErr('This service still has products. Move or delete them first.'); return; }
    if (!window.confirm(`Delete the service "${n}"? This cannot be undone.`)) return;
    if (dept === 'PMS') setSettings((s: any) => ({ ...s, consultingCategories: (s.consultingCategories || []).filter((x: string) => x !== n) }));
    else patchAdmin(P.SERVICES_KEY, (v: any) => ({ ...(v && !Array.isArray(v) ? v : {}), [dept]: servicesOf(dept).filter(x => x !== n) }));
    patchAdmin(P.SERVICE_INFO_KEY, (v: any) => { const o = { ...(v && !Array.isArray(v) ? v : {}) }; delete o[P.serviceInfoKey(dept, n)]; return o; });
    logActivity({ module: 'Products', action: `Deleted ${dept} service "${n}"` });
    setSvcRec(null); setSvc(null);
  };
  const save = () => {
    if (!rec || !canEdit) return;
    const bad = P.validateProduct(rec, list) || (!rec.service ? 'Choose a service for this product.' : ''); if (bad) { setErr(bad); return; }
    const d = P.productDept(rec);
    const out = { ...rec, name: rec.name.trim(), dept: d, kind: P.kindFor(d, rec.kind), category: rec.service || rec.category || '' };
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

  const shown = list.filter(p => !q.trim() || `${p.name} ${P.productDept(p)} ${P.productService(p)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const num = (v: string) => v === '' ? '' : Number(v);

  return (
    <div>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">You have view-only access here. Ask a Super Admin for Edit access on Administration to change the catalogue.</div>}
      <div className="flex justify-between items-start mb-4 gap-3 flex-wrap">
        <div className="text-sm text-slate-500 max-w-2xl">Pick a department, then a service. Each service has its own products, and every product has a product sheet with scope, deliverables, pricing, billing, validity and payment.</div>
        <div className="flex items-center gap-2">
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="text-sm border border-slate-200 rounded-lg px-3 py-2 bg-white w-48" />
          {canEdit && <button onClick={() => openService(null)} className="text-sm px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white whitespace-nowrap">+ Add service</button>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mb-2">
        {P.DEPARTMENTS.map(d => { const n = servicesOf(d).length; return (
          <button key={d} onClick={() => { setDept(d); setSvc(null); setSvcErr(''); }} className={`text-sm px-3.5 py-1.5 rounded-xl border transition-colors ${dept === d ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'}`}>{d}<span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full ${dept === d ? 'bg-white/25' : 'bg-slate-100 text-slate-500'}`}>{n} service{n === 1 ? '' : 's'}</span></button>); })}
      </div>
      <div className="text-xs text-slate-400 mb-4">{DEPT_NOTE[dept]}</div>
      {(() => {
        const svcs = servicesOf(dept);
        const inDept = shown.filter(p => P.productDept(p) === dept);
        const countAll = (n: string) => list.filter(p => P.productDept(p) === dept && P.productService(p) === n).length;
        const loose = inDept.filter(p => !svcs.includes(P.productService(p)));
        const productTable = (items: P.Product[]) => (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[780px]">
              <thead className="bg-slate-50 border-b border-slate-200"><tr>{['Product', 'Pricing', 'Model', 'Validity', 'Payment', 'Active'].map(h => <S.Th key={h}>{h}</S.Th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {items.map(p => (
                  <tr key={p.id} onClick={() => open(p)} className={`cursor-pointer hover:bg-slate-50 ${p.active ? '' : 'opacity-60'}`}>
                    <S.Td><div className="font-medium text-slate-800">{p.name}</div>{p.description && <div className="text-xs text-slate-400 truncate max-w-xs">{p.description}</div>}</S.Td>
                    <S.Td className="whitespace-nowrap">{P.priceSummary(p)}</S.Td>
                    <S.Td>{p.model}{p.model === 'Retainer' && Number(p.minMonths) > 0 ? <div className="text-xs text-slate-400">min {p.minMonths} months</div> : null}</S.Td>
                    <S.Td className="whitespace-nowrap">{P.validitySummary(p)}</S.Td>
                    <S.Td>{P.paymentSummary(p)}</S.Td>
                    <S.Td><button disabled={!canEdit} onClick={e => { e.stopPropagation(); toggleActive(p); }} className={`text-xs px-2 py-0.5 rounded-full ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{p.active ? 'Active' : 'Inactive'}</button></S.Td>
                  </tr>))}
              </tbody>
            </table>
          </div>);

        // ---- one service opened: its details and its products ----
        if (svc !== null) {
          const loosePage = svc === '__loose';
          const info = loosePage ? {} : infoOf(dept, svc);
          const items = loosePage ? loose : inDept.filter(p => P.productService(p) === svc);
          const line = (label: string, v?: string) => v ? <div><div className="text-[11px] uppercase tracking-wide text-slate-400">{label}</div><div className="text-sm text-slate-700 whitespace-pre-line">{v}</div></div> : null;
          return (
            <div className="space-y-4">
              <button onClick={() => setSvc(null)} className="text-sm text-brand-600 hover:text-brand-700">← {dept} services</button>
              <S.Card className="p-5">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-400">{dept} › Service</div>
                    <div className="text-lg font-semibold text-slate-800">{loosePage ? 'Products not in a listed service' : svc}{info.active === false && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 align-middle">Inactive</span>}</div>
                  </div>
                  {canEdit && !loosePage && <button onClick={() => openService(svc)} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Edit service</button>}
                </div>
                {!loosePage && (info.description || info.targetClients || info.scope || info.deliverables || info.duration || info.owner || info.notes) ? (
                  <div className="grid gap-4 md:grid-cols-2 mt-4">
                    {line('About', info.description)}{line('Who it is for', info.targetClients)}{line('Scope', info.scope)}{line('Typical deliverables', info.deliverables)}{line('Typical duration', info.duration)}{line('Service owner', info.owner)}{line('Notes', info.notes)}
                  </div>
                ) : !loosePage && <div className="text-xs text-slate-400 mt-3">No details added for this service yet.{canEdit ? ' Use Edit service to add them.' : ''}</div>}
              </S.Card>
              <S.Card className="overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                  <div className="flex-1"><div className="text-sm font-semibold text-slate-800">Products</div><div className="text-xs text-slate-400">{items.length} under this service</div></div>
                  {canEdit && !loosePage && <button onClick={() => open(null, svc)} className="text-xs px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white">+ Add product</button>}
                </div>
                {items.length ? productTable(items) : <div className="text-center text-sm text-slate-400 py-8">{q.trim() ? 'No match.' : 'No products yet.'}{canEdit && !loosePage ? ' Use + Add product.' : ''}</div>}
              </S.Card>
            </div>);
        }

        // ---- the department: its services ----
        const rows = svcs.map(n => ({ n, info: infoOf(dept, n), items: inDept.filter(p => P.productService(p) === n) })).filter(r => !q.trim() || r.items.length || r.n.toLowerCase().includes(q.trim().toLowerCase()));
        return (
          <div className="space-y-3">
            {!rows.length && !loose.length && <S.Card className="p-10 text-center text-sm text-slate-400">{q.trim() ? 'No match.' : `No services under ${dept} yet.`}{canEdit && !q.trim() ? ' Click + Add service to create the first one.' : ''}</S.Card>}
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {rows.map(r => (
                <button key={r.n} onClick={() => setSvc(r.n)} className={`bento text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-brand-300 hover:shadow-sm transition-all ${r.info.active === false ? 'opacity-60' : ''}`}>
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0 text-sm font-semibold text-slate-800">{r.n}</div>
                    {r.info.active === false && <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">Inactive</span>}
                    <span className="text-slate-300">›</span>
                  </div>
                  {r.info.description ? <div className="text-xs text-slate-500 mt-1 line-clamp-2">{r.info.description}</div> : <div className="text-xs text-slate-300 mt-1">No description yet</div>}
                  <div className="text-xs text-slate-400 mt-3">{countAll(r.n)} product{countAll(r.n) === 1 ? '' : 's'}{r.info.owner ? ` · ${r.info.owner}` : ''}</div>
                </button>))}
              {loose.length > 0 && (
                <button onClick={() => setSvc('__loose')} className="bento text-left bg-amber-50 rounded-2xl border border-amber-200 p-4 hover:shadow-sm transition-all">
                  <div className="text-sm font-semibold text-amber-800">Not in a listed service</div>
                  <div className="text-xs text-amber-700 mt-1">These products use a service that is no longer in the list.</div>
                  <div className="text-xs text-amber-700 mt-3">{loose.length} product{loose.length === 1 ? '' : 's'}</div>
                </button>)}
            </div>
          </div>);
      })()}

      {rec && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[110] flex items-center justify-center p-4" onClick={() => setRec(null)}>
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-base font-semibold text-slate-800">{isNew ? 'New product sheet' : rec.name || 'Product sheet'}</h3><div className="text-xs text-slate-400 mt-0.5">{rec.dept} › {rec.service || 'no service yet'}</div></div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              <fieldset disabled={!canEdit} className="grid grid-cols-2 gap-3">
                <L t="Name *" span><input className={inputCls} value={rec.name} onChange={e => set({ name: e.target.value })} /></L>
                <L t="Department"><select className={inputCls} value={rec.dept || 'PMS'} onChange={e => { const d = e.target.value; set({ dept: d, service: servicesOf(d)[0] || '', kind: P.kindFor(d, rec.kind) }); }}>{P.DEPARTMENTS.map(k => <option key={k}>{k}</option>)}</select></L>
                <L t="Service *"><select className={inputCls} value={rec.service || ''} onChange={e => set({ service: e.target.value })}><option value="">—</option>{servicesOf(rec.dept || 'PMS').map(c => <option key={c}>{c}</option>)}{rec.service && !servicesOf(rec.dept || 'PMS').includes(rec.service) && <option>{rec.service}</option>}</select></L>
                <L t="Overview" span><textarea rows={2} className={inputCls} value={rec.description || ''} onChange={e => set({ description: e.target.value })} /></L>

                <div className="col-span-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">Scope &amp; deliverables</div>
                <L t="Scope of work" span><textarea rows={3} className={inputCls} value={rec.scope || ''} onChange={e => set({ scope: e.target.value })} placeholder="What is covered by this product." /></L>
                <L t="Deliverables" span hint="One per line."><textarea rows={3} className={inputCls} value={rec.deliverables || ''} onChange={e => set({ deliverables: e.target.value })} /></L>
                <L t="Not included" span><textarea rows={2} className={inputCls} value={rec.exclusions || ''} onChange={e => set({ exclusions: e.target.value })} /></L>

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
      {svcRec && createPortal(
        <div className="fixed inset-0 bg-black/40 z-[110] flex items-center justify-center p-4" onClick={() => setSvcRec(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-base font-semibold text-slate-800">{svcIsNew ? 'Add a service' : svcRec.name}</h3><div className="text-xs text-slate-400 mt-0.5">{dept}</div></div>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
              <fieldset disabled={!canEdit} className="grid grid-cols-2 gap-3">
                <L t="Service name *" span hint={svcIsNew ? undefined : 'The name cannot be changed after it is created, because products and projects use it.'}><input className={inputCls} value={svcRec.name} disabled={!svcIsNew} onChange={e => setSv({ name: e.target.value })} placeholder="e.g. Business Transformation" /></L>
                <L t="About this service" span><textarea rows={3} className={inputCls} value={svcRec.description} onChange={e => setSv({ description: e.target.value })} placeholder="What this service is, in a few lines." /></L>
                <L t="Who it is for" span><textarea rows={2} className={inputCls} value={svcRec.targetClients} onChange={e => setSv({ targetClients: e.target.value })} placeholder="Type of clients or industries." /></L>
                <L t="Scope" span><textarea rows={3} className={inputCls} value={svcRec.scope} onChange={e => setSv({ scope: e.target.value })} placeholder="What is covered, and what is not." /></L>
                <L t="Typical deliverables" span hint="One per line."><textarea rows={3} className={inputCls} value={svcRec.deliverables} onChange={e => setSv({ deliverables: e.target.value })} /></L>
                <L t="Typical duration"><input className={inputCls} value={svcRec.duration} onChange={e => setSv({ duration: e.target.value })} placeholder="e.g. 3 to 6 months" /></L>
                <L t="Service owner"><select className={inputCls} value={svcRec.owner} onChange={e => setSv({ owner: e.target.value })}><option value="">—</option>{owners.map(o => <option key={o}>{o}</option>)}{svcRec.owner && !owners.includes(svcRec.owner) && <option>{svcRec.owner}</option>}</select></L>
                <L t="Notes" span><textarea rows={2} className={inputCls} value={svcRec.notes} onChange={e => setSv({ notes: e.target.value })} /></L>
                <label className="col-span-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={svcRec.active} onChange={e => setSv({ active: e.target.checked })} /> Active (currently offered)</label>
              </fieldset>
              {svcErr && <div className="text-sm text-red-600 mt-3">{svcErr}</div>}
            </div>
            <div className="px-5 py-3 border-t border-slate-100 flex items-center gap-2">
              {canEdit && <button onClick={saveService} className="text-sm px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white">{svcIsNew ? 'Add service' : 'Save changes'}</button>}
              <button onClick={() => setSvcRec(null)} className="text-sm px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">{canEdit ? 'Cancel' : 'Close'}</button>
              {canEdit && !svcIsNew && <button onClick={removeService} className="ml-auto text-sm px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50">Delete service</button>}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
