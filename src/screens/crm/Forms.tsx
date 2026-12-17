import React from 'react';
import * as C from '../../crm';
import * as P from '../../products';
import { inputCls, fmtMoney } from './CrmKit';

// Layout pieces for the Lead and Opportunity forms: sectioned cards, pill choices, a product picker
// and a live price panel, instead of one long list of boxes.
export const Section = ({ title, hint, children, accent = 'bg-brand-400' }: { title: string; hint?: string; children: React.ReactNode; accent?: string }) => (
  <div className="relative rounded-2xl border border-slate-200 bg-white p-4 pl-5 mb-3 overflow-hidden">
    <span className={`absolute left-0 top-0 bottom-0 w-1 ${accent}`} />
    <div className="mb-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>{hint && <div className="text-xs text-slate-400 mt-0.5">{hint}</div>}</div>
    {children}
  </div>
);
export const Lbl = ({ t, children, className = '' }: { t: string; children: React.ReactNode; className?: string }) => (
  <label className={`block ${className}`}><span className="block text-[11px] text-slate-500 mb-1">{t}</span>{children}</label>
);
export function PillChoice({ value, options, onChange, tone }: { value: string; options: string[]; onChange: (v: string) => void; tone?: (o: string) => string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(o => {
        const on = o === value;
        return <button key={o} type="button" onClick={() => onChange(on ? '' : o)}
          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${on ? `${tone?.(o) || 'bg-brand-500 text-white'} border-transparent shadow-sm scale-[1.03]` : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>{o}</button>;
      })}
    </div>
  );
}
export function Stepper({ value, steps, onChange }: { value: string; steps: string[]; onChange: (v: string) => void }) {
  const idx = steps.indexOf(value);
  return (
    <div className="flex items-stretch gap-1">
      {steps.map((st, i) => {
        const lost = st === 'Lost', future = st === 'Future prospects', on = st === value, past = idx > -1 && i < idx && !lost && value !== 'Lost' && value !== 'Future prospects';
        return (
          <button key={st} type="button" onClick={() => onChange(st)}
            className={`flex-1 min-w-0 px-2 py-2 rounded-lg text-xs font-medium border transition-all truncate ${on ? (lost ? 'bg-red-500 text-white border-transparent' : future ? 'bg-cyan-600 text-white border-transparent' : 'bg-brand-500 text-white border-transparent shadow-sm') : past ? 'bg-brand-50 text-brand-700 border-brand-100' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}`}>{st}</button>
        );
      })}
    </div>
  );
}
export function Hero({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  const ini = String(title || '?').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-brand-50 to-violet-50 border border-brand-100 p-3.5 mb-3">
      <div className="w-11 h-11 rounded-xl bg-white text-brand-600 font-semibold flex items-center justify-center shadow-sm shrink-0">{ini}</div>
      <div className="min-w-0 flex-1"><div className="text-sm font-semibold text-slate-800 truncate">{title || 'New'}</div>{sub && <div className="text-xs text-slate-500 truncate">{sub}</div>}</div>
      {right}
    </div>
  );
}

