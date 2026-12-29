// Service-wise view of leads and deals for the CRM Dashboard: each service, with its products underneath.
import * as C from './crm';
import * as P from './products';

export const PIPELINE_STAGES = ['Discovery', 'Proposal', 'Negotiation', 'MoU'];
export const NO_SERVICE = 'Service not set';
export const NO_PRODUCT = 'Product not set';

export type Figures = {
  leads: number; qualified: number; stages: Record<string, { n: number; value: number }>;
  open: number; pipeline: number; won: number; wonValue: number; lost: number; winRate: number | null;
  feeOnly: boolean; // priced as a % fee, so there is no deal value to add up
};
export type ServiceRow = Figures & { key: string; dept: string; service: string; products: (Figures & { key: string; name: string })[] };

function figures(leads: any[], opps: any[], feeOnly: boolean): Figures {
  const open = opps.filter(C.openOpp), won = opps.filter(o => o.stage === 'Won'), lost = opps.filter(o => o.stage === 'Lost').length;
  const value = (l: any[]) => l.reduce((a, o) => a + C.dealValue(o), 0);
  return {
    leads: leads.length, qualified: leads.filter(l => l.stage === 'Qualified').length,
    stages: Object.fromEntries(PIPELINE_STAGES.map(s => { const l = open.filter(o => o.stage === s); return [s, { n: l.length, value: value(l) }]; })),
    open: open.length, pipeline: value(open), won: won.length, wonValue: value(won), lost,
    winRate: won.length + lost ? Math.round(100 * won.length / (won.length + lost)) : null, feeOnly,
  };
}

export function serviceSummary(leads: any[], opps: any[], products: P.Product[]): { rows: ServiceRow[]; total: Figures } {
  const byId = new Map(products.map(p => [p.id, p]));
  // Where a lead or deal belongs: its product's department and service, else the Service typed on the deal.
  const place = (r: any) => {
    const p = byId.get(r.productId);
    const dept = p ? P.productDept(p) : (r.category ? 'PMS' : '');
    const service = (p ? P.productService(p) : String(r.category || '').trim()) || NO_SERVICE;
    return { key: service === NO_SERVICE && !p ? NO_SERVICE : `${dept}|${service}`, dept, service, product: p?.name || r.productName || NO_PRODUCT, productId: p?.id || r.productName || '' };
  };
  type Bucket = { dept: string; service: string; leads: any[]; opps: any[]; products: Map<string, { name: string; feeOnly: boolean; leads: any[]; opps: any[] }> };
  const buckets = new Map<string, Bucket>();
  const bucket = (key: string, dept: string, service: string) => {
    if (!buckets.has(key)) buckets.set(key, { dept, service, leads: [], opps: [], products: new Map() });
    return buckets.get(key)!;
  };
  const product = (b: Bucket, id: string, name: string) => {
    if (!b.products.has(id)) b.products.set(id, { name, feeOnly: P.isFeeOnlyProduct(byId.get(id)), leads: [], opps: [] });
    return b.products.get(id)!;
  };
  // Every active product is listed, so a service with nothing in it yet is still visible.
  products.filter(p => p.active !== false).forEach(p => {
    const dept = P.productDept(p), service = P.productService(p) || NO_SERVICE;
    product(bucket(`${dept}|${service}`, dept, service), p.id, p.name);
  });
  const add = (list: any[], kind: 'leads' | 'opps') => list.forEach(r => {
    const at = place(r); const b = bucket(at.key, at.dept, at.service);
    b[kind].push(r); product(b, at.productId, at.product)[kind].push(r);
  });
  add(leads, 'leads'); add(opps, 'opps');

  const rows: ServiceRow[] = [...buckets].map(([key, b]) => {
    const items = [...b.products].map(([id, p]) => ({ key: id || NO_PRODUCT, name: p.name, ...figures(p.leads, p.opps, p.feeOnly) }))
      .sort((a, z) => z.pipeline - a.pipeline || z.open - a.open || z.leads - a.leads || a.name.localeCompare(z.name));
    return { key, dept: b.dept, service: b.service, ...figures(b.leads, b.opps, items.length > 0 && items.every(x => x.feeOnly)), products: items };
  }).sort((a, z) => Number(a.service === NO_SERVICE) - Number(z.service === NO_SERVICE)
    || z.pipeline - a.pipeline || z.wonValue - a.wonValue || z.open - a.open || z.leads - a.leads || a.service.localeCompare(z.service));
  return { rows, total: figures(leads, opps, false) };
}
