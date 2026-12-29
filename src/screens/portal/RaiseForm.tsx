import React from 'react';
import * as S from '../../shared';
import * as C from '../../clientPortal';
import { Drawer, Btn, ErrChip, Ico, inputCls, fmtDate } from '../staffing/StaffKit';

// What the client picks from: [stored value, label, icon, example titles]
const ABOUT: [string, string, string, string[]][] = [
  ['Service', 'Service quality', 'check', ['Work quality is below expectation', 'Supervisor not available on site']],
  ['Deployment', 'People on site', 'users', ['Shift is short of people', 'Replacement not provided']],
  ['Payroll', 'Salary and payroll', 'money', ['Salary not credited', 'Salary slip not received']],
  ['Billing', 'Invoice or payment', 'receipt', ['Invoice amount does not match', 'Payment not reflected']],
  ['Compliance', 'PF, ESI, documents', 'shield', ['PF or ESI proof pending', 'Documents not shared']],
  ['Support', 'Support', 'user', ['No reply to our request', 'Need a meeting with the account manager']],
  ['Other', 'Something else', 'note', []],
];
const URGENCY: [string, string, string, string][] = [
  ['High', 'Work is affected now', 'border-red-400 bg-red-50 ring-red-100', 'bg-red-500'],
  ['Medium', 'Needs attention this week', 'border-amber-400 bg-amber-50 ring-amber-100', 'bg-amber-500'],
  ['Low', 'Can be planned', 'border-slate-400 bg-slate-100 ring-slate-100', 'bg-slate-400'],
];
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const Step = ({ n, title, done, children, delay }: any) => (
  <section className="cp-in rounded-2xl border border-slate-200 bg-white p-4" style={{ animationDelay: `${delay}ms` }}>
    <div className="flex items-center gap-2 mb-3">
      <span className={`w-6 h-6 rounded-full text-xs font-semibold flex items-center justify-center transition-colors ${done ? 'bg-emerald-500 text-white' : 'bg-brand-50 text-brand-600'}`}>{done ? '✓' : n}</span>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
    </div>
    {children}
  </section>);
const Problem = ({ children }: any) => children ? <div role="alert" className="text-xs text-red-600 mt-1.5">{children}</div> : null;