// Pick a product or service; its price is applied to the form automatically.
export function ProductPricing({ rec, setRec, products, mode, allowed = null }: { rec: any; setRec: (p: any) => void; products: P.Product[]; mode: 'lead' | 'opp'; allowed?: Set<string> | null }) {
  const list = P.pickableProducts(products, allowed, rec.productId);
  const sel = products.find(p => p.id === rec.productId);
  const feeKey = mode === 'lead' ? 'estValue' : 'monthlyFee';
  // On a lead, estimated revenue only makes sense for PMS products (Staffing and HPO are priced differently). Deals always show it.
  const feeOnly = P.isFeeOnlyProduct(sel);
  // The fee % shown for a recruitment deal: the agreed one once there is one, else the standard.
  const agreedNow = rec.agreedPercent !== undefined && rec.agreedPercent !== '' ? rec.agreedPercent : sel?.percent;
  const agreedShown = feeOnly && mode === 'opp' && P.FEE_AGREED_STAGES.includes(rec.stage);
  const feeLine = (p: P.Product) => P.isFeeOnlyProduct(p) && p.id === rec.productId && agreedShown && agreedNow !== '' && agreedNow !== undefined ? `${agreedNow}% of ${(p.percentBase || 'value').toLowerCase()}` : P.priceSummary(p);
  const showRev = !feeOnly && (mode === 'opp' || !sel || P.productDept(sel) === 'PMS');
  const patchFor = (p: P.Product | undefined, base: any) => {
    if (!p) return { productId: '', productName: '', paymentTerms: '', baseValue: '' };
    const a = P.applyProduct(p, base);
    const out: any = { productId: p.id, productName: p.name, baseValue: base ?? '', paymentTerms: a.paymentTerms, validityMonths: a.validityMonths, [feeKey]: a.missingBase || (mode === 'lead' && P.productDept(p) !== 'PMS') ? '' : a.monthlyFee };
    if (mode === 'opp') Object.assign(out, { months: a.months, billing: a.billing });
    if (P.isFeeOnlyProduct(p)) Object.assign(out, { category: P.productService(p), agreedPercent: '', ...(mode === 'opp' ? { billing: 'After service' } : {}) });
    return out;
  };
  const a = sel ? P.applyProduct(sel, rec.baseValue) : null;
  const total = mode === 'opp' ? C.dealValue(rec) : (Number(rec.estValue) || 0) * (a?.months || 12);
  return (
    <>
      {!list.length
        ? <div className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-3">{allowed && products.some(p => p.active) ? 'No products are mapped to you yet. Ask an administrator to map them in Administration → Roles & Permissions → Product mapping. You can still type a fee below.' : <>No products yet. Add them in <b>Administration → Products</b>, then pick one here to fill the price automatically. You can still type a fee below.</>}</div>
        : <div className="grid grid-cols-2 gap-2">
          {list.map(p => {
            const on = p.id === rec.productId;
            return (
              <button key={p.id} type="button" onClick={() => setRec(on ? patchFor(undefined, '') : patchFor(p, rec.baseValue))}
                className={`text-left rounded-xl border p-2.5 transition-all ${on ? 'border-brand-400 bg-brand-50/60 ring-2 ring-brand-200' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'}`}>
                <div className="flex items-center gap-1.5"><span className="text-sm font-medium text-slate-800 truncate flex-1">{p.name}</span>{on && <span className="text-brand-600 text-xs">✓</span>}</div>
                <div className="text-[11px] text-slate-400">{P.productDept(p)}{P.productService(p) ? ` · ${P.productService(p)}` : ''} · {p.model}</div>
                <div className="text-xs text-slate-600 mt-1">{feeLine(p)}</div>
              </button>
            );
          })}
        </div>}
      {sel && a?.needsBase && !feeOnly && (
        <Lbl t={`Estimated ${(sel.percentBase || 'value').toLowerCase()} (₹) — the ${sel.percent}% fee is worked out from this`} className="mt-3">
          <input type="number" min={0} className={inputCls} value={rec.baseValue ?? ''} onChange={e => setRec(patchFor(sel, e.target.value === '' ? '' : Number(e.target.value)))} />
        </Lbl>
      )}
      {showRev && <div className="grid grid-cols-3 gap-2 mt-3">
        <Lbl t={mode === 'lead' ? 'Fee per month (₹)' : 'Fee per month (₹)'} className={mode === 'lead' ? 'col-span-3' : ''}>
          <input type="number" min={0} className={inputCls} value={rec[feeKey] ?? ''} onChange={e => setRec({ [feeKey]: e.target.value === '' ? '' : Number(e.target.value) })} />
        </Lbl>
        {mode === 'opp' && <>
          <Lbl t="Months"><input type="number" min={1} className={inputCls} value={rec.months ?? ''} onChange={e => setRec({ months: e.target.value === '' ? '' : Number(e.target.value) })} /></Lbl>
          <Lbl t="Billing"><select className={inputCls} value={rec.billing || 'Monthly'} onChange={e => setRec({ billing: e.target.value })}>{C.BILLING_TYPES.map(b => <option key={b}>{b}</option>)}</select></Lbl>
        </>}
      </div>}
      {showRev ? <div className="mt-3 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 text-white px-4 py-3 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-300">{mode === 'opp' ? 'Deal value' : 'Estimated value'}</div>
          <div className="text-xl font-semibold tabular-nums">{fmtMoney(total)}</div>
        </div>
        <div className="text-[11px] text-slate-300 text-right leading-relaxed">
          {sel ? <><div>{a?.paymentTerms}</div>{a?.validityMonths ? <div>Valid {a.validityMonths} months</div> : <div>No expiry</div>}</> : <div>Pick a product to apply its price and terms</div>}
          {a?.missingBase && <div className="text-amber-300">Enter the amount to price it</div>}
        </div>
      </div>
      : feeOnly && sel ? <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600">
          <div className="text-sm font-medium text-slate-800">{feeLine(sel)}</div>
          <div className="mt-0.5 text-slate-500">{a?.paymentTerms}{a?.validityMonths ? ` · Valid ${a.validityMonths} months` : ''}</div>
          {mode === 'opp' && P.FEE_AGREED_STAGES.includes(rec.stage)
            ? <Lbl t={`Final agreed fee (% of ${(sel.percentBase || 'value').toLowerCase()})`} className="mt-3">
                <input type="number" min={0} step="0.01" className={inputCls} value={rec.agreedPercent ?? sel.percent ?? ''} onChange={e => setRec({ agreedPercent: e.target.value === '' ? '' : Number(e.target.value) })} />
                <div className="text-[11px] text-slate-400 mt-1">{sel.percent !== '' && sel.percent !== undefined ? `Standard fee is ${sel.percent}%. Change this to the percentage agreed with the client.` : 'Enter the percentage agreed with the client.'}</div>
              </Lbl>
            : mode === 'opp' ? <div className="mt-1 text-slate-400">The final agreed fee % is asked for once the deal reaches the Proposal stage.</div> : null}
        </div>
      : <div className="mt-3 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-500">Estimated revenue is not captured on a {sel ? P.productDept(sel) : ''} lead. It is priced when the lead becomes a deal.{a?.paymentTerms ? <div className="mt-1">{a.paymentTerms}</div> : null}</div>}
    </>
  );
}

