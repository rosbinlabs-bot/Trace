import React from 'react';
import * as S from '../../shared';
import * as T from '../../staffing';
import * as Charts from '../../chartWidgets';
import { MonthNav, useStaffStore, userName } from './StaffKit';

const inr = (n: number) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const sum = (l: any[], f: (x: any) => number) => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const short = (s: string, n = 18) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');
type Ins = { icon: string; tone: string; text: string };
type Spec = { sub: string; cols: string[]; rows: (string | number)[][]; charts: { title: string; sub?: string; el: React.ReactNode }[]; insights: Ins[]; right?: number[] };
type Def = { key: string; label: string; section: string; money?: boolean; margin?: boolean };

// Report list, grouped like the main Reports section. `section` is the Staffing page whose View right is needed to see the report.
export const STAFF_REPORT_CATALOG: Record<string, Def[]> = {
  'Executive Reports': [
    { key: 'overview', label: 'Monthly Summary by Client', section: 'clients' },
    { key: 'health', label: 'Client Health (Visit Ratings)', section: 'visits' },
    { key: 'flags', label: 'Flags and Alerts Register', section: 'clients' },
    { key: 'clientmix', label: 'Client Portfolio Mix', section: 'clients' },
  ],
  'Headcount and Deployment': [
    { key: 'headcount', label: 'Headcount vs Required', section: 'deployment' },
    { key: 'hctrend', label: 'Headcount Trend (12 Months)', section: 'deployment' },
    { key: 'dept', label: 'Department-wise Headcount', section: 'deployment' },
    { key: 'attrition', label: 'Joiners, Leavers and Attrition', section: 'deployment' },
  ],
  'Hiring Reports': [
    { key: 'openstatus', label: 'Open Positions by Client', section: 'hiring' },
    { key: 'openage', label: 'Opening Ageing', section: 'hiring' },
    { key: 'openflow', label: 'Raised vs Filled (12 Months)', section: 'hiring' },
  ],
  'Site Visit Reports': [
    { key: 'visitdone', label: 'Visits Planned vs Done', section: 'visits' },
    { key: 'visitsat', label: 'Client Rating Trend (12 Months)', section: 'visits' },
    { key: 'visitissues', label: 'Visit Issues and Actions', section: 'visits' },
    { key: 'visitor', label: 'Visits by Supervisor', section: 'visits' },
  ],
  'Payroll and Statutory': [
    { key: 'paystatus', label: 'Payroll Progress', section: 'payrolls' },
    { key: 'statstatus', label: 'Statutory Filing Status', section: 'payrolls' },
    { key: 'paycost', label: 'Payroll Cost Trend (12 Months)', section: 'payrolls', money: true },
  ],
  'Billing and Collections': [
    { key: 'billtrend', label: 'Billed vs Received (12 Months)', section: 'billing', money: true },
    { key: 'ageing', label: 'Collections Ageing', section: 'billing', money: true },
    { key: 'outstanding', label: 'Outstanding by Client', section: 'billing', money: true },
    { key: 'overdueinv', label: 'Overdue Invoices', section: 'billing', money: true },
    { key: 'fee', label: 'Management Fee and Margin', section: 'billing', money: true, margin: true },
  ],
  'Onboarding and Contracts': [
    { key: 'onboarding', label: 'Onboarding Progress', section: 'onboarding' },
    { key: 'renewals', label: 'Contract Renewals', section: 'clients' },
  ],
  'Team and Accountability': [
    { key: 'duty', label: 'Duty Coverage (Process Flow)', section: 'clients' },
    { key: 'remarks', label: 'Client Report Completion', section: 'report' },
  ],
};