export function RaiseDrawer({ side, clients, category, onClose, onDone }: { side: 'client' | 'team'; clients?: any[]; category?: string; onClose: () => void; onDone: (id: string) => void }) {
  const [f, setF] = React.useState<any>({ clientId: clients?.length === 1 ? clients[0].id : '', subject: '', category: category || C.TICKET_CATEGORIES[0], priority: 'Medium', text: '' });
  const [tried, setTried] = React.useState(false); const [leaving, setLeaving] = React.useState(false);
  const [err, setErr] = React.useState(''); const [busy, setBusy] = React.useState(false);
  const set = (p: any) => { setF((x: any) => ({ ...x, ...p })); setLeaving(false); };

  const team = side === 'team';
  const problems = {
    clientId: team && !f.clientId ? 'Choose a client.' : '',
    subject: f.subject.trim().length < 3 ? 'Give the issue a short title.' : '',
    text: f.text.trim().length < 5 ? 'Describe the issue.' : '',
  };
  const chosen = ABOUT.find(a => a[0] === f.category) || ABOUT[ABOUT.length - 1];
  const target = fmtDate(addDays(S.TODAY_ISO, C.PRIORITY_DAYS[f.priority]));

  const save = async () => {
    setTried(true); setLeaving(false);
    if (problems.clientId || problems.subject || problems.text) return;
    setBusy(true); setErr('');
    try { onDone(await C.ticketAction('raise', null, f)); } catch (e: any) { setErr(e.message); setBusy(false); }
  };
  // A stray click outside must not throw away what was typed.
  const close = () => (f.subject.trim() || f.text.trim()) && !leaving ? setLeaving(true) : onClose();

  return (
    <Drawer icon="flag" title="Raise Complaint" sub={team ? 'Record a complaint a client reported to you.' : 'Tell us what is wrong. You can follow every step here.'} onClose={close}
      footer={leaving
        ? <><span className="text-sm text-slate-700 mr-auto">Discard this complaint?</span><Btn kind="ghost" onClick={() => setLeaving(false)}>Keep writing</Btn><Btn kind="danger" onClick={onClose}>Discard</Btn></>
        : <><Btn onClick={save} disabled={busy} className="px-5">{busy ? 'Submitting…' : 'Submit Complaint'}</Btn><Btn kind="ghost" onClick={close}>Cancel</Btn>
          {err ? <ErrChip>{err}</ErrChip> : <span className="text-xs text-slate-500 ml-auto">Target date <b className="text-slate-700">{target}</b></span>}</>}>
      <div className="space-y-3">
        {team && <Step n={1} title="Which client?" done={!problems.clientId} delay={0}>
          <select aria-label="Client" className={inputCls} value={f.clientId} onChange={e => set({ clientId: e.target.value })}><option value="">Choose a client</option>{(clients || []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <Problem>{tried && problems.clientId}</Problem>
        </Step>}

        <Step n={team ? 2 : 1} title="What is it about?" done delay={60}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ABOUT.map(([value, label, icon]) => { const on = f.category === value; return (
              <button key={value} type="button" aria-pressed={on} onClick={() => set({ category: value })} className={`cp-btn rounded-xl border p-2.5 text-center ${on ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 bg-white hover:border-brand-300'}`}>
                <span className={`mx-auto w-8 h-8 rounded-xl flex items-center justify-center mb-1.5 transition ${on ? 'bg-brand-500 text-white scale-110' : 'bg-slate-100 text-slate-500'}`}><Ico n={icon} /></span>
                <span className={`block text-[11px] leading-tight font-medium ${on ? 'text-brand-700' : 'text-slate-600'}`}>{label}</span>
              </button>); })}
          </div>
        </Step>

        <Step n={team ? 3 : 2} title="How urgent is it?" done delay={120}>
          <div className="grid grid-cols-3 gap-2">
            {URGENCY.map(([value, meaning, onCls, dot]) => { const on = f.priority === value; return (
              <button key={value} type="button" aria-pressed={on} onClick={() => set({ priority: value })} className={`cp-btn rounded-xl border p-2.5 text-left ${on ? `${onCls} ring-2` : 'border-slate-200 bg-white hover:border-slate-300'}`}>
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><span className={`w-2 h-2 rounded-full ${dot}`} />{value}</span>
                <span className="block text-[11px] leading-tight text-slate-500 mt-1">{meaning}</span>
                <span className="block text-[11px] font-medium text-slate-700 mt-1.5">{C.PRIORITY_DAYS[value]} days</span>
              </button>); })}
          </div>
        </Step>

        <Step n={team ? 4 : 3} title="What happened?" done={!problems.subject && !problems.text} delay={180}>
          <label className="block text-xs font-medium text-slate-600 mb-1" htmlFor="cp-subject">Short title</label>
          <input id="cp-subject" className={inputCls + (tried && problems.subject ? ' !border-red-400' : '')} maxLength={150} placeholder={chosen[3][0] ? `e.g. ${chosen[3][0]}` : 'One line that says what is wrong'} value={f.subject} onChange={e => set({ subject: e.target.value })} />
          <Problem>{tried && problems.subject}</Problem>
          {!f.subject && chosen[3].length > 0 && <div className="flex gap-1.5 flex-wrap mt-2">{chosen[3].map(x => <button key={x} type="button" onClick={() => set({ subject: x })} className="cp-in text-[11px] rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 hover:border-brand-300 hover:text-brand-700">+ {x}</button>)}</div>}
          <label className="block text-xs font-medium text-slate-600 mb-1 mt-3" htmlFor="cp-text">Details</label>
          <textarea id="cp-text" rows={5} className={inputCls + ' resize-y' + (tried && problems.text ? ' !border-red-400' : '')} maxLength={4000} placeholder="Where did it happen, when, and who was affected?" value={f.text} onChange={e => set({ text: e.target.value })} />
          <div className="flex justify-between gap-2"><Problem>{tried && problems.text}</Problem><span className="text-[11px] text-slate-400 tabular-nums ml-auto mt-1">{f.text.length} / 4000</span></div>
        </Step>

        <div className="cp-in rounded-2xl bg-brand-50 px-4 py-3" style={{ animationDelay: '240ms' }}>
          <div className="text-xs font-semibold text-brand-700 mb-2">What happens next</div>
          <ol className="flex items-start gap-1">
            {['We work on it', 'Senior review', team ? 'Client confirms' : 'You confirm', 'Closed'].map((t, i) => <li key={t} className="flex-1 text-center">
              <span className="mx-auto w-5 h-5 rounded-full bg-white text-brand-600 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
              <span className="block text-[11px] text-slate-600 mt-1 leading-tight">{t}</span></li>)}
          </ol>
        </div>
      </div>
    </Drawer>
  );
}