// People who are not L1 can pick only the products mapped to them (Administration -> Roles & Permissions -> Product mapping).
const useAllowed = (ctx: any): Set<string> | null => P.allowedProductSet(ctx?.admin, ctx?.email || '', !!ctx?.isL1);
const useProducts = (ctx: any): P.Product[] => (Array.isArray(ctx?.admin?.[P.PRODUCTS_KEY]) ? ctx.admin[P.PRODUCTS_KEY] : []);
// Industry comes from Administration -> CRM Setup (top Indian industries by default); a value already on the record stays selectable.
const IndustrySelect = ({ rec, setRec, ctx }: any) => {
  const list = C.crmSettings(ctx?.admin).industries;
  return <select className={inputCls} value={rec.industry || ''} onChange={e => setRec({ industry: e.target.value })}><option value="">—</option>{rec.industry && !list.includes(rec.industry) && <option>{rec.industry}</option>}{list.map((i: string) => <option key={i} value={i}>{i}</option>)}</select>;
};
const STAGE_TONE_BTN = (o: string) => o === 'Lost' ? 'bg-red-500 text-white' : o === 'Future prospects' ? 'bg-cyan-600 text-white' : 'bg-brand-500 text-white';

export function LeadForm({ rec, setRec, ctx, owners, locations }: { rec: any; setRec: (p: any) => void; ctx: any; owners: string[]; locations: string[] }) {
  const products = useProducts(ctx);
  return (
    <div>
      <Hero title={rec.name} sub={[rec.contactName, rec.location].filter(Boolean).join(' · ') || 'Who is this lead?'} right={rec.stage && <span className={`text-[11px] px-2 py-0.5 rounded-full ${C.STAGE_TONE[rec.stage] || 'bg-slate-100 text-slate-600'}`}>{rec.stage}</span>} />
      <Section title="Who" hint="The company and the person you are talking to">
        <div className="grid grid-cols-2 gap-3">
          <Lbl t="Company / lead name *" className="col-span-2"><input className={`${inputCls} text-base font-medium`} value={rec.name || ''} onChange={e => setRec({ name: e.target.value })} placeholder="e.g. Acme Traders" /></Lbl>
          <Lbl t="Contact person *"><input className={inputCls} value={rec.contactName || ''} onChange={e => setRec({ contactName: e.target.value })} /></Lbl>
          <Lbl t="Designation *"><input className={inputCls} value={rec.designation || ''} onChange={e => setRec({ designation: e.target.value })} /></Lbl>
          <Lbl t="Email"><input type="email" className={inputCls} value={rec.email || ''} onChange={e => setRec({ email: e.target.value })} /></Lbl>
          <Lbl t="Phone *"><input type="tel" inputMode="tel" className={inputCls} placeholder="+91 98765 43210" value={rec.phone || ''} onChange={e => setRec({ phone: e.target.value.replace(/[^0-9+\s\-().]/g, '') })} /></Lbl>
        </div>
      </Section>
      <Section title="Where they came from" accent="bg-amber-400">
        <div className="mb-3"><PillChoice value={rec.source || ''} options={C.LEAD_SOURCES} onChange={v => setRec({ source: v })} tone={() => 'bg-amber-500 text-white'} /></div>
        <div className="grid grid-cols-2 gap-3">
          <Lbl t="Industry"><IndustrySelect rec={rec} setRec={setRec} ctx={ctx} /></Lbl>
          <Lbl t="Company size (staff)"><select className={inputCls} value={rec.companySize || ''} onChange={e => setRec({ companySize: e.target.value })}><option value="">—</option>{C.COMPANY_SIZES.map(z => <option key={z} value={z}>{z}</option>)}</select></Lbl>
          <Lbl t="Website *"><input className={inputCls} value={rec.website || ''} onChange={e => setRec({ website: e.target.value })} /></Lbl>
          <Lbl t="Location *"><select className={inputCls} value={rec.location || ''} onChange={e => setRec({ location: e.target.value })}><option value="">—</option>{rec.location && !locations.includes(rec.location) && <option>{rec.location}</option>}{locations.map(l => <option key={l}>{l}</option>)}</select></Lbl>
          <Lbl t="Lead owner"><select className={inputCls} value={rec.owner || ''} onChange={e => setRec({ owner: e.target.value })}><option value="">—</option>{rec.owner && !owners.includes(rec.owner) && <option>{rec.owner}</option>}{owners.map(o => <option key={o}>{o}</option>)}</select></Lbl>
        </div>
      </Section>
      <Section title="What they need" hint="Pick the product or service. Its price and payment terms are applied for you." accent="bg-emerald-400">
        <ProductPricing rec={rec} setRec={setRec} products={products} mode="lead" allowed={useAllowed(ctx)} />
      </Section>
      <Section title="Where it stands" accent="bg-violet-400">
        <Stepper value={rec.stage || 'New'} steps={C.LEAD_STAGES} onChange={v => setRec({ stage: v })} />
        <div className="text-[11px] text-slate-400 mt-1.5">Setting a lead to Qualified creates its opportunity (Discovery) automatically.</div>
        {rec.stage === 'Won' && <WonType rec={rec} setRec={setRec} ctx={ctx} />}
        {rec.stage === 'Lost' && <Lbl t="Why was it lost?" className="mt-3"><textarea rows={2} className={inputCls} value={rec.lostReason || ''} onChange={e => setRec({ lostReason: e.target.value })} /></Lbl>}
        <Lbl t="Notes" className="mt-3"><textarea rows={3} className={inputCls} value={rec.notes || ''} onChange={e => setRec({ notes: e.target.value })} placeholder="Anything worth remembering about this lead" /></Lbl>
      </Section>
    </div>
  );
}

