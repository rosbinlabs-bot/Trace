// Products & services catalogue (Administration -> Products). Stored in admin_data key 'products'.
export const PRODUCTS_KEY = 'products';
export const PRODUCT_KINDS = ['Service', 'Product', 'Staffing'];
// The three departments that sell. PMS services are the old Project Settings "Consulting Category" list;
// Staffing and HPO keep their own service lists in admin_data key 'productServices'.
export const DEPARTMENTS = ['PMS', 'Staffing', 'HPO'];
export const SERVICES_KEY = 'productServices';
export const SERVICE_INFO_KEY = 'productServiceInfo'; // details of each service, keyed "Department|Service name"
export const DEFAULT_SERVICES: Record<string, string[]> = { Staffing: ['Contract Staffing'], HPO: ['Recruitment Services'] };
export const PRICING_TYPES = ['Fixed price', '% fee'];
export const PERCENT_BASES = ['Project value', 'Revenue achieved', 'Cost saved', 'Funds raised', 'Other'];
export const MODELS = ['One-time', 'Retainer'];
export const BILLING_CYCLES = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
export const PAYMENT_TYPES = ['Advance', 'After service', 'Part advance'];

export type Product = {
  id: string; name: string; kind: string; category?: string; description?: string; active: boolean;
  dept?: string; service?: string; scope?: string; deliverables?: string; exclusions?: string;
  pricingType: string; amount?: number | ''; percent?: number | ''; percentBase?: string;
  model: string; billingCycle?: string; minMonths?: number | '';
  validityMonths?: number | ''; paymentType: string; advancePct?: number | ''; notes?: string;
};

export const blankProduct = (id: string): Product => ({ id, name: '', kind: 'Service', category: '', description: '', active: true, pricingType: 'Fixed price', amount: '', percent: '', percentBase: 'Project value', model: 'One-time', billingCycle: 'Monthly', minMonths: '', validityMonths: '', paymentType: 'Advance', advancePct: '', notes: '' });

// Older products have no department or service: Staffing-type goes to Staffing, the rest to PMS, with the old category as the service.
export const productDept = (p: Partial<Product>): string => DEPARTMENTS.includes(p.dept || '') ? (p.dept as string) : (p.kind === 'Staffing' ? 'Staffing' : 'PMS');
export const productService = (p: Partial<Product>): string => {
  const s = String(p.service ?? p.category ?? '').trim(); if (s) return s;
  const d = productDept(p); return d === 'PMS' ? '' : (DEFAULT_SERVICES[d] || [])[0] || '';
};
// Recruitment-style products (HPO, priced as a % fee on revenue achieved): the deal has no monthly fee, months, billing or deal value.
// The form shows the standard fee and, from the Proposal stage on, asks for the final agreed fee % (starting at the standard one).
export const isFeeOnlyProduct = (p: Partial<Product> | undefined | null): boolean => !!p && ((productDept(p) === 'HPO' && p.pricingType === '% fee') || productDept(p) === 'Staffing');
export const FEE_AGREED_STAGES = ['Proposal', 'Negotiation', 'MoU', 'Won'];
export const servicesFor = (dept: string, stored: any, pmsServices: string[]): string[] =>
  dept === 'PMS' ? (pmsServices || []) : (stored && Array.isArray(stored[dept]) ? stored[dept] : DEFAULT_SERVICES[dept] || []);
// Staffing deals are recognised elsewhere by kind === 'Staffing', so keep kind in step with the department.
export const kindFor = (dept: string, current?: string): string => dept === 'Staffing' ? 'Staffing' : (current && current !== 'Staffing' ? current : 'Service');

const inr = (n: number) => '₹' + Number(n).toLocaleString('en-IN');

export function priceSummary(p: Partial<Product>): string {
  const retainer = p.model === 'Retainer';
  let core: string;
  if (p.pricingType === '% fee') core = p.percent ? `${p.percent}% of ${(p.percentBase || 'value').toLowerCase()}` : '% fee (not set)';
  else core = p.amount ? inr(Number(p.amount)) : 'Price not set';
  if (retainer) {
    const per: Record<string, string> = { Monthly: 'month', Quarterly: 'quarter', 'Half-yearly': 'half-year', Yearly: 'year' };
    core += ` per ${per[p.billingCycle || 'Monthly'] || 'month'}`;
  }
  return core;
}
export const validitySummary = (p: Partial<Product>) => Number(p.validityMonths) > 0 ? `${p.validityMonths} month${Number(p.validityMonths) === 1 ? '' : 's'}` : 'No expiry';
export const paymentSummary = (p: Partial<Product>) =>
  p.paymentType === 'Part advance' ? `${p.advancePct || 0}% advance, balance after service` : p.paymentType === 'Advance' ? 'Full advance' : 'After service';

