// Products & services catalogue (Administration -> Products). Stored in admin_data key 'products'.
export const PRODUCTS_KEY = 'products';
export const PRODUCT_KINDS = ['Service', 'Product'];
export const PRICING_TYPES = ['Fixed price', '% fee'];
export const PERCENT_BASES = ['Project value', 'Revenue achieved', 'Cost saved', 'Funds raised', 'Other'];
export const MODELS = ['One-time', 'Retainer'];
export const BILLING_CYCLES = ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
export const PAYMENT_TYPES = ['Advance', 'After service', 'Part advance'];

export type Product = {
  id: string; name: string; kind: string; category?: string; description?: string; active: boolean;
  pricingType: string; amount?: number | ''; percent?: number | ''; percentBase?: string;
  model: string; billingCycle?: string; minMonths?: number | '';
  validityMonths?: number | ''; paymentType: string; advancePct?: number | ''; notes?: string;
};

export const blankProduct = (id: string): Product => ({ id, name: '', kind: 'Service', category: '', description: '', active: true, pricingType: 'Fixed price', amount: '', percent: '', percentBase: 'Project value', model: 'One-time', billingCycle: 'Monthly', minMonths: '', validityMonths: '', paymentType: 'Advance', advancePct: '', notes: '' });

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
