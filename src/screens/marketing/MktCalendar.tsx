import React from 'react';
import * as S from '../../shared';
import * as M from '../../marketing';
import * as D from '../../mktData';
import { Hero, Panel, BrandPick, NoBrand, Problem, useMkt, brandName, channel, day } from './MktParts';

const field = 'w-full text-sm rounded-lg border border-slate-200 bg-white px-3 py-2 disabled:bg-slate-50 disabled:text-slate-500';
const pad = (n: number) => String(n).padStart(2, '0');
// <input type="datetime-local"> works in the viewer's own time; the database keeps the exact moment.
const toLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const localDay = (iso: string) => toLocal(iso).slice(0, 10);
const time = (iso: string) => toLocal(iso).slice(11);
const Badge = ({ s }: { s: M.PostStatus }) => <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${M.STATUS[s].tone}`}>{M.STATUS[s].name}</span>;

function Editor({ start, mine, edit, full, close, saved }: { start: M.Planned; mine: string[]; edit: boolean; full: boolean; close: () => void; saved: () => void }) {
  const [p, setP] = React.useState(start);
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState(start.error || '');
  const done = p.status === 'published' || p.status === 'publishing';
  const can = edit && !done && (full || (start.status !== 'approved' && start.status !== 'failed'));
  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(''); try { await fn(); saved(); close(); } catch (e: any) { setMsg(e.message); setBusy(false); } };
  const save = (status: M.PostStatus) => {
    const problem = M.checkPost(p, status, Date.now());
    if (problem) return setMsg(problem);
    return run(() => D.savePlanned({ ...p, status }));
  };
  const picture = async (file?: File) => {
    if (!file) return;
    setBusy(true); setMsg('');
    try { const url = await D.uploadPicture(file); setP(v => ({ ...v, media_url: url })); } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  const flip = (c: M.Channel) => setP({ ...p, channels: p.channels.includes(c) ? p.channels.filter(x => x !== c) : [...p.channels, c] });
  const btn = 'text-xs font-semibold rounded-lg px-3 py-2 disabled:opacity-50';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-label="Post" className="cp-in w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 space-y-3" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="text-base font-semibold text-slate-900">{p.id ? 'Post' : 'New post'} {p.id && <Badge s={start.status} />}</h2><button type="button" onClick={close} aria-label="Close" className="text-slate-400 hover:text-slate-700 text-xl leading-none">×</button></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-xs text-slate-500">Company<select className={field} disabled={!can || !!p.id} value={p.brand} onChange={e => setP({ ...p, brand: e.target.value })}>{mine.map(b => <option key={b} value={b}>{brandName(b)}</option>)}</select></label>
          <label className="block text-xs text-slate-500">Publish on<input type="datetime-local" className={field} disabled={!can} value={p.publish_at ? toLocal(p.publish_at) : ''} onChange={e => setP({ ...p, publish_at: e.target.value ? new Date(e.target.value).toISOString() : '' })} /></label>
        </div>
        <div className="flex gap-4">{M.CHANNELS.map(c => <label key={c.id} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" disabled={!can} checked={p.channels.includes(c.id)} onChange={() => flip(c.id)} />{c.name}</label>)}</div>
        <label className="block text-xs text-slate-500">Text<textarea rows={5} className={field} disabled={!can} value={p.caption} onChange={e => setP({ ...p, caption: e.target.value })} /><span className="block text-right tabular-nums text-slate-400">{p.caption.length} characters</span></label>
        {p.media_url && <img src={p.media_url} alt="Picture for this post" className="max-h-48 rounded-xl border border-slate-200" />}
        {can && <div className="flex items-center gap-3 text-xs"><label className="text-slate-500">Picture (JPG) <input type="file" accept="image/jpeg" disabled={busy} onChange={e => picture(e.target.files?.[0])} /></label>{p.media_url && <button type="button" onClick={() => setP({ ...p, media_url: null })} className="text-red-600 hover:underline">Remove</button>}</div>}
        {p.created_by && <p className="text-xs text-slate-400">Written by {p.created_by}{p.approved_by ? `, approved by ${p.approved_by}` : ''}</p>}
        {msg && <Problem>{msg}</Problem>}
        {can && <div className="flex flex-wrap gap-2 pt-1">
          {full ? <button type="button" disabled={busy} onClick={() => save('approved')} className={`${btn} bg-indigo-600 text-white`}>Approve and schedule</button>
            : <button type="button" disabled={busy} onClick={() => save('pending')} className={`${btn} bg-indigo-600 text-white`}>Send for approval</button>}
          <button type="button" disabled={busy} onClick={() => save('draft')} className={`${btn} bg-slate-100 text-slate-700`}>{start.status === 'pending' && full ? 'Return as draft' : 'Save draft'}</button>
          {p.id && <button type="button" disabled={busy} onClick={() => window.confirm('Delete this post?') && run(() => D.removePlanned(p.id!))} className={`${btn} ml-auto text-red-600`}>Delete</button>}
        </div>}
      </div>
    </div>);
}

export default function MktCalendar() {
  const { mine, edit, full } = useMkt('calendar');
  const [brand, setBrand] = React.useState('all');
  const [month, setMonth] = React.useState(S.TODAY_ISO.slice(0, 7));
  const [open, setOpen] = React.useState<M.Planned | null>(null);
  const plan = D.useLoad(() => D.rows<M.Planned>('mkt_schedule', q => q.order('publish_at', { ascending: false })), 60000);
  if (!mine.length) return <NoBrand />;
  const brands = mine.includes(brand) ? [brand] : mine;
  const posts = (plan.data || []).filter(p => brands.includes(p.brand)).sort((a, b) => Date.parse(a.publish_at) - Date.parse(b.publish_at));
  const fresh = (date: string): M.Planned => {
    const at = new Date(`${date}T10:00:00`);
    return { brand: brands[0], channels: ['facebook'], caption: '', media_url: null, publish_at: (at.getTime() > Date.now() ? at : new Date(Date.now() + 3600000)).toISOString(), status: 'draft' };
  };
  const move = (n: number) => { const d = new Date(`${month}-15T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const needs = posts.filter(p => p.status === 'pending' || p.status === 'failed');
  const title = new Date(`${month}-15T00:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  return (
    <div className="space-y-4">
      <Hero title="Content calendar" note="Plan posts, get them approved, and they publish on time.">
        <BrandPick mine={mine} value={brand} onChange={setBrand} />
        {edit && <button type="button" onClick={() => setOpen(fresh(S.TODAY_ISO))} className="text-xs font-semibold rounded-xl bg-white text-slate-900 px-3 py-2">+ New post</button>}
      </Hero>
      {plan.error && <Problem>{plan.error}</Problem>}
      {needs.length > 0 && <Panel title="Needs attention" sub={`${needs.length} waiting for approval or failed`}>
        <ul className="divide-y divide-slate-100">{needs.map(p => <li key={p.id}><button type="button" onClick={() => setOpen(p)} className="w-full flex flex-wrap items-center gap-2 py-2 text-left text-xs hover:bg-indigo-50/40">
          <Badge s={p.status} /><b className="text-slate-800">{brandName(p.brand)}</b><span className="text-slate-400">{day(localDay(p.publish_at))} {time(p.publish_at)}</span><span className="flex-1 min-w-0 truncate text-slate-600">{p.error || p.caption}</span></button></li>)}</ul>
      </Panel>}
      <Panel title={title} right={<div className="flex gap-1">
        <button type="button" onClick={() => move(-1)} aria-label="Previous month" className="text-sm rounded-lg bg-slate-100 px-3 py-1">‹</button>
        <button type="button" onClick={() => setMonth(S.TODAY_ISO.slice(0, 7))} className="text-xs font-medium rounded-lg bg-slate-100 px-3 py-1">Today</button>
        <button type="button" onClick={() => move(1)} aria-label="Next month" className="text-sm rounded-lg bg-slate-100 px-3 py-1">›</button></div>}>
        <div className="overflow-x-auto"><div className="min-w-[640px]">
          <div className="grid grid-cols-7 text-[11px] font-medium text-slate-400">{M.WEEKDAYS.map(d => <div key={d} className="px-2 pb-1">{d}</div>)}</div>
          <div className="grid grid-cols-7 gap-px bg-slate-100 border border-slate-100 rounded-xl overflow-hidden">{M.monthGrid(month).flat().map(date => (
            <div key={date} className={`min-h-24 p-1.5 space-y-1 ${date.startsWith(month) ? 'bg-white' : 'bg-slate-50'}`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] tabular-nums ${date === S.TODAY_ISO ? 'bg-indigo-600 text-white rounded-full px-1.5 font-semibold' : 'text-slate-400'}`}>{Number(date.slice(8))}</span>
                {edit && date >= S.TODAY_ISO && <button type="button" onClick={() => setOpen(fresh(date))} aria-label={`New post on ${date}`} className="text-slate-300 hover:text-indigo-600 text-sm leading-none px-1">+</button>}
              </div>
              {posts.filter(p => localDay(p.publish_at) === date).map(p => (
                <button type="button" key={p.id} onClick={() => setOpen(p)} title={`${M.STATUS[p.status].name}: ${p.caption}`} className={`w-full text-left rounded-lg px-1.5 py-1 text-[11px] ${M.STATUS[p.status].tone}`}>
                  <span className="flex items-center gap-1 font-semibold">{p.channels.map(c => <span key={c} className="w-2 h-2 rounded-full" style={{ background: channel(c).color }} />)}{time(p.publish_at)} {brandName(p.brand)}</span>
                  <span className="block truncate">{p.caption || 'Picture post'}</span>
                </button>))}
            </div>))}</div>
        </div></div>
        <div className="flex flex-wrap gap-2 mt-3">{(Object.keys(M.STATUS) as M.PostStatus[]).map(s => <Badge key={s} s={s} />)}</div>
      </Panel>
      {open && <Editor key={open.id || open.publish_at} start={open} mine={mine} edit={edit} full={full} close={() => setOpen(null)} saved={plan.reload} />}
    </div>);
}
