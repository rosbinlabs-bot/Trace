import React from 'react';
import { useNavigate } from 'react-router-dom';
import type { CrmReminder } from './crmReminders';

// Pop-up shown once per day when a CRM user signs in: every Delivery Status, key account and MoU renewal reminder with its due date.
const KIND: Record<string, string> = { delivery: 'Delivery Status', keyaccount: 'Key account', mou: 'MoU renewal' };
const fmt = (iso: string) => iso.split('-').reverse().join('-');
export default function CrmReminderPrompt({ items, onDone }: { items: CrmReminder[]; onDone: () => void }) {
  const navigate = useNavigate();
  return (
    <div className="fixed inset-0 z-[120] bg-black/40 flex items-center justify-center p-4" onClick={onDone}>
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] overflow-hidden flex flex-col shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100">
          <div className="text-base font-semibold text-slate-800">CRM reminders</div>
          <div className="text-xs text-slate-400 mt-0.5">{items.length} item{items.length === 1 ? '' : 's'} need your attention</div>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-1.5">
          {items.map(r => (
            <button key={r.id} onClick={() => { onDone(); navigate(r.go); }} className="w-full text-left rounded-xl border border-slate-100 hover:bg-slate-50 px-3 py-2">
              <div className="flex items-center gap-2 text-[11px]"><span className={`px-1.5 py-0.5 rounded-full font-medium ${r.overdue ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>{KIND[r.kind]}</span>
                <span className={r.overdue ? 'text-red-600' : 'text-slate-500'}>{r.overdue ? 'Overdue since' : 'Due'} {fmt(r.due)}</span></div>
              <div className="text-sm text-slate-700 mt-0.5">{r.text}</div>
            </button>
          ))}
        </div>
        <div className="px-5 py-3 border-t border-slate-100 flex justify-end"><button onClick={onDone} className="bg-brand-500 text-white text-sm rounded-lg px-4 py-2 hover:bg-brand-600">Got it</button></div>
      </div>
    </div>
  );
}