export default function StaffReports() {
  const { admin } = React.useContext(S.AdminDataContext);
  const { email } = React.useContext(S.CurrentUserContext) as any;
  const clientsS = useStaffStore(T.STAFF_KEYS.clients), onbS = useStaffStore(T.STAFF_KEYS.onboarding), openS = useStaffStore(T.STAFF_KEYS2.openings), movesS = useStaffStore(T.STAFF_KEYS2.moves), visitsS = useStaffStore(T.STAFF_KEYS2.visits);
  const payS = useStaffStore(T.STAFF_KEYS2.payrolls), invS = useStaffStore(T.STAFF_KEYS2.invoices), rcpS = useStaffStore(T.STAFF_KEYS2.receipts), repS = useStaffStore(T.STAFF_KEYS2.reports);
  const today = S.TODAY_ISO;
  const [month, setMonth] = React.useState(T.monthOf(today));
  const [view, setView] = React.useState<'both' | 'table' | 'graph'>('both');
  const can = (sec: string) => S.staffCan(email, admin, sec, 'View');
  const money = can('billing'), margin = S.canSeeStaffMargin(email, admin);
  const visible = (d: Def) => can(d.section) && (!d.money || (money && (d.section !== 'billing' || true))) && (!d.margin || margin);
  const catalog = Object.entries(STAFF_REPORT_CATALOG).map(([g, l]) => [g, l.filter(visible)] as [string, Def[]]).filter(([, l]) => l.length);
  const [openGroup, setOpenGroup] = React.useState<string | null>(null);
  const [sel, setSel] = React.useState('overview');
  const all = catalog.flatMap(([, l]) => l);
  const cur = all.find(d => d.key === sel) || all[0];
  React.useEffect(() => { if (openGroup === null && catalog.length) setOpenGroup((catalog.find(([, l]) => l.some(d => d.key === (cur?.key))) || catalog[0])[0]); }, [catalog.length]);

  const act = React.useMemo(() => clientsS.list.filter(c => c.status === 'Active' || c.status === 'On hold').sort((a, b) => String(a.name).localeCompare(String(b.name))), [clientsS.list]);
  const months = React.useMemo(() => Array.from({ length: 12 }, (_, i) => T.addMonth(month, i - 11)), [month]);
  const build = (c: any, m: string) => T.buildClientReport({ client: c, month: m, today, openings: openS.list, moves: movesS.list, visits: visitsS.list, payrolls: payS.list, invoices: invS.list, receipts: rcpS.list });
  const series = React.useMemo(() => months.map(m => act.map(c => build(c, m))), [months, act, openS.list, movesS.list, visitsS.list, payS.list, invS.list, rcpS.list]);
  const now = series[11] || [];
  const rows0 = act.map((c, i) => ({ c, r: now[i] }));
  const cname = (id: string) => clientsS.list.find(c => c.id === id)?.name || '—';
  const ml = (m: string) => T.monthLabel(m);
  const asOf = month === T.monthOf(today) ? today : T.monthEnd(month);
  const rcpAt = rcpS.list.filter(r => String(r.date) <= asOf);
  const openInv = invS.list.filter(i => String(i.date) <= asOf && T.invoiceOutstanding(i, rcpAt) > 0);
  const BC = (data: any[], xKey: string, bars: any[], h = 240) => <Charts.BarChartMini data={data} xKey={xKey} bars={bars} height={h} />;
  const HB = (data: any[], barKey: string, color: string, name: string) => <Charts.HBarChartMini data={data} xKey="name" barKey={barKey} color={color} name={name} />;
  const LN = (data: any[], lines: any[]) => <Charts.LineChartMini data={data} xKey="month" lines={lines} height={260} />;
  const DN = (data: any[]) => <Charts.DonutChartMini data={data} />;
  const none: Ins = { icon: 'checkcircle', tone: 'emerald', text: 'Nothing needs attention in this report right now.' };
  const tone = { Green: '#10b981', Amber: '#f59e0b', Red: '#ef4444', 'Not rated': '#cbd5e1' };

  const build_spec = (k: string): Spec => {
    switch (k) {
      case 'overview': {
        const tot = sum(rows0, x => x.r.headcount.required), dep = sum(rows0, x => x.r.headcount.closing || 0), short_ = sum(rows0, x => x.r.headcount.shortfall || 0);
        const flagged = rows0.filter(x => x.r.flags.some((f: any) => f.tone !== 'ok'));
        const red = rows0.filter(x => x.r.visits.health === 'Red');
        return { sub: `Every active client for ${ml(month)}, built from the Staffing pages`, charts: [{ title: 'Required vs deployed by client', el: BC(rows0.map(x => ({ name: short(x.c.name, 12), Required: x.r.headcount.required, Deployed: x.r.headcount.closing || 0 })), 'name', [{ key: 'Required', color: '#cbd5e1' }, { key: 'Deployed', color: '#3b5bdb' }]) }],
          cols: ['Client', 'Status', 'Required', 'Deployed', 'Shortfall', 'Open positions', 'Visits done', 'Rating', 'Payroll', 'Statutory', ...(money ? ['Outstanding'] : []), 'Flags'],
          rows: rows0.map(({ c, r }) => [c.name, c.status, r.headcount.required, r.headcount.closing ?? '—', r.headcount.shortfall ?? '—', r.openings.positionsLeft, r.visits.completed, r.visits.health || '—', r.payroll.salary ? 'Salary released' : r.payroll.exists ? `${r.payroll.steps}/${r.payroll.of} steps` : '—', r.payroll.statLabel, ...(money ? [inr(r.billing.outstanding)] : []), r.flags.filter((f: any) => f.tone !== 'ok').length]),
          right: [2, 3, 4, 5, 6],
          insights: [{ icon: 'users', tone: short_ ? 'amber' : 'emerald', text: `${dep} of ${tot} required people are deployed across ${rows0.length} active client(s)${short_ ? `, a shortfall of ${short_}` : ''}.` }, ...(flagged.length ? [{ icon: 'alert', tone: 'rose', text: `${flagged.length} client(s) carry flags: ${flagged.slice(0, 4).map(x => x.c.name).join(', ')}${flagged.length > 4 ? ' and more' : ''}.` }] : []), ...(red.length ? [{ icon: 'flame', tone: 'red', text: `${red.length} client(s) were rated Red on the latest visit: ${red.map(x => x.c.name).join(', ')}.` }] : []), ...(rows0.length ? [] : [none])] };
      }
      case 'health': {
        const h = (r: any) => r.visits.health || 'Not rated';
        const cnt = ['Green', 'Amber', 'Red', 'Not rated'].map(n => ({ name: n, value: rows0.filter(x => h(x.r) === n).length, color: (tone as any)[n] }));
        const lastV = (id: string) => T.latestHealth(visitsS.list, id);
        const worst = rows0.filter(x => h(x.r) === 'Red' || h(x.r) === 'Amber');
        return { sub: `Latest visit rating for each client in ${ml(month)}`, charts: [{ title: 'Clients by rating', el: DN(cnt) }],
          cols: ['Client', 'Rating', 'Visits done', 'Last issues noted', 'Next action'], rows: rows0.map(({ c, r }) => [c.name, h(r), r.visits.completed, r.visits.reports.length ? r.visits.reports[r.visits.reports.length - 1].issues || '—' : '—', r.visits.reports.length ? r.visits.reports[r.visits.reports.length - 1].nextAction || '—' : '—']), right: [2],
          insights: [{ icon: 'checkcircle', tone: 'emerald', text: `${cnt[0].value} Green, ${cnt[1].value} Amber, ${cnt[2].value} Red and ${cnt[3].value} not rated this month.` }, ...(worst.length ? [{ icon: 'alert', tone: 'rose', text: `Needs follow-up: ${worst.map(x => `${x.c.name} (${h(x.r)})`).join(', ')}.` }] : []), ...(cnt[3].value ? [{ icon: 'calendar', tone: 'amber', text: `${cnt[3].value} client(s) have no visit rating for ${ml(month)}. Check the visit schedule.` }] : [])] };
      }
      case 'flags': {
        const list = rows0.flatMap(({ c, r }) => r.flags.filter((f: any) => f.tone !== 'ok').map((f: any) => ({ c, f })));
        const by = rows0.map(({ c, r }) => ({ name: short(c.name, 20), count: r.flags.filter((f: any) => f.tone !== 'ok').length })).filter(x => x.count).sort((a, b) => b.count - a.count);
        const bad = list.filter(x => x.f.tone === 'bad').length;
        return { sub: `Everything the system has flagged for ${ml(month)}`, charts: [{ title: 'Flags per client', el: by.length ? HB(by, 'count', '#ef4444', 'Flags') : <div className="text-sm text-slate-400 py-6 text-center">No flags this month.</div> }],
          cols: ['Client', 'Severity', 'Flag'], rows: list.sort((a, b) => (a.f.tone === 'bad' ? 0 : 1) - (b.f.tone === 'bad' ? 0 : 1)).map(x => [x.c.name, x.f.tone === 'bad' ? 'High' : 'Medium', x.f.text]),
          insights: list.length ? [{ icon: 'alert', tone: 'rose', text: `${list.length} flag(s) across ${by.length} client(s); ${bad} are high severity.` }, ...(by[0] ? [{ icon: 'flame', tone: 'orange', text: `${by[0].name} has the most flags (${by[0].count}).` }] : [])] : [none] };
      }
      case 'clientmix': {
        const stat = T.STAFF_STATUSES.map(s => ({ name: s, value: clientsS.list.filter(c => c.status === s).length })).filter(x => x.value);
        const states: Record<string, number> = {}; clientsS.list.forEach(c => (c.sites || []).forEach((s: any) => { if (s.state) states[s.state] = (states[s.state] || 0) + 1; }));
        const stData = Object.entries(states).map(([name, value]) => ({ name, value }));
        return { sub: 'All clients by status and state', charts: [{ title: 'Clients by status', el: DN(stat) }, { title: 'Sites by state', el: DN(stData) }],
          cols: ['Client', 'Status', 'Sites', 'States', 'Fee model', 'Required', 'Deployed'], rows: clientsS.list.map(c => [c.name, c.status, (c.sites || []).length, [...new Set((c.sites || []).map((s: any) => s.state))].join(', ') || '—', c.feeModel || '—', T.deptTotal(c, 'required'), T.deptTotal(c, 'deployed')]), right: [2, 5, 6],
          insights: [{ icon: 'users', tone: 'blue', text: `${clientsS.list.length} client(s): ${stat.map(s => `${s.value} ${s.name.toLowerCase()}`).join(', ') || 'none yet'}.` }, ...(stData[0] ? [{ icon: 'note', tone: 'violet', text: `Most sites are in ${[...stData].sort((a, b) => b.value - a.value)[0].name}.` }] : [])] };
      }
      case 'headcount': {
        const d = rows0.map(x => ({ name: short(x.c.name, 14), Required: x.r.headcount.required, Deployed: x.r.headcount.closing || 0 }));
        const worst = [...rows0].sort((a, b) => (b.r.headcount.shortfall || 0) - (a.r.headcount.shortfall || 0))[0];
        const tot = sum(rows0, x => x.r.headcount.required), dep = sum(rows0, x => x.r.headcount.closing || 0);
        return { sub: `Month-end deployed people against the contract requirement, ${ml(month)}`, charts: [{ title: 'Required vs deployed', el: BC(d, 'name', [{ key: 'Required', color: '#cbd5e1' }, { key: 'Deployed', color: '#3b5bdb' }]) }],
          cols: ['Client', 'Required', 'Opening', 'Joined', 'Left', 'Deployed', 'Shortfall', 'Fill %'], rows: rows0.map(({ c, r }) => [c.name, r.headcount.required, r.headcount.opening ?? '—', r.headcount.joined, r.headcount.left, r.headcount.closing ?? '—', r.headcount.shortfall ?? '—', r.headcount.required ? pct(r.headcount.closing || 0, r.headcount.required) + '%' : '—']), right: [1, 2, 3, 4, 5, 6, 7],
          insights: [{ icon: 'users', tone: 'blue', text: `Overall fill is ${pct(dep, tot)}% (${dep} of ${tot}).` }, ...(worst && worst.r.headcount.shortfall ? [{ icon: 'alert', tone: 'rose', text: `${worst.c.name} has the biggest gap: ${worst.r.headcount.shortfall} short.` }] : [none])] };
      }
      case 'hctrend': {
        const d = months.map((m, i) => ({ month: ml(m), Required: sum(series[i], r => r.headcount.required), Deployed: sum(series[i], r => r.headcount.closing || 0) }));
        const f = d[0], l = d[11];
        return { sub: 'Total across the clients you can see, month by month', charts: [{ title: 'Required vs deployed', el: LN(d, [{ key: 'Required', color: '#94a3b8' }, { key: 'Deployed', color: '#3b5bdb' }]) }],
          cols: ['Month', 'Required', 'Deployed', 'Shortfall', 'Fill %'], rows: d.map(x => [x.month, x.Required, x.Deployed, Math.max(0, x.Required - x.Deployed), x.Required ? pct(x.Deployed, x.Required) + '%' : '—']), right: [1, 2, 3, 4],
          insights: [{ icon: 'users', tone: l.Deployed >= f.Deployed ? 'emerald' : 'amber', text: `Deployed people went from ${f.Deployed} in ${f.month} to ${l.Deployed} in ${l.month}.` }, ...(l.Required > l.Deployed ? [{ icon: 'alert', tone: 'amber', text: `Currently ${l.Required - l.Deployed} short of the requirement.` }] : [])] };
      }
      case 'dept': {
        const m: Record<string, { required: number; closing: number; joined: number; left: number }> = {};
        rows0.forEach(x => x.r.headcount.depts.forEach((d: any) => { const e = (m[d.name] = m[d.name] || { required: 0, closing: 0, joined: 0, left: 0 }); e.required += d.required; e.closing += d.closing || 0; e.joined += d.joined; e.left += d.left; }));
        const list = Object.entries(m).map(([name, v]) => ({ name, ...v, gap: Math.max(0, v.required - v.closing) })).sort((a, b) => b.gap - a.gap);
        return { sub: `All clients together, ${ml(month)}`, charts: [{ title: 'Required vs deployed by department', el: BC(list.map(x => ({ name: short(x.name, 14), Required: x.required, Deployed: x.closing })), 'name', [{ key: 'Required', color: '#cbd5e1' }, { key: 'Deployed', color: '#10b981' }]) }],
          cols: ['Department', 'Required', 'Deployed', 'Shortfall', 'Joined', 'Left'], rows: list.map(x => [x.name, x.required, x.closing, x.gap, x.joined, x.left]), right: [1, 2, 3, 4, 5],
          insights: list.length ? [{ icon: 'puzzle', tone: 'amber', text: `${list[0].name} has the largest gap (${list[0].gap}).` }, ...(list.some(x => x.left > x.joined) ? [{ icon: 'alert', tone: 'rose', text: `Leavers exceeded joiners in ${list.filter(x => x.left > x.joined).map(x => x.name).join(', ')}.` }] : [])] : [none] };
      }
      case 'attrition': {
        const d = months.map((m, i) => ({ month: ml(m), Joined: sum(series[i], r => r.headcount.joined), Left: sum(series[i], r => r.headcount.left) }));
        const by = rows0.map(({ c, r }) => ({ c, r, rate: r.headcount.opening ? Math.round(100 * r.headcount.left / r.headcount.opening) : 0 })).sort((a, b) => b.rate - a.rate);
        const lt = d.reduce((t, x) => t + x.Left, 0), jt = d.reduce((t, x) => t + x.Joined, 0);
        return { sub: `Movements for ${ml(month)} by client, and the 12-month trend`, charts: [{ title: 'Joined vs left (12 months)', el: BC(d, 'month', [{ key: 'Joined', color: '#10b981' }, { key: 'Left', color: '#ef4444' }]) }],
          cols: ['Client', 'Opening', 'Joined', 'Left', 'Replaced', 'Attrition %'], rows: by.map(x => [x.c.name, x.r.headcount.opening ?? '—', x.r.headcount.joined, x.r.headcount.left, x.r.headcount.replaced, x.rate + '%']), right: [1, 2, 3, 4, 5],
          insights: [{ icon: 'users', tone: 'blue', text: `Over 12 months, ${jt} joined and ${lt} left.` }, ...(by[0] && by[0].rate ? [{ icon: 'flame', tone: 'rose', text: `${by[0].c.name} has the highest attrition this month (${by[0].rate}%).` }] : [])] };
      }
      case 'openstatus': {
        const live = openS.list.filter(T.openingLive).sort((a, b) => String(a.dateNeeded || '9').localeCompare(String(b.dateNeeded || '9')));
        const bc: Record<string, number> = {}; live.forEach(o => { const n = cname(o.clientId); bc[n] = (bc[n] || 0) + T.openingLeft(o); });
        const d = Object.entries(bc).map(([name, left]) => ({ name: short(name, 20), left })).sort((a, b) => b.left - a.left);
        const od = live.filter(o => T.openingOverdue(o, today));
        return { sub: 'Every opening that is still live right now', charts: [{ title: 'Positions still to fill, by client', el: d.length ? HB(d, 'left', '#3b5bdb', 'Positions') : <div className="text-sm text-slate-400 py-6 text-center">No live openings.</div> }],
          cols: ['Client', 'Department', 'Position', 'Status', 'Needed', 'Filled', 'Left', 'Days open', 'Needed by'], rows: live.map(o => [cname(o.clientId), o.dept || o.deptName || '—', o.position || '—', o.status, o.needed, o.filled || 0, T.openingLeft(o), T.openingDaysOpen(o, today), o.dateNeeded || '—']), right: [4, 5, 6, 7],
          insights: live.length ? [{ icon: 'users', tone: 'blue', text: `${sum(live, o => T.openingLeft(o))} position(s) are still open across ${live.length} opening(s).` }, ...(od.length ? [{ icon: 'alert', tone: 'rose', text: `${od.length} opening(s) are past their needed-by date.` }] : [])] : [none] };
      }
      case 'openage': {
        const live = openS.list.filter(T.openingLive); const age = (o: any) => T.openingDaysOpen(o, today);
        const bk = [['0 to 15 days', 0, 15], ['16 to 30 days', 16, 30], ['31 to 60 days', 31, 60], ['Over 60 days', 61, 9999]] as const;
        const d = bk.map(([name, a, b]) => ({ name, count: live.filter(o => age(o) >= a && age(o) <= b).length, left: sum(live.filter(o => age(o) >= a && age(o) <= b), T.openingLeft) }));
        const oldest = [...live].sort((a, b) => age(b) - age(a))[0];
        return { sub: 'How long live openings have been waiting', charts: [{ title: 'Openings by age', el: BC(d.map(x => ({ bucket: x.name, Openings: x.count })), 'bucket', [{ key: 'Openings', color: '#f59e0b' }]) }],
          cols: ['Age', 'Openings', 'Positions left'], rows: d.map(x => [x.name, x.count, x.left]), right: [1, 2],
          insights: live.length ? [{ icon: 'clock', tone: 'amber', text: `${d[3].count} opening(s) have been open for more than 60 days.` }, ...(oldest ? [{ icon: 'flame', tone: 'orange', text: `Oldest: ${oldest.position || 'opening'} at ${cname(oldest.clientId)}, open for ${age(oldest)} days.` }] : [])] : [none] };
      }
      case 'openflow': {
        const d = months.map(m => ({ month: ml(m), Raised: openS.list.filter(o => T.monthOf(o.createdAt) === m).reduce((t, o) => t + (Number(o.needed) || 0), 0), Filled: openS.list.filter(o => o.status === 'Filled' && T.monthOf(o.closedOn) === m).reduce((t, o) => t + (Number(o.needed) || 0), 0) }));
        const r = d.reduce((t, x) => t + x.Raised, 0), f = d.reduce((t, x) => t + x.Filled, 0);
        return { sub: 'Positions raised and positions closed as filled, per month', charts: [{ title: 'Raised vs filled', el: BC(d, 'month', [{ key: 'Raised', color: '#3b5bdb' }, { key: 'Filled', color: '#10b981' }]) }],
          cols: ['Month', 'Positions raised', 'Positions filled'], rows: d.map(x => [x.month, x.Raised, x.Filled]), right: [1, 2],
          insights: [{ icon: 'users', tone: f >= r ? 'emerald' : 'amber', text: `In 12 months, ${r} positions were raised and ${f} were closed as filled (${pct(f, r)}%).` }] };
      }
      case 'visitdone': {
        const d = rows0.map(x => ({ name: short(x.c.name, 12), Done: x.r.visits.completed, Planned: x.r.visits.planned, Cancelled: x.r.visits.cancelled }));
        const none_ = rows0.filter(x => !x.r.visits.completed && !x.r.visits.planned);
        const tp = sum(d, x => x.Done + x.Planned);
        return { sub: `Visits for ${ml(month)}`, charts: [{ title: 'Visits by client', el: BC(d, 'name', [{ key: 'Done', color: '#10b981' }, { key: 'Planned', color: '#3b5bdb' }, { key: 'Cancelled', color: '#cbd5e1' }]) }],
          cols: ['Client', 'Done', 'Still planned', 'Cancelled', 'Rating'], rows: rows0.map(({ c, r }) => [c.name, r.visits.completed, r.visits.planned, r.visits.cancelled, r.visits.health || '—']), right: [1, 2, 3],
          insights: [{ icon: 'calendar', tone: 'blue', text: `${sum(d, x => x.Done)} of ${tp} visits are done this month.` }, ...(none_.length ? [{ icon: 'alert', tone: 'amber', text: `${none_.length} client(s) have no visit planned or done: ${none_.slice(0, 4).map(x => x.c.name).join(', ')}.` }] : [])] };
      }
      case 'visitsat': {
        const d = months.map(m => { const v = visitsS.list.filter(x => x.month === m && x.status === 'Completed' && x.report?.satisfaction); return { month: ml(m), Green: v.filter(x => x.report.satisfaction === 'Green').length, Amber: v.filter(x => x.report.satisfaction === 'Amber').length, Red: v.filter(x => x.report.satisfaction === 'Red').length }; });
        const t = sum(d, x => x.Green + x.Amber + x.Red);
        return { sub: 'Client rating given on each completed visit', charts: [{ title: 'Ratings per month', el: BC(d, 'month', [{ key: 'Green', color: '#10b981' }, { key: 'Amber', color: '#f59e0b' }, { key: 'Red', color: '#ef4444' }]) }],
          cols: ['Month', 'Green', 'Amber', 'Red'], rows: d.map(x => [x.month, x.Green, x.Amber, x.Red]), right: [1, 2, 3],
          insights: t ? [{ icon: 'checkcircle', tone: 'emerald', text: `${pct(sum(d, x => x.Green), t)}% of ${t} rated visits in the last 12 months were Green.` }, ...(sum(d, x => x.Red) ? [{ icon: 'alert', tone: 'rose', text: `${sum(d, x => x.Red)} visit(s) were rated Red.` }] : [])] : [{ icon: 'note', tone: 'blue', text: 'No rated visits in the last 12 months.' }] };
      }
      case 'visitissues': {
        const list = visitsS.list.filter(v => v.month === month && v.status === 'Completed' && v.report).sort((a, b) => String(a.date).localeCompare(String(b.date)));
        const cnt = ['Green', 'Amber', 'Red'].map(n => ({ name: n, value: list.filter(v => v.report.satisfaction === n).length, color: (tone as any)[n] }));
        return { sub: `Issues and actions recorded on visits in ${ml(month)}`, charts: [{ title: 'Rating of visits this month', el: DN(cnt) }],
          cols: ['Date', 'Client', 'Visited by', 'Rating', 'Issues', 'Actions taken', 'Next action'], rows: list.map(v => [v.date, cname(v.clientId), v.report.by || '—', v.report.satisfaction, v.report.issues || '—', v.report.actions || '—', v.report.nextAction || '—']),
          insights: list.length ? [{ icon: 'note', tone: 'blue', text: `${list.length} visit report(s) filed this month.` }, ...(list.some(v => v.report.nextAction) ? [{ icon: 'clock', tone: 'amber', text: `${list.filter(v => v.report.nextAction).length} report(s) have a next action to follow up.` }] : [])] : [{ icon: 'calendar', tone: 'amber', text: 'No visit reports filed for this month yet.' }] };
      }
      case 'visitor': {
        const m: Record<string, { done: number; planned: number }> = {};
        visitsS.list.filter(v => v.month === month).forEach(v => { const n = v.report?.by || v.visitor || 'Unassigned'; const e = (m[n] = m[n] || { done: 0, planned: 0 }); if (v.status === 'Completed') e.done++; else if (v.status === 'Planned') e.planned++; });
        const d = Object.entries(m).map(([name, v]) => ({ name: short(userName(admin, name) || name, 20), ...v })).sort((a, b) => b.done - a.done);
        return { sub: `Who did and who still has visits, ${ml(month)}`, charts: [{ title: 'Visits by person', el: d.length ? BC(d.map(x => ({ name: x.name, Done: x.done, Planned: x.planned })), 'name', [{ key: 'Done', color: '#10b981' }, { key: 'Planned', color: '#3b5bdb' }]) : <div className="text-sm text-slate-400 py-6 text-center">No visits this month.</div> }],
          cols: ['Visitor', 'Done', 'Still planned'], rows: d.map(x => [x.name, x.done, x.planned]), right: [1, 2],
          insights: d.length ? [{ icon: 'users', tone: 'blue', text: `${d[0].name} has done the most visits (${d[0].done}).` }, ...(d.some(x => x.planned) ? [{ icon: 'clock', tone: 'amber', text: `${sum(d, x => x.planned)} visit(s) are still to be done.` }] : [])] : [none] };
      }
      case 'paystatus': {
        const st = rows0.map(x => x.r.payroll.salary ? 'Salary released' : x.r.payroll.exists ? 'In progress' : 'Not started');
        const cnt = ['Salary released', 'In progress', 'Not started'].map((n, i) => ({ name: n, value: st.filter(s => s === n).length, color: ['#10b981', '#3b5bdb', '#cbd5e1'][i] }));
        const late = rows0.filter(x => month < T.monthOf(today) && !x.r.payroll.salary);
        return { sub: `Payroll steps for ${ml(month)}`, charts: [{ title: 'Payroll status', el: DN(cnt) }],
          cols: ['Client', 'Steps done', 'Client payment', 'Salary released', 'People paid', ...(money ? ['Payroll cost'] : [])], rows: rows0.map(({ c, r }) => [c.name, `${r.payroll.steps}/${r.payroll.of}`, r.payroll.paid || 'Awaiting', r.payroll.salary || 'Pending', r.payroll.headcountPaid || '—', ...(money ? [r.payroll.cost ? inr(r.payroll.cost) : '—'] : [])]), right: [4],
          insights: [{ icon: 'financials', tone: 'blue', text: `${cnt[0].value} of ${rows0.length} client(s) have had salary released for ${ml(month)}.` }, ...(late.length ? [{ icon: 'alert', tone: 'rose', text: `${late.length} client(s) have no salary release recorded for a month that has ended.` }] : []), ...(rows0.some(x => x.r.payroll.exists && !x.r.payroll.paid) ? [{ icon: 'clock', tone: 'amber', text: `${rows0.filter(x => x.r.payroll.exists && !x.r.payroll.paid).length} client(s) have not yet paid us for this payroll.` }] : [])] };
      }
      case 'statstatus': {
        const lab: Record<string, number> = {}; rows0.forEach(x => { lab[x.r.payroll.statLabel] = (lab[x.r.payroll.statLabel] || 0) + 1; });
        const late = rows0.filter(x => x.r.payroll.statLate);
        return { sub: `PF, ESI, professional tax and other filings for ${ml(month)} (due ${T.statutoryDates(month).due})`, charts: [{ title: 'Filing status', el: DN(Object.entries(lab).map(([name, value]) => ({ name, value }))) }],
          cols: ['Client', 'Status', 'Due by', 'Mailed to client', 'Late?'], rows: rows0.map(({ c, r }) => [c.name, r.payroll.statLabel, r.payroll.statDue, r.payroll.statMailed || '—', r.payroll.statLate ? 'Yes' : 'No']),
          insights: late.length ? [{ icon: 'alert', tone: 'rose', text: `${late.length} filing(s) were not mailed to the client by the 16th: ${late.map(x => x.c.name).join(', ')}.` }] : [{ icon: 'checkcircle', tone: 'emerald', text: `${rows0.filter(x => x.r.payroll.statMailed).length} of ${rows0.length} filing(s) mailed. None late.` }] };
      }
      case 'paycost': {
        const d = months.map((m, i) => ({ month: ml(m), Payroll: sum(series[i], r => r.payroll.cost), Other: sum(series[i], r => r.payroll.other), People: sum(series[i], r => r.payroll.headcountPaid) }));
        const l = d[11], p = d[10];
        return { sub: 'Payroll cost we run for clients, month by month', charts: [{ title: 'Payroll cost (₹)', el: BC(d, 'month', [{ key: 'Payroll', color: '#3b5bdb' }, { key: 'Other', color: '#f59e0b' }]) }],
          cols: ['Month', 'People paid', 'Payroll cost', 'Other payments'], rows: d.map(x => [x.month, x.People, inr(x.Payroll), inr(x.Other)]), right: [1, 2, 3],
          insights: [{ icon: 'financials', tone: 'blue', text: `${l.month} payroll cost is ${inr(l.Payroll)}${p.Payroll ? ` (${l.Payroll >= p.Payroll ? 'up' : 'down'} ${Math.abs(pct(l.Payroll - p.Payroll, p.Payroll))}% on ${p.month})` : ''}.` }] };
      }
      case 'billtrend': {
        const d = months.map((m, i) => ({ month: ml(m), Billed: sum(series[i], r => r.billing.billed), Received: sum(series[i], r => r.billing.received) }));
        const b = sum(d, x => x.Billed), r = sum(d, x => x.Received);
        return { sub: 'Invoices raised in the month against money received in the month', charts: [{ title: 'Billed vs received (₹)', el: BC(d, 'month', [{ key: 'Billed', color: '#3b5bdb' }, { key: 'Received', color: '#10b981' }]) }],
          cols: ['Month', 'Billed', 'Received', 'Received %'], rows: d.map(x => [x.month, inr(x.Billed), inr(x.Received), x.Billed ? pct(x.Received, x.Billed) + '%' : '—']), right: [1, 2, 3],
          insights: [{ icon: 'financials', tone: 'blue', text: `Billed ${inr(b)} and received ${inr(r)} over 12 months (${pct(r, b)}%).` }, ...(r < b ? [{ icon: 'alert', tone: 'amber', text: `${inr(b - r)} more was billed than received in this period.` }] : [])] };
      }
      case 'ageing': {
        const bk = ['Not due', '0-30', '31-60', '61-90', '90+'];
        const d = bk.map(n => { const l = openInv.filter(i => (T.ageingBucket(i, clientsS.list.find(c => c.id === i.clientId), asOf) || 'Not due') === n); return { bucket: n === 'Not due' ? n : n + ' days late', count: l.length, amount: sum(l, i => T.invoiceOutstanding(i, rcpAt)) }; });
        const late = sum(d.slice(1), x => x.amount);
        return { sub: `Outstanding as of ${asOf}, by days past the due date`, charts: [{ title: 'Outstanding by age (₹)', el: BC(d, 'bucket', [{ key: 'amount', color: '#ef4444', name: 'Amount (₹)' }]) }],
          cols: ['Age', 'Open invoices', 'Amount outstanding'], rows: d.map(x => [x.bucket, x.count, inr(x.amount)]), right: [1, 2],
          insights: [{ icon: 'financials', tone: late ? 'rose' : 'emerald', text: `${inr(late)} is past its due date out of ${inr(sum(d, x => x.amount))} outstanding.` }, ...(d[4].amount ? [{ icon: 'alert', tone: 'red', text: `${inr(d[4].amount)} is more than 90 days late. Escalate these.` }] : [])] };
      }
      case 'outstanding': {
        const by = act.map(c => { const l = openInv.filter(i => i.clientId === c.id); return { name: short(c.name, 20), full: c.name, amount: sum(l, i => T.invoiceOutstanding(i, rcpAt)), n: l.length, over: l.filter(i => T.invoiceState(i, rcpAt, c, asOf) === 'Overdue').length }; }).filter(x => x.amount).sort((a, b) => b.amount - a.amount);
        const tot = sum(by, x => x.amount);
        return { sub: `Open invoices as of ${asOf}`, charts: [{ title: 'Outstanding by client (₹)', el: by.length ? HB(by, 'amount', '#f59e0b', 'Outstanding (₹)') : <div className="text-sm text-slate-400 py-6 text-center">Nothing outstanding.</div> }],
          cols: ['Client', 'Open invoices', 'Overdue invoices', 'Outstanding', 'Share'], rows: by.map(x => [x.full, x.n, x.over, inr(x.amount), pct(x.amount, tot) + '%']), right: [1, 2, 3, 4],
          insights: by.length ? [{ icon: 'financials', tone: 'amber', text: `${inr(tot)} is outstanding across ${by.length} client(s).` }, { icon: 'flame', tone: 'orange', text: `${by[0].full} owes the most (${inr(by[0].amount)}, ${pct(by[0].amount, tot)}% of the total).` }] : [none] };
      }
      case 'overdueinv': {
        const list = openInv.map(i => ({ i, c: clientsS.list.find(c => c.id === i.clientId) })).filter(x => T.invoiceState(x.i, rcpAt, x.c, asOf) === 'Overdue').map(x => ({ ...x, days: T.daysBetween(T.invoiceDue(x.i, x.c), asOf), out: T.invoiceOutstanding(x.i, rcpAt) })).sort((a, b) => b.days - a.days);
        const by: Record<string, number> = {}; list.forEach(x => { const n = short(x.c?.name || '—', 20); by[n] = (by[n] || 0) + x.out; });
        return { sub: `Invoices past their due date as of ${asOf}`, charts: [{ title: 'Overdue amount by client (₹)', el: list.length ? HB(Object.entries(by).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount), 'amount', '#ef4444', 'Overdue (₹)') : <div className="text-sm text-slate-400 py-6 text-center">No overdue invoices.</div> }],
          cols: ['Invoice', 'Client', 'Invoice date', 'Due date', 'Days late', 'Outstanding'], rows: list.map(x => [x.i.no || '—', x.c?.name || '—', x.i.date, T.invoiceDue(x.i, x.c), x.days, inr(x.out)]), right: [4, 5],
          insights: list.length ? [{ icon: 'alert', tone: 'rose', text: `${list.length} invoice(s) are overdue, worth ${inr(sum(list, x => x.out))}.` }, { icon: 'clock', tone: 'orange', text: `The oldest is ${list[0].days} days late (${list[0].i.no || 'invoice'}, ${list[0].c?.name}).` }] : [none] };
      }
      case 'fee': {
        const d = months.map((m, i) => ({ month: ml(m), Fee: sum(series[i], r => r.billing.fee), Billed: sum(series[i], r => r.billing.billed) }));
        const l = d[11];
        return { sub: 'What Rosbin earns from each client invoice (management fee), restricted to people who can see margin', charts: [{ title: 'Management fee by month (₹)', el: BC(d, 'month', [{ key: 'Fee', color: '#8b5cf6', name: 'Fee (₹)' }]) }],
          cols: ['Client', 'Billed this month', 'Our fee', 'Fee % of billing', 'Payroll cost'], rows: rows0.map(({ c, r }) => [c.name, inr(r.billing.billed), inr(r.billing.fee), r.billing.billed ? (r.billing.fee / r.billing.billed * 100).toFixed(1) + '%' : '—', r.payroll.cost ? inr(r.payroll.cost) : '—']), right: [1, 2, 3, 4],
          insights: [{ icon: 'financials', tone: 'violet', text: `Fee for ${l.month} is ${inr(l.Fee)} on ${inr(l.Billed)} billed${l.Billed ? ` (${(l.Fee / l.Billed * 100).toFixed(1)}%)` : ''}.` }, ...(d[10].Fee ? [{ icon: 'note', tone: 'blue', text: `${l.Fee >= d[10].Fee ? 'Up' : 'Down'} ${Math.abs(pct(l.Fee - d[10].Fee, d[10].Fee))}% compared with ${d[10].month}.` }] : [])] };
      }
      case 'onboarding': {
        const list = onbS.list.map(o => { const c = clientsS.list.find(x => x.id === o.id || x.id === o.clientId); const p = T.stepsProgress(o); return { name: c?.name || '—', state: T.onboardingState(o), p, overdue: T.overdueSteps(o, today), pc: pct(p.done, p.total) }; });
        const cnt = ['draft', 'submitted', 'approved'].map((n, i) => ({ name: ({ draft: 'In progress', submitted: 'Submitted', approved: 'Approved' } as any)[n], value: list.filter(x => x.state === n).length, color: ['#f59e0b', '#3b5bdb', '#10b981'][i] }));
        return { sub: 'Checklist progress for every client being onboarded', charts: [{ title: 'Onboarding status', el: DN(cnt) }, { title: 'Checklist done (%)', el: list.length ? HB(list.map(x => ({ name: short(x.name, 20), pct: x.pc })), 'pct', '#3b5bdb', 'Done %') : <div className="text-sm text-slate-400 py-6 text-center">No onboardings.</div> }],
          cols: ['Client', 'Stage', 'Steps done', 'Required', 'Done %', 'Overdue steps'], rows: list.map(x => [x.name, ({ draft: 'In progress', submitted: 'Submitted', approved: 'Approved' } as any)[x.state], x.p.done, x.p.total, x.pc + '%', x.overdue]), right: [2, 3, 4, 5],
          insights: list.length ? [{ icon: 'checkcircle', tone: 'blue', text: `${cnt[2].value} approved, ${cnt[1].value} waiting for approval, ${cnt[0].value} still in progress.` }, ...(sum(list, x => x.overdue) ? [{ icon: 'alert', tone: 'rose', text: `${sum(list, x => x.overdue)} onboarding step(s) are overdue.` }] : [])] : [none] };
      }
      case 'renewals': {
        const list = clientsS.list.filter(c => c.status === 'Active' && c.contractEnd).map(c => ({ c, days: T.daysBetween(today, c.contractEnd), st: T.renewalState(c, today) })).sort((a, b) => a.days - b.days);
        const bk = [['Ended', (d: number) => d < 0], ['Within 30 days', (d: number) => d >= 0 && d <= 30], ['31 to 60 days', (d: number) => d > 30 && d <= 60], ['Later', (d: number) => d > 60]] as const;
        const d = bk.map(([name, f]) => ({ name, value: list.filter(x => f(x.days)).length }));
        const soon = list.filter(x => x.days >= 0 && x.days <= 60);
        return { sub: 'Contract end dates of active clients, soonest first', charts: [{ title: 'Contracts by time left', el: DN(d.map((x, i) => ({ ...x, color: ['#ef4444', '#f97316', '#f59e0b', '#10b981'][i] }))) }],
          cols: ['Client', 'Contract start', 'Contract end', 'Days left', 'Notice (days)'], rows: list.map(x => [x.c.name, x.c.contractStart || '—', x.c.contractEnd, x.days, x.c.noticeDays || '—']), right: [3, 4],
          insights: [...(soon.length ? [{ icon: 'calendar', tone: 'amber', text: `${soon.length} contract(s) end within 60 days: ${soon.map(x => x.c.name).join(', ')}.` }] : [{ icon: 'checkcircle', tone: 'emerald', text: 'No contracts end in the next 60 days.' }]), ...(d[0].value ? [{ icon: 'alert', tone: 'rose', text: `${d[0].value} active client(s) are past their contract end date. Renew or update the status.` }] : [])] };
      }
      case 'duty': {
        const duties = S.STAFF_DUTIES as any[];
        const miss = duties.map(d => ({ name: short(d.label, 22), count: act.filter(c => !T.flowPeople(c, d.id).length).length }));
        return { sub: 'Which clients have a named person for each duty, from the Process Flow', charts: [{ title: 'Clients with nobody named, per duty', sub: 'Lower is better', el: BC(miss.map(x => ({ duty: x.name, Clients: x.count })), 'duty', [{ key: 'Clients', color: '#f59e0b' }], 260) }],
          cols: ['Client', ...duties.map(d => d.label)], rows: act.map(c => [c.name, ...duties.map(d => { const p = T.flowPeople(c, d.id); return p.length ? p.map(e => userName(admin, e)).join(', ') : 'Not named'; })]),
          insights: [{ icon: 'users', tone: miss.some(x => x.count) ? 'amber' : 'emerald', text: miss.some(x => x.count) ? `Gaps: ${miss.filter(x => x.count).map(x => `${x.name} (${x.count} client${x.count > 1 ? 's' : ''})`).join(', ')}.` : 'Every active client has someone named for every duty.' }] };
      }
      case 'remarks': {
        const st = rows0.map(({ c }) => ({ c, rec: repS.list.find(r => r.id === `${c.id}:${month}`) }));
        const lab: Record<string, string> = { none: 'No remarks', partial: 'In progress', complete: 'Ready for L1', acknowledged: 'Reviewed by L1' };
        const cnt = Object.keys(lab).map((k, i) => ({ name: lab[k], value: st.filter(x => T.reportState(x.rec) === k).length, color: ['#cbd5e1', '#f59e0b', '#3b5bdb', '#10b981'][i] }));
        return { sub: `Client Report remarks and L1 review for ${ml(month)}`, charts: [{ title: 'Report status', el: DN(cnt) }],
          cols: ['Client', 'L4 remarks', 'L3 remarks', 'L2 remarks', 'L1 review'], rows: st.map(({ c, rec }) => [c.name, ...T.REPORT_ROLES.map(r => T.reportRemarkDone(rec, r.id) ? 'Done' : 'Pending'), rec?.l1?.ackOn ? 'Reviewed ' + rec.l1.ackOn : 'Pending']),
          insights: [{ icon: 'note', tone: 'blue', text: `${cnt[3].value} of ${st.length} report(s) reviewed by L1; ${cnt[2].value} are ready for review.` }, ...(cnt[0].value ? [{ icon: 'clock', tone: 'amber', text: `${cnt[0].value} client(s) have no remarks yet.` }] : [])] };
      }
    }
    return { sub: '', cols: [], rows: [], charts: [], insights: [none] };
  };

  const spec = cur ? build_spec(cur.key) : null;
  const csv = () => { if (!spec) return; const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`; const text = [spec.cols, ...spec.rows].map(r => r.map(esc).join(',')).join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `${cur.label.replace(/[^a-z0-9]+/gi, '-')}-${month}.csv`; a.click(); };
  const monthly = !!cur && ['overview', 'health', 'flags', 'headcount', 'dept', 'attrition', 'hctrend', 'openflow', 'visitsat', 'paycost', 'billtrend', 'visitdone', 'visitissues', 'visitor', 'paystatus', 'statstatus', 'ageing', 'outstanding', 'overdueinv', 'fee', 'remarks'].includes(cur.key);

  return (
    <div>
      <div className="flex justify-between items-center mb-4 gap-3 flex-wrap">
        <S.SectionTitle sub="Pick a report on the left. Each one has a table, a chart and a short set of insights built from live Staffing data.">Staffing Reports</S.SectionTitle>
        {monthly && <MonthNav month={month} setMonth={setMonth} />}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <S.Card className="lg:col-span-1 p-0 overflow-hidden h-fit">
          {catalog.map(([g, list]) => (
            <div key={g} className="border-b border-slate-100 last:border-b-0">
              <button onClick={() => setOpenGroup(o => o === g ? null : g)} className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50">
                <span className="font-semibold text-slate-800 text-sm">{g}</span><span className="text-slate-400 text-xs">{openGroup === g ? '▼' : '▶'}</span>
              </button>
              {openGroup === g && <div className="pb-2">{list.map(r => (
                <button key={r.key} onClick={() => setSel(r.key)} className={`w-full text-left px-6 py-2 text-sm transition-colors ${cur?.key === r.key ? 'bg-brand-50 text-brand-700 font-medium' : 'text-slate-600 hover:bg-slate-50'}`}>{r.label}</button>))}</div>}
            </div>))}
          {!catalog.length && <div className="px-4 py-6 text-sm text-slate-400">No reports are available for your access.</div>}
        </S.Card>
        <div className="lg:col-span-3 space-y-4 min-w-0">
          {cur && spec && <S.Card className="p-4 overflow-x-auto">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
              <div><div className="font-semibold text-slate-800">{cur.label}</div><div className="text-xs text-slate-400">{spec.sub}</div></div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden text-xs">{([['both', 'Both'], ['table', 'Table'], ['graph', 'Graph']] as const).map(([v, l]) => <button key={v} onClick={() => setView(v)} className={`px-3 py-1.5 ${view === v ? 'bg-brand-50 text-brand-700 font-medium' : 'text-slate-500 hover:bg-slate-50'}`}>{l}</button>)}</div>
                <button onClick={csv} className="text-xs px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">Download CSV</button>
              </div>
            </div>
            {view !== 'table' && spec.charts.map((c, i) => <Charts.ChartBlock key={i} title={c.title} sub={c.sub}>{c.el}</Charts.ChartBlock>)}
            {view !== 'graph' && (<table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200"><tr>{spec.cols.map((c, i) => <S.Th key={c + i}>{c}</S.Th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{spec.rows.map((r, i) => <tr key={i} className="hover:bg-slate-50 align-top">{r.map((v, j) => <S.Td key={j} className={`${j === 0 ? 'font-medium text-slate-800' : ''} ${spec.right?.includes(j) ? 'tabular-nums' : ''} ${j >= 1 && String(v).length > 40 ? 'min-w-[200px]' : ''}`}>{v === 'Red' || v === 'High' || v === 'Yes' ? <span className="text-red-600 font-medium">{v}</span> : v === 'Amber' ? <span className="text-amber-600 font-medium">{v}</span> : v === 'Green' ? <span className="text-emerald-600 font-medium">{v}</span> : v}</S.Td>)}</tr>)}</tbody>
            </table>)}
            {view !== 'graph' && !spec.rows.length && <div className="py-8 text-center text-sm text-slate-400">Nothing to show for this report yet.</div>}
          </S.Card>}
          {spec && <S.Card className="p-4 bg-gradient-to-br from-violet-50/60 to-white border border-violet-100">
            <div className="flex items-center gap-2 mb-3"><span className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center"><S.Icon name="sparkle" className="w-4 h-4 text-violet-500" /></span><span className="font-semibold text-slate-800">Insights</span><span className="text-xs text-slate-400">Auto-generated from live Staffing data</span></div>
            <S.AIInsightsList insights={spec.insights.length ? spec.insights : [none]} />
          </S.Card>}
        </div>
      </div>
    </div>
  );
}
