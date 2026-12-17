import { describe, it, expect } from 'vitest';
import { checkPhone, phoneClash } from '../crm';

describe('checkPhone (India and GCC only)', () => {
  it('accepts Indian and GCC numbers in common forms', () => {
    expect(checkPhone('98765 43210').value).toBe('+91 9876543210');
    expect(checkPhone('+91-98765-43210').key).toBe('919876543210');
    expect(checkPhone('09876543210').key).toBe('919876543210');
    expect(checkPhone('+971 50 123 4567').value).toBe('+971 501234567');
    expect(checkPhone('00966 5 5123 4567').ok).toBe(true);
    expect(checkPhone('+974 5512 3456').ok).toBe(true);
    expect(checkPhone('').ok).toBe(true);
  });
  it('rejects text, other countries and wrong lengths', () => {
    expect(checkPhone('98765abc10').ok).toBe(false);
    expect(checkPhone('+1 415 555 2671').ok).toBe(false);
    expect(checkPhone('+44 7911 123456').ok).toBe(false);
    expect(checkPhone('12345').ok).toBe(false);
    expect(checkPhone('5987654321').ok).toBe(false); // Indian mobiles start 6-9
    expect(checkPhone('+91 98765 4321').ok).toBe(false);
  });
});

describe('phoneClash', () => {
  const leads = [{ id: 'A', phone: '+91 9876543210', productId: 'P1' }];
  it('blocks the same number for the same product only', () => {
    expect(phoneClash(leads, { id: 'B', phone: '98765 43210', productId: 'P1' })).toBeTruthy();
    expect(phoneClash(leads, { id: 'B', phone: '98765 43210', productId: 'P2' })).toBeUndefined();
    expect(phoneClash(leads, { id: 'A', phone: '98765 43210', productId: 'P1' })).toBeUndefined();
  });
});
