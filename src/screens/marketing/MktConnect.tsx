import React from 'react';
import * as D from '../../mktData';
import { Panel, Problem, brandName } from './MktParts';

// Choose which Page, Instagram account, ad account and WhatsApp number belong to each company. No keys are handled here.
type Found = { pages: { id: string; name: string; ig_id: string; ig_name: string }[]; adAccounts: { id: string; name: string; currency: string }[] };
const field = 'w-full text-sm rounded-lg border border-slate-200 bg-white px-3 py-2';

function Brand({ brand, saved, done }: { brand: string; saved: any; done: () => void }) {
  const [found, setFound] = React.useState<Found | null>(null);
  const [form, setForm] = React.useState({ page: '', ad: '', waId: saved?.wa_phone_id || '', waNo: saved?.wa_number || '' });
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(''); try { await fn(); } catch (e: any) { setMsg(e.message); } setBusy(false); };
  const find = () => run(async () => {
    const f = await D.call<Found>('mkt-sync', { action: 'discover', brand });
    setFound(f); setForm(v => ({ ...v, page: saved?.page_id || '', ad: saved?.ad_account_id || '' }));
  });
  const save = () => run(async () => {
    const page = found?.pages.find(p => p.id === form.page), ad = found?.adAccounts.find(a => a.id === form.ad);
    await D.saveAccount(brand, {
      ...(found ? { page_id: page?.id || null, page_name: page?.name || null, ig_id: page?.ig_id || null, ig_name: page?.ig_name || null, ad_account_id: ad?.id || null, ad_account_name: ad?.name || null, currency: ad?.currency || null } : {}),
      wa_phone_id: form.waId.trim() || null, wa_number: form.waNo.trim() || null,
    });
    setMsg('Saved.'); done();
  });
  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-semibold text-slate-800">{brandName(brand)}</h4>
        <button type="button" disabled={busy} onClick={find} className="text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50">{saved?.page_id ? 'Change accounts' : 'Find accounts'}</button></div>
      {!found && <p className="text-xs text-slate-500">{saved?.page_id ? `Page: ${saved.page_name}. Instagram: ${saved.ig_name || 'none'}. Ads: ${saved.ad_account_name || 'none'}.` : 'Nothing connected yet.'}</p>}
      {found && <>
        <label className="block text-xs text-slate-500">Facebook Page and its Instagram
          <select className={field} value={form.page} onChange={e => setForm({ ...form, page: e.target.value })}><option value="">None</option>{found.pages.map(p => <option key={p.id} value={p.id}>{p.name}{p.ig_name ? ` (@${p.ig_name})` : ' (no Instagram linked)'}</option>)}</select></label>
        <label className="block text-xs text-slate-500">Ad account
          <select className={field} value={form.ad} onChange={e => setForm({ ...form, ad: e.target.value })}><option value="">None</option>{found.adAccounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      </>}
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="block text-xs text-slate-500">WhatsApp number<input className={field} value={form.waNo} onChange={e => setForm({ ...form, waNo: e.target.value })} placeholder="+91 …" /></label>
        <label className="block text-xs text-slate-500">WhatsApp phone number ID<input className={field} value={form.waId} onChange={e => setForm({ ...form, waId: e.target.value })} placeholder="From Meta" /></label>
      </div>
      <div className="flex items-center gap-3"><button type="button" disabled={busy} onClick={save} className="text-xs font-semibold rounded-lg bg-indigo-600 text-white px-3 py-2 disabled:opacity-50">Save</button><span role="status" className="text-xs text-slate-500">{msg}</span></div>
    </div>);
}

export default function MktConnect({ brands }: { brands: string[] }) {
  const acc = D.useLoad(() => D.rows('mkt_accounts'));
  return (
    <Panel title="Connected accounts" sub="Chosen once for each company">
      {acc.error && <Problem>{acc.error}</Problem>}
      {!acc.loading && <div className="grid md:grid-cols-2 gap-3">{brands.map(b => <Brand key={b} brand={b} saved={(acc.data || []).find((a: any) => a.brand === b)} done={acc.reload} />)}</div>}
    </Panel>);
}
