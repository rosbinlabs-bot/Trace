import { describe, it, expect } from 'vitest';
import * as S from '../shared';
import * as N from '../noticeScope';

const user = (name: string, extra: any = {}) => ({ name, email: `${name.toLowerCase()}@x.com`, status: 'Active', type: 'Staff', designation: 'Exec', ...extra });
const users = [user('Root', { permissionOverride: 'Super Admin' }), user('Mia'), user('Max', { level: 'L1' }), user('Otto', { level: 'L1' })];
const members = [{ email: 'mia@x.com', deptId: 'marketing', level: 'L4' }, { email: 'max@x.com', deptId: 'marketing', level: 'L1' }];
const admin: any = { users, deptMap: { enabled: true, members }, mktAccess: { brands: { 'mia@x.com': ['teemar', 'other'] } } };

describe('Marketing access', () => {
  it('is a built-in department', () => {
    expect(S.DEFAULT_ACCESS_DEPTS().find((d) => d.id === 'marketing')).toMatchObject({ name: 'Marketing', kind: 'marketing' });
  });
  it('gives mapped people their rights and others none', () => {
    expect(['root', 'mia', 'max', 'otto'].map((n) => S.mktRight(`${n}@x.com`, admin, 'dashboard'))).toEqual(['Full', 'View', 'Full', 'None']);
  });
  it('stays closed when no department mapping was ever saved', () => {
    const bare: any = { users };
    expect(S.mktRight('otto@x.com', bare, 'dashboard')).toBe('None');
    expect(S.mktRight('root@x.com', bare, 'dashboard')).toBe('Full');
  });
  it('follows saved permission rows and personal exceptions', () => {
    const rules = [{ kind: 'designation', name: 'Exec', rights: { dashboard: 'Edit' } }];
    const a = { ...admin, mktAccess: { rules } };
    expect(S.mktRight('mia@x.com', a, 'dashboard')).toBe('Edit');
    const b = { ...a, deptMap: { ...a.deptMap, overrides: [{ email: 'mia@x.com', deptId: 'marketing', rights: { dashboard: 'None' } }] } };
    expect(S.mktRight('mia@x.com', b, 'dashboard')).toBe('None');
  });
  it('limits brands to the assigned ones', () => {
    expect(S.mktBrands('root@x.com', admin)).toEqual(['hsjb', 'teemar']);
    expect(S.mktBrands('mia@x.com', admin)).toEqual(['teemar']);
    expect(S.mktBrands('max@x.com', admin)).toEqual([]);
    expect(S.mktBrands('otto@x.com', admin)).toEqual([]);
  });
  it('does not make a Marketing-only L1 a PMS overseer', () => {
    expect(N.hasOversight('max@x.com', admin)).toBe(false);
    expect(N.hasOversight('otto@x.com', admin)).toBe(true);
  });
});