// Returns an error message, or '' when the record is fine to save.
export function validateProduct(p: Product, others: Product[]): string {
  if (!p.name.trim()) return 'Enter a name.';
  if (others.some(o => o.id !== p.id && o.name.trim().toLowerCase() === p.name.trim().toLowerCase())) return 'A product or service with this name already exists.';
  if (p.pricingType === 'Fixed price' && !(Number(p.amount) > 0)) return 'Enter the fixed price.';
  if (p.pricingType === '% fee') { const x = Number(p.percent); if (!(x > 0 && x <= 100)) return 'Enter the fee percentage (between 0 and 100).'; }
  if (p.model === 'Retainer' && p.minMonths !== '' && Number(p.minMonths) < 0) return 'Minimum months cannot be negative.';
  if (p.validityMonths !== '' && Number(p.validityMonths) < 0) return 'Validity cannot be negative.';
  if (p.paymentType === 'Part advance') { const x = Number(p.advancePct); if (!(x > 0 && x < 100)) return 'Enter the advance percentage (between 1 and 99).'; }
  return '';
}

export const cycleMonths = (c?: string) => ({ Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 } as Record<string, number>)[c || 'Monthly'] || 1;

// What a product works out to as a deal: a monthly fee, a duration in months and a billing type.
// "% fee" products need a base amount (project value, revenue ...) to work out the fee.
export function applyProduct(p: Partial<Product>, baseValue?: number | '') {
  const base = Number(baseValue) || 0;
  const needsBase = p.pricingType === '% fee';
  const perCycle = needsBase ? base * (Number(p.percent) || 0) / 100 : Number(p.amount) || 0;
  let monthlyFee: number, months: number, billing: string;
  if (p.model === 'Retainer') { monthlyFee = Math.round(perCycle / cycleMonths(p.billingCycle)); months = Number(p.minMonths) > 0 ? Number(p.minMonths) : 12; billing = 'Monthly'; }
  else { monthlyFee = Math.round(perCycle); months = 1; billing = 'One Time'; }
  return { monthlyFee, months, billing, total: monthlyFee * months, needsBase, missingBase: needsBase && !base, paymentTerms: paymentSummary(p), validityMonths: Number(p.validityMonths) || 0 };
}

// A service is a name (kept in the department's service list) plus its details (kept in 'productServiceInfo').
export type ServiceInfo = { name: string; description: string; targetClients: string; scope: string; deliverables: string; duration: string; owner: string; notes: string; active: boolean };
export const serviceInfoKey = (dept: string, name: string) => `${dept}|${name}`;
export const blankServiceInfo = (): Omit<ServiceInfo, 'name'> => ({ description: '', targetClients: '', scope: '', deliverables: '', duration: '', owner: '', notes: '', active: true });
export function validateService(name: string, existing: string[], isNew: boolean): string {
  if (!name.trim()) return 'Enter the service name.';
  if (isNew && existing.some(x => x.trim().toLowerCase() === name.trim().toLowerCase())) return 'A service with this name already exists in this department.';
  return '';
}

// Product mapping (Administration -> Roles & Permissions -> Product mapping): which products each BD teammate can sell.
// Stored in admin_data key 'productMap' as { "<email>": ["<product id>", ...] }. L1 and Super Admin are never limited.
export const PRODUCT_MAP_KEY = 'productMap';
export const mappedProductIds = (admin: any, email: string): string[] => {
  const m = admin?.[PRODUCT_MAP_KEY]; const v = m && !Array.isArray(m) ? m[String(email || '').toLowerCase()] : undefined;
  return Array.isArray(v) ? v : [];
};
// null means no limit; otherwise only these product ids can be picked.
export const allowedProductSet = (admin: any, email: string, unrestricted: boolean): Set<string> | null =>
  unrestricted ? null : new Set(mappedProductIds(admin, email));
// What shows in a lead or deal's product picker: active products the person is mapped to, plus the one already chosen on the record.
export const pickableProducts = (products: Product[], allowed: Set<string> | null, currentId?: string): Product[] =>
  products.filter(p => p.id === currentId || (p.active && (!allowed || allowed.has(p.id))));
