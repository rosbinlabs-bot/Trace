import React from 'react';
import * as M from '../../marketing';
import * as D from '../../mktData';
import { Hero, BrandPick, NoBrand, Problem, Nothing, useMkt, brandName } from './MktParts';

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function MktInbox() {
  const { mine, edit } = useMkt('inbox');
  const [brand, setBrand] = React.useState('all');
  const [key, setKey] = React.useState('');
  const [text, setText] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const msgs = D.useLoad(() => D.rows<M.Msg>('mkt_messages', q => q.order('at', { ascending: false }), 3000), 15000);
  const brands = mine.includes(brand) ? [brand] : mine;
  const list = M.threads((msgs.data || []).filter(m => brands.includes(m.brand)), Date.now());
  const open = list.find(t => t.key === key);
  const end = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { end.current?.scrollIntoView?.({ block: 'nearest' }); }, [key, open?.messages.length]);
  if (!mine.length) return <NoBrand />;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!open || !text.trim()) return;
    setBusy(true); setFailed('');
    try { await D.call('mkt-wa-send', { brand: open.brand, contact: open.contact, body: text.trim() }); setText(''); await msgs.reload(); } catch (x: any) { setFailed(x.message); }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <Hero title="WhatsApp inbox" note={`${list.filter(t => t.waiting).length} chats waiting for a reply.`}>
        <BrandPick mine={mine} value={brand} onChange={v => { setBrand(v); setKey(''); }} />
      </Hero>
      {(msgs.error || failed) && <Problem>{failed || msgs.error}</Problem>}
      {!msgs.loading && !list.length ? <div className="rounded-2xl border border-slate-200 bg-white"><Nothing title="No messages yet">Chats appear here once the company WhatsApp number is connected and someone writes to it.</Nothing></div> :
        <div className="grid md:grid-cols-[18rem_1fr] rounded-2xl border border-slate-200/70 bg-white shadow-sm overflow-hidden h-[65vh]">
          <ul className={`overflow-y-auto border-r border-slate-100 divide-y divide-slate-100 ${open ? 'hidden md:block' : ''}`}>{list.map(t => (
            <li key={t.key}><button type="button" onClick={() => { setKey(t.key); setFailed(''); setText(''); }} className={`w-full text-left px-4 py-3 ${t.key === key ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
              <span className="flex items-center justify-between gap-2"><b className="text-sm text-slate-800 truncate">{t.name}</b>{t.waiting && <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" title="Waiting for a reply" />}</span>
              <span className="block text-xs text-slate-500 truncate">{t.last.direction === 'out' ? 'You: ' : ''}{t.last.body}</span>
              <span className="block text-[11px] text-slate-400">{brandName(t.brand)} · {when(t.last.at)}</span></button></li>))}</ul>
          <div className={`flex-col min-h-0 ${open ? 'flex' : 'hidden md:flex'}`}>
            {!open ? <Nothing title="Choose a chat">Pick a name on the left.</Nothing> : <>
              <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100">
                <button type="button" onClick={() => setKey('')} className="md:hidden text-indigo-600 text-sm">‹ Back</button>
                <div><b className="block text-sm text-slate-800">{open.name}</b><span className="text-xs text-slate-400">+{open.contact} · {brandName(open.brand)}</span></div>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50">{open.messages.map(m => (
                <div key={m.id} className={`flex ${m.direction === 'out' ? 'justify-end' : ''}`}>
                  <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${m.direction === 'out' ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-800'}`}>{m.body}
                    <span className={`block text-[10px] mt-0.5 ${m.direction === 'out' ? 'text-white/70' : 'text-slate-400'}`}>{when(m.at)}{m.direction === 'out' && m.status ? ` · ${m.status}` : ''}</span></div>
                </div>))}<div ref={end} /></div>
              {!edit ? <p className="px-4 py-3 text-xs text-slate-500">You can read this inbox but not reply.</p>
                : !open.canReply ? <p className="px-4 py-3 text-xs text-amber-800 bg-amber-50">More than 24 hours since their last message. WhatsApp does not allow a normal reply until they write again.</p>
                  : <form onSubmit={send} className="flex gap-2 p-3 border-t border-slate-100">
                    <input aria-label="Reply" value={text} onChange={e => setText(e.target.value)} placeholder="Type a reply" maxLength={4000} className="flex-1 min-w-0 text-sm rounded-xl border border-slate-200 px-3 py-2" />
                    <button type="submit" disabled={busy || !text.trim()} className="text-xs font-semibold rounded-xl bg-indigo-600 text-white px-4 disabled:opacity-50">{busy ? 'Sending…' : 'Send'}</button></form>}
            </>}
          </div>
        </div>}
    </div>);
}
