import * as S from '../../shared';
import * as C from '../../crm';
import { CrmList, useStore } from './CrmKit';

export default function CrmContacts() {
  const clients = useStore(C.CRM_KEYS.clients);
  return (
    <CrmList title="Contacts" sub="Everyone you deal with, at leads and at clients." storeKey={C.CRM_KEYS.contacts} prefix="CON" addLabel="+ New Contact" noun="contact"
      beforeSave={(r) => { const ph = C.checkPhone(r.phone); if (!ph.ok) return ph.error; r.phone = ph.value; }}
      label={r => r.name} searchText={r => `${r.name} ${r.designation} ${r.email} ${r.phone} ${r.company}`}
      blank={() => ({ id: S.uid('CON'), createdAt: S.TODAY_ISO })}
      sort={(a, b) => String(a.name || '').localeCompare(String(b.name || ''))}
      tiles={list => [
        { l: 'Contacts', v: String(list.length), bar: 'bg-slate-300' },
        { l: 'At clients', v: String(list.filter(c => c.clientId).length), bar: 'bg-emerald-400' },
        { l: 'At leads only', v: String(list.filter(c => !c.clientId).length), bar: 'bg-blue-400' },
        { l: 'Without email', v: String(list.filter(c => !c.email).length), bar: 'bg-amber-400' },
      ]}
      fields={[
        { k: 'name', label: 'Name', required: true }, { k: 'designation', label: 'Designation' },
        { k: 'email', label: 'Email', type: 'email' }, { k: 'phone', label: 'Phone', type: 'tel' },
        { k: 'company', label: 'Company' },
        { k: 'clientId', label: 'Client', type: 'select', options: () => clients.list.map(c => ({ v: c.id, l: c.name })) },
        { k: 'notes', label: 'Notes', type: 'textarea' },
      ]}
      cols={[
        { h: 'Name', render: r => <div><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{r.designation || '—'}</div></div> },
        { h: 'Company / client', render: r => clients.list.find(c => c.id === r.clientId)?.name || r.company || '—' },
        { h: 'Email', render: r => r.email || '—' }, { h: 'Phone', render: r => r.phone || '—', cls: 'whitespace-nowrap' },
      ]}
    />
  );
}