// Client Type (A+, A, B, C) is asked when a deal is Won. It starts from the lead's company size when that is known.
export const suggestedType = (ctx: any, rec: any): string => {
  const lead = ((ctx?.admin?.[C.CRM_KEYS.leads] || []) as any[]).find(l => l.id === rec.leadId);
  return (lead?.companySize && C.SIZE_TYPE[lead.companySize]) || '';
};
export function WonType({ rec, setRec, ctx }: { rec: any; setRec: (p: any) => void; ctx: any }) {
  const types = C.crmSettings(ctx?.admin).clientTypes; const sug = suggestedType(ctx, rec);
  React.useEffect(() => { if (!rec.clientType && sug) setRec({ clientType: sug }); }, []); // eslint-disable-line
  return (
    <Lbl t="Client Type * (asked when a deal is won)" className="mt-3">
      <select className={inputCls} value={rec.clientType || ''} onChange={e => setRec({ clientType: e.target.value })}><option value="">Select</option>{types.map(t => <option key={t.id} value={t.id}>{t.id} · {t.desc}</option>)}</select>
      {sug && <div className="text-[11px] text-slate-400 mt-1">Suggested {sug} from the lead's company size. Change it if needed.</div>}
    </Lbl>
  );
}

export function OppForm({ rec, setRec, ctx, owners }: { rec: any; setRec: (p: any) => void; ctx: any; owners: string[] }) {
  const products = useProducts(ctx);
  const feeOnly = P.isFeeOnlyProduct(products.find(p => p.id === rec.productId)); // Service and engagement type come from the product, so there is nothing to pick
  const cats: string[] = ctx.settings?.consultingCategories || [];
  const engs: string[] = ctx.settings?.engagementTypes || ['Fixed Scope', 'Retainer'];
  return (
    <div>
      <Hero title={rec.name} sub={rec.company} right={<div className="text-right"><div className="text-[10px] uppercase tracking-wider text-slate-400">Win chance</div><div className="text-lg font-semibold text-brand-600 tabular-nums">{rec.probability ?? 0}%</div></div>} />
      <Section title="Stage" accent="bg-violet-400">
        <Stepper value={rec.stage || 'Discovery'} steps={C.OPP_STAGES} onChange={v => setRec({ stage: v, probability: C.STAGE_PROB[v] ?? rec.probability })} />
        <div className="text-[11px] text-slate-400 mt-1.5">Moving to Proposal or MoU asks for the document after you save.</div>
        <Lbl t={`Win probability: ${rec.probability ?? 0}%`} className="mt-3"><input type="range" min={0} max={100} step={5} className="w-full accent-brand-500" value={rec.probability ?? 0} onChange={e => setRec({ probability: Number(e.target.value) })} /></Lbl>
        {rec.stage === 'Lost' && <Lbl t="Why was it lost?" className="mt-3"><textarea rows={2} className={inputCls} value={rec.lostReason || ''} onChange={e => setRec({ lostReason: e.target.value })} /></Lbl>}
        {rec.stage === 'Future prospects' && <div className="mt-3 rounded-lg border border-cyan-200 bg-cyan-50/50 p-3 text-xs text-cyan-800">A potential client to come back to later. It stays out of the open pipeline and the won/lost numbers.
          <Lbl t="Revisit on" className="mt-2"><input type="date" className={inputCls} value={rec.revisitOn || ''} onChange={e => setRec({ revisitOn: e.target.value })} /></Lbl></div>}
      </Section>
      <Section title="The deal">
        <div className="grid grid-cols-2 gap-3">
          <Lbl t="Opportunity name *" className="col-span-2"><input className={`${inputCls} text-base font-medium`} value={rec.name || ''} onChange={e => setRec({ name: e.target.value })} /></Lbl>
          <Lbl t="Company *"><input className={inputCls} value={rec.company || ''} onChange={e => setRec({ company: e.target.value })} /></Lbl>
          <Lbl t="Industry"><IndustrySelect rec={rec} setRec={setRec} ctx={ctx} /></Lbl>
          {!feeOnly && <>
          <Lbl t="Service"><select className={inputCls} value={rec.category || ''} onChange={e => setRec({ category: e.target.value })}><option value="">—</option>{rec.category && !cats.includes(rec.category) && <option>{rec.category}</option>}{cats.map(c => <option key={c}>{c}</option>)}</select></Lbl>
          <Lbl t="Engagement type"><select className={inputCls} value={rec.engagement || ''} onChange={e => setRec({ engagement: e.target.value })}><option value="">—</option>{rec.engagement && !engs.includes(rec.engagement) && <option>{rec.engagement}</option>}{engs.map(c => <option key={c}>{c}</option>)}</select></Lbl>
          </>}
          <Lbl t="Deal owner" className="col-span-2"><select className={inputCls} value={rec.owner || ''} onChange={e => setRec({ owner: e.target.value })}><option value="">—</option>{rec.owner && !owners.includes(rec.owner) && <option>{rec.owner}</option>}{owners.map(o => <option key={o}>{o}</option>)}</select></Lbl>
        </div>
      </Section>
      <Section title="Product and price" hint="Pick the product or service. Fee, duration and billing are filled in for you and can be adjusted." accent="bg-emerald-400">
        <ProductPricing rec={rec} setRec={setRec} products={products} mode="opp" allowed={useAllowed(ctx)} />
      </Section>
      <Section title="Timeline" accent="bg-amber-400">
        <div className="grid grid-cols-3 gap-3">
          <Lbl t="Expected close"><input type="date" className={inputCls} value={rec.expectedClose || ''} onChange={e => setRec({ expectedClose: e.target.value })} /></Lbl>
          <Lbl t="Planned start"><input type="date" className={inputCls} value={rec.startDate || ''} onChange={e => setRec({ startDate: e.target.value })} /></Lbl>
          <Lbl t="Planned end"><input type="date" className={inputCls} value={rec.endDate || ''} onChange={e => setRec({ endDate: e.target.value })} /></Lbl>
        </div>
        <Lbl t="Notes" className="mt-3"><textarea rows={3} className={inputCls} value={rec.notes || ''} onChange={e => setRec({ notes: e.target.value })} /></Lbl>
      </Section>
    </div>
  );
}
