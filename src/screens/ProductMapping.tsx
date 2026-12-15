import React from 'react';
import * as S from '../shared';
import * as P from '../products';

// Administration -> Roles & Permissions -> Product mapping: for each person in the BD team, tick the products they can sell.
// A person can be mapped to products from any department. In the CRM lead and deal forms they can pick only these.
export default function ProductMapping({ canEdit }: { canEdit: boolean }) {
  const { admin, patchAdmin } = React.useContext(S.AdminDataContext);
  const { logActivity } = React.useContext(S.ActivityLogContext);
  const [open, setOpen] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');
  const products: P.Product[] = Array.isArray(admin?.[P.PRODUCTS_KEY]) ? admin[P.PRODUCTS_KEY] : [];
  const team = React.useMemo(() => (admin?.users || []).filter((u: any) => u.type !== 'Client' && u.status === 'Active' && u.email && !S.isL1(u.email, admin) && S.inDept(u.email, admin, 'bd') && S.crmAnyAccess(u.email, admin))
    .sort((a: any, b: any) => String(a.name || a.email).localeCompare(String(b.name || b.email))), [admin]);
  const stored = admin?.[P.PRODUCT_MAP_KEY] && !Array.isArray(admin[P.PRODUCT_MAP_KEY]) ? admin[P.PRODUCT_MAP_KEY] : {};
  const idsOf = (email: string) => P.mappedProductIds(admin, email).filter(id => products.some(p => p.id === id));
  const setIds = (u: any, ids: string[], what: string) => {
    if (!canEdit) return;
    patchAdmin(P.PRODUCT_MAP_KEY, (v: any) => ({ ...(v && !Array.isArray(v) ? v : {}), [String(u.email).toLowerCase()]: [...new Set(ids)] }));
    logActivity({ module: 'Roles & Permissions', action: `Product mapping for ${u.name || u.email}: ${what}` });
  };
  const live = products.filter(p => p.active);
  const mapped = team.filter((u: any) => idsOf(u.email).length > 0).length;
  const deptOf = (id: string) => { const p = products.find(x => x.id === id); return p ? P.productDept(p) : ''; };
  const shown = team.filter((u: any) => !q.trim() || `${u.name} ${u.designation}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="space-y-4">
      <S.Card className="p-4">
        <div className="font-semibold text-slate-800">Product mapping</div>
        <div className="text-sm text-slate-500 mt-1 max-w-3xl">Tick the products each BD teammate can sell. They can be mapped to products from more than one department. When they add a lead or a deal, the product list shows only these. L1 and Super Admin can always pick any product. Someone with nothing mapped cannot pick a product, but can still save the lead.</div>
        <div className="grid grid-cols-3 gap-3 mt-4 max-w-xl">
          {[['BD team members', team.length], ['With products mapped', mapped], ['Not mapped yet', team.length - mapped]].map(([l, v]) => <div key={String(l)} className="rounded-xl bg-slate-50 px-3 py-2"><div className="text-xs text-slate-500">{l}</div><div className={`text-lg font-semibold ${l === 'Not mapped yet' && Number(v) > 0 ? 'text-amber-600' : 'text-slate-800'}`}>{v}</div></div>)}
        </div>
      </S.Card>
      {!canEdit && <div className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">You have view-only access here. Only a Super Admin can change product mapping.</div>}
      {!live.length && <S.Card className="p-8 text-center text-sm text-slate-400">There are no active products yet. Add them in Administration → Products first.</S.Card>}
      {live.length > 0 && (
        <S.Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
            <div className="flex-1 text-sm font-semibold text-slate-800">BD team</div>
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 bg-white w-48" />
          </div>
          {!shown.length && <div className="p-8 text-center text-sm text-slate-400">{team.length ? 'No match.' : 'No one is tagged to Business Development yet. Tag people in the Overview & switch tab.'}</div>}
          {shown.map((u: any) => {
            const ids = idsOf(u.email); const isOpen = open === u.email;
            const depts = P.DEPARTMENTS.filter(d => ids.some(id => deptOf(id) === d));
            return (
              <div key={u.email} className="border-b border-slate-100 last:border-0">
                <button onClick={() => setOpen(isOpen ? null : u.email)} className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-slate-50">
                  <span className={`text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`}>›</span>
                  <span className="flex-1 min-w-0"><span className="block text-sm font-medium text-slate-800">{u.name || u.email}</span><span className="block text-xs text-slate-400">{u.designation || '—'}</span></span>
                  <span className="flex items-center gap-1.5 flex-wrap justify-end">
                    {depts.map(d => <span key={d} className="text-[10px] px-2 py-0.5 rounded-full bg-brand-50 text-brand-700">{d}</span>)}
                    <span className={`text-xs px-2 py-0.5 rounded-full ${ids.length ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{ids.length ? `${ids.length} product${ids.length === 1 ? '' : 's'}` : 'None mapped'}</span>
                  </span>
                </button>
                {isOpen && (
                  <fieldset disabled={!canEdit} className="px-5 pb-4 pt-1 space-y-4">
                    <div className="flex gap-2">
                      <button onClick={() => setIds(u, live.map(p => p.id), 'all products')} className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Select all</button>
                      <button onClick={() => setIds(u, [], 'cleared')} className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Clear</button>
                    </div>
                    {P.DEPARTMENTS.map(d => {
                      const inD = live.filter(p => P.productDept(p) === d); if (!inD.length) return null;
                      const allOn = inD.every(p => ids.includes(p.id));
                      const names = [...new Set(inD.map(p => P.productService(p)))];
                      return (
                        <div key={d}>
                          <div className="flex items-center gap-2 mb-1.5">
                            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-2"><input type="checkbox" checked={allOn} onChange={e => setIds(u, e.target.checked ? [...ids, ...inD.map(p => p.id)] : ids.filter(id => !inD.some(p => p.id === id)), `${e.target.checked ? 'all' : 'no'} ${d} products`)} /> {d}</label>
                          </div>
                          <div className="space-y-2 pl-1">
                            {names.map(n => { const inS = inD.filter(p => P.productService(p) === n); return (
                              <div key={n}>
                                <div className="text-xs text-slate-400 mb-1">{n || 'No service'}</div>
                                <div className="flex flex-wrap gap-2">
                                  {inS.map(p => { const on = ids.includes(p.id); return (
                                    <label key={p.id} className={`text-sm px-3 py-1.5 rounded-lg border cursor-pointer select-none ${on ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                                      <input type="checkbox" className="mr-2" checked={on} onChange={e => setIds(u, e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id), `${e.target.checked ? 'added' : 'removed'} "${p.name}"`)} />{p.name}
                                    </label>); })}
                                </div>
                              </div>); })}
                          </div>
                        </div>);
                    })}
                  </fieldset>
                )}
              </div>);
          })}
        </S.Card>
      )}
    </div>
  );
}
