import React, { useState, useMemo, useEffect, useContext, useRef } from 'react';
import { staffAlerts as staffAlertsFn, workWeeks, workId, workGenId, workState, WORK_KEY } from './staffing';
import { useNavigate } from 'react-router-dom';


/* ============================ MOCK DATA ============================ */
export const fmt = (n) => Number(n||0).toLocaleString('en-IN');
export const inLakh = (n) => '₹' + (Number(n||0)/100000).toFixed(2) + 'L';

// Real project data lives in Supabase (see db.ts / App.tsx) — nothing is seeded here. This stays as
// an empty array purely as the pre-load default for ProjectsDataContext below.
export const PROJECTS: any = [];

// ---- Revenue model: total revenue = total project months × monthly fee ----
// Live "today", computed once when the app loads (not a frozen prototype date).
export const TODAY_ISO = new Date().toISOString().slice(0, 10);

// Relative timestamp for notification feeds: "5m ago" / "2 hours ago" / "3 days ago" up through a
// week old, then falls back to an actual date (e.g. "12 Jul 2026") so old history doesn't read as a
// vague, ever-growing "N days ago". Accepts either a full timestamptz (from notifications.created_at)
// or a bare YYYY-MM-DD date string (older rows / a notification not yet round-tripped from Supabase).
export const relativeTime = (ts: any) => {
  if (!ts) return '';
  const then = new Date(ts).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Date.now() - then;
  if (diffMs < 0) return new Date(ts).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' });
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days} day${days===1?'':'s'} ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' });
};
// End-of-month boundary used by the Deliverables report: "everything due by month end" reads off
// this the same way every time, regardless of what day of the month TODAY_ISO happens to be.
// Built from plain integers, not Date/toISOString — that round-trip crosses local↔UTC and can
// silently roll the date back a day in +offset timezones (confirmed while fixing the same bug in
// Calendar's month navigation below).
export const CURRENT_MONTH_END = (() => {
  const [y,m] = TODAY_ISO.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`;
})();
export const CURRENT_MONTH_LABEL = new Date(TODAY_ISO+'T00:00:00').toLocaleString('en-US',{month:'long',year:'numeric'});
// Calendar-accurate month count between two ISO dates -- NOT a day-count / 30.44-average shortcut.
// That average (365.25/12) approximates a "typical" month, but any specific 6-month span made of
// real calendar months (e.g. Sep, Oct, Nov, Dec, Jan, Feb) can easily total fewer than 6*30.44 days
// -- Sep 2 -> Mar 2 is 181 days, and 181/30.44 rounds to 5.9, not 6. That silently undercounted
// "Total Project Months" (and therefore Total Value = months x fee) by a full displayed decimal on
// exactly the clean, whole-number contracts this matters most for. Real fix: walk forward from the
// start date in whole calendar months (JS Date normalizes month overflow for us) until we're at or
// past the end date, then express the leftover days as a fraction of the specific calendar month
// they fall in (not a fixed average) -- so a start/end pair exactly N calendar months apart always
// comes out to precisely N.0, and everything is done in UTC getters/constructors so the result
// doesn't depend on the browser's or server's local timezone.
export const monthsBetween = (a, b) => {
  if (!a || !b) return 0;
  const start = new Date(a), end = new Date(b);
  if (end <= start) return 0;
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + (end.getUTCMonth() - start.getUTCMonth());
  let anchor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, start.getUTCDate()));
  let guard = 0;
  while (anchor > end && guard < 24) { months -= 1; anchor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, start.getUTCDate())); guard++; }
  const nextAnchor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, start.getUTCDate()));
  const remDays = (+end - +anchor) / 864e5;
  const monthSpan = (+nextAnchor - +anchor) / 864e5;
  return Math.max(0, months + (monthSpan > 0 ? remDays / monthSpan : 0));
};
export const projTotalMonths = (p) => monthsBetween(p.start, p.end);
// Revenue math still rounds months to the same 1-decimal precision Project Master displays
// ("Total Project Months") before multiplying by the fee, so "Total Value" always matches
// "Total Project Months x Monthly Fee" exactly as shown on screen (guards against any leftover
// floating-point dust from the division above, e.g. 6.000000000000001).
const roundToDisplayedMonths = (months) => Math.round(months * 10) / 10;
export const projTargetRevenue = (p) => Math.round(roundToDisplayedMonths(projTotalMonths(p)) * (Number(p.monthlyFee)||0));
// Margin % for the Margin Analysis report (Reports.tsx) and Project Master's own summary card.
// Project Direct Cost is a recurring MONTHLY figure, same basis as Monthly Fee (entered once on
// Project Master, but applies every month like the fee does) -- so margin is Monthly Fee minus
// Direct Cost, both monthly, not Direct Cost against the whole-project Total Value. Replaces the
// old `margin` DB column, which was never exposed in any edit UI and always read 0/empty for real
// projects (see Dashboard.tsx's on-time-delivery comment for the same history) -- this is computed
// live instead, the same fix Dashboard.tsx already applied elsewhere.
export const projMarginPct = (p) => {
  const fee = Number(p.monthlyFee)||0;
  if (!fee) return 0;
  return Math.round(((fee - (Number(p.directCost)||0)) / fee) * 100);
};
export const projElapsedMonths = (p) => monthsBetween(p.start, (new Date(TODAY_ISO) < new Date(p.end) ? TODAY_ISO : p.end));
export const projAchievedRevenue = (p) => Math.min(projTargetRevenue(p), Math.round(roundToDisplayedMonths(projElapsedMonths(p)) * (Number(p.monthlyFee)||0)));
// Actual billed-to-date revenue — billing here is monthly-once (a single invoice raised per billing
// cycle, not spread/prorated across the days of a month), so "achieved" should be the sum of the
// invoice amounts actually CONFIRMED RECEIVED in Project Master (Billing Tracker rows are created by
// ticking a Payment Receipt as received — see confirmReceipt in ProjectMaster.tsx), not a
// months-elapsed × fee estimate and not amounts still Pending/Delayed/On Hold. Falls back to 0 when a
// project simply has no confirmed receipts yet, since that's the true billed-to-date figure.
export const projInvoicedRevenue = (p, invoices) => (invoices||[]).filter(i=>i.project===p.id && i.status==='Received').reduce((sum,i)=>sum+(Number(i.amount)||0), 0);

// First calendar day of the current month, paired with CURRENT_MONTH_END above (both derived from
// TODAY_ISO's own y/m, not a Date round-trip, for the same local/UTC-shift reason CURRENT_MONTH_END
// avoids one).
export const CURRENT_MONTH_START = (() => {
  const [y, m] = TODAY_ISO.split('-').map(Number);
  return `${y}-${String(m).padStart(2, '0')}-01`;
})();
// Whether a project is actually billing in the current calendar month at all -- its contract window
// overlaps this month, and it isn't already closed out (mirrors nextBillingDueDate's own "nothing
// left to bill" gate for Completed/Terminated/Dropped projects).
export const projActiveThisMonth = (p) =>
  !['Completed', 'Terminated', 'Dropped'].includes(p.status) &&
  (p.start || '') <= CURRENT_MONTH_END && (p.end || '') >= CURRENT_MONTH_START;
// This month's expected billing -- billing is a flat monthly invoice, not prorated across the days
// of a month (same reasoning projInvoicedRevenue's comment gives for the all-time figure), so it's
// simply the Monthly Fee for any month the project is actually active in, 0 for a month its contract
// doesn't cover at all.
export const projMonthTarget = (p) => projActiveThisMonth(p) ? (Number(p.monthlyFee) || 0) : 0;
// This month's actual collection -- same "Received" rule as projInvoicedRevenue, narrowed to
// invoices whose receivedDate falls in the current calendar month.
export const projMonthCollection = (p, invoices) => {
  const ym = TODAY_ISO.slice(0, 7);
  return (invoices || []).filter(i => i.project === p.id && i.status === 'Received' && String(i.receivedDate || '').slice(0, 7) === ym)
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
};

// ---- Org-wide, arbitrary-month versions of the above -- used by the Budget vs Actual page
// (Governance), which needs every month across a fiscal year, not just the current one. Same
// active-window / Received-invoice rules as projMonthTarget/projMonthCollection, just generalized
// to any 'YYYY-MM' instead of hardcoding TODAY_ISO's own month.
export const monthBounds = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return { start: `${ym}-01`, end: `${ym}-${String(lastDay).padStart(2, '0')}` };
};
export const projActiveInMonth = (p: any, ym: string) => {
  if (['Completed', 'Terminated', 'Dropped'].includes(p.status)) return false;
  const { start, end } = monthBounds(ym);
  return (p.start || '') <= end && (p.end || '') >= start;
};
// A hint only, never auto-saved as the Target itself -- the org's monthly billing run-rate (sum of
// Monthly Fee across every project actually active that month) for whoever's entering a Target to
// weigh against, same "flat monthly invoice, not prorated" model projMonthTarget already uses.
export const suggestedMonthTarget = (projects: any[], ym: string) =>
  (projects || []).reduce((sum, p) => sum + (projActiveInMonth(p, ym) ? (Number(p.monthlyFee) || 0) : 0), 0);
// Actual cash collected org-wide in a given month -- every Received invoice/payment receipt whose
// receivedDate falls in that month, across every project, the same "Received" rule
// projInvoicedRevenue/projMonthCollection use elsewhere, just not scoped to one project.
export const monthCollectionAllProjects = (invoices: any[], ym: string) =>
  (invoices || []).filter(i => i.status === 'Received' && String(i.receivedDate || '').slice(0, 7) === ym)
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

// Fiscal-year month list, honoring the org's own Fiscal Year Start (Administration -> Company
// Settings, admin.company.fiscalYearStart) instead of assuming April or a calendar year. Given the
// start month's NAME and a reference ISO date, returns the 12 'YYYY-MM' months (fiscal order) of
// whichever fiscal year currently contains that reference date; yearOffset shifts by whole fiscal
// years (-1 = previous FY, +1 = next FY) for a simple prev/next switcher.
const FY_MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const fiscalYearMonths = (startMonthName: string, refISO: string, yearOffset: number = 0) => {
  const startIdx = Math.max(0, FY_MONTH_NAMES.indexOf(startMonthName || 'January'));
  const [ry, rm] = refISO.split('-').map(Number);
  let fyStartYear = ((rm - 1) >= startIdx ? ry : ry - 1) + yearOffset;
  const months: string[] = [];
  for (let i = 0; i < 12; i++) {
    const y = fyStartYear + Math.floor((startIdx + i) / 12);
    const m = ((startIdx + i) % 12) + 1;
    months.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  const label = startIdx === 0 ? `FY${fyStartYear}` : `FY${fyStartYear}-${String(fyStartYear + 1).slice(-2)}`;
  return { label, months, startYear: fyStartYear };
};

// Category tiers are org-configurable (Project Master's Category field, master list at
// settings.categories — code + label, e.g. { code:'A', label:'Premium' }), so "is this project
// Premium" has to look the label up rather than assume code 'A' is always Premium. Falls back to
// code==='A' only if the tier list has been edited away from including a Premium label at all, so
// this still does something sane on a freshly customized tier list.
export const isPremiumProject = (p, categories) => {
  const tiers = (categories && categories.length) ? categories : DEFAULT_PROJECT_SETTINGS.categories;
  const tier = tiers.find((t:any)=>t.code===p.category);
  if (tier) return (tier.label||'').trim().toLowerCase()==='premium';
  return p.category==='A';
};
// Team Productivity (Administration -> Team Productivity, Team Management's benchmark-vs-actual
// table): a Premium project counts as TWO projects toward a teammate's "No. of Projects" actual —
// everything else (team size, billing, onsite visits) still reads off the project as one project.
export const projectWeight = (p, categories) => isPremiumProject(p, categories) ? 2 : 1;

// Live projects list, lifted to App level (same reasoning as PhaseDataContext etc. below) so that
// edits/adds made in Project Master are immediately visible everywhere else that reads project
// data (Dashboard, Gantt, Portal, Deliverables, Calendar, Risks, Issues, Changes, Reports, Phases,
// Implementation, ProjectStructure, Documents) instead of those screens reading the frozen PROJECTS
// seed array directly.
export const ProjectsDataContext = React.createContext<any>({ projects: PROJECTS, setProjects: ()=>{} });

// Full, unscoped project list -- ProjectsDataContext above is deliberately narrowed per-account
// (S.staffVisibleProjects in App.tsx: a non-Admin/Super-Admin only sees projects they're personally
// tagged to). Document Management (Documents.tsx) needs every project's attachments visible/
// downloadable to every active teammate regardless of tagging -- only editing (attaching files, done
// from Phase Management's "+ Attach" control) stays gated to a project's own team, which the existing
// per-project readOnly/team checks in Phases.tsx already enforce. So Documents.tsx reads project
// metadata (name/industry, for its tabs and table) from this context instead of the scoped one.
// Unscoped invoices (what the database allows this account to read) -- Incentives needs the whole picture for L1/L2.
export const AllInvoicesDataContext = React.createContext<any>({ invoices: [] });
export const AllProjectsDataContext = React.createContext<any>({ projects: PROJECTS });

// Team roster, loaded from and synced to Supabase the same way as every other data type — added
// from Team Management, and consumed elsewhere (Project Master's Strategic Lead/Project Head/PM/
// Associate pickers, Dashboard/Reports utilization insights) via this same live context.
export const TeamDataContext = React.createContext<any>({ team: [], setTeam: ()=>{} });

// The signed-in person's identity — email plus their Administration -> Users profile (name,
// designation, status). Screens that need to know "is this me" (Billing Tracker roster checks,
// who-recorded-this stamps) read this instead of threading email/profile down as props.
export const CurrentUserContext = React.createContext<any>({ email:'', profile:null });

// Simple role context so the Project Master can enforce admin-only edits after confirmation.
// Value is derived from the signed-in user's Administration -> Users record (see deriveRole below
// and its use in App.tsx) rather than picked manually — there used to be a demo "acting as" switcher
// here before real login existed.
export const RoleContext = React.createContext<any>({ role:'consultant', setRole:()=>{} });
export const ROLE_LABELS = { admin:'Admin', projectHead:'Project Head', strategicLead:'Strategic Lead', consultant:'Consultant', client:'Client' };
// Maps a signed-in email to one of the RoleContext values above, using the same admin_data.users /
// designationLevel records Administration -> Users and -> Roles & Permissions edit. A Client-type
// account (added via Administration -> Users -> "Add Client", see Administration.tsx) is checked
// FIRST and always resolves to 'client' regardless of its `designation` field (fixed to 'Client',
// which deliberately isn't one of DESIGNATIONS/designationLevel) -- this is a hard-restricted role,
// not a point on the staff permission ladder. For everyone else, permission level is checked first:
// anyone whose designation carries Super Admin level (Strategic Lead by default — this is the tenant
// owner) gets full 'admin' rights, including editing confirmed projects in Project Master, regardless
// of designation label. Only once that's ruled out do Strategic Lead / Project Head get matched by
// designation name (so their badge stays meaningful even at a lower permission level); Admin-level
// anyone else also gets 'admin'; everyone else is a base 'consultant'.
// A user's effective permission level: their own per-account override (Administration -> Users ->
// custom edit, Super Admin only) if one has been set, otherwise the standard designation -> level
// mapping everyone else follows. This is the one place that decision is made, so deriveRole/
// isSuperAdmin/capabilityFor below all agree on the same answer for a given user.
export const effectivePermissionLevel = (u: any, admin: any) => u?.permissionOverride || admin?.designationLevel?.[u?.designation];

export const deriveRole = (email: string, admin: any) => {
  const u = (admin?.users||[]).find((x:any)=>(x.email||'').toLowerCase()===(email||'').toLowerCase());
  if (!u || u.status!=='Active') return 'consultant';
  if (u.type==='Client') return 'client';
  const level = effectivePermissionLevel(u, admin);
  if (level==='Super Admin') return 'admin';
  if (u.designation==='Strategic Lead') return 'strategicLead';
  if (u.designation==='Project Head') return 'projectHead';
  if (level==='Admin') return 'admin';
  return 'consultant';
};

// Project-level visibility for staff (App.tsx -> ProjectsDataContext, mirrors the Client-role
// filtering right below it). role==='admin' is Admin/Super Admin permission level (see deriveRole
// above -- it already collapses both onto 'admin', which is exactly the "sees everything" tier) and
// keeps full org-wide visibility; everyone else only sees projects where they're on the project's
// Team (p.team, full level-based participant) OR its Guest Teammates (p.guests, an existing teammate
// given read-only Phase-Management-only access to a project they aren't otherwise on — see
// ProjectMaster.tsx's "Guest Teammates" card and Phases.tsx's per-project readOnly check). A
// brand-new project with nobody assigned yet is invisible to a restricted account until someone tags
// them on it -- expected, not a bug: there's nothing project-specific to show them yet.
export const staffVisibleProjects = (projects: any[], role: string, profile: any) => {
  if (role==='admin') return projects;
  if (!profile) return [];
  return projects.filter((p:any) => (p.team||[]).some((t:any)=>t.name===profile.name) || (p.guests||[]).includes(profile.name));
};
// Is `name` a full participant (level-based, editable) on this project, vs. only a read-only Guest
// Teammate (or not on it at all)? Phases.tsx uses this to decide per-project whether the signed-in
// account gets edit controls or a view-only board -- the same person can be a full team member on one
// project and only a guest on another, so this has to be checked per project, not per account/role.
export const isOnProjectTeam = (project: any, name: string): boolean => (project?.team||[]).some((t:any)=>t.name===name);

// Every Guest teammate/assignee roster entry a project's screens need: name + hierarchy level, plus a
// display label combining the two (e.g. "L2 · Project Head") via designationForLevel. Replaces three
// near-identical inline roster builders that used to read the 4 fixed strategicLead/projectHead/pm/
// associate fields (Phases.tsx, Deliverables.tsx, Portal.tsx) — all three now call this instead, so a
// project's team list has exactly one place that turns project.team into a roster.
// The project's most senior (L1) team member's name — used anywhere a compact "who's in charge"
// display is needed (Dashboard billing widget, Reports portfolio table, Implementation Tracker
// summary) in place of the old fixed "Project Manager" field.
export const projectLeadName = (project: any): string => (project?.team||[]).find((t:any)=>t.level==='L1')?.name || '';
// The Project Manager is the operational lead and primary responsible person for a project — every
// "who's in charge here" display (Dashboard, Implementation Tracker, Reports) reads this rather than
// projectLeadName/L1 (Strategic Lead), which stays purely an approval-chain concept (Milestones/
// Phases still need L1 sign-off — that's unchanged). Looked up the same way as the Project Health
// Matrix's "Project Manager" column: whoever on this project's team sits at the level Administration
// -> Roles & Permissions currently maps to the "Project Manager" designation.
export const projectManagerName = (project: any, admin?: any): string => (project?.team||[]).find((t:any)=>designationForLevel(t.level, admin)==='Project Manager')?.name || '';

export const buildRoster = (project: any, admin?: any) => (project?.team||[]).map((t:any) => {
  const designation = admin ? designationForLevel(t.level, admin) : '';
  return { name: t.name, level: t.level, label: designation ? `${t.level} · ${designation}` : t.level };
});
// Same as buildRoster, but also offers this project's client contacts (Project Master's
// project.clients[]) as selectable people -- Issue Management needs client names pickable in its
// Raised By dropdown (clients can raise issues too, via Client Portal), which plain buildRoster
// (staff team only) doesn't cover.
export const buildRosterWithClients = (project: any, admin?: any) => [
  ...buildRoster(project, admin),
  ...((project?.clients||[]).map((c:any) => ({ name: c.name, level: 'Client', label: c.owner ? 'Client · Owner' : 'Client' }))),
];
// Sequential display IDs (e.g. 'IS-004') are now reserved server-side -- see db.nextSeqId(), which
// calls the next_seq_id() Postgres function. A client-side "scan the loaded list, pick max+1"
// version used to live here, but two people creating a record at the same moment could get handed
// the same next number that way, and since writes are upsert-by-id the second write would silently
// overwrite the first person's brand new record. db.nextSeqId() reserves the number atomically in
// the database instead.

// Company-wide master lists that power several New Project form dropdowns (Category, Industry,
// Consulting Category, Engagement Type). Editable from Administration -> Project Settings and
// persisted to Supabase (app_settings table) — these are starting defaults, not demo records; if
// no settings row exists yet, db.ts falls back to this shape so the dropdowns aren't empty.
export const DEFAULT_PROJECT_SETTINGS: any = {
  categories: [
    { code:'A', label:'Premium' },
    { code:'B', label:'Medium Class' },
    { code:'C', label:'Normal Class' },
  ],
  industries: ['BFSI','Retail','Pharma','FMCG','Logistics','Manufacturing','IT & Technology','Healthcare','Real Estate','Education'],
  consultingCategories: ['Business Plan','HR Consulting','Complete PMS','Business Transformation','Process Improvement','Audit','Benchmarking Study'],
  engagementTypes: ['Fixed Scope','Retainer'],
  // Shared status vocabulary used by Phases, Milestones and Sub Tasks in Phase Management. The
  // derivation rules differ per level (see Phases()), but the label set itself is one shared list.
  itemStatuses: ['Not Started','In Progress','Completed','On Hold','Carry Forwarded','Implemented'],
  // Priority Master (Administration -> Masters -> Priority Master) — shared priority vocabulary.
  priorityLevels: ['High','Medium','Normal','Low'],
  // Function Master (Administration -> Masters -> Function Master) — used by the Document Library's
  // "Function" dropdown to tag which business function a document belongs to.
  functions: ['Sales','Marketing','Production','Operations','Finance & Accounts','Human Resource','IT','Audit'],
  // Department Master (Administration -> Masters -> Department Master) — used by Team Management's
  // Department dropdown, so every consultant's department comes from one shared, editable list
  // instead of free text (which used to let the same department end up spelled two different ways).
  departments: ['Delivery','Consulting','Sales & BD','HR','Finance & Accounts','IT','Operations','Marketing','Audit'],
};
export const SettingsContext = React.createContext<any>({ settings: DEFAULT_PROJECT_SETTINGS, setSettings: ()=>{} });
// Case-insensitive de-dup append, used whenever a user adds a new master-list value inline.
export const addUnique = (list, value) => {
  const v = (value||'').trim();
  if(!v) return list;
  return list.some(x => x.toLowerCase()===v.toLowerCase()) ? list : [...list, v];
};
// Project-level lifecycle status. Only a Project Head or Strategic Lead (or admin) may change it.
export const PROJECT_STATUSES = ['Yet to Start','In Progress','On Hold','Dropped','Terminated','Completed'];
// A project on hold (status === 'On Hold') freezes Phase Management for everyone -- no phase/
// milestone/sub task edits, approvals, or remarks -- until a Super Admin explicitly resumes it from
// Project Master (see ProjectMaster.tsx's status control and Phases.tsx's `readOnly`). Only a Super
// Admin may put a project on hold or take it off, in either direction -- this is deliberately a
// stricter, separate gate from canEditStatus's Admin/Project Head/Strategic Lead rule that still
// governs every OTHER status transition. This is unrelated to the phase-level `ph.onHold` toggle
// already in Phases.tsx (a per-phase pause a project's own senior team members can flip) -- that one
// keeps working independently of this project-wide freeze.
export const isProjectFrozen = (project: any) => project?.status === 'On Hold';
// A Terminated project is closed out for good: unlike On Hold it is not coming back, so it is treated
// as if it no longer exists for operational purposes -- no billing / dues / collections, no dashboard
// or report figures, no approvals or notifications, and nothing it contains counts toward anyone's
// team workload or allocation. The project record itself (and its phase tree) is left untouched in
// the database so it stays visible, with its Terminated status, in Project Master.
export const isProjectTerminated = (project: any) => project?.status === 'Terminated';
// Terminated or On Hold -- anywhere a project should stop generating work-item noise (approvals,
// notifications, badges).
export const isProjectInactive = (project: any) => isProjectFrozen(project) || isProjectTerminated(project);
// The projects that still count toward operational views (dashboards, reports, team load, pickers).
export const liveProjects = (projects: any[]) => (projects || []).filter((p: any) => !isProjectTerminated(p));

// Shared Phase Management data (phase/milestone/sub task tree + activity notifications) lifted to
// App level so both Phase Management and the Client Portal read/write the exact same records —
// e.g. approving an item in Phase Management is what makes it appear for client sign-off in Portal.
export const PhaseDataContext = React.createContext<any>({ tree:{}, setTree:()=>{}, notifications:[], addNotification:()=>{} });

// Communication: one Slack-like channel per project (see screens/Communication.tsx). `messages` is
// already scoped to projects the signed-in account can see (same isProjectScoped treatment as
// risks/issues/notifications in App.tsx); postMessage appends locally and writes through to
// Supabase (channel_messages table), same optimistic-update-then-fire-and-forget pattern as
// addNotification above. Lifted to App level (not local screen state) so Realtime inserts from a
// teammate land here even while the account is on a different screen, ready the moment they open
// Communication -- and so a channel's history survives navigating away and back. `readMap`/`markRead`
// (see pingUnreadCount below) are lifted here too, not kept local to either Shell or the screen, so
// opening a Ping channel clears Shell's sidebar badge immediately instead of waiting for a reload.
// Built-in common Ping channel: every staff teammate can read, reply and attach. It has no project
// behind it, so messages carry this id as their projectId (channel_messages is jsonb, no schema change).
export const TEAM_CHANNEL_ID = '__team__';
// Two more common channels besides Team (2026-12-15): Team Staffing and Team BD. Membership comes from
// the designation (or the Staffing roles table): Staffing = Operations Manager / Staffing In-charge / Key Accounts
// Officer / Site Supervisor, BD = BD designations, and HRM and Accounts are in both. L1 and Super Admin see both.
export const PING_GROUPS: { id: string; name: string; sub: string; kind: 'staffing' | 'bd' }[] = [
  { id: '__staffing__', name: 'Team Staffing', sub: 'Staffing team, HRM, Accounts', kind: 'staffing' },
  { id: '__bd__', name: 'Team BD', sub: 'BD team, HRM, Accounts', kind: 'bd' },
];
// One channel per Staffing client, nested under Team Staffing. The id is 'sc:' + the client's id; the channel exists as soon as the
// client does (nothing to create or delete). Same people as Team Staffing, limited to the clients they are assigned to.
export const STAFF_CLIENT_PREFIX = 'sc:';
export const isStaffClientChannel = (id: string) => typeof id === 'string' && id.startsWith(STAFF_CLIENT_PREFIX);
export const isCommonChannel = (id: string) => id === TEAM_CHANNEL_ID || PING_GROUPS.some(g => g.id === id) || isStaffClientChannel(id);
export const staffClientOfChannel = (id: string, admin: any): any => isStaffClientChannel(id) ? (Array.isArray(admin?.['staff:clients']) ? admin['staff:clients'] : []).find((c: any) => c.id === id.slice(STAFF_CLIENT_PREFIX.length)) : null;
export const staffClientChannels = (admin: any, email: string): { id: string; name: string; clientId: string; status: string }[] =>
  (Array.isArray(admin?.['staff:clients']) ? admin['staff:clients'] : []).filter((c: any) => c?.id && c.name).map((c: any) => ({ id: STAFF_CLIENT_PREFIX + c.id, name: String(c.name), clientId: c.id, status: c.status || '' }))
    .filter((c: any) => pingRight(c.id, email, admin) !== 'None').sort((a: any, b: any) => a.name.localeCompare(b.name));
export const pingGroupHas = (kind: 'staffing' | 'bd', u: any, admin: any): boolean => {
  if (!u || !u.email || u.type === 'Client' || (u.status && u.status !== 'Active')) return false;
  const d = String(u.designation || '').trim();
  if (deptMapOf(admin).enabled) return inDept(u.email, admin, kind); // with the department mapping on, only people tagged to the department (HR and Accounts too)
  if (/^hrm\b|^hr\b|human resource/i.test(d) || /^accounts?\b/i.test(d)) return true;
  if (kind === 'staffing' ? /staffing|key accounts|site supervisor|operations manager/i.test(d) : /^bd\b|\bbd$|business development/i.test(d)) return true;
  const ids = staffRoleIds(u.email, admin);
  if (ids.includes('L1') || ids.includes('HRM') || ids.includes('ACC')) return true;
  return kind === 'staffing' ? ids.some(x => ['L2', 'L3', 'L4', 'L5'].includes(x)) : ids.includes('BD');
};
// Who can see and post in the three common channels (Team PMS, Team Staffing, Team BD), set in Administration -> Roles & Permissions.
// Stored as admin_data 'pingAccess' = { channels: { [channelId]: [{kind:'designation'|'level'|'person', name, right:'View'|'Post'}] } }.
// A channel with no saved list uses the default above; a saved list (even an empty one) replaces it. Super Admin always posts.
// Client channels (one per project) stay with the project's team, which the database enforces.
export const PING_ACCESS_KEY = 'pingAccess';
export type PingRule = { kind: 'designation' | 'level' | 'person'; name: string; right: 'View' | 'Post' };
export const PING_COMMON: { id: string; name: string; sub: string }[] = [
  { id: TEAM_CHANNEL_ID, name: 'Team PMS', sub: 'Everyone · common channel' }, ...PING_GROUPS.map(g => ({ id: g.id, name: g.name, sub: g.sub })),
];
export const pingRulesOf = (admin: any, id: string): PingRule[] | null => { const l = admin?.[PING_ACCESS_KEY]?.channels?.[id]; return Array.isArray(l) ? l : null; };
export const pingRightUser = (id: string, u: any, admin: any): 'None' | 'View' | 'Post' => {
  if (!u || !u.email || u.type === 'Client' || (u.status && u.status !== 'Active')) return 'None';
  if (isStaffClientChannel(id)) {
    const c = staffClientOfChannel(id, admin); if (!c) return 'None';
    const base = pingRightUser(PING_GROUPS[0].id, u, admin); if (base === 'None') return 'None';
    const ids = staffClientIds(u.email, admin); if (ids !== null && !ids.includes(c.id)) return 'None';
    return c.status === 'Contract ended' ? 'View' : base;
  }
  if (isSuperAdmin(u.email, admin)) return 'Post';
  // With the department mapping on, a common channel is only for people tagged to its department (Team PMS = PMS, Team Staffing = Staffing, Team BD = Business Development),
  // whatever the saved channel list says. The list can only narrow it further (View or Post).
  if (deptMapOf(admin).enabled) { const dept = id === TEAM_CHANNEL_ID ? 'pms' : PING_GROUPS.find(x => x.id === id)?.kind; if (dept && !inDept(u.email, admin, dept)) return 'None'; }
  const rules = pingRulesOf(admin, id);
  if (rules) {
    const des = String(u.designation || '').trim().toLowerCase(), lvl = u.level || designationHierarchyLevel(u.designation, admin) || '', em = String(u.email).toLowerCase();
    const hit = rules.filter(r => r.kind === 'designation' ? String(r.name || '').trim().toLowerCase() === des : r.kind === 'level' ? r.name === lvl : String(r.name || '').toLowerCase() === em);
    return hit.some(r => r.right === 'Post') ? 'Post' : hit.length ? 'View' : 'None';
  }
  if (id === TEAM_CHANNEL_ID) return 'Post';
  const g = PING_GROUPS.find(x => x.id === id); return g && pingGroupHas(g.kind, u, admin) ? 'Post' : 'None';
};
export const pingRight = (id: string, email: string, admin: any): 'None' | 'View' | 'Post' =>
  pingRightUser(id, (admin?.users || []).find((x: any) => (x.email || '').toLowerCase() === (email || '').toLowerCase()) || (isSuperAdmin(email, admin) ? { email, type: 'Staff', status: 'Active' } : null), admin);
export const pingMembers = (id: string, admin: any): any[] => {
  const seen = new Set<string>();
  return (admin?.users || []).filter((u: any) => u.name && pingRightUser(id, u, admin) !== 'None').filter((u: any) => (seen.has(u.name) ? false : (seen.add(u.name), true)));
};
export const pingGroupMembers = pingMembers;
// True for project channels and for any common channel this person may open.
export const pingGroupVisible = (id: string, email: string, admin: any): boolean => !isCommonChannel(id) || pingRight(id, email, admin) !== 'None';
export const CommDataContext = React.createContext<any>({ messages: [], postMessage: ()=>{}, readMap: {}, markRead: ()=>{}, seenMap: {} });
// "Seen by" read receipts for the latest message in a Ping channel (WhatsApp/Slack-style: seeing
// the newest message implies every earlier one was seen too, so this is only ever computed for the
// last message in the main feed / last reply in a thread, not every message -- see Communication.tsx).
// seenMapForProject is channelSeen[projectId] from CommDataContext ({ email: lastSeenAtISO }); roster
// is S.buildRoster(project, admin) (team members by NAME, this feature's roster has no email); admin
// is the full admin_data object so admin.users can join name -> email (channel_seen, like every
// other identity-bearing table in this app, is keyed by email, not name). myEmail is the person
// currently looking at the screen -- this is a "who ELSE has seen this" list, not a personal receipt,
// so the viewer never sees their own name in it even when they aren't the message's author. Also
// excludes the message's own author (you don't need to be told you've "seen" your own message) and
// anyone who hasn't opened the channel since the message was posted. Returns oldest-seen-first.
export const seenByFor = (seenMapForProject: Record<string,string> | undefined, roster: {name:string}[], message: any, admin: any, myEmail?: string): {name:string; at:string}[] => {
  if (!seenMapForProject || !message?.createdAt) return [];
  const users = admin?.users || [];
  const authorEmail = (message.authorEmail || '').toLowerCase();
  const viewerEmail = (myEmail || '').toLowerCase();
  const out: {name:string; at:string}[] = [];
  (roster || []).forEach((r) => {
    const u = users.find((x:any) => (x.name || '') === r.name);
    const email = (u?.email || '').toLowerCase();
    if (!email || email === authorEmail || email === viewerEmail) return;
    const at = Object.keys(seenMapForProject).find((e) => e.toLowerCase() === email);
    const seenAt = at ? seenMapForProject[at] : undefined;
    if (seenAt && seenAt >= message.createdAt) out.push({ name: r.name, at: seenAt });
  });
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
};

// Ping unread tracking: a per-account map of { [projectId]: lastReadAtISO }, persisted to
// localStorage keyed by email -- same "per-user via localStorage, not a synced column" choice
// NotificationBell already makes below, since this is read-state UI convenience rather than data
// anyone else needs to see. A channel that's never been opened counts as fully unread (like a brand
// new Slack channel would); own messages never count towards your own badge. ISO timestamp strings
// sort the same lexicographically as chronologically, so no Date parsing is needed to compare them.
export const pingReadStorageKey = (email: string) => `rosbinTrace.pingRead.v1.${(email || '').toLowerCase()}`;
export function loadPingRead(email: string): Record<string, string> {
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(pingReadStorageKey(email));
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}
export function savePingRead(email: string, map: Record<string, string>) {
  try { typeof localStorage !== 'undefined' && localStorage.setItem(pingReadStorageKey(email), JSON.stringify(map)); } catch (e) {}
}
// Flat list of every sub task in one project, for Ping's # picker (Communication.tsx) -- same
// tree[projectId] -> phases -> milestones -> subtasks shape myPendingApprovals/clientPendingApprovals
// already walk. Each entry carries {id,phaseId,msId} so a #reference can later deep-link straight to
// that item in Phase Management, the same {projectId,phaseId,msId,stId} shape used everywhere else.
export function projectSubtasks(tree: any, projectId: string): { id: string; name: string; phaseId: string; msId: string; phaseName: string; msName: string }[] {
  const out: any[] = [];
  (tree[projectId] || []).forEach((ph: any) => {
    (ph.milestones || []).forEach((ms: any) => {
      (ms.subtasks || []).forEach((s: any) => {
        out.push({ id: s.id, name: s.name, phaseId: ph.id, msId: ms.id, phaseName: ph.name, msName: ms.name });
      });
    });
  });
  return out;
}

// `projectId`, when given, scopes the count to just that one channel -- used by the Ping channel
// rail to show which project actually has the unread messages, instead of only a single combined
// total on the sidebar tab.
export function pingUnreadCount(messages: any[], email: string, readMap: Record<string, string>, projectId?: string): number {
  const myEmail = (email || '').toLowerCase();
  let n = 0;
  for (const m of (messages || [])) {
    if (projectId && m.projectId !== projectId) continue;
    if ((m.authorEmail || '').toLowerCase() === myEmail) continue;
    const key = m.projectId || m.project;
    const lastRead = key ? readMap[key] : null;
    if (!lastRead || (m.createdAt && m.createdAt > lastRead)) n++;
  }
  return n;
}

// User Login Log Book (Administration -> last tab, Super Admin only — S.isSuperAdmin below).
// logActivity() is a fire-and-forget write straight to the activity_logs table (App.tsx's
// insertActivityLog) — unlike notifications/PhaseDataContext, entries aren't kept in local app state
// since nothing else in the running app needs to react to them; the log book fetches its own page of
// rows on demand when a Super Admin opens the tab. Every screen that mutates real data (Phase
// Management, Risks, Issues, Project Master, Team, Calendar, Change Requests, Administration itself,
// Client Portal) calls this at the point a change actually commits — matching the granularity
// notifyProject() already uses in Phases.tsx (one entry per real action, not per keystroke).
export const ActivityLogContext = React.createContext<any>({ logActivity: (_payload: { module: string; action: string; project?: string }) => {} });

// Same reasoning as PhaseDataContext: Risk/Issue/Change Request edits need to survive navigating
// away and back (the screen component remounts fresh each time `active` changes), so this state
// lives at App level rather than as local useState inside each page.
export const GovernanceDataContext = React.createContext<any>({
  risks:[], setRisks:()=>{}, issues:[], setIssues:()=>{}, changes:[], setChanges:()=>{},
});

// Calendar events — user-created (Meeting/Task/Visit), separate from the read-only phase/milestone/
// sub task deadline markers Calendar already shows. Lifted to App level so adding/editing an event
// survives navigating away and back, same reasoning as PhaseDataContext/GovernanceDataContext.
export const CalendarDataContext = React.createContext<any>({ events:[], setEvents:()=>{} });
export const EVENT_TYPES = ['Meeting','Task','Visit'];
export const EVENT_TYPE_COLOR: any = {
  Meeting: { dot:'bg-blue-500', chip:'bg-blue-50 text-blue-700', ring:'ring-blue-300' },
  Task:    { dot:'bg-amber-500', chip:'bg-amber-50 text-amber-700', ring:'ring-amber-300' },
  Visit:   { dot:'bg-purple-500', chip:'bg-purple-50 text-purple-700', ring:'ring-purple-300' },
};
export const EVENT_STATUSES = ['Pending','Completed','Cancelled'];

// Per-client color coding for the Calendar — every client gets a stable, distinct color (hashed from
// their name, so the same client always lands on the same color across reloads/sessions without
// needing an admin-maintained color assignment). Used both for the calendar's deadline/event chips
// and the client legend list next to it, so a client's name and their events always match.
export const CLIENT_COLOR_PALETTE = [
  { text:'text-rose-600',    dot:'bg-rose-500',    chip:'bg-rose-50 text-rose-700' },
  { text:'text-blue-600',    dot:'bg-blue-500',    chip:'bg-blue-50 text-blue-700' },
  { text:'text-emerald-600', dot:'bg-emerald-500', chip:'bg-emerald-50 text-emerald-700' },
  { text:'text-amber-600',   dot:'bg-amber-500',   chip:'bg-amber-50 text-amber-700' },
  { text:'text-violet-600',  dot:'bg-violet-500',  chip:'bg-violet-50 text-violet-700' },
  { text:'text-cyan-600',    dot:'bg-cyan-500',    chip:'bg-cyan-50 text-cyan-700' },
  { text:'text-pink-600',    dot:'bg-pink-500',    chip:'bg-pink-50 text-pink-700' },
  { text:'text-lime-700',    dot:'bg-lime-600',    chip:'bg-lime-50 text-lime-700' },
  { text:'text-orange-600',  dot:'bg-orange-500',  chip:'bg-orange-50 text-orange-700' },
  { text:'text-indigo-600',  dot:'bg-indigo-500',  chip:'bg-indigo-50 text-indigo-700' },
];
const NEUTRAL_CLIENT_COLOR = { text:'text-slate-500', dot:'bg-slate-400', chip:'bg-slate-100 text-slate-600' };
export const colorForClient = (name: string) => {
  const key = (name||'').trim().toLowerCase();
  if(!key) return NEUTRAL_CLIENT_COLOR;
  let h = 0;
  for(let i=0;i<key.length;i++) h = (h*31 + key.charCodeAt(i)) >>> 0;
  return CLIENT_COLOR_PALETTE[h % CLIENT_COLOR_PALETTE.length];
};

// Document Library — a standalone repository of reusable documents (templates, playbooks, past
// deliverables kept for reference), separate from the per-project files attached in Phase Management.
// Lifted to App level (same reasoning as CalendarDataContext) so it survives navigating away and back.
export const LibraryDataContext = React.createContext<any>({ docs:[], setDocs:()=>{} });

// Reports > "Deliverable Budget & Hours" reads from the live `deliverables` Supabase table via this
// context (same pattern as every other data type) — see DeliverablesDataContext usage in App.tsx/Reports.tsx.
export const DeliverablesDataContext = React.createContext<any>({ deliverables:[], setDeliverables:()=>{} });

// Per-project billing/invoice tracking (Project Master -> Billing Tracker), backed by the
// `invoices` Supabase table. A cron job also inserts rows here automatically (see
// generate_monthly_invoices in the database) — those show up the same as manually-added ones.
export const InvoicesDataContext = React.createContext<any>({ invoices:[], setInvoices:()=>{} });

// Monthly Plan (Delivery -> Monthly Plan, below Phase Management): the current month's day-by-day
// delivery agenda per project -- what's planned, whether it's an Onsite or Offsite activity, and its
// delivery status. Backed by the `monthly_plans` Supabase table, one row per (project, month), keyed
// here the same way: plan[projectId][month] = rows[]. Auto-seeded from Phase Management's own
// milestones/sub tasks due that month (see MonthlyPlan.tsx's syncFromPhases) but freely editable
// after that -- syncing again only adds rows for items not already pulled in (tracked via each row's
// sourceId), it never overwrites an edit already made here.
export const MonthlyPlanDataContext = React.createContext<any>({ plan:{}, setPlan:()=>{} });
export const ONSITE_STATUS_OPTS = ['Onsite','Offsite'];
export const DELIVERY_STATUS_OPTS = ['Done','Pending','Cancelled','C/F'];
export const deliveryStatusColor = (s: string) => ({
  'Done':'bg-emerald-100 text-emerald-700', 'Pending':'bg-amber-100 text-amber-700',
  'Cancelled':'bg-red-100 text-red-700', 'C/F':'bg-slate-100 text-slate-600',
}[s] || 'bg-slate-100 text-slate-600');
export const onsiteStatusColor = (s: string) => s==='Onsite' ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700';
// 'YYYY-MM' for any date, defaulting to the current/running month -- used to pick which month's
// items from Phase Management belong on this month's plan, and to key plan[projectId][month].
export const monthKeyOf = (iso?: string) => (iso || TODAY_ISO).slice(0, 7);
export const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month:'long', year:'numeric' });
};
export const INVOICE_STATUSES = ['Pending','Received','Delayed','On Hold'];
// True once a Super Admin permission-level exists for this email — the only role allowed to edit
// a locked invoice row (see lockInvoiceIfNeeded below).
export const isSuperAdmin = (email: string, admin: any) => {
  const u = (admin?.users||[]).find((x:any)=>(x.email||'').toLowerCase()===(email||'').toLowerCase());
  if (!u || u.status!=='Active') return false;
  return effectivePermissionLevel(u, admin) === 'Super Admin';
};

// CRM roles & permissions. Super Admin always has full rights. Everyone else gets what the table in
// Administration -> Roles & Permissions -> "CRM roles & permissions" gives their designation or hierarchy level,
// per CRM section. Rights: None < View < Edit < Full (Full = add, change and delete). "Push to onboarding" is a separate switch.
// The database enforces the same table for reading (View) and saving (Edit) (supabase/migrations/20261214d_crm_roles.sql);
// deleting an individual record is enforced in the app.
export const CRM_ACCESS_KEY = 'crmAccess';
export const CRM_SECTIONS: { id: string; label: string; key: string; nav: string }[] = [
  { id: 'dashboard', label: 'Dashboard', key: '', nav: 'crmdash' },
  { id: 'leads', label: 'Leads', key: 'crm:leads', nav: 'crmleads' },
  { id: 'opps', label: 'Opportunities', key: 'crm:opps', nav: 'crmopps' },
  { id: 'contacts', label: 'Contacts', key: 'crm:contacts', nav: 'crmcontacts' },
  { id: 'clients', label: 'Clients', key: 'crm:clients', nav: 'crmclients' },
  { id: 'proposals', label: 'Proposals', key: 'crm:proposals', nav: 'crmproposals' },
  { id: 'mous', label: 'MoU', key: 'crm:mous', nav: 'crmmous' },
  { id: 'calendar', label: 'Calendar', key: 'crm:events', nav: 'crmcalendar' },
];
export const CRM_RIGHTS = ['None', 'View', 'Edit', 'Full'];
export const CRM_RIGHT_RANK: Record<string, number> = { None: 0, View: 1, Edit: 2, Full: 3 };
export type CrmRule = { kind: 'designation' | 'level'; name: string; rights: Record<string, string>; push: boolean; role?: string; scope?: 'all' | 'assigned'; duties?: string[] };
export const DEFAULT_CRM_ACCESS = { designations: ['BD', 'HR', 'Accounts'], levels: ['L1', 'L2'] };
export const crmRuleRights = (r: string) => Object.fromEntries(CRM_SECTIONS.map(x => [x.id, r])) as Record<string, string>;
// Saved rules, or (until someone saves the table) view-only rules for the default designations and levels.
// L1 is mandatory in the CRM and Staffing tables: always present, always Full (L2 and the rest are optional).
export const crmL1Rule = (): CrmRule => ({ kind: 'level', name: 'L1', rights: crmRuleRights('Full'), push: true });
export const withCrmL1 = (rules: CrmRule[]): CrmRule[] => [crmL1Rule(), ...rules.filter(r => !(r.kind === 'level' && r.name === 'L1'))];
export const crmRules = (admin: any): CrmRule[] => {
  const v = admin?.[CRM_ACCESS_KEY];
  if (Array.isArray(v?.rules)) return deptMapOf(admin).enabled ? (v.rules as CrmRule[]) : withCrmL1(v.rules as CrmRule[]); // L1 stays forced only while the department mapping is off
  const ds: string[] = Array.isArray(v?.designations) ? v.designations : DEFAULT_CRM_ACCESS.designations;
  const ls: string[] = Array.isArray(v?.levels) ? v.levels : DEFAULT_CRM_ACCESS.levels;
  return [
    ...ds.map(n => ({ kind: 'designation' as const, name: n, rights: crmRuleRights('View'), push: false })),
    ...ls.map(n => ({ kind: 'level' as const, name: n, rights: crmRuleRights('View'), push: false })),
  ];
};
const crmUser = (email: string, admin: any) => {
  const u = (admin?.users || []).find((x: any) => (x.email || '').toLowerCase() === (email || '').toLowerCase());
  return !u || u.status !== 'Active' || u.type === 'Client' ? null : u;
};
// ---- Departments for access: PMS, Staffing, Business Development (and any the admin adds) ----
// Each department has its own L1-L7 ladder (names editable), a designation -> level map and a list of mapped people (a person can be in several,
// with a separate level in each). While "Menu follows department mapping" (deptMap.enabled) is OFF, nothing here changes anything: access works
// exactly as before. When it is ON, Staffing and CRM (Business Development) need a mapping; PMS is mapped for everyone unless you switch that off.
// Super Admin and L1 are mapped to every department automatically (L2 is not: map L2 people like anyone else). Saved as admin_data 'deptMap'.
export const DEPT_MAP_KEY = 'deptMap';
export const DEPT_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];
export type AccessDept = { id: string; name: string; kind: 'pms' | 'staffing' | 'bd' | 'custom'; levels: Record<string, string>; everyone?: boolean };
export const DEFAULT_ACCESS_DEPTS = (): AccessDept[] => [
  { id: 'pms', name: 'PMS', kind: 'pms', levels: {}, everyone: true },
  { id: 'staffing', name: 'Staffing', kind: 'staffing', levels: {} },
  { id: 'bd', name: 'Business Development', kind: 'bd', levels: {} },
];
export type DeptMember = { email: string; deptId: string; level: string };
// Per-person permission exceptions (replace the level's rights for that person in that department) and the reporting structure
// (levelParent: which level reports to which, per department; managers: a named 'reports to' person, which wins over the level rule).
export type DeptOverride = { email: string; deptId: string; rights: Record<string, string>; push?: boolean };
export type DeptManager = { email: string; deptId: string; managerEmail: string };
export const deptMapOf = (admin: any): { enabled: boolean; departments: AccessDept[]; designations: Record<string, Record<string, string>>; members: DeptMember[]; excluded: { email: string; deptId: string }[]; desigList: Record<string, string[]>; overrides: DeptOverride[]; levelParent: Record<string, Record<string, string>>; managers: DeptManager[] } => {
  const v = admin?.[DEPT_MAP_KEY]; const base = DEFAULT_ACCESS_DEPTS();
  const saved: AccessDept[] = Array.isArray(v?.departments) ? v.departments : [];
  const departments = [...base.map(b => ({ ...b, ...(saved.find(x => x.id === b.id) || {}), kind: b.kind, levels: { ...(saved.find(x => x.id === b.id)?.levels || b.levels) } })), ...saved.filter(x => !base.some(b => b.id === x.id))];
  return { enabled: !!v?.enabled, departments, designations: v?.designations && typeof v.designations === 'object' ? v.designations : {}, members: Array.isArray(v?.members) ? v.members : [], excluded: Array.isArray(v?.excluded) ? v.excluded : [], desigList: v?.desigList && typeof v.desigList === 'object' ? v.desigList : {}, overrides: Array.isArray(v?.overrides) ? v.overrides : [], levelParent: v?.levelParent && typeof v.levelParent === 'object' ? v.levelParent : {}, managers: Array.isArray(v?.managers) ? v.managers : [] };
};
const deptIdOfKind = (kind: string) => kind; // built-in departments use their kind as the id
// Mapped automatically everywhere: Super Admin only. Everyone else (including L1 and L2) is mapped by hand, so L1 does not have to mean COO.
export const deptAutoAll = (u: any, admin: any): boolean => !!u && isSuperAdmin(u.email, admin);
// This person's mapped level in one department ('' when only mapped by being L1/L2/Super Admin, by "everyone", or not mapped).
export const deptLevelOf = (u: any, admin: any, deptId: string): string => {
  if (!u) return '';
  const m = deptMapOf(admin); if (!m.enabled) return '';
  const em = String(u.email || '').toLowerCase();
  const mem = m.members.find(x => x.deptId === deptId && String(x.email || '').toLowerCase() === em); if (mem) return mem.level || '';
  const des = Object.keys(m.designations[deptId] || {}).find(d => d.trim().toLowerCase() === String(u.designation || '').trim().toLowerCase());
  return des ? m.designations[deptId][des] : '';
};
// A person's Department in Administration -> Users also maps them: "Staffing" to Staffing, "Sales & BD" / "BD" / "Business Development" to Business Development, "PMS" to PMS.
export const deptByUserDept = (u: any, d: AccessDept | undefined): boolean => {
  const x = String(u?.dept || '').trim().toLowerCase(); if (!x || !d) return false;
  if (x === String(d.name || '').trim().toLowerCase()) return true;
  if (d.kind === 'staffing') return /staffing/.test(x);
  if (d.kind === 'bd') return /(^|[^a-z])bd([^a-z]|$)|business development/.test(x);
  if (d.kind === 'pms') return x === 'pms';
  return false;
};
export const inDept = (email: string, admin: any, deptId: string): boolean => {
  const m = deptMapOf(admin); if (!m.enabled) return true;
  const u = (admin?.users || []).find((x: any) => (x.email || '').toLowerCase() === (email || '').toLowerCase());
  if (!u || u.status !== 'Active' || u.type === 'Client') return isSuperAdmin(email, admin);
  if (deptAutoAll(u, admin)) return true;
  if (m.excluded.some(x => x.deptId === deptId && String(x.email || '').toLowerCase() === String(u.email || '').toLowerCase())) return false; // taken out of this department on purpose
  const d = m.departments.find(x => x.id === deptId);
  const em = String(u.email || '').toLowerCase(); const des = String(u.designation || '').trim().toLowerCase();
  const mapped = (id: string) => m.members.some(x => x.deptId === id && String(x.email || '').toLowerCase() === em) || Object.keys(m.designations[id] || {}).some(x => x.trim().toLowerCase() === des) || deptByUserDept(u, m.departments.find(x => x.id === id));
  if (d?.kind === 'pms') {
    if (mapped(deptId)) return true; // mapped to PMS on purpose
    if (d.everyone === false) return false;
    // Staffing people do not get PMS unless they are L2 or above (hierarchy level, or their level in Staffing), or are mapped to PMS above.
    const sid = m.departments.find(x => x.kind === 'staffing')?.id || 'staffing';
    if (mapped(sid)) { const lv = deptLevelOf(u, admin, sid) || u.level || designationHierarchyLevel(u.designation, admin) || ''; if (!['L1', 'L2'].includes(lv)) return false; }
    return true;
  }
  return mapped(deptId);
};
// The designations that belong to a department: the list saved for it, or (until one is saved) the ones already mapped to a level, used in its permissions table, or held by its mapped people.
export const deptDesignations = (admin: any, d: AccessDept): string[] => {
  const m = deptMapOf(admin); const saved = m.desigList[d.id];
  const out: string[] = []; const add = (n: any) => { const x = String(n || '').trim(); if (x && !out.some(y => y.toLowerCase() === x.toLowerCase())) out.push(x); };
  if (Array.isArray(saved)) saved.forEach(add);
  else {
    Object.keys(m.designations[d.id] || {}).forEach(add);
    if (d.kind === 'staffing') staffRules(admin).filter(r => r.kind === 'designation').forEach(r => add(r.name));
    if (d.kind === 'bd') crmRules(admin).filter(r => r.kind === 'designation').forEach(r => add(r.name));
  }
  // People mapped to the department by name bring their designation in, so it always has a row in the permissions table.
  m.members.filter(x => x.deptId === d.id).forEach(x => add((admin?.users || []).find((u: any) => String(u.email || '').toLowerCase() === String(x.email || '').toLowerCase())?.designation));
  return out;
};
export const deptOverrideOf = (u: any, admin: any, deptId: string): DeptOverride | undefined => {
  const m = deptMapOf(admin); if (!m.enabled || !u) return undefined;
  return m.overrides.find(x => x.deptId === deptId && String(x.email || '').toLowerCase() === String(u.email || '').toLowerCase());
};
// Who this person reports to in a department: the named manager if one is set, otherwise the first person mapped at the level above (levelParent).
export const deptManagerOf = (email: string, admin: any, deptId: string): { email: string; by: 'person' | 'level' } | null => {
  const m = deptMapOf(admin); const em = String(email || '').toLowerCase();
  const named = m.managers.find(x => x.deptId === deptId && String(x.email || '').toLowerCase() === em);
  if (named?.managerEmail) return { email: String(named.managerEmail).toLowerCase(), by: 'person' };
  const u = (admin?.users || []).find((x: any) => String(x.email || '').toLowerCase() === em); if (!u) return null;
  const view = { ...admin, [DEPT_MAP_KEY]: { ...(admin?.[DEPT_MAP_KEY] || {}), enabled: true } };
  const lv = deptLevelOf(u, view, deptId); const parent = lv ? m.levelParent[deptId]?.[lv] : '';
  if (!parent) return null;
  const boss = (admin?.users || []).find((x: any) => x.status === 'Active' && x.type !== 'Client' && String(x.email || '').toLowerCase() !== em && inDept(x.email, view, deptId) && deptLevelOf(x, view, deptId) === parent);
  return boss ? { email: String(boss.email).toLowerCase(), by: 'level' } : null;
};
const crmMatches = (u: any, admin: any): CrmRule[] => {
  const des = String(u.designation || '').trim().toLowerCase();
  const lvl = deptLevelOf(u, admin, 'bd') || u.level || designationHierarchyLevel(u.designation, admin) || '';
  return crmRules(admin).filter(r => r.kind === 'designation' ? String(r.name || '').trim().toLowerCase() === des : r.name === lvl);
};
// This login's right on one CRM section ('dashboard', 'leads', 'opps', ...): 'None' | 'View' | 'Edit' | 'Full'.
export const crmRight = (email: string, admin: any, section: string): string => {
  const u = crmUser(email, admin); if (!u) return 'None';
  if (isSuperAdmin(email, admin)) return 'Full';
  if (!inDept(email, admin, 'bd')) return 'None';
  const ov = deptOverrideOf(u, admin, 'bd'); if (ov) return CRM_RIGHTS[CRM_RIGHT_RANK[ov.rights?.[section] || 'None'] || 0];
  let best = 0;
  crmMatches(u, admin).forEach(r => { best = Math.max(best, CRM_RIGHT_RANK[r.rights?.[section] || 'None'] || 0); });
  return CRM_RIGHTS[best];
};
export const crmCan = (email: string, admin: any, section: string, min: 'View' | 'Edit' | 'Full') => (CRM_RIGHT_RANK[crmRight(email, admin, section)] || 0) >= CRM_RIGHT_RANK[min];
export const crmCanPush = (email: string, admin: any): boolean => {
  const u = crmUser(email, admin); if (!u) return false;
  return isSuperAdmin(email, admin) || crmMatches(u, admin).some(r => !!r.push);
};
export const crmAnyAccess = (email: string, admin: any) => CRM_SECTIONS.some(x => crmCan(email, admin, x.id, 'View'));
export const crmSectionOfKey = (key: string) => key === 'crm:locations' ? 'leads' : (CRM_SECTIONS.find(x => x.key === key)?.id || '');

// Staffing (contract labour) roles & permissions: the same idea as CRM. Super Admin always has full rights; everyone else gets
// what Administration -> Roles & Permissions -> "Staffing roles & permissions" gives their designation or hierarchy level, per page.
// The database enforces View/Edit (supabase/migrations/20261215_staffing.sql); deleting one record is enforced in the app.
export const STAFF_ACCESS_KEY = 'staffAccess';
export const STAFF_SECTIONS: { id: string; label: string; key: string; nav: string }[] = [
  { id: 'clients', label: 'Clients', key: 'staff:clients', nav: 'staffclients' },
  { id: 'onboarding', label: 'Onboarding', key: 'staff:onboarding', nav: 'staffonboarding' },
  { id: 'hiring', label: 'Opening & Hiring', key: 'staff:openings', nav: 'staffhiring' },
  { id: 'deployment', label: 'Deployment', key: 'staff:moves', nav: 'staffdeployment' },
  { id: 'visits', label: 'Visit Schedules', key: 'staff:visits', nav: 'staffvisits' },
  { id: 'payrolls', label: 'Payrolls', key: 'staff:payrolls', nav: 'staffpayrolls' },
  { id: 'billing', label: 'Billing & Receipts', key: 'staff:invoices', nav: 'staffbilling' },
  { id: 'report', label: 'Client Report', key: 'staff:reports', nav: 'staffreport' },
];
const STAFF_KEY_SECTION: Record<string, string> = { 'staff:config': 'onboarding', 'staff:visitplans': 'visits', 'staff:receipts': 'billing', 'staff:worklog': 'clients' };
// ---- Staffing hierarchy (bottom to top): Site Supervisor L5 -> Key Accounts Officer L4 -> Staffing In-charge L3 -> Operations Manager L2 -> COO L1.
// BD, Accounts and HRM are the other departments involved. A roles-table row can carry one of these roles, a scope and the duties.
export const STAFF_ROLES: { id: string; label: string; short: string; what: string }[] = [
  { id: 'L1', label: 'COO', short: 'L1', what: 'Final approvals: onboarding, visit schedule, statutory filing, monthly client report. Sees everything including margin.' },
  { id: 'L2', label: 'Operations Manager', short: 'L2', what: 'Oversees all clients and the staffing in-charge. Adds remarks to the monthly client report.' },
  { id: 'L3', label: 'Staffing In-charge', short: 'L3', what: 'Confirms the monthly visit schedule, reviews payroll and statutory work, adds remarks to the client report.' },
  { id: 'L4', label: 'Key Accounts Officer', short: 'L4', what: 'Handles assigned clients: payroll preparation and review, openings, deployment counts, statutory uploads, client report remarks.' },
  { id: 'L5', label: 'Site Supervisor', short: 'L5', what: 'Deployed at the client site and runs operations there. A client may have none or several. Sees only their own clients.' },
  { id: 'BD', label: 'Business Development', short: 'BD', what: 'Brings the client in, takes part in onboarding. No payroll or money access.' },
  { id: 'ACC', label: 'Accounts', short: 'Acc', what: 'Invoices, receipts, ageing and margin. Can view payrolls.' },
  { id: 'HRM', label: 'HRM', short: 'HRM', what: 'Sees all Staffing pages but cannot change anything.' },
];
export const STAFF_DUTIES: { id: string; label: string }[] = [
  { id: 'payrollPrep', label: 'Prepare payrolls' },
  { id: 'openings', label: 'Enter openings' },
  { id: 'visits', label: 'Do site visits' },
  { id: 'deployments', label: 'Update deployments' },
  { id: 'payrollApprove', label: 'Approve payrolls' },
  { id: 'reportPrep', label: 'Monthly report preparation' },
  { id: 'reportApprove', label: 'Monthly report approval' },
];
export const STAFF_ROLE_DUTIES: Record<string, string[]> = {
  L5: ['visits', 'deployments'], L4: ['payrollPrep', 'openings', 'deployments', 'reportPrep'], L3: ['visits', 'payrollApprove', 'reportApprove'],
  L2: ['visits', 'reportApprove'], L1: ['payrollApprove', 'reportApprove'], BD: [], ACC: [], HRM: ['openings'],
};
const R = (o: Record<string, string>) => ({ ...staffRuleRightsNone(), ...o });
function staffRuleRightsNone() { return Object.fromEntries(STAFF_SECTIONS.map(x => [x.id, 'None'])) as Record<string, string>; }
// The recommended roles-table rows. "Applies to" can be changed to match your designation names.
export const STAFF_RECOMMENDED = (): CrmRule[] => [
  { kind: 'level', name: 'L1', role: 'L1', scope: 'all', push: true, duties: STAFF_ROLE_DUTIES.L1, rights: staffRuleRights('Full') },
  { kind: 'designation', name: 'Operations Manager', role: 'L2', scope: 'all', push: false, duties: STAFF_ROLE_DUTIES.L2, rights: R({ clients: 'Edit', onboarding: 'Edit', hiring: 'Edit', deployment: 'Edit', visits: 'Edit', payrolls: 'Edit', billing: 'View', report: 'Edit' }) },
  { kind: 'designation', name: 'Staffing In-charge', role: 'L3', scope: 'all', push: true, duties: STAFF_ROLE_DUTIES.L3, rights: R({ clients: 'Edit', onboarding: 'Edit', hiring: 'Edit', deployment: 'Edit', visits: 'Edit', payrolls: 'Edit', billing: 'View', report: 'Edit' }) },
  { kind: 'designation', name: 'Key Accounts Officer', role: 'L4', scope: 'assigned', push: false, duties: STAFF_ROLE_DUTIES.L4, rights: R({ clients: 'Edit', onboarding: 'View', hiring: 'Edit', deployment: 'Edit', visits: 'Edit', payrolls: 'Edit', billing: 'View', report: 'Edit' }) },
  { kind: 'designation', name: 'Site Supervisor', role: 'L5', scope: 'assigned', push: false, duties: STAFF_ROLE_DUTIES.L5, rights: R({ clients: 'View', hiring: 'View', deployment: 'Edit', visits: 'Edit', report: 'View' }) },
  { kind: 'designation', name: 'BD', role: 'BD', scope: 'all', push: false, duties: STAFF_ROLE_DUTIES.BD, rights: R({ clients: 'Edit', onboarding: 'Edit', report: 'View' }) },
  { kind: 'designation', name: 'Accounts', role: 'ACC', scope: 'all', push: false, duties: STAFF_ROLE_DUTIES.ACC, rights: R({ clients: 'View', payrolls: 'View', billing: 'Full', report: 'View' }) },
  { kind: 'designation', name: 'HRM', role: 'HRM', scope: 'all', push: false, duties: STAFF_ROLE_DUTIES.HRM, rights: staffRuleRights('View') },
];
export const DEFAULT_STAFF_ACCESS = { designations: [] as string[], levels: ['L1', 'L2'] };
export const staffRuleRights = (r: string) => Object.fromEntries(STAFF_SECTIONS.map(x => [x.id, r])) as Record<string, string>;
export const staffL1Rule = (): CrmRule => ({ kind: 'level', name: 'L1', role: 'L1', scope: 'all', push: true, duties: STAFF_ROLE_DUTIES.L1, rights: staffRuleRights('Full') });
export const withStaffL1 = (rules: CrmRule[]): CrmRule[] => [staffL1Rule(), ...rules.filter(r => !(r.kind === 'level' && r.name === 'L1'))];
export const staffRules = (admin: any): CrmRule[] => {
  const v = admin?.[STAFF_ACCESS_KEY];
  if (Array.isArray(v?.rules)) return deptMapOf(admin).enabled ? (v.rules as CrmRule[]) : withStaffL1(v.rules as CrmRule[]);
  return DEFAULT_STAFF_ACCESS.levels.map(n => ({ kind: 'level' as const, name: n, rights: staffRuleRights(n === 'L1' ? 'Full' : 'View'), push: n === 'L1', role: n, scope: 'all' as const }));
};
const staffMatches = (u: any, admin: any): CrmRule[] => {
  const des = String(u.designation || '').trim().toLowerCase();
  const lvl = deptLevelOf(u, admin, 'staffing') || u.level || designationHierarchyLevel(u.designation, admin) || '';
  return staffRules(admin).filter(r => r.kind === 'designation' ? String(r.name || '').trim().toLowerCase() === des : r.name === lvl);
};
// This login's right on one Staffing page ('clients', 'onboarding', ...): 'None' | 'View' | 'Edit' | 'Full'.
export const staffRight = (email: string, admin: any, section: string): string => {
  const u = crmUser(email, admin); if (!u) return 'None';
  if (isSuperAdmin(email, admin)) return 'Full';
  if (!inDept(email, admin, 'staffing')) return 'None';
  const ov = deptOverrideOf(u, admin, 'staffing'); if (ov) return CRM_RIGHTS[CRM_RIGHT_RANK[ov.rights?.[section] || 'None'] || 0];
  let best = 0;
  staffMatches(u, admin).forEach(r => { best = Math.max(best, CRM_RIGHT_RANK[r.rights?.[section] || 'None'] || 0); });
  return CRM_RIGHTS[best];
};
export const staffCan = (email: string, admin: any, section: string, min: 'View' | 'Edit' | 'Full') => (CRM_RIGHT_RANK[staffRight(email, admin, section)] || 0) >= CRM_RIGHT_RANK[min];
export const staffAnyAccess = (email: string, admin: any) => STAFF_SECTIONS.some(x => staffCan(email, admin, x.id, 'View'));
// "Can open any Staffing / CRM page today", ignoring the department switch (used to fill the mapping from today's access).
export const staffAnyAccessLegacy = (email: string, admin: any) => staffAnyAccess(email, { ...admin, [DEPT_MAP_KEY]: { ...(admin?.[DEPT_MAP_KEY] || {}), enabled: false } });
export const crmAnyAccessLegacy = (email: string, admin: any) => crmAnyAccess(email, { ...admin, [DEPT_MAP_KEY]: { ...(admin?.[DEPT_MAP_KEY] || {}), enabled: false } });
export const staffSectionOfKey = (key: string) => STAFF_KEY_SECTION[key] || (STAFF_SECTIONS.find(x => x.key === key)?.id || '');
// "Staffing in-charge": the roles-table rows ticked as in-charge (the person who confirms visit schedules and reviews statutory filings).
export const staffIsInCharge = (email: string, admin: any): boolean => {
  const u = crmUser(email, admin); if (!u) return false;
  return isSuperAdmin(email, admin) || staffMatches(u, admin).some(r => !!r.push || r.role === 'L3');
};
// Margin (management fee earned) is visible only to L1 and the Accounts designation.
export const canSeeStaffMargin = (email: string, admin: any): boolean => {
  const u = crmUser(email, admin); if (!u) return false;
  return isSuperAdmin(email, admin) || (u.level || designationHierarchyLevel(u.designation, admin) || '') === 'L1' || String(u.designation || '').trim().toLowerCase() === 'accounts';
};
// Hierarchy level L1 (or Super Admin): the approver for onboarding completion.
export const isL1 = (email: string, admin: any) => {
  const u = crmUser(email, admin); if (!u) return false;
  return isSuperAdmin(email, admin) || (u.level || designationHierarchyLevel(u.designation, admin) || '') === 'L1';
};

// Which staffing roles (L1..L5, BD, ACC, HRM) this login holds, from the roles-table rows they match.
export const staffRoleIds = (email: string, admin: any): string[] => {
  const u = crmUser(email, admin); if (!u) return [];
  const ids = new Set<string>(staffMatches(u, admin).map(r => r.role || '').filter(Boolean));
  if (!deptMapOf(admin).enabled && isL1(email, admin)) ids.add('L1'); // with the mapping on, L1 is only what you set in the Staffing table
  return Array.from(ids);
};
// 'assigned' only when every matching row limits the person to their own clients (Site Supervisor, Key Accounts Officer).
export const staffScope = (email: string, admin: any): 'all' | 'assigned' => {
  const u = crmUser(email, admin); if (!u || isSuperAdmin(email, admin)) return 'all';
  const m = staffMatches(u, admin); return m.length && m.every(r => r.scope === 'assigned') ? 'assigned' : 'all';
};
export const staffAssigned = (c: any, email: string): boolean => { const e = (email || '').toLowerCase(); return (c?.ownerEmail || '').toLowerCase() === e || (c?.flow || []).some((f: any) => (f.people || []).some((p: string) => (p || '').toLowerCase() === e)); };
// null = all clients, otherwise the ids of the clients this person is assigned to (as account owner or on the process flow).
export const staffClientIds = (email: string, admin: any): string[] | null => {
  if (staffScope(email, admin) === 'all') return null;
  return (Array.isArray(admin?.['staff:clients']) ? admin['staff:clients'] : []).filter((c: any) => staffAssigned(c, email)).map((c: any) => c.id);
};
// Is this person named on the client's process flow for a duty? Falls back to the account owner.
export const staffResponsible = (c: any, duty: string, email: string): boolean => {
  const e = (email || '').toLowerCase(); const named = (c?.flow || []).filter((f: any) => f.duties?.[duty] && (f.people || []).length);
  if (named.length) return named.some((f: any) => f.people.some((p: string) => (p || '').toLowerCase() === e));
  return (c?.ownerEmail || '').toLowerCase() === e;
};


// ---- Weekly Work Summary (Staffing -> Work Summary) ----
// Every Staffing teammate below L1 who has assigned clients reports each Monday. L1 and Super Admin are exempt.
export const workClients = (email: string, admin: any): any[] => (Array.isArray(admin?.['staff:clients']) ? admin['staff:clients'] : []).filter((c: any) => (c.status === 'Active' || c.status === 'On hold') && staffAssigned(c, email));
export const workRequired = (email: string, admin: any): boolean => {
  if (!email || !crmUser(email, admin) || isSuperAdmin(email, admin) || isL1(email, admin)) return false;
  return inDept(email, admin, 'staffing') && staffAnyAccess(email, admin) && workClients(email, admin).length > 0;
};
// The reviewer is the person's reporting manager in Staffing; '' means no manager is set, so any L1 reviews it.
export const workReviewerOf = (email: string, admin: any): string => deptManagerOf(email, admin, 'staffing')?.email || '';
export const canReviewWork = (me: string, owner: string, admin: any): boolean => {
  const m = (me || '').toLowerCase(); if (!m || m === (owner || '').toLowerCase()) return false;
  if (isSuperAdmin(me, admin)) return true;
  const rv = workReviewerOf(owner, admin); return rv ? rv === m : isL1(me, admin);
};
// The general (overall) weekly report is for Staffing L2 and L3 (not L1), whether or not they have assigned clients.
export const workGeneralRequired = (email: string, admin: any): boolean => {
  const u = crmUser(email, admin); if (!u || isSuperAdmin(email, admin) || isL1(email, admin)) return false;
  if (!inDept(email, admin, 'staffing') || !staffAnyAccess(email, admin)) return false;
  const lvl = deptLevelOf(u, admin, 'staffing') || u.level || designationHierarchyLevel(u.designation, admin) || '';
  return lvl === 'L2' || lvl === 'L3' || staffRoleIds(email, admin).some(r => r === 'L2' || r === 'L3');
};
export const workGeneralTeam = (me: string, admin: any): string[] => ((admin?.users || []) as any[]).filter(u => u.status === 'Active' && u.type !== 'Client' && workGeneralRequired(u.email, admin) && (isSuperAdmin(me, admin) || isL1(me, admin) || workReviewerOf(u.email, admin) === (me || '').toLowerCase())).map(u => String(u.email).toLowerCase());
export const workRecords = (admin: any): any[] => Array.isArray(admin?.[WORK_KEY]) ? admin[WORK_KEY] : [];
// Teammates whose weekly report this login has to read: their direct reports, or everyone for L1 / Super Admin.
export const workTeam = (me: string, admin: any): string[] => ((admin?.users || []) as any[]).filter(u => u.status === 'Active' && u.type !== 'Client' && workRequired(u.email, admin) && (isSuperAdmin(me, admin) || isL1(me, admin) || workReviewerOf(u.email, admin) === (me || '').toLowerCase())).map(u => String(u.email).toLowerCase());
// What this login has to do about Work Summaries: weeks still to submit, and submitted reports waiting for their review.
export const workDuty = (email: string, admin: any, today: string = TODAY_ISO): { pendingWeeks: string[]; pendingGeneral: string[]; toReview: any[] } => {
  const me = (email || '').toLowerCase(); const recs = workRecords(admin);
  const pendingWeeks = workRequired(email, admin) ? workWeeks(today).filter(w => workState(recs.find(r => r.id === workId(me, w))) === 'Pending') : [];
  const pendingGeneral = workGeneralRequired(email, admin) ? workWeeks(today).filter(w => workState(recs.find(r => r.id === workGenId(me, w))) === 'Pending') : [];
  const toReview = recs.filter(r => r.submittedOn && !r.review?.on && (r.kind === 'general' ? workGeneralRequired(r.email, admin) : workRequired(r.email, admin)) && canReviewWork(email, r.email, admin));
  return { pendingWeeks, pendingGeneral, toReview };
};

// Flash Messages (Administration -> Flash Messages, Super Admin only) -- announcements posted as a
// blocking pop-up at the recipient's next login, targeted by `audience`: 'teammates' (everyone
// except Client logins), 'clients' (Client logins only), or 'all' (everyone). A message posted
// before the audience picker existed has no `audience` field at all -- treated as 'teammates' so
// old announcements keep behaving exactly as they always did (clients never saw them).
// `active:false` lets a Super Admin retire one without deleting its history/audit trail.
//
// `expiryType` controls how long/how often it keeps showing, same backward-compat treatment as
// `audience` -- a message with none set (posted before this existed) is treated as 'onetime', its
// original and only behavior:
//   - 'onetime'  : shown until this account dismisses it, then never again. No date cutoff.
//   - 'oneday'   : same per-account dismiss-once rule, but ALSO stops being offered to anyone
//                  (dismissed or not) 1 day after it was posted -- e.g. someone who hasn't logged in
//                  yet simply never sees it once that day has passed.
//   - 'threeday' : identical to 'oneday' but with a 3-day cutoff instead of 1.
//   - 'repeat'   : a monthly reminder, NOT "keep showing until dismissed N times" -- picking day
//                  `repeatDay` and count `repeatCount` (e.g. the 12th, 10 times) means "only on the
//                  12th of each of the next 10 months," full stop. It's invisible every other day,
//                  even to someone who's never seen it. flashOccurrenceMonths() below computes that
//                  fixed list of 'YYYY-MM' months up front from the post date -- there's no "waiting
//                  for someone to see it" that stretches the schedule out; a person who never logs
//                  in on the right day just misses that month's occurrence, same as anyone who
//                  misses a real calendar reminder. A month whose length is short of `repeatDay`
//                  (e.g. day 31 in April) lands on that month's last day instead of being skipped,
//                  same convention this app's own monthly billing cron already uses.
// flashExpired() below is the shared "has this message's own clock run out" check (independent of
// any one account's dismissal/seen-count), used both here and by Administration's History list to
// show an "Expired" badge on a message nobody can be shown anymore.
const daysInMonth = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate(); // m0 = 0-indexed month
export const flashOccurrenceMonths = (m: any): string[] => {
  const day = m.repeatDay, count = m.repeatCount || 1;
  if (!day) return [];
  const posted = new Date(m.createdAt);
  let y = posted.getFullYear(), mo = posted.getMonth(); // 0-indexed
  // If the post date is already past this month's occurrence day, the first occurrence is next month.
  if (posted.getDate() > Math.min(day, daysInMonth(y, mo))) mo += 1;
  const months: string[] = [];
  for (let i = 0; i < count; i++) {
    let yy = y, mm = mo + i;
    while (mm > 11) { mm -= 12; yy += 1; }
    months.push(`${yy}-${String(mm + 1).padStart(2, '0')}`);
  }
  return months;
};
// Is today one of a repeat message's scheduled occurrence days?
const isFlashOccurrenceToday = (m: any): boolean => {
  const ym = TODAY_ISO.slice(0, 7);
  const months = flashOccurrenceMonths(m);
  if (!months.includes(ym)) return false;
  const [y, mo] = ym.split('-').map(Number);
  const effectiveDay = Math.min(m.repeatDay, daysInMonth(y, mo - 1));
  return Number(TODAY_ISO.slice(8, 10)) === effectiveDay;
};
export const flashExpired = (m: any): boolean => {
  const et = m.expiryType || 'onetime';
  if (et === 'oneday') return (+TODAY - +new Date(m.createdAt)) >= 864e5;
  if (et === 'threeday') return (+TODAY - +new Date(m.createdAt)) >= 3 * 864e5;
  if (et === 'repeat') {
    const months = flashOccurrenceMonths(m);
    return !months.length || TODAY_ISO.slice(0, 7) > months[months.length - 1];
  }
  return false;
};

// Dismissal/seen-tracking is tracked per account, not on the message itself, via that account's own
// Administration -> Users record -- `dismissedFlashIds`, a plain array of ids someone has closed
// (see App.tsx's FlashMessageGate). For onetime/oneday/threeday the id is just the message's own id
// (dismiss once, done forever). For repeat, each monthly occurrence gets its own composite id
// (`${message.id}::YYYY-MM`), so dismissing this month's showing doesn't touch next month's -- the
// message becomes eligible again on its next scheduled day. Remembered no matter which device/
// browser someone next logs in from, same as everything else in Administration -> Users. Returns
// every active, unexpired message targeted at this account's audience that it's owed a showing of
// right now, oldest first, so more than one queues (shown one at a time) instead of the newest
// silently replacing an unseen older one.
export const pendingFlashMessages = (admin: any, myProfile: any, role?: string): any[] => {
  if (!myProfile) return [];
  const dismissed = new Set(myProfile.dismissedFlashIds || []);
  const audienceMatches = (m: any) => {
    const aud = m.audience || 'teammates';
    if (aud === 'all') return true;
    return role === 'client' ? aud === 'clients' : aud === 'teammates';
  };
  return (admin?.flashMessages || [])
    .filter((m: any) => m.active !== false && audienceMatches(m) && !flashExpired(m))
    .filter((m: any) => (m.expiryType || 'onetime') === 'repeat'
      ? isFlashOccurrenceToday(m) && !dismissed.has(`${m.id}::${TODAY_ISO.slice(0, 7)}`)
      : !dismissed.has(m.id))
    .sort((a: any, b: any) => (a.createdAt < b.createdAt ? -1 : 1));
};

// Canonical project roles used for member selection & phase tagging
export const PROJECT_ROLES = ['Strategic Lead','Project Head','Project Manager','Associate'];

export const APPROVAL_STAGES = ['Internal Review','Partner Review','Client Review','Revision','Approved','Implementation','Closed'];

/* ============================ ADMINISTRATION: ROLES, PERMISSIONS, COMPANY, BILLING ============================
   Note: this is a distinct system from RoleContext/ROLE_LABELS above. RoleContext is the "acting as"
   switcher used to demo approval-flow gating (admin / projectHead / strategicLead / consultant).
   What follows is the organizational designation -> permission level model that backs the
   Administration -> Roles & Permissions / Users screens: every person holds one designation
   (Associate, Project Manager, Project Head, Strategic Lead, BD) and each designation maps to one
   permission level (Officer, Manager, Admin, Super Admin), which in turn drives a module-by-module
   capability matrix. All of it is editable and persisted to localStorage. */
// Redefined 2026-08-31: designations are now admin-editable (add/rename/remove in Administration ->
// Roles & Permissions), stored per-tenant as admin.designations. DEFAULT_DESIGNATIONS is the seed
// value for a brand-new tenant; DESIGNATIONS stays as a plain alias for the few call sites with no
// admin context available (Login.tsx's pre-auth signup form, before any tenant data is loaded) --
// everywhere admin context IS available, use designationsList(admin) instead so a tenant's own edited
// list applies rather than this fixed default.
export const DEFAULT_DESIGNATIONS = ['Associate','Project Manager','Project Head','Strategic Lead','BD'];
export const DESIGNATIONS = DEFAULT_DESIGNATIONS;
export const designationsList = (admin: any): string[] => (admin?.designations && admin.designations.length) ? admin.designations : DEFAULT_DESIGNATIONS;
export const PERMISSION_LEVELS = ['Officer','Manager','Admin','Super Admin'];
export const DEFAULT_DESIGNATION_LEVEL: any = {
  'Associate':'Officer',
  'Project Manager':'Manager',
  'BD':'Manager',
  'Project Head':'Admin',
  'Strategic Lead':'Super Admin',
};

// Hierarchy Level (Administration -> Users): a separate axis from the permission-level system above.
// PERMISSION_LEVELS/designationLevel decide what a person can DO in the app (capability matrix);
// HIERARCHY_LEVELS decides where they sit in the reporting/seniority chain (L1 = most senior). Each
// user record carries its own `level` field, entered explicitly when they're added — it isn't derived
// from designation, since two people with the same designation can still sit at different seniority
// (e.g. a newly-promoted vs. a long-tenured Project Head). DEFAULT_HIERARCHY_LEVEL only seeds a
// sensible starting value in the Add Teammate form; it's never silently re-applied after that.
export const HIERARCHY_LEVELS = ['L1','L2','L3','L4','L5','L6','L7','L8','L9'];
export const DEFAULT_HIERARCHY_LEVEL: any = {
  'Strategic Lead':'L1',
  'Project Head':'L2',
  'Project Manager':'L3',
  'BD':'L3',
  'Associate':'L4',
};
// Designation -> Hierarchy Level mapping, admin-editable (Administration -> Roles & Permissions ->
// "Designation → Hierarchy Level", same pattern as designationLevel/permission levels below). Falls
// back to DEFAULT_HIERARCHY_LEVEL for any designation the admin hasn't remapped yet, so the table
// always shows a sane starting value instead of blank. This is the single source of truth for "what
// level does this designation sit at by default" — used to seed a new user's Level field, to default
// a Project Master team member's level when a name is picked, and to show a designation label next to
// an L-number anywhere levels are displayed (approval chips, project team rosters, etc).
export const designationHierarchyLevel = (designation: string, admin: any): string =>
  (admin?.designationHierarchyLevel && admin.designationHierarchyLevel[designation]) || DEFAULT_HIERARCHY_LEVEL[designation] || '';
// Inverse lookup for display: "which designation is L2 by default" — used to label approval chips
// and project team rows with e.g. "L2 · Project Head" instead of a bare number. Not guaranteed
// unique (an admin could map two designations to the same level); just returns the first match.
export const designationForLevel = (level: string, admin: any): string => {
  const map = { ...DEFAULT_HIERARCHY_LEVEL, ...(admin?.designationHierarchyLevel || {}) };
  const hit = Object.keys(map).find(d => map[d] === level);
  return hit || '';
};
// Numeric seniority (L1 = 1 = most senior). Unparseable/missing levels sort last (99), so an item
// with no level assigned never accidentally outranks a properly-leveled one.
export const levelNum = (lv: string): number => { const n = parseInt(String(lv || '').replace('L', ''), 10); return isNaN(n) ? 99 : n; };
// Distinct levels actually present on a project's team (S.HIERARCHY_LEVELS numbers only), ascending
// by seniority (L1 first) -- this is what scopes Phase Management's "Acting as" tabs to only the
// tiers that actually exist on THIS project, instead of a fixed global list.
export const projectLevelNumsPresent = (project: any): number[] =>
  (Array.from(new Set((project?.team || []).map((t: any) => levelNum(t.level)))) as number[]).filter((n: number) => n < 99).sort((a: number, b: number) => a - b);
// The level that must sign off to finalize a Completed `kind` item on this project -- Sub Tasks
// need up to L2, Milestones & Phases need L1 specifically. If the target level itself isn't on this
// project's team, escalate to the next more senior level that IS present (e.g. no L2 -> L1); if
// nobody senior enough is on the team at all, fall back to whoever's most senior present so there's
// always a real approver rather than a dead end.
// Whether an Issue Management record is visible to a given signed-in account -- only whoever raised
// it, is assigned to it, is tagged on it, is Admin/Super Admin, or holds this project's L1 sign-off
// role can see it (nobody else, not even other teammates on the same project). Shared by Issues.tsx
// and anywhere else in the app that surfaces issue content (Calendar deadline markers, Reports'
// portfolio mini-table) so a locked-down issue's description can't leak out through a different
// screen than the one that actually enforces the restriction.
export const issueVisibleTo = (issue: any, project: any, role: string, myName: string): boolean => {
  if (role === 'admin') return true;
  if (!myName) return false;
  if (issue.raisedBy === myName || issue.assignee === myName) return true;
  if ((issue.tags || []).includes(myName)) return true;
  const entry = (project?.team || []).find((t: any) => t.name === myName);
  const lvl = entry?.level;
  return !!lvl && lvl === approverLevelFor('phase', project);
};
export const approverLevelFor = (kind: 'subtask' | 'milestone' | 'phase', project: any): string => {
  const targetNum = kind === 'subtask' ? 2 : 1;
  const present = projectLevelNumsPresent(project);
  if (!present.length) return `L${targetNum}`;
  const eligible = present.filter(n => n <= targetNum);
  const num = eligible.length ? Math.max(...eligible) : present[0];
  return `L${num}`;
};
// Does this actor's level already qualify to finalize a `kind` item directly, no queueing? Sub Tasks:
// L1 or L2. Milestones & Phases: L1 only.
export const actorQualifies = (kind: 'subtask' | 'milestone' | 'phase', actorLevel: string): boolean =>
  levelNum(actorLevel) <= (kind === 'subtask' ? 2 : 1);
// The "Implemented" escalation chain for an item being pushed to Implemented by `actorLevel` --
// every level present on this project's team that's more senior than the actor, walked from the
// level closest to the actor up to L1 last (e.g. actor L4, team has L1/L2/L3 -> ['L3','L2','L1']; if
// L2 isn't on the team, that step is skipped -> ['L3','L1']). An actor who's already the most senior
// level present returns an empty chain -- nothing left to escalate, ready for Client sign-off.
export const implementChainFor = (project: any, actorLevel: string): string[] => {
  const actorNum = levelNum(actorLevel);
  return projectLevelNumsPresent(project).filter(n => n < actorNum).sort((a, b) => b - a).map(n => `L${n}`);
};
export const PERMISSION_MODULES = ['Project Master','Phase Management','Monthly Plan','Deliverables','Financials & Billing','Risk / Issue / Change','Team Management','Communication','Reports','Documents','Client Portal','Administration','Budget','Incentives','CRM'];
export const CAPABILITY_LEVELS = ['None','View','Edit','Approve','Full'];
export const CAPABILITY_COLOR: any = { 'None':'bg-slate-100 text-slate-400','View':'bg-blue-100 text-blue-700','Edit':'bg-amber-100 text-amber-700','Approve':'bg-violet-100 text-violet-700','Full':'bg-emerald-100 text-emerald-700' };
// Client is NOT one of the four staff PERMISSION_LEVELS (it isn't reachable via any DESIGNATIONS ->
// designationLevel assignment — see deriveRole, which checks u.type==='Client' before ever looking at
// designation). It's still a real column in the capability MATRIX though, so an admin can configure
// exactly what a Client-type login can do — by default just Edit on Client Portal (their own sign-off/
// remark actions in Portal.tsx) and None everywhere else. MATRIX_COLUMNS is what the Capability Matrix
// table in Roles & Permissions iterates; PERMISSION_LEVELS stays the 4 staff levels only, so the
// Designation -> Permission Level table above it is unaffected.
export const MATRIX_COLUMNS = [...PERMISSION_LEVELS, 'Client'];
export const DEFAULT_PERMISSION_MATRIX: any = {
  'Project Master':          { Officer:'View', Manager:'Edit', Admin:'Approve', 'Super Admin':'Full', Client:'None' },
  'Phase Management':        { Officer:'Edit', Manager:'Edit', Admin:'Approve', 'Super Admin':'Full', Client:'None' },
  'Monthly Plan':            { Officer:'Edit', Manager:'Edit', Admin:'Approve', 'Super Admin':'Full', Client:'None' },
  'Deliverables':            { Officer:'Edit', Manager:'Approve', Admin:'Approve', 'Super Admin':'Full', Client:'None' },
  'Financials & Billing':    { Officer:'None', Manager:'View', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  'Risk / Issue / Change':   { Officer:'View', Manager:'Edit', Admin:'Approve', 'Super Admin':'Full', Client:'None' },
  'Team Management':         { Officer:'View', Manager:'View', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  'Communication':           { Officer:'Edit', Manager:'Edit', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  'Reports':                 { Officer:'View', Manager:'View', Admin:'View', 'Super Admin':'Full', Client:'None' },
  'Documents':               { Officer:'Edit', Manager:'Edit', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  'Client Portal':           { Officer:'None', Manager:'View', Admin:'Edit', 'Super Admin':'Full', Client:'Edit' },
  'Administration':          { Officer:'None', Manager:'None', Admin:'View', 'Super Admin':'Full', Client:'None' },
  'Budget':                   { Officer:'None', Manager:'None', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  // Incentives (Team Management -> Incentives): View = see the page (each person still only sees what the
  // incentive visibility rules allow), Edit = may confirm / approve / record closure certificates.
  'Incentives':              { Officer:'View', Manager:'Edit', Admin:'Edit', 'Super Admin':'Full', Client:'None' },
  // CRM: Super Admin only. Shown in the matrix for completeness but locked (the database restricts CRM data to Super Admin).
  'CRM':                     { Officer:'None', Manager:'None', Admin:'None', 'Super Admin':'Full', Client:'None' },
};
// Modules added after some accounts saved their matrix: if the saved matrix has no row for one, use the default row
// instead of treating it as None for everyone.
export const matrixRow = (admin: any, module: string) => admin?.matrix?.[module] || (module==='Incentives' || module==='CRM' ? DEFAULT_PERMISSION_MATRIX[module] : undefined) || {};
// Every module a per-account capability lookup needs, resolved from the SAME records Administration
// -> Users / -> Roles & Permissions edit: a Client-type login (see deriveRole) is looked up by the
// fixed 'Client' matrix column; everyone else by their designation's permission level. Missing/
// inactive accounts and unmapped designations resolve to 'None', never a guess.
export const capabilityFor = (module: string, email: string, admin: any): string => {
  const u = (admin?.users||[]).find((x:any)=>(x.email||'').toLowerCase()===(email||'').toLowerCase());
  if (!u || u.status!=='Active') return 'None';
  const col = u.type==='Client' ? 'Client' : (effectivePermissionLevel(u, admin) || null);
  if (!col) return 'None';
  return matrixRow(admin, module)[col] || 'None';
};
export const CAP_RANK: any = { 'None':0, 'View':1, 'Edit':2, 'Approve':3, 'Full':4 };
export const capAtLeast = (cap: string, min: string) => (CAP_RANK[cap] ?? 0) >= (CAP_RANK[min] ?? 0);

// Real staff accounts are added from Administration -> Users; nothing is pre-populated.
export const USERS_SEED: any = [];

// Blank company profile shape — filled in from Administration -> Company Settings. Locale-ish
// defaults (timezone/currency/fiscal year) are kept as sensible starting values, not fake facts.
export const DEFAULT_COMPANY_INFO: any = {
  legalName:'', displayName:'', gstin:'', cin:'', address:'', website:'', industry:'',
  founded:'', employeeCount:'', primaryContact:'', supportEmail:'', phone:'',
  timezone:'Asia/Kolkata (GMT+5:30)', currency:'INR (₹)', fiscalYearStart:'April',
};

// Account-wide subscription billing (Administration -> Billing). One subscription covers the
// whole Trace PMT account (every project/teammate together), not per-client-org -- there is no
// concept of multiple tenants being billed separately here. `plan` picks the pricing/cycle rules
// below; `billingDate` is the day the admin says the current cycle started (chosen once, then
// rolled forward automatically by "Payment Received" -- see billingAdvanceCycle); `cycleEnd` is
// computed from billingDate+plan and is what the read-only lock (isAccountLocked) and the two
// notification effects in App.tsx key off. `seats`/pricing are deliberately NOT stored here -- they
// are computed live from admin.users (billingSeatsUsed) and PLAN_PRICE_PER_SEAT so the number shown
// always matches the actual active-teammate count instead of drifting out of sync with a manually
// typed figure. reminderSentForCycleEnd/dueSentForCycleEnd are dedupe guards (mirrors the
// `already` check the Billing Due Soon effect uses) so the 10-day-out reminder and the overdue
// alert each fire once per cycle, not once per reload.
export const DEFAULT_BILLING_INFO: any = {
  plan:'', billingDate:'', cycleEnd:'', lastPaymentReceivedAt:'',
  paymentMethod:'', billingContact:'', invoices:[],
  reminderSentForCycleEnd:'', dueSentForCycleEnd:'',
};

// Rs./teammate: 6-Month and Annual are per-user-per-month rates (billed for the whole cycle up
// front); Forever is a one-time flat fee per user, not monthly -- see billingTotalDue.
export const PLAN_PRICE_PER_SEAT: any = { '6-Month': 800, 'Annual': 700, 'Forever': 3000 };
export const PLAN_MONTHS: any = { '6-Month': 6, 'Annual': 12 };
export const BILLING_PLANS = ['6-Month', 'Annual', 'Forever'];

export const addMonths = (iso: string, n: number) => {
  const d = new Date(iso);
  d.setMonth(d.getMonth() + n);
  return d.toISOString().slice(0, 10);
};

// Active, non-Client users -- the same "teammates" filter already used across Administration
// (Users tab seat counts, capacity planning, etc.), reused here so Billing's seat count is never
// typed by hand and can't drift from who's actually active on the account.
export const billingSeatsUsed = (admin: any) =>
  (admin?.users || []).filter((u: any) => u.type !== 'Client' && (!u.status || u.status === 'Active')).length;

export const billingPricePerSeat = (plan: string) => PLAN_PRICE_PER_SEAT[plan] || 0;

// What the current/next cycle costs in total -- seats x rate x months for the two recurring plans,
// a flat one-time seats x Rs.3,000 for Forever (clarified: per-user, not per-user-per-month).
export const billingTotalDue = (admin: any) => {
  const b = admin?.billing || DEFAULT_BILLING_INFO;
  const seats = billingSeatsUsed(admin);
  if (b.plan === 'Forever') return seats * PLAN_PRICE_PER_SEAT.Forever;
  if (b.plan === '6-Month' || b.plan === 'Annual') return seats * PLAN_PRICE_PER_SEAT[b.plan] * PLAN_MONTHS[b.plan];
  return 0;
};

// Forever has no renewal cycle -- once paid, it stays unlocked permanently, so this returns '' for
// it (nothing to count down to). 6-Month/Annual roll cycleEnd forward from billingDate by their
// term length.
export const billingCycleEnd = (billingDate: string, plan: string) => {
  if (!billingDate || !PLAN_MONTHS[plan]) return '';
  return addMonths(billingDate, PLAN_MONTHS[plan]);
};

// The single source of truth for the read-only lock (see App.tsx's wrapSetter/useDebouncedSync --
// every project-data mutation is gated on this): locked only once a plan has actually been
// configured AND its cycle has actually lapsed unpaid. An unconfigured account (b.plan==='', the
// state every existing account starts in until a Super Admin sets this up) is never locked, so
// shipping this feature doesn't retroactively lock anyone out. Forever is never locked again once
// paid once (lastPaymentReceivedAt set) since it has no cycleEnd to lapse.
export const isAccountLocked = (admin: any): boolean => {
  const b = admin?.billing || DEFAULT_BILLING_INFO;
  if (!b.plan || !b.billingDate) return false;
  if (b.plan === 'Forever') return !b.lastPaymentReceivedAt;
  if (!b.cycleEnd) return false;
  return daysLeft(b.cycleEnd) < 0;
};

export const billingDaysToCycleEnd = (admin: any): number | null => {
  const b = admin?.billing || DEFAULT_BILLING_INFO;
  if (!b.cycleEnd) return null;
  return daysLeft(b.cycleEnd);
};

// True on the day the cycle enters its last-10-days window (and every day after, until paid) and
// this cycle's reminder hasn't gone out yet -- App.tsx's effect fires the notification once then
// stamps reminderSentForCycleEnd so it never re-fires for this same cycleEnd.
export const billingNeedsReminder = (admin: any): boolean => {
  const b = admin?.billing || DEFAULT_BILLING_INFO;
  if (!b.plan || !b.cycleEnd || b.reminderSentForCycleEnd === b.cycleEnd) return false;
  const d = daysLeft(b.cycleEnd);
  return d <= 10;
};

// True once the cycle has actually lapsed unpaid and this cycle's overdue alert hasn't fired yet --
// deliberately a separate guard/notification from the 10-day reminder above (user asked for "a
// separate notification regarding payment due").
export const billingIsOverdueUnsent = (admin: any): boolean => {
  const b = admin?.billing || DEFAULT_BILLING_INFO;
  if (!b.plan || !b.cycleEnd || b.dueSentForCycleEnd === b.cycleEnd) return false;
  return daysLeft(b.cycleEnd) < 0;
};

// "Payment Received" -- advances the account to its next cycle (or, for Forever, just marks the
// one-time fee paid) and resets the dedupe guards so the new cycle's own reminder/overdue alerts
// can fire in their turn. Rolls forward from the *old* cycleEnd (not from today) so a late payment
// doesn't shrink the next cycle -- same reasoning as Billing Due Soon's recurring due date.
export const billingAdvanceCycle = (b: any) => {
  const now = new Date().toISOString();
  if (b.plan === 'Forever') return { ...b, lastPaymentReceivedAt: now };
  const nextStart = b.cycleEnd || b.billingDate || TODAY_ISO;
  const cycleEnd = billingCycleEnd(nextStart, b.plan);
  return { ...b, billingDate: nextStart, cycleEnd, lastPaymentReceivedAt: now, reminderSentForCycleEnd: '', dueSentForCycleEnd: '' };
};

export const DEFAULT_NOTIFICATION_SETTINGS: any = {
  categories: [
    { key:'deliverableDue',       label:'Deliverable due / overdue reminders',      email:true,  inApp:true  },
    { key:'approvalRequests',     label:'Approval requests (PM / Head / Client)',   email:true,  inApp:true  },
    { key:'riskAlerts',           label:'High-impact risk & issue alerts',          email:true,  inApp:true  },
    { key:'billingReminders',     label:'Billing due date reminders',              email:true,  inApp:false },
    { key:'calendarReminders',    label:'Calendar meeting / visit reminders',       email:false, inApp:true  },
    { key:'weeklyDigest',         label:'Weekly portfolio digest',                 email:true,  inApp:false },
    { key:'clientPortalActivity', label:'Client Portal sign-off activity',          email:true,  inApp:true  },
  ],
};

// ---- Notification rules (Administration -> Notifications) ----
// One row per notification `type` the app raises. Each has its own In-app / Push / Email switches for
// Teammates and for Clients. In-app is enforced when a person's bell is built (App.tsx), Push and Email
// by the send-push edge function (supabase/functions/send-push, which carries a copy of these defaults --
// keep the two in step). A type with no saved rule uses the defaults below; an unknown type is never dropped.
export type NotifGroup = 'teammates' | 'clients';
export type NotifChannel = 'inApp' | 'push' | 'email';
export type NotifFlags = { inApp: boolean; push: boolean; email: boolean };
export interface NotifEvent { group: string; key: string; label: string; hint: string; clients: boolean; defaults: Record<NotifGroup, NotifFlags>; }
const nf = (a: number[]): NotifFlags => ({ inApp: !!a[0], push: !!a[1], email: !!a[2] });
const nev = (group: string, key: string, label: string, hint: string, t: number[], c?: number[]): NotifEvent =>
  ({ group, key, label, hint, clients: !!c, defaults: { teammates: nf(t), clients: nf(c || [1, 0, 0]) } });
export const NOTIFICATION_EVENTS: NotifEvent[] = [
  nev("Delivery progress", "Status Update", "Status changes", "A phase, milestone or sub task changes status", [1, 1, 0], [1, 1, 0]),
  nev("Delivery progress", "Sub Task Completed", "Sub task completed", "A sub task is approved and completed", [1, 1, 0], [1, 0, 0]),
  nev("Delivery progress", "Milestone Completed", "Milestone completed", "A milestone is approved and completed", [1, 1, 1], [1, 1, 0]),
  nev("Delivery progress", "Phase Completed", "Phase completed", "A phase is confirmed complete", [1, 1, 1], [1, 1, 0]),
  nev("Delivery progress", "Pending Review", "Waiting for approval", "An item is sent up for review or sign-off", [1, 1, 1], [1, 1, 0]),
  nev("Delivery progress", "Remark Added", "Remarks added", "Someone adds a remark on a milestone or sub task", [1, 1, 0], [1, 1, 0]),
  nev("Delivery progress", "Carry Forwarded", "Carried forward", "A milestone or sub task is carried forward to a new date", [1, 1, 1], [1, 1, 0]),
  nev("Delivery progress", "Implemented", "Marked Implemented", "An item is marked Implemented and goes to the client for sign-off", [1, 1, 1], [1, 1, 0]),
  nev("Client sign-off", "Client Requested Changes", "Client requested changes", "A client asks for changes on an item", [1, 1, 1], [1, 0, 0]),
  nev("Client sign-off", "Client Remark", "Client remarks", "A client posts a remark", [1, 1, 1], [1, 0, 0]),
  nev("Issues and risks", "Issue Raised", "Issue raised", "A new issue is raised", [1, 1, 1], [1, 1, 0]),
  nev("Issues and risks", "Issue Assigned", "Issue assigned", "An issue is assigned to someone", [1, 1, 1]),
  nev("Issues and risks", "Issue Tagged", "Tagged on an issue", "Someone is tagged on an issue", [1, 1, 0]),
  nev("Issues and risks", "Issue Pending Sign-off", "Issue waiting for sign-off", "An issue is resolved and needs sign-off", [1, 1, 1], [1, 1, 0]),
  nev("Issues and risks", "Issue Resolved", "Issue resolved", "An issue is signed off as Resolved", [1, 1, 0], [1, 0, 0]),
  nev("Issues and risks", "Issue Closed", "Issue closed", "An issue is signed off as Closed", [1, 1, 0], [1, 0, 0]),
  nev("Issues and risks", "Risk Support Assigned", "Risk support assigned", "Someone is tagged as Supporting By on a risk", [1, 1, 1]),
  nev("Calendar and Ping", "Calendar Reminder", "Calendar reminders", "A meeting, task or visit is scheduled", [1, 1, 0], [1, 1, 0]),
  nev("Calendar and Ping", "Calendar Cancelled", "Calendar cancellations", "A scheduled event is cancelled", [1, 1, 1], [1, 1, 0]),
  nev("Calendar and Ping", "Mentioned", "Mentioned in Ping", "Someone @mentions a person in Ping", [1, 1, 1]),
  nev("Project governance", "Project Termination Request", "Termination requested", "A project termination is requested (Admins)", [1, 1, 1]),
  nev("Project governance", "Project Terminated", "Project terminated", "A project is terminated", [1, 1, 1]),
  nev("Project governance", "Project Termination Rejected", "Termination rejected", "A termination request is rejected", [1, 1, 0]),
  nev("Billing and subscription", "Billing Due Soon", "Billing due", "A project billing date is close or overdue (Admins)", [1, 1, 1]),
  nev("Billing and subscription", "Subscription Renewal Reminder", "Subscription renewal", "The subscription is due for renewal (Admins)", [1, 1, 1]),
  nev("Billing and subscription", "Subscription Payment Overdue", "Subscription payment overdue", "The subscription payment is overdue (Admins)", [1, 1, 1]),
  nev("CRM", "CRM Event", "Tagged in a CRM calendar event", "A Super Admin adds you to a CRM calendar event (follow-up, meeting)", [1, 1, 0]),
  nev("CRM", "CRM Event RSVP", "CRM event reply", "Someone you share a CRM calendar event with answers Yes, No or Maybe", [1, 0, 0]),
  nev("CRM", "CRM Event Confirm", "Confirm a CRM meeting", "A meeting you created has reached its end time: confirm it was completed, cancelled or rescheduled", [1, 0, 0]),
  nev("CRM", "CRM Event Reminder", "CRM event reminder", "A reminder the day before and on the day of a CRM calendar event you were tagged in. In-app and the first-open pop-up only", [1, 0, 0]),
];
export const notifSetting = (admin: any, type: string, group: NotifGroup, channel: NotifChannel): boolean => {
  const saved = admin?.notifications?.events?.[type]?.[group]?.[channel];
  if (typeof saved === 'boolean') return saved;
  const d = NOTIFICATION_EVENTS.find((e) => e.key === type);
  return d ? d.defaults[group][channel] : channel !== 'email';
};

export const DEFAULT_ADMIN_EXTRAS: any = {
  branches: [],
  holidays: [],
  workingDays: { Mon:true, Tue:true, Wed:true, Thu:true, Fri:true, Sat:false, Sun:false, start:'09:30', end:'18:30' },
  templates: {
    'Project Templates': [],
    'Phase Templates': [],
    'Deliverable Templates': [],
    'Email Templates': [],
  },
  integrations: [],
  lastBackup: '',
  auditLogs: [],
};

// Team Productivity Settings (Administration -> Team Productivity): per-teammate benchmarks, keyed
// by their Administration -> Users record id (stable even if the person's name is later edited).
// Missing keys/fields all default via PRODUCTIVITY_METRICS below, not undefined, so a teammate with
// no benchmark set yet just shows the default instead of breaking the Team Management table.
// Redefined 2026-08-31 to the three aspects the user asked Team Productivity to measure instead of
// the old No. of Projects/Team Size/Billing Target/On Site Visits set (all-time totals that didn't
// really speak to productivity) -- see Team.tsx's productivityFor for how each actual is computed.
export const PRODUCTIVITY_METRICS = [
  { key:'onTimeDelivery',       label:'On-Time Deliverable Completion %', unit:'' },
  { key:'concurrentProjects',   label:'Projects Handling at a Time',      unit:'' },
  { key:'onTimeClientSignoff',  label:'On-Time Client Sign-off %',        unit:'' },
];
export const DEFAULT_PRODUCTIVITY_BENCHMARK: any = { onTimeDelivery:90, concurrentProjects:2, onTimeClientSignoff:90 };
// Live team roster (Team Management) -- derived entirely from Administration -> Users + real project
// assignments, not a separately-maintained list. Replaces the old manually-added `team` Supabase table:
// previously a person could exist in Administration -> Users but be invisible to Project Master's team
// picker, Calendar's assignee roster, Dashboard's utilization KPIs and every Team Report until someone
// remembered to click "Add Team Member" here too. Every non-Client user is now automatically "on the
// team" -- add/remove happens in Administration -> Users, nowhere else.
// Utilization/Availability are computed live (same weighted-concurrent-project logic Team.tsx's
// productivityFor already used for "Projects Handling at a Time"), expressed as a percentage of each
// person's own Team Productivity ideal (Administration -> Team Productivity, default 2 concurrent
// projects) instead of hand-typed numbers. Department and Weekly Capacity aren't derivable from
// project data, so they stay editable -- now stored on the Users record itself (see UsersPanel in
// Administration.tsx) rather than duplicated in a second table.
// Utilization bands -- ONE definition used everywhere (Team Management, Reports, Dashboard, insights):
//   Low below 90%  ·  Healthy 90-100%  ·  Busy above 100% up to 110%  ·  Overloaded above 110%.
// Who may appear in ANY performance / productivity / utilization figure: active, PMS department, and not L1.
// (The roster itself stays complete -- pickers, calendar etc. still list everyone; only measurements use this.)
export const isPerfTracked = (m: any) => (!m.status || m.status === 'Active') && /^pms$/i.test(String(m.dept || '').trim()) && String(m.level || '').trim().toUpperCase() !== 'L1';
export const UTIL_BENCH = { healthyFrom: 90, busyFrom: 100, overloadedFrom: 110 };
export const utilBand = (u: number): 'low' | 'healthy' | 'busy' | 'overloaded' => u > UTIL_BENCH.overloadedFrom ? 'overloaded' : u > UTIL_BENCH.busyFrom ? 'busy' : u >= UTIL_BENCH.healthyFrom ? 'healthy' : 'low';
export const UTIL_BAND_META: any = {
  low:        { label: 'Low',        dot: 'bg-sky-500',     bar: 'bg-sky-500',     badge: 'bg-sky-100 text-sky-700',         text: 'text-sky-600' },
  healthy:    { label: 'Healthy',    dot: 'bg-emerald-500', bar: 'bg-emerald-500', badge: 'bg-emerald-100 text-emerald-700', text: 'text-emerald-600' },
  busy:       { label: 'Busy',       dot: 'bg-amber-500',   bar: 'bg-amber-500',   badge: 'bg-amber-100 text-amber-700',     text: 'text-amber-600' },
  overloaded: { label: 'Overloaded', dot: 'bg-red-500',     bar: 'bg-red-500',     badge: 'bg-red-100 text-red-700',         text: 'text-red-600' },
};
export const utilBarClass = (u: number) => UTIL_BAND_META[utilBand(u)].bar;
export const computeTeamRoster = (admin: any, projects: any[], tree: any, categories: any[]): any[] => {
  return (admin?.users || []).filter((u: any) => u.type !== 'Client').map((u: any) => {
    const activeProjects = (projects || []).filter((p: any) => p.status === 'In Progress' && (p.team || []).some((t: any) => t.name === u.name));
    const concurrentProjects = activeProjects.reduce((a: number, p: any) => a + projectWeight(p, categories), 0);
    const bench = { ...DEFAULT_PRODUCTIVITY_BENCHMARK, ...((admin.productivity || {})[u.id] || {}) };
    const ideal = bench.concurrentProjects || DEFAULT_PRODUCTIVITY_BENCHMARK.concurrentProjects;
    const util = ideal > 0 ? Math.min(150, Math.round((concurrentProjects / ideal) * 100)) : (concurrentProjects > 0 ? 100 : 0);
    const avail = Math.max(0, 100 - util);
    return {
      id: u.id,
      name: u.name,
      role: u.designation || '',
      dept: u.dept || '',
      capacity: u.capacity || '40h/wk',
      level: u.level || designationHierarchyLevel(u.designation, admin) || '',
      util,
      avail: avail + '%',
      activeProjectCount: activeProjects.length,
      // Carried through so consumers (Team Management) can tell a Suspended/Pending account apart
      // from an Active one -- this roster itself stays complete (every non-Client user, any status)
      // since Project Master's team picker, Calendar's assignee list etc. all read it too and
      // shouldn't lose someone just because Team.tsx wants to hide them from its own view.
      status: u.status || 'Active',
    };
  });
};
// Incentive rules (Administration -> Incentive Settings, consumed by src/incentives.ts + Team -> Incentives).
//  pm:        eligible once the project is Completed, every deliverable is delivered and a closure certificate is
//             recorded; amount = ratePerMonth x months the project's billing was received; due certificate date + payoutDays.
//  associate: amount = ratePerProject x projects handled in the month, counting only projects whose deliverables are at
//             least minCompletionPct complete; paid on/before payByDay of the following month; PM confirms, Strategic Lead approves.
//  head:      pct % of the month's collections received within windowDays of their due date; later collections earn
//             lateFactor x pct; only if at least minCollectionPct % of what fell due that month was collected that month.
export const DEFAULT_INCENTIVE_SETTINGS: any = {
  // ratePerMonth = the default rate; rateByCategory['A'] etc. override it for projects of that Project Master category.
  pm: { ratePerMonth: 0, rateByCategory: {}, payoutDays: 30, windowDays: 7, lateFactor: 0.5 },
  associate: { ratePerProject: 0, minCompletionPct: 80, payByDay: 5 },
  head: { pct: 1.5, windowDays: 7, lateFactor: 0.5, minCollectionPct: 90 },
};
export const DEFAULT_ADMIN_DATA: any = {
  designations: DEFAULT_DESIGNATIONS,
  designationLevel: DEFAULT_DESIGNATION_LEVEL,
  designationHierarchyLevel: DEFAULT_HIERARCHY_LEVEL,
  matrix: DEFAULT_PERMISSION_MATRIX,
  users: USERS_SEED,
  company: DEFAULT_COMPANY_INFO,
  billing: DEFAULT_BILLING_INFO,
  notifications: DEFAULT_NOTIFICATION_SETTINGS,
  extras: DEFAULT_ADMIN_EXTRAS,
  productivity: {},
  // Administration -> Flash Messages (Super Admin only) -- {id, text, createdBy, createdAt, active}.
  // See pendingFlashMessages/isSuperAdmin below.
  flashMessages: [],
  // Governance -> Budget: admin/super-admin-entered monthly Target, keyed 'YYYY-MM' -> number.
  // Collection (Actual) is never stored here -- it's always computed live from invoices, same as
  // every other revenue figure in the app (see monthCollectionAllProjects above).
  // Administration -> Incentive Settings. Rates are INDICATIVE placeholders (0 = not set yet); see src/incentives.ts.
  incentiveSettings: DEFAULT_INCENTIVE_SETTINGS,
  budgetTargets: {},
  // Administration -> Roles & Permissions -> Clients' Feedback access: per-account overrides of the
  // level defaults, keyed by lowercase email -> { view, comment, edit }. See feedbackCapsFor below.
  // Each feedback record itself lives in its own admin_data row, keyed 'cf:<projectId>:<feeDueDate>'.
  feedbackAccess: {},
  // Editable question set for Clients' Feedback (sections -> questions, each with a stable id). null = built-in defaults.
  feedbackQuestions: null,
};
// Single context for the whole Administration area — the live object is loaded from Supabase
// (db.loadAll -> App.tsx), with DEFAULT_ADMIN_DATA used only to fill in any key that has no row yet.
export const AdminDataContext = React.createContext<any>({ admin: DEFAULT_ADMIN_DATA, patchAdmin: ()=>{} });

/* ============================ HELPERS ============================ */
// Was a simple in-process counter starting at 1000 every page load — fine when all state was
// per-tab in-memory mock data, but now that new rows persist to a shared Supabase database, two
// browser sessions creating a record at the same time would generate the same id and collide on
// insert. Mixes in time + a random suffix to keep ids short and readable while avoiding that.
let _uid = 0;
export const uid = (p) => (p||'ID') + '-' + Date.now().toString(36) + (++_uid).toString(36) + Math.random().toString(36).slice(2, 5);
export const statusColor = (s) => ({
  'Completed':'bg-emerald-100 text-emerald-700','In Progress':'bg-blue-100 text-blue-700',
  'In Review':'bg-amber-100 text-amber-700','Planned':'bg-slate-100 text-slate-600',
  'At Risk':'bg-red-100 text-red-700','Not Started':'bg-slate-100 text-slate-500',
  'Open':'bg-red-100 text-red-700','Pending':'bg-amber-100 text-amber-700',
  'Approved':'bg-emerald-100 text-emerald-700','Mitigated':'bg-emerald-100 text-emerald-700',
  'On Hold':'bg-orange-100 text-orange-700','Waiting Review':'bg-amber-100 text-amber-700',
  'Client Review':'bg-purple-100 text-purple-700','NA':'bg-slate-100 text-slate-400',
  'PM Verification':'bg-amber-100 text-amber-700','Head Review':'bg-indigo-100 text-indigo-700',
  'Under Review':'bg-amber-100 text-amber-700','Rework':'bg-orange-100 text-orange-700',
  'Rejected':'bg-red-100 text-red-700','In Progress ':'bg-blue-100 text-blue-700',
  'Delayed':'bg-orange-100 text-orange-700','Terminated':'bg-red-100 text-red-700',
  'Yet to Start':'bg-slate-100 text-slate-500','Dropped':'bg-rose-100 text-rose-700',
  'Implemented':'bg-violet-600 text-white','Carry Forwarded':'bg-sky-100 text-sky-700',
  'Resolved':'bg-emerald-100 text-emerald-700','Closed':'bg-slate-200 text-slate-600',
  'Pending Sign-off':'bg-amber-100 text-amber-700',
}[s] || 'bg-slate-100 text-slate-600');

export const priorityColor = (p) => ({ 'High':'text-red-600','Medium':'text-amber-600','Low':'text-emerald-600','Normal':'text-emerald-600' }[p] || 'text-slate-600');

export const Badge = ({children, cls}: any) => <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls||'bg-slate-100 text-slate-600'}`}>{children}</span>;
export const Card = ({children, className, ...rest}: any) => <div className={`bento bg-white rounded-xl border border-slate-200 ${className||''}`} {...rest}>{children}</div>;
export const SectionTitle = ({children, sub}: any) => <div className="mb-4"><h2 className="text-xl font-semibold text-slate-800">{children}</h2>{sub && <p className="text-sm text-slate-500 mt-0.5">{sub}</p>}</div>;
// scope="col" is the one-line fix that lets a screen reader announce "Description, column" (etc.)
// when it lands on an editable cell in that column instead of just "edit text" with no context --
// benefits every table in the app that uses S.Th (nearly all of them) in a single place, rather than
// hand-adding an aria-label to every individual inline-editable input (Changes.tsx, Team.tsx, etc.).
export const Th = ({children}: any) => <th scope="col" className="text-left px-3 py-2 font-medium text-slate-500 text-xs uppercase tracking-wide">{children}</th>;
export const Td = ({children, className}: any) => <td className={`px-3 py-2.5 text-slate-700 ${className||''}`}>{children}</td>;

/* ============================ MONOCHROME LINE ICONS ============================ */
export const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  projects: '<path d="M3 7a2 2 0 0 1 2-2h3.5l2 2H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
  structure: '<rect x="9" y="3" width="6" height="4" rx="1"/><rect x="3" y="17" width="6" height="4" rx="1"/><rect x="15" y="17" width="6" height="4" rx="1"/><path d="M12 7v7"/><path d="M6 14h12"/><path d="M6 14v3"/><path d="M18 14v3"/>',
  phases: '<path d="M12 3 21 8l-9 5-9-5 9-5Z"/><path d="M3 12l9 5 9-5"/><path d="M3 16l9 5 9-5"/>',
  deliverables: '<path d="M21 8 12 3 3 8v8l9 5 9-5V8Z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  tasks: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 12l3 3 5-5"/>',
  subtasks: '<path d="M6 4v8a3 3 0 0 0 3 3h9"/><path d="M15 12l3 3-3 3"/>',
  implementation: '<circle cx="12" cy="12" r="9"/><path d="M10 8l6 4-6 4V8Z"/>',
  kanban: '<rect x="3" y="4" width="4.5" height="16" rx="1"/><rect x="9.75" y="4" width="4.5" height="11" rx="1"/><rect x="16.5" y="4" width="4.5" height="14" rx="1"/>',
  gantt: '<path d="M3 6h8"/><path d="M8 12h10"/><path d="M5 18h9"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/>',
  approvals: '<path d="M14 4l6 6L9 21H3v-6L14 4Z"/><path d="M12.5 5.5l4 4"/>',
  documents: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6M8 14h8M8 17h6"/>',
  collaboration: '<path d="M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-5.3A8 8 0 1 1 21 12Z"/>',
  risks: '<path d="M12 4 2 20h20L12 4Z"/><path d="M12 10v4M12 17v.4"/>',
  issues: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 8v4M12 15v.4"/>',
  feedback: '<path d="M4 5h16v11H9l-5 4V5Z"/><path d="M8.5 10h7M8.5 13h4"/>',
  changes: '<path d="M20 11a8 8 0 0 0-14-4M4 6v4h4"/><path d="M4 13a8 8 0 0 0 14 4M20 18v-4h-4"/>',
  budget: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="0.6"/>',
  financials: '<circle cx="12" cy="12" r="9"/><path d="M15 9.2a3 3 0 0 0-3-1.4c-1.6 0-3 .9-3 2.1 0 2.7 6 1.3 6 4 0 1.2-1.3 2.1-3 2.1a3 3 0 0 1-3-1.4M12 6.4v11"/>',
  team: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M16 5.5a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4.5-5.8"/>',
  portal: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18Z"/>',
  notifications: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8Z"/><path d="M10.5 20a2 2 0 0 0 3 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.4-4.4"/>',
  reports: '<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M8 16v-3M12 16V9M16 16v-5"/>',
  admin: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  logo: '<path d="M12 3l8.5 4.9v8.2L12 21l-8.5-4.9V7.9L12 3Z"/><circle cx="12" cy="12" r="3.2"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  edit: '<path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M13.5 8l3 3"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/><path d="M6 7l1 13a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8l1-13"/><path d="M10 11v6M14 11v6"/>',
  alert: '<path d="M12 4 2 20h20L12 4Z"/><path d="M12 10v4M12 17v.4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  message: '<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.6-.7L3 21l1.9-4.3a8.4 8.4 0 0 1-.9-3.8 8.4 8.4 0 0 1 8.9-8.4 8.5 8.5 0 0 1 8.1 6.5Z"/><path d="M8 11h8M8 14.2h5"/>',
  communication: '<path d="M21 11.5a8.4 8.4 0 0 1-8.9 8.4 9 9 0 0 1-3.6-.7L3 21l1.9-4.3a8.4 8.4 0 0 1-.9-3.8 8.4 8.4 0 0 1 8.9-8.4 8.5 8.5 0 0 1 8.1 6.5Z"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><path d="M12 19v3"/><path d="M8 22h8"/>',
  send: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4M4 6v4h4"/><path d="M4 13a8 8 0 0 0 14 4M20 18v-4h-4"/>',
  download: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  rocket: '<path d="M12 2c3 1.5 5 4.8 5 9 0 2-.5 3.7-1.3 5L12 20l-3.7-4c-.8-1.3-1.3-3-1.3-5 0-4.2 2-7.5 5-9Z"/><circle cx="12" cy="10" r="1.8"/><path d="M8 17l-2.5 2.5M16 17l2.5 2.5"/>',
  crmdash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  crmleads: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><path d="M18 8v6M15 11h6"/>',
  crmopps: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  crmcontacts: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 17c.8-2 2.5-3 4.5-3s3.7 1 4.5 3"/>',
  crmclients: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-4h4v4"/>',
  crmproposals: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  crmmous: '<path d="M6 3h8l4 4v14H6z"/><path d="M9 15l2 2 4-4"/>',
  crmcalendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  staffdashboard: '<rect x="3" y="3" width="8" height="10" rx="1.5"/><rect x="13" y="3" width="8" height="6" rx="1.5"/><rect x="13" y="11" width="8" height="10" rx="1.5"/><rect x="3" y="15" width="8" height="6" rx="1.5"/>',
  staffreports: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  staffworksummary: '<path d="M5 4h14v16H5z"/><path d="M8.5 9l1.5 1.5L13 7.5M8.5 15l1.5 1.5 3-3M15 10h1.5M15 16h1.5"/>',
  staffreport: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6M10 8h2"/>',
  staffclients: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.3"/><path d="M17 14.2c2.3.3 4 2.3 4 4.8"/>',
  staffhiring: '<circle cx="10" cy="8" r="3.2"/><path d="M4 20c0-3.4 2.7-6 6-6s6 2.6 6 6"/><path d="M19 6v6M16 9h6"/>',
  staffdeployment: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 4v16M13 13h5M13 16h3"/>',
  staffvisits: '<path d="M12 21s6-5.7 6-11a6 6 0 0 0-12 0c0 5.3 6 11 6 11Z"/><path d="M9.5 10l1.8 1.8L15 8.2"/>',
  staffpayrolls: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5v.01M17.5 14.5v.01"/>',
  staffbilling: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  staffonboarding: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6"/><path d="M9 16l1.5 1.5L14 14"/>',
  mywork: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h4"/>',
  checkcircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/>',
  note: '<path d="M6 3h9l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z"/><path d="M8 12h8M8 16h5M8 8h3"/>',
  puzzle: '<path d="M9 4.5a1.8 1.8 0 0 1 3.6 0V6h2.4a1.5 1.5 0 0 1 1.5 1.5v2.4a1.8 1.8 0 1 1 0 3.6v2.4a1.5 1.5 0 0 1-1.5 1.5h-2.4a1.8 1.8 0 1 0-3.6 0H6.5A1.5 1.5 0 0 1 5 15.9v-2.4a1.8 1.8 0 0 0 0-3.6V7.5A1.5 1.5 0 0 1 6.5 6H9V4.5Z"/>',
  flame: '<path d="M12 21a6.5 6.5 0 0 0 6.5-6.5c0-3-2-4.8-3.2-7.3-.6 1.6-1.4 2.4-2.3 2.4-1.5 0-1.8-2.3-1.3-4.6-2.8 1.7-5.7 5-5.7 9.5A6.5 6.5 0 0 0 12 21Z"/>',
  sparkle: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><path d="M12 8a4 4 0 0 0 4 4 4 4 0 0 0-4 4 4 4 0 0 0-4-4 4 4 0 0 0 4-4Z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  pin: '<path d="M12 21s6-5.7 6-11a6 6 0 0 0-12 0c0 5.3 6 11 6 11Z"/><circle cx="12" cy="10" r="2.2"/>',
  filepdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6"/><path d="M7.5 18v-4h1.2a1.2 1.2 0 1 1 0 2.4H7.5M11.3 18v-4h1a1.4 1.4 0 0 1 0 4h-1ZM15.5 18v-4h2M15.5 16.2h1.6"/>',
  fileword: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6"/><path d="M7 14l1.2 4L9.7 14l1.5 4 1.2-4"/>',
  fileexcel: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6"/><path d="M8 14l4 4m0-4l-4 4"/>',
  fileimage: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z"/><path d="M14 3v6h6"/><circle cx="9.5" cy="13.5" r="1.2"/><path d="M7 18l2.8-3 2 2 2.2-2.5L17 18"/>',
  attachment: '<path d="M8 12.5l6-6a3 3 0 0 1 4.2 4.2l-8 8a5 5 0 0 1-7-7l7.5-7.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  grid: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  building: '<rect x="4" y="3" width="12" height="18" rx="1"/><path d="M8 7h4M8 11h4M8 15h4"/><path d="M16 10h4v11h-4"/>',
  creditcard: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9.5h18"/><path d="M6.5 15h4"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.5-3 8-7 9.5-4-1.5-7-5-7-9.5V6l7-3Z"/><path d="M9 12l2 2 4-4"/>',
  userplus: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M18 8v6M15 11h6"/>',
  userminus: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20a6 6 0 0 1 12 0"/><path d="M15 11h6"/>',
  briefcase: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.2"/><circle cx="12" cy="12" r="0.6"/>',
  trend: '<path d="M4 16l5-5 4 4 7-8"/><path d="M15 6h5v5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.4M12 19.1v2.4M4.6 4.6l1.7 1.7M17.7 17.7l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.6 19.4l1.7-1.7M17.7 6.3l1.7-1.7"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/>',
  library: '<path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="M16.5 4.6 20.2 5.7 16 20l-3.7-1.1Z"/>',
  doclibrary: '<path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="M16.5 4.6 20.2 5.7 16 20l-3.7-1.1Z"/>',
  monthlyplan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9h18M8 3v4M16 3v4"/><path d="M8 15l2 2 4-4"/>',
  onsites: '<path d="M12 21s6-5.7 6-11a6 6 0 0 0-12 0c0 5.3 6 11 6 11Z"/><circle cx="12" cy="10" r="2.2"/>',
  eye: '<path d="M1 12S5 4 12 4s11 8 11 8-4 8-11 8S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a20.29 20.29 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a20.29 20.29 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><path d="M1 1l22 22"/>',
};
export const Icon = ({name, className}: any) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    className={className||'w-[18px] h-[18px]'} dangerouslySetInnerHTML={{__html: ICON_PATHS[name]||''}} />
);

/* ============================ NAV STRUCTURE ============================ */
export const NAV = [
  { group:'Overview', items:[
    { id:'mywork', label:'My Work' },
  ]},
  // CRM: Super Admin only (hidden for everyone else in App.tsx, routes guarded there too).
  { group:'CRM', items:[
    { id:'crmdash', label:'CRM Dashboard' },
    { id:'crmleads', label:'Leads' },
    { id:'crmopps', label:'Opportunities' },
    { id:'crmcontacts', label:'Contacts' },
    { id:'crmclients', label:'Clients' },
    { id:'crmproposals', label:'Proposals' },
    { id:'crmmous', label:'MoU' },
    { id:'crmcalendar', label:'CRM Calendar' },
  ]},
  { group:'PMS', items:[
    { id:'dashboard', label:'Dashboard' },
    { id:'projects', label:'Project Master' },
    { id:'structure', label:'Project Structure' },
    { id:'phases', label:'Phase Management' },
    { id:'monthlyplan', label:'Monthly Plan' },
    { id:'deliverables', label:'Deliverables' },
    { id:'implementation', label:'Implementation Tracker' },
    { id:'gantt', label:'Gantt Chart' },
    { id:'calendar', label:'Calendar' },
    { id:'onsites', label:'Onsites' },
    { id:'approvals', label:'Client Approval' },
    { id:'portal', label:'Client Portal' },
    { id:'documents', label:'Document Mgmt' },
    { id:'doclibrary', label:'Document Library' },
    { id:'risks', label:'Risk Management' },
    { id:'issues', label:'Issue Management' },
    { id:'feedback', label:"Clients' Feedback" },
    { id:'changes', label:'Change Requests' },
    { id:'budget', label:'Budget' },
    { id:'reports', label:'Reports' },
  ]},
  { group:'Staffing', items:[
    { id:'staffdashboard', label:'Dashboard' },
    { id:'staffclients', label:'Clients' },
    { id:'staffonboarding', label:'Onboarding' },
    { id:'staffhiring', label:'Opening & Hiring' },
    { id:'staffdeployment', label:'Deployment' },
    { id:'staffvisits', label:'Visit Schedules' },
    { id:'staffpayrolls', label:'Payrolls' },
    { id:'staffbilling', label:'Billing & Receipts' },
    { id:'staffreport', label:'Client Report' },
    { id:'staffworksummary', label:'Work Summary' },
    { id:'staffreports', label:'Reports' },
  ]},
  { group:'Collaboration', items:[
    { id:'communication', label:'Ping' },
  ]},
  { group:'People', items:[
    { id:'team', label:'Team Management' },
  ]},
  { group:'System', items:[
    { id:'admin', label:'Administration' },
  ]},
];

// Sidebar/route nav for a Client-type account (see deriveRole above) — deliberately just these two
// items. App.tsx (Shell) swaps to this list instead of NAV, and its route table restricts a client
// to exactly these paths, so there's no way to reach anything else by URL either.
// Sidebar/route nav for a Client-type account (see deriveRole above). Monthly Plan and Calendar
// were added 2026-08-31, scoped to just the one project a client is tagged to (myProfile.project)
// -- Monthly Plan is inherently view-only for a client (canEdit there requires project-team
// membership, which a client never has) and Calendar is explicitly made read-only for clients in
// Calendar.tsx (canEditCalendar). App.tsx (Shell) swaps to this list instead of NAV, and its route
// table restricts a client to exactly these paths, so there's no way to reach anything else by URL.
export const CLIENT_NAV = [
  { group:'Client', items:[
    { id:'portal', label:'Client Portal' },
    { id:'structure', label:'Project Structure' },
    { id:'monthlyplan', label:'Monthly Plan' },
    { id:'calendar', label:'Calendar' },
    { id:'implementation', label:'Implementation Tracker' },
  ]},
];

// Mobile sidebar/route restriction for STAFF accounts (Admin/Super Admin/Manager/Officer) -- the
// desktop-oriented screens (Gantt, big data tables, Reports, Administration, etc.) aren't usable on
// a phone-width screen, so a signed-in staff account viewing on mobile (App.tsx's isMobile check,
// window width < MOBILE_BREAKPOINT_PX) gets swapped to just this short list instead of the full NAV,
// same pattern as CLIENT_NAV above. The matching route guard in App.tsx (Shell's mobile redirect
// effect) enforces this for direct/typed URLs too, not just the sidebar. Client accounts are
// unaffected -- CLIENT_NAV above is already a short, mobile-reasonable list on its own.
export const MOBILE_BREAKPOINT_PX = 768;
export const MOBILE_NAV = [
  { group:'Mobile', items:[
    { id:'dashboard', label:'Dashboard' },
    // 2026-09-23, per COO request: started as 'Client Approval', swapped to 'Monthly Plan', then
    // swapped again to 'Project Structure' -- whichever of these isn't pinned here is still
    // reachable from the full sidebar on a wider/landscape screen, just not in this tab bar.
    { id:'structure', label:'Project Structure' },
    { id:'communication', label:'Ping' },
    { id:'calendar', label:'Calendar' },
  ]},
];
// Super Admin gets a 5th tab, Budget, appended (2026-09-23 request) -- Budget is a Super-Admin-only
// concern day to day, so it's not worth a slot in every staff account's bar, just theirs. App.tsx
// picks between this and the plain MOBILE_NAV above via S.isSuperAdmin(email, admin).
export const MOBILE_NAV_SUPER_ADMIN = [
  { group:'Mobile', items:[...MOBILE_NAV[0].items, { id:'budget', label:'Budget' }] },
];
export const mobileNavFor = (isSuper: boolean) => isSuper ? MOBILE_NAV_SUPER_ADMIN : MOBILE_NAV;
export const MOBILE_ALLOWED_ROUTE_IDS = new Set(MOBILE_NAV.flatMap(g => g.items.map(i => i.id)));
export const MOBILE_ALLOWED_ROUTE_IDS_SUPER_ADMIN = new Set(MOBILE_NAV_SUPER_ADMIN.flatMap(g => g.items.map(i => i.id)));
export const mobileAllowedRouteIdsFor = (isSuper: boolean) => isSuper ? MOBILE_ALLOWED_ROUTE_IDS_SUPER_ADMIN : MOBILE_ALLOWED_ROUTE_IDS;


// Which capability-matrix MODULE governs each staff nav item/route — App.tsx (Shell) uses this to
// hide sidebar items and hard-gate the matching route when the signed-in account's capabilityFor()
// that module is 'None', exactly the same way the Client route table already hard-gates client
// accounts. `null` means "always visible to any active staff account" (Dashboard as the universal
// landing page, Calendar as a general scheduling view not tied to one module's data).
export const NAV_MODULE: any = {
  dashboard: null,
  mywork: null,
  crmdash: null,
  crmleads: null,
  crmopps: null,
  crmcontacts: null,
  crmclients: null,
  crmproposals: null,
  crmmous: null,
  crmcalendar: null,
  staffdashboard: null,
  staffreport: null,
  staffworksummary: null,
  staffreports: null,
  staffclients: null,
  staffonboarding: null,
  staffhiring: null,
  staffdeployment: null,
  staffvisits: null,
  staffpayrolls: null,
  staffbilling: null,
  projects: 'Project Master',
  structure: 'Phase Management',
  phases: 'Phase Management',
  monthlyplan: 'Monthly Plan',
  onsites: 'Monthly Plan',
  deliverables: 'Deliverables',
  implementation: 'Deliverables',
  gantt: 'Phase Management',
  calendar: null,
  communication: 'Communication',
  approvals: 'Deliverables',
  documents: 'Documents',
  doclibrary: 'Documents',
  risks: 'Risk / Issue / Change',
  issues: 'Risk / Issue / Change',
  feedback: null,
  changes: 'Risk / Issue / Change',
  budget: 'Budget',
  team: 'Team Management',
  portal: 'Client Portal',
  reports: 'Reports',
  admin: 'Administration',
};

/* ============================ CLIENTS' FEEDBACK ============================ */
// Feedback is collected from every client FEEDBACK_LEAD_DAYS before their next fee due date (the
// project's nextBillingDueDate). One record per project per fee due date, stored in its own
// admin_data row keyed 'cf:<projectId>:<feeDueDate>' -- so a new cycle starts by itself each time the
// due date rolls forward, and past cycles stay behind as that client's history.
export const FEEDBACK_LEAD_DAYS = 10;
export const FEEDBACK_MODES = ['Phone call', 'Meeting', 'Video call', 'Email', 'Client Portal'];
const FEEDBACK_GROUPS_RAW: { title: string; questions: { text: string; short: string }[] }[] = [
  { title: 'Delivery', questions: [
    { text: 'Our deliverables meet your expectations on quality.', short: 'Quality' },
    { text: 'Milestones are delivered on the dates promised.', short: 'On-time delivery' },
    { text: 'The work matches the scope and requirements agreed.', short: 'Scope fit' },
    { text: 'Issues you raise are resolved quickly.', short: 'Issue resolution' },
  ]},
  { title: 'Communication', questions: [
    { text: 'Status updates are clear and arrive on time.', short: 'Status updates' },
    { text: 'Our team responds promptly to your queries.', short: 'Responsiveness' },
    { text: 'Your project manager understands your business.', short: 'PM understanding' },
  ]},
  { title: 'Commercial and trust', questions: [
    { text: 'The value you receive justifies the fees.', short: 'Value for fees' },
    { text: 'Invoices and payment terms are clear.', short: 'Invoicing clarity' },
    { text: 'You are likely to continue with us and recommend us.', short: 'Continue / recommend' },
  ]},
];
// Built-in question set. Every section and question carries a stable id so answers stay attached to the
// right question when the set is edited (reworded, reordered, added to or removed) in Clients' Feedback.
export type FeedbackQ = { id: string; text: string; short: string };
export type FeedbackGroup = { id: string; title: string; questions: FeedbackQ[] };
let _fq = 0;
export const FEEDBACK_GROUPS: FeedbackGroup[] = FEEDBACK_GROUPS_RAW.map((g, gi) => ({
  id: 'g' + (gi + 1), title: g.title, questions: g.questions.map(q => ({ ...q, id: 'q' + (++_fq) })),
}));
export const FEEDBACK_QUESTIONS: FeedbackQ[] = FEEDBACK_GROUPS.flatMap(g => g.questions);
export const FEEDBACK_Q_COUNT = FEEDBACK_QUESTIONS.length;
export const feedbackFlat = (groups: FeedbackGroup[]): FeedbackQ[] => (groups || []).flatMap(g => g.questions);
// The question set currently in force (what new and unsaved forms use).
export const feedbackGroupsFor = (admin: any): FeedbackGroup[] =>
  Array.isArray(admin?.feedbackQuestions) && admin.feedbackQuestions.some((g: any) => (g.questions || []).length) ? admin.feedbackQuestions : FEEDBACK_GROUPS;
export const feedbackKey = (projectId: string, feeDue: string) => `cf:${projectId}:${String(feeDue).slice(0, 10)}`;
export const blankFeedback = (p: any, feeDue: string) => ({
  id: feedbackKey(p.id, feeDue), projectId: p.id, project: p.name, feeDue: String(feeDue).slice(0, 10),
  scores: [] as number[], comments: [] as string[],
  remarks: '', plan: '', actions: [] as any[], issues: {} as any, sharedBack: false, sharedAt: '',
  amendments: [] as any[], status: 'Pending', riskId: '',
  givenBy: '', mode: FEEDBACK_MODES[0], takenOn: '', recordedBy: '', recordedAt: '',
});
export const feedbackAvg = (scores: number[]): number => {
  const r = (scores || []).filter(x => x > 0);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
};
export const feedbackAvgLabel = (n: number) => n ? (Math.round(n * 10) / 10).toFixed(1) : '—';
// Auto-escalation: a complete form whose average is below 2.5, or that has any single rating of 1.
export const feedbackNeedsEscalation = (scores: number[], count: number = FEEDBACK_Q_COUNT) =>
  count > 0 && (scores || []).filter(x => x > 0).length === count && (feedbackAvg(scores) < 2.5 || scores.indexOf(1) >= 0);
// Lines a stored record up with the question set it should be shown against.
//  - Saved (Recorded / Escalated) forms always show the questions they were answered with (their snapshot,
//    or the original built-in set for forms saved before questions became editable).
//  - Forms still in progress follow the current question set; answers are matched by question id, so
//    reordering or adding questions never moves an answer onto the wrong question.
export const feedbackResolve = (rec: any, admin: any) => {
  const locked = rec?.status === 'Recorded' || rec?.status === 'Escalated';
  const groups: FeedbackGroup[] = rec?.groups || (locked ? FEEDBACK_GROUPS : feedbackGroupsFor(admin));
  const flat = feedbackFlat(groups);
  const srcIds: string[] = rec?.qids || FEEDBACK_QUESTIONS.map(q => q.id);
  const idx = (id: string) => srcIds.indexOf(id);
  const scores = flat.map(q => { const i = idx(q.id); return i >= 0 ? Number((rec?.scores || [])[i]) || 0 : 0; });
  const comments = flat.map(q => { const i = idx(q.id); return i >= 0 ? String((rec?.comments || [])[i] || '') : ''; });
  const issues: any = {};
  flat.forEach((q, n) => { const i = idx(q.id); const v = i >= 0 ? (rec?.issues || {})[i] : undefined; if (v) issues[n] = v; });
  return { groups, flat, qids: flat.map(q => q.id), scores, comments, issues };
};
// Date arithmetic done in UTC on plain YYYY-MM-DD strings, so it can't shift a day with the viewer's timezone.
export const feedbackDueISO = (feeDue: string) => {
  const [y, m, d] = String(feeDue).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - FEEDBACK_LEAD_DAYS)).toISOString().slice(0, 10);
};
export const feedbackDaysLeft = (dueISO: string) => Math.round((Date.parse(dueISO) - Date.parse(TODAY_ISO)) / 864e5);
// Every live project that has a next fee due date, paired with its current-cycle record (stored, or blank).
export const feedbackEntries = (projects: any[], admin: any) => {
  const out: any[] = [];
  liveProjects(projects).filter((p: any) => !isProjectInactive(p)).forEach((p: any) => {
    const raw = nextBillingDueDate(p);
    if (!raw) return;
    const feeDue = String(raw).slice(0, 10);
    const stored = admin?.[feedbackKey(p.id, feeDue)];
    const base = { ...blankFeedback(p, feeDue), ...(stored || {}), project: p.name };
    const rec = { ...base, ...feedbackResolve(base, admin) };
    const dueISO = feedbackDueISO(feeDue);
    const done = rec.status === 'Recorded' || rec.status === 'Escalated';
    const left = feedbackDaysLeft(dueISO);
    const cat = done ? 'done' : left < 0 ? 'overdue' : left <= 7 ? 'week' : 'upcoming';
    out.push({ project: p, feeDue, dueISO, left, cat, rec });
  });
  return out.sort((a, b) => a.dueISO.localeCompare(b.dueISO) || a.project.name.localeCompare(b.project.name));
};
export const feedbackOverdueCount = (projects: any[], admin: any) => feedbackEntries(projects, admin).filter(e => e.cat === 'overdue').length;
// Past + current cycles for one project, oldest first (every stored 'cf:<projectId>:*' row).
export const feedbackHistory = (projectId: string, admin: any) =>
  Object.keys(admin || {}).filter(k => k.startsWith(`cf:${projectId}:`)).map(k => admin[k]).filter(Boolean)
    .sort((a: any, b: any) => String(a.feeDue).localeCompare(String(b.feeDue)));

// Who may do what on Clients' Feedback. Three independent switches, chosen per person in
// Administration -> Roles & Permissions -> Clients' Feedback access:
//   view    - open the page and read ratings, comments and history
//   comment - add per-question comments, remarks, action items, amendments and the "shared back" tick
//   edit    - record and change ratings, save/lock, create issues and escalate to the Risk Register
// Edit implies Comment implies View. A Super Admin always has all three; Client-type logins never do.
// With no override stored for a person, their permission level's default applies.
export const FEEDBACK_LEVEL_DEFAULTS: any = {
  'Super Admin': { view: true, comment: true, edit: true },
  'Admin':       { view: true, comment: true, edit: true },
  'Manager':     { view: true, comment: true, edit: false },
  'Officer':     { view: false, comment: false, edit: false },
};
export const normalizeFeedbackCaps = (c: any) => {
  const edit = !!c?.edit; const comment = edit || !!c?.comment; const view = comment || !!c?.view;
  return { view, comment, edit };
};
export const feedbackDefaultCapsFor = (u: any, admin: any) => normalizeFeedbackCaps(FEEDBACK_LEVEL_DEFAULTS[effectivePermissionLevel(u, admin)] || {});
export const feedbackCapsFor = (email: string, admin: any) => {
  const none = { view: false, comment: false, edit: false };
  const key = (email || '').toLowerCase();
  const u = (admin?.users || []).find((x: any) => (x.email || '').toLowerCase() === key);
  if (!u || u.status !== 'Active' || u.type === 'Client') return none;
  if (effectivePermissionLevel(u, admin) === 'Super Admin') return { view: true, comment: true, edit: true };
  const override = admin?.feedbackAccess?.[key];
  return override ? normalizeFeedbackCaps(override) : feedbackDefaultCapsFor(u, admin);
};

/* ============================ MODULE SCREENS ============================ */


// Live "today" — was frozen at a fixed prototype date, now the actual current date so overdue
// flags, days-left counters and billing alerts are accurate.
export const TODAY = new Date();
export const daysLeft = (end) => Math.round((+new Date(end) - +TODAY) / 864e5);
export const remainingLabel = (end) => {
  const d = daysLeft(end);
  if (d < 0) return { txt:`${Math.abs(d)}d overdue`, cls:'text-red-600' };
  const months = Math.floor(d/30);
  return { txt:`${d}d${months>0?` (~${months}mo)`:''} left`, cls: d<=30?'text-amber-600':'text-slate-700' };
};
export const payColor = (s) => ({ 'Received':'bg-emerald-100 text-emerald-700','Pending':'bg-amber-100 text-amber-700','Partial':'bg-sky-100 text-sky-700','Delayed':'bg-red-100 text-red-700','On Hold':'bg-orange-100 text-orange-700' }[s] || 'bg-slate-100 text-slate-600');

// A Payment Receipt's uncollected balance -- amount still owed against it. Most receipts are binary
// (0 received until the whole thing is ticked 'Received'), but 'Partial' status lets Amount Received
// be logged against a receipt while some balance remains outstanding; the remainder keeps aging off
// the receipt's own due date (a partial payment doesn't reset the clock on what's left).
export const receiptOutstanding = (r: any): number => {
  const amount = Number(r?.amount) || 0;
  const received = Number(r?.receivedAmount) || 0;
  return Math.max(0, amount - received);
};

// Every outstanding collection across the portfolio, from both places one can originate:
// - Billing Tracker invoices (`invoices`, Supabase-backed) — cron-generated Monthly-billing rows, or
//   anything else logged there that isn't yet status:'Received'.
// - Project Master Payment Receipts (`project.paymentReceipts[]`) that are past/at their due date but
//   not (fully) received. These are the source-of-truth "master" for One Time / Phase Wise billing
//   (and any ad hoc receipt on a Monthly project) — critically, an unconfirmed receipt NEVER produces
//   an invoice row (confirmReceipt in ProjectMaster.tsx only writes one at the moment a receipt is
//   ticked fully 'Received'), so reading the invoices table alone misses every payment that's overdue
//   but has simply never been ticked. Added 2026-08-24 so Collections Aging reflects receipts like
//   this, not just the Billing Tracker.
// Each entry mirrors an invoice's own shape ({id, project (id), dueDate, amount}) so callers built
// against `invoices` (Dashboard's aging buckets, largest-overdue insight, etc.) don't need to branch
// on where an entry came from.
export const outstandingCollections = (projects: any[], invoices: any[]): any[] => {
  const out: any[] = [];
  // A project On Hold is frozen (isProjectFrozen) everywhere else in the app -- Collections Aging
  // and the Reports receivables list should stop counting its fee as due too, so it doesn't keep
  // showing up as outstanding/overdue while work on it is paused. Billing display fields elsewhere
  // (Revenue Collected KPI, Project Master's own Payment Receipts editing) are untouched -- this only
  // affects what counts as an OPEN/outstanding receivable.
  const frozenProjectIds = new Set((projects||[]).filter(isProjectInactive).map((p:any)=>p.id));
  (invoices||[]).forEach((i:any) => {
    if (i.status==='Received' || !i.dueDate) return;
    if (frozenProjectIds.has(i.project)) return;
    out.push({ id:i.id, project:i.project, dueDate:i.dueDate, amount:Number(i.amount)||0 });
  });
  (projects||[]).forEach((p:any) => {
    if (isProjectInactive(p)) return;
    (p.paymentReceipts||[]).forEach((r:any) => {
      if (r.status==='Received' || !r.due) return;
      const amount = receiptOutstanding(r);
      if (amount<=0) return;
      out.push({ id:`pr-${r.id}`, project:p.id, dueDate:r.due, amount });
    });
  });
  return out;
};

// A project's end date has passed but it's still marked In Progress and no extension has been recorded yet.
export const isProjectOverdue = (p) => daysLeft(p.end) < 0;
export const needsExtension = (p) => isProjectOverdue(p) && p.status==='In Progress' && !p.extension;
// Format a Date object as a local 'YYYY-MM-DD' string (matches how every other date in this app is
// stored/compared) — avoids the classic new Date(iso).toISOString() timezone-shift bug.
const isoOfLocalDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Monthly billing is recorded as a full DATE (billingDueDate, set from Project Master's Billing Day
// field), but only its DAY OF MONTH is meaningful — the same convention the database's
// generate_monthly_invoices() function already uses (extract(day from billing_due_date), clamped to
// the shorter month's last day). The stored date's own month/year is just wherever the day was first
// anchored (see ProjectMaster.tsx) — what actually matters, and what this computes, is the NEXT real
// occurrence of that day on or after today. Without this, Dashboard/Reports/notifications would keep
// showing the original one-time date forever, getting more "overdue" every month even though the
// project is really billing fine, on schedule, every month.
// One Time / Phase Wise billing isn't recurring, so their billingDueDate is returned unchanged — it
// really is a single literal due date. Once a project is closed (Completed/Terminated/Dropped),
// there's nothing left to bill, so this returns null rather than an ever-more-overdue date.
export const nextBillingDueDate = (p: any): string | null => {
  if (!p?.billingDueDate) return null;
  if (isProjectTerminated(p)) return null;
  if (p.billing !== 'Monthly') return p.billingDueDate;
  if (['Completed', 'Terminated', 'Dropped'].includes(p.status)) return null;
  const parts = String(p.billingDueDate).slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return p.billingDueDate;
  const targetDay = parts[2];
  const today = new Date(TODAY_ISO + 'T00:00:00');
  const dueInMonth = (year: number, monthIndex: number) => {
    const lastDay = new Date(year, monthIndex + 1, 0).getDate();
    return new Date(year, monthIndex, Math.min(targetDay, lastDay));
  };
  let candidate = dueInMonth(today.getFullYear(), today.getMonth());
  if (candidate < today) candidate = dueInMonth(today.getFullYear(), today.getMonth() + 1);
  return isoOfLocalDate(candidate);
};
// Billing due within the next 7 days (or already overdue) — needs a highlight/alert. Reads the
// recurring next-occurrence date above, not the raw stored billingDueDate.
export const billingDueSoon = (p: any) => { const d = nextBillingDueDate(p); return !!d && daysLeft(d) <= 7; };

// Deterministic, rule-based "AI Insights" generator — reads the same live tree/governance/team
// data used across the Dashboard and Reports, and turns it into a short prioritized list of
// observations. No external AI call is made here (this prototype has no backend); it's presented
// as "AI Insights" but is really a computed rules engine over live data, kept intentionally
// transparent in comments for future maintainers.
export const computeInsights = ({ tree, risks, issues, changes, projects, team }: any) => {
  const insights = [];
  const allEntries = [];
  // Work-item insights (overdue, client-pending, extension-needed) exclude a project On Hold --
  // billing (dueSoon below) deliberately stays on the raw, unfiltered `projects` list, since billing
  // keeps running regardless of hold status.
  const workProjects = (projects||[]).filter(p=>!isProjectInactive(p));
  workProjects.forEach(p=>{
    (tree[p.id]||[]).forEach(ph=>{
      ph.milestones.forEach(ms=>{
        allEntries.push({ item:ms, project:p.name });
        (ms.subtasks||[]).forEach(s=> allEntries.push({ item:s, project:p.name }));
      });
    });
  });

  const overdue = allEntries.filter(e=>isOverdue(e.item));
  if (overdue.length) {
    const byProj: any = {};
    overdue.forEach(e=>{ byProj[e.project]=(byProj[e.project]||0)+1; });
    const worst = Object.entries(byProj).sort((a:any,b:any)=>b[1]-a[1])[0];
    insights.push({ icon:'alert', tone:'rose', text:`${overdue.length} deliverable${overdue.length===1?'':'s'} overdue across ${Object.keys(byProj).length} project(s) — ${worst[0]} has the most (${worst[1]}). Prioritize follow-up there first.` });
  }
  const clientPending = allEntries.filter(e=>e.item.review==='Implemented Review' && e.item.headApprovedImpl && !e.item.clientApprovedImpl);
  if (clientPending.length) {
    insights.push({ icon:'approvals', tone:'violet', text:`${clientPending.length} item(s) are sitting in Client Portal awaiting client sign-off. Consider a nudge to client owners on the older ones.` });
  }
  const overloadedMembers = (team||[]).filter(m=>m.util>UTIL_BENCH.overloadedFrom);
  if (overloadedMembers.length) {
    insights.push({ icon:'flame', tone:'amber', text:`${overloadedMembers.length} consultant(s) are above 110% utilization (${overloadedMembers.map(m=>m.name).join(', ')}). Consider rebalancing upcoming assignments.` });
  }
  const highRisks = risks.filter(r=>(r.status==='Open'||r.status==='In Progress') && r.impact==='High');
  if (highRisks.length) {
    insights.push({ icon:'alert', tone:'red', text:`${highRisks.length} open risk(s) flagged High impact. Recommend reviewing these in the next steering call.` });
  }
  const openIssues = issues.filter(i=>i.status==='Open'||i.status==='In Progress');
  if (openIssues.length > 1) {
    insights.push({ icon:'puzzle', tone:'orange', text:`${openIssues.length} issues remain open across all projects. Worth a dedicated triage session to prevent pile-up.` });
  }
  const pendingChanges = changes.filter(c=>c.status==='Pending');
  if (pendingChanges.length) {
    insights.push({ icon:'note', tone:'blue', text:`${pendingChanges.length} change request(s) awaiting a decision. Unresolved change requests tend to stall billing and scope conversations.` });
  }
  const extNeeded = workProjects.filter(needsExtension);
  if (extNeeded.length) {
    insights.push({ icon:'calendar', tone:'orange', text:`${extNeeded.length} project(s) have passed their end date, still marked In Progress, with no extension on file: ${extNeeded.map(p=>p.name).join(', ')}.` });
  }
  const dueSoon = liveProjects(projects).filter(billingDueSoon);
  if (dueSoon.length) {
    insights.push({ icon:'financials', tone:'emerald', text:`${dueSoon.length} project(s) have a billing due date within 7 days — confirm invoices are prepared.` });
  }
  if (!insights.length) {
    insights.push({ icon:'checkcircle', tone:'emerald', text:'No urgent flags right now — all tracked deliverables, risks and billings are within healthy thresholds.' });
  }
  return insights;
};

// Single-project version of computeInsights above -- same deterministic rules engine (no AI model,
// no external call), just scoped down to one project's own phase tree + risks instead of the whole
// portfolio. Backs Phase Management's "Project Insights" panel (src/screens/Phases.tsx), which
// replaced the old static approval-workflow rules blurb there.
export const computeProjectInsights = (project: any, phases: any[], risks: any[]) => {
  const insights: any[] = [];
  if (!project) return insights;

  const entries: any[] = [];
  (phases||[]).forEach((ph:any)=>{
    (ph.milestones||[]).forEach((ms:any)=>{
      entries.push({ item: ms });
      (ms.subtasks||[]).forEach((s:any)=> entries.push({ item: s }));
    });
  });

  const overdue = entries.filter(e=>isOverdue(e.item));
  if (overdue.length) {
    const names = overdue.slice(0,3).map(e=>e.item.name).join(', ');
    const extra = overdue.length>3 ? `, +${overdue.length-3} more` : '';
    insights.push({ icon:'alert', tone:'rose', text:`${overdue.length} item${overdue.length===1?'':'s'} overdue: ${names}${extra}.` });
  }

  const stuck = entries.filter(e=>e.item.review==='Pending Review' && (daysPending(e.item)||0) >= STUCK_APPROVAL_DAYS);
  if (stuck.length) {
    const worst = stuck.slice().sort((a,b)=>(daysPending(b.item)||0)-(daysPending(a.item)||0))[0];
    insights.push({ icon:'clock', tone:'amber', text:`${stuck.length} item${stuck.length===1?'':'s'} stuck in review ${STUCK_APPROVAL_DAYS}+ days — "${worst.item.name}" the longest, at ${daysPending(worst.item)} day(s).` });
  }

  const clientPending = entries.filter(e=>e.item.review==='Implemented Review' && e.item.headApprovedImpl && !e.item.clientApprovedImpl);
  if (clientPending.length) {
    insights.push({ icon:'approvals', tone:'violet', text:`${clientPending.length} item${clientPending.length===1?'':'s'} awaiting the client's sign-off in the Client Portal.` });
  }

  const projectRisks = (risks||[]).filter((r:any)=>r.project===project.name);
  const highRisks = projectRisks.filter((r:any)=>(r.status==='Open'||r.status==='In Progress') && r.impact==='High');
  if (highRisks.length) {
    const descs = highRisks.slice(0,2).map((r:any)=>r.desc).join('; ');
    insights.push({ icon:'alert', tone:'red', text:`${highRisks.length} open risk${highRisks.length===1?'':'s'} flagged High impact: ${descs}${highRisks.length>2?'…':''}.` });
  }

  const onHoldPhases = (phases||[]).filter((ph:any)=>ph.onHold);
  if (onHoldPhases.length) {
    insights.push({ icon:'ban', tone:'orange', text:`${onHoldPhases.length} phase${onHoldPhases.length===1?'':'s'} on hold: ${onHoldPhases.map((ph:any)=>ph.name).join(', ')}.` });
  }

  if (needsExtension(project)) {
    insights.push({ icon:'calendar', tone:'orange', text:`Project end date has passed, status is still In Progress and no extension is on file.` });
  }

  if (!insights.length) {
    insights.push({ icon:'checkcircle', tone:'emerald', text:'No urgent flags on this project right now — deliverables, approvals and risks all look within healthy thresholds.' });
  }
  return insights;
};

// Pastel icon badge per notification type, shown in the Dashboard's Project Activity feed.
export const NOTIF_TONE = {
  'Staff Alert':                { icon:'staffclients', bg:'bg-blue-50',    text:'text-blue-500'    },
  'Milestone Completed':        { icon:'phases',       bg:'bg-emerald-50', text:'text-emerald-500' },
  'Sub Task Completed':         { icon:'checkcircle',  bg:'bg-emerald-50', text:'text-emerald-500' },
  'Pending Review':             { icon:'clock',         bg:'bg-amber-50',   text:'text-amber-500'   },
  'Risk Support Assigned':      { icon:'userplus',      bg:'bg-amber-50',   text:'text-amber-500'   },
  'Issue Raised':                { icon:'issues',        bg:'bg-red-50',     text:'text-red-500'     },
  'Issue Assigned':              { icon:'userplus',      bg:'bg-blue-50',    text:'text-blue-500'    },
  'Issue Tagged':                { icon:'userplus',      bg:'bg-blue-50',    text:'text-blue-500'    },
  'Issue Pending Sign-off':      { icon:'clock',         bg:'bg-amber-50',   text:'text-amber-500'   },
  'Issue Resolved':              { icon:'checkcircle',   bg:'bg-emerald-50', text:'text-emerald-500' },
  'Issue Closed':                { icon:'checkcircle',   bg:'bg-emerald-50', text:'text-emerald-500' },
  'Phase Completed':            { icon:'checkcircle',  bg:'bg-emerald-50', text:'text-emerald-500' },
  'Status Update':              { icon:'refresh',       bg:'bg-blue-50',    text:'text-blue-500'    },
  'Calendar Reminder':          { icon:'calendar',     bg:'bg-blue-50',    text:'text-blue-500'    },
  'Calendar Cancelled':         { icon:'ban',           bg:'bg-red-50',     text:'text-red-500'     },
  'Implemented':                { icon:'rocket',        bg:'bg-violet-50',  text:'text-violet-500'  },
  'Carry Forwarded':            { icon:'calendar',      bg:'bg-sky-50',     text:'text-sky-500'     },
  'Client Requested Changes':   { icon:'refresh',       bg:'bg-amber-50',   text:'text-amber-500'   },
  'Client Remark':              { icon:'note',          bg:'bg-blue-50',    text:'text-blue-500'    },
  'User Signup Pending Approval': { icon:'userplus',    bg:'bg-amber-50',   text:'text-amber-500'   },
  'Billing Due Soon':           { icon:'financials',    bg:'bg-amber-50',   text:'text-amber-500'   },
  'Subscription Renewal Reminder': { icon:'financials', bg:'bg-amber-50',   text:'text-amber-500'   },
  'Subscription Payment Overdue':  { icon:'ban',         bg:'bg-red-50',     text:'text-red-500'     },
  'CRM Event':                     { icon:'crmcalendar', bg:'bg-violet-50',  text:'text-violet-500'  },
  'CRM Event Reminder':            { icon:'crmcalendar', bg:'bg-violet-50',  text:'text-violet-500'  },
  'CRM Event RSVP':                { icon:'crmcalendar', bg:'bg-violet-50',  text:'text-violet-500'  },
  'CRM Event Confirm':             { icon:'crmcalendar', bg:'bg-amber-50',   text:'text-amber-500'   },
  default:                      { icon:'notifications', bg:'bg-slate-100',  text:'text-slate-400'   },
};

// Where a notification should send you when clicked — mirrors Dashboard's Approval Bottlenecks
// deep-link (same {projectId, phaseId, msId, stId} shape Phase Management/Client Portal already
// consume) plus one target per other notification-producing screen (Issues/Risks open the specific
// record's detail via `itemId`, Calendar opens the specific event via `eventId`, Billing Due Soon
// opens that project in Project Master). Returns null when there's nowhere useful to send the click
// (e.g. a legacy notification raised before IDs were attached, or a type nothing here produces yet).
export const notificationTarget = (n: any, role: string) => {
  if (!n) return null;
  if ((n.level==='milestone' || n.level==='subtask' || n.level==='phase') && n.projectId) {
    const to = role==='client' ? '/portal' : '/phases';
    return { to, state: { projectId:n.projectId, phaseId:n.phaseId, msId:n.msId, stId:n.stId } };
  }
  if (n.level==='issue') {
    if (role==='client') return { to:'/portal', state:{} };
    if (n.itemId) return { to:'/issues', state:{ openId:n.itemId } };
    return null;
  }
  if (n.level==='risk' && n.itemId) return { to:'/risks', state:{ openId:n.itemId } };
  if ((n.type==='Calendar Reminder' || n.type==='Calendar Cancelled') && (n.eventId || n.date)) {
    return { to:'/calendar', state:{ openId:n.eventId, date:n.date } };
  }
  if (role!=='client' && n.type==='Staff Alert' && n.to) return { to:n.to, state:{} };
  if (role!=='client' && String(n.type||'').startsWith('CRM Event')) return { to:'/crmcalendar', state:{ date:n.eventDate || n.date, openId:n.eventId } };
  if (n.type==='Billing Due Soon' && n.projectId) return { to:'/projects', state:{ projectId:n.projectId } };
  // Ping @mentions (Communication.tsx's notifyProject) -- lands on that project's channel, opens the
  // thread if the mention was a reply (n.parentId), and highlights the specific message (n.itemId)
  // so the tagged person doesn't have to hunt through the feed for it.
  if (n.level==='message' && n.projectId) return { to:'/communication', state:{ projectId:n.projectId, threadId:n.parentId || null, openId:n.itemId || null } };
  return null;
};

// Shared notification row list — used by both the Dashboard's "Project Activity" panel and the
// header bell dropdown, so the two never drift out of sync. Each row is clickable whenever
// notificationTarget() finds somewhere to send it, jumping straight to the project/item behind that
// notification instead of leaving the person to go find it themselves.
export const NotificationFeedList = ({ notifications, emptyText, onItemClick }: any) => {
  const navigate = useNavigate();
  const { role } = React.useContext(RoleContext);
  if (!notifications || notifications.length===0) {
    return <div className="text-sm text-slate-400">{emptyText || 'No activity yet.'}</div>;
  }
  return (
    <div className="space-y-1.5">
      {notifications.map(n=>{
        const nt = NOTIF_TONE[n.type] || NOTIF_TONE.default;
        const target = notificationTarget(n, role);
        const Row = target ? 'button' : 'div';
        // onItemClick lets a caller that renders this list inside a dropdown/overlay (the header
        // bell) close itself on click -- otherwise the destination page navigates in behind the
        // still-open panel and the click looks like it did nothing. Callers that render the list
        // inline on the page (Portal's project feed) simply don't pass it.
        return (
        <Row key={n.id} type={target?'button':undefined} onClick={target ? ()=>{ navigate(target.to, { state:target.state }); onItemClick?.(); } : undefined}
          title={target ? 'Open' : undefined}
          className={`w-full flex items-start justify-between gap-2 text-sm bg-white border border-slate-100 rounded-lg px-3 py-2 text-left ${target ? 'hover:bg-brand-50 hover:border-brand-200 transition-colors cursor-pointer' : ''}`}>
          <div className="flex items-start gap-2.5 min-w-0">
            <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${nt.bg}`}><Icon name={nt.icon} className={`w-3.5 h-3.5 ${nt.text}`}/></span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-700 truncate">{n.type||'Update'}</span>
                {n.project && <span className="text-xs text-slate-400 truncate">· {n.project}</span>}
                {n.priority==='high' && <Badge cls="bg-red-100 text-red-700">high</Badge>}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{n.message}</div>
            </div>
          </div>
          <span className="text-xs text-slate-400 whitespace-nowrap shrink-0" title={n.createdAt ? new Date(n.createdAt).toLocaleString() : n.when}>{relativeTime(n.createdAt || n.when)}</span>
        </Row>
      );})}
    </div>
  );
};

// Header bell — clicking it now opens a live dropdown of the same shared notifications feed,
// instead of just deep-linking to the Dashboard. Closes on outside click.
export function NotificationBell(){
  const { notifications } = React.useContext(PhaseDataContext);
  const { email } = React.useContext(CurrentUserContext);
  const [open, setOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const ref = React.useRef(null);

  // Per-user (not per-tab) via localStorage, keyed by email -- so the red badge stays cleared across
  // reloads and sign-ins once you've opened the bell, not just for the current session.
  const storageKey = `rosbinTrace.notifRead.v1.${(email || '').toLowerCase()}`;
  React.useEffect(() => {
    try {
      const raw = typeof localStorage !== 'undefined' && localStorage.getItem(storageKey);
      setReadIds(raw ? new Set(JSON.parse(raw)) : new Set());
    } catch (e) { setReadIds(new Set()); }
  }, [storageKey]);

  const unreadCount = notifications.filter((n: any) => !readIds.has(n.id)).length;

  // Opening the bell means "I've seen everything currently in this list" -- mark every notification
  // loaded right now as read and persist it, so the badge disappears immediately and stays gone
  // (a notification that arrives AFTER this point still shows up as unread, as expected).
  const markAllRead = () => {
    if (notifications.length === 0) return;
    const next = new Set(readIds);
    notifications.forEach((n: any) => next.add(n.id));
    setReadIds(next);
    try { typeof localStorage !== 'undefined' && localStorage.setItem(storageKey, JSON.stringify([...next])); } catch (e) {}
  };

  const toggleOpen = () => {
    setOpen((o) => {
      const next = !o;
      if (next) markAllRead();
      return next;
    });
  };

  React.useEffect(() => {
    const onDocClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);
  return (
    <div className="relative w-8 h-8 flex items-center justify-center" ref={ref}>
      <button onClick={toggleOpen} title="Notifications" className="relative text-slate-400 hover:text-slate-600">
        <Icon name="notifications" className="w-[18px] h-[18px]"/>
        {unreadCount>0 && <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">{unreadCount}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-slate-200 rounded-xl shadow-lg z-50 p-3">
          <div className="flex items-center justify-between mb-2 px-1">
            <span className="font-semibold text-slate-800 text-sm">Notifications</span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            <NotificationFeedList notifications={notifications} emptyText="No notifications yet — approvals, completions and calendar reminders will show up here." onItemClick={() => setOpen(false)}/>
          </div>
        </div>
      )}
    </div>
  );
}

// Pastel badge palette shared by every "AI Insights" render site (Dashboard + Reports) — soft
// tinted circle behind an abstract line icon, instead of a colored emoji glyph.
export const INSIGHT_TONES = {
  rose:    { bg:'bg-rose-50',    ring:'ring-rose-100',    icon:'text-rose-500'    },
  violet:  { bg:'bg-violet-50',  ring:'ring-violet-100',  icon:'text-violet-500'  },
  amber:   { bg:'bg-amber-50',   ring:'ring-amber-100',   icon:'text-amber-500'   },
  red:     { bg:'bg-red-50',     ring:'ring-red-100',     icon:'text-red-500'     },
  orange:  { bg:'bg-orange-50',  ring:'ring-orange-100',  icon:'text-orange-500'  },
  blue:    { bg:'bg-blue-50',    ring:'ring-blue-100',    icon:'text-blue-500'    },
  emerald: { bg:'bg-emerald-50', ring:'ring-emerald-100', icon:'text-emerald-500' },
};
// Shared "AI Insights" card body — used by both Dashboard and Reports so the two stay visually identical.
export const AIInsightsList = ({insights}: any) => (
  <div className="space-y-2">
    {insights.map((ins,i)=>{
      const t = INSIGHT_TONES[ins.tone] || INSIGHT_TONES.blue;
      return (
        <div key={i} className="flex items-start gap-3 text-sm bg-white rounded-lg px-3 py-2.5 border border-slate-100">
          <span className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${t.bg} ring-1 ${t.ring}`}>
            <Icon name={ins.icon} className={`w-4 h-4 ${t.icon}`}/>
          </span>
          <span className="text-slate-600 pt-0.5">{ins.text}</span>
        </div>
      );
    })}
  </div>
);

// Field helpers for the Project Master form, defined ONCE at module scope (not inside ProjectMaster's
// render body). Defining them inline per-render used to hand each one a fresh function identity every
// keystroke, which made React unmount+remount the underlying <input> and drop focus after every
// character — most visible on Monthly Fee. Taking value/canEdit/onChange as props instead of closing
// over component state keeps their identity stable across renders, so focus is preserved while typing.
export const fieldCls = (canEdit) => `w-full border rounded-lg px-2 py-1.5 text-sm ${canEdit?'border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500':'border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed'}`;
export const TextF = ({label, value, canEdit, onChange, wide}: any) => (
  <div className={wide?'col-span-2':''}>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <input value={value??''} disabled={!canEdit} onChange={e=>onChange(e.target.value)} className={fieldCls(canEdit)} />
  </div>
);
// Free-text numeric entry (no spinner buttons) — lets the user backspace/select-all/retype freely.
export const NumF = ({label, value, canEdit, onChange}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <input type="text" inputMode="numeric" pattern="[0-9]*" value={value===''||value==null?'':String(value)} disabled={!canEdit}
      onChange={e=>{ const digits = e.target.value.replace(/[^0-9]/g,''); onChange(digits===''?'':Number(digits)); }}
      className={fieldCls(canEdit)} />
  </div>
);
export const DateF = ({label, value, canEdit, onChange}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <input type="date" value={value??''} disabled={!canEdit} onChange={e=>onChange(e.target.value)} className={fieldCls(canEdit)} />
  </div>
);
export const SelF = ({label, value, canEdit, onChange, opts}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <select value={value} disabled={!canEdit} onChange={e=>onChange(e.target.value)} className={fieldCls(canEdit)}>
      {opts.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);
export const PeopleF = ({label, value, canEdit, onChange, people}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <select value={value??''} disabled={!canEdit} onChange={e=>onChange(e.target.value)} className={fieldCls(canEdit)}>
      <option value="">— Select —</option>
      {people.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);
// Category tier select (code + label, e.g. A = Premium) — the tier list itself is org-wide master
// data managed from Administration -> Project Settings.
export const TierF = ({label, value, canEdit, onChange, tiers}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <select value={value??''} disabled={!canEdit} onChange={e=>onChange(e.target.value)} className={fieldCls(canEdit)}>
      <option value="">— Select —</option>
      {tiers.map(t=><option key={t.code} value={t.code}>{t.code} — {t.label}</option>)}
    </select>
  </div>
);
// Industry select with an inline "+ Add new industry…" affordance. A newly typed industry is pushed
// into the shared settings list (case-insensitive de-dup) so it's immediately available everywhere.
export const IndustryF = ({label, value, canEdit, onChange, industries, onAddIndustry}: any) => {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const commit = () => {
    const v = draft.trim();
    if(!v){ setAdding(false); return; }
    onAddIndustry(v);
    onChange(v);
    setDraft(''); setAdding(false);
  };
  if (adding) {
    return (
      <div>
        <label className="text-xs text-slate-400 block mb-1">{label}</label>
        <div className="flex items-center gap-1">
          <input autoFocus value={draft} onChange={e=>setDraft(e.target.value)}
            onKeyDown={e=>{ if(e.key==='Enter'){ e.preventDefault(); commit(); } if(e.key==='Escape'){ setAdding(false); setDraft(''); } }}
            placeholder="New industry name" className="flex-1 border border-brand-300 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          <button onClick={commit} className="text-xs bg-brand-500 hover:bg-brand-600 text-white rounded-lg px-2 py-1.5 whitespace-nowrap">Add</button>
          <button onClick={()=>{setAdding(false);setDraft('');}} className="text-slate-400 hover:text-slate-600 px-1">✕</button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <label className="text-xs text-slate-400 block mb-1">{label}</label>
      <select value={value??''} disabled={!canEdit}
        onChange={e=>{ if(e.target.value==='__add__'){ setAdding(true); } else { onChange(e.target.value); } }}
        className={fieldCls(canEdit)}>
        <option value="">— Select —</option>
        {industries.map(i=><option key={i} value={i}>{i}</option>)}
        {canEdit && <option value="__add__">+ Add new industry…</option>}
      </select>
    </div>
  );
};
// Read-only, system-generated field — no manual entry. Status/Payment/Completion/Visits live here.
export const ReadF = ({label, children}: any) => (
  <div>
    <label className="text-xs text-slate-400 block mb-1">{label}</label>
    <div className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-sm bg-slate-100 text-slate-600">{children}</div>
  </div>
);


export const toRoman = (n) => { const map: any = [[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']]; let r='',x=n; for(const [v,s] of map){ while(x>=v){ r+=s; x-=v; } } return r; };

export const addDays = (iso, n) => { const d=new Date(iso); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
export const daysBetween = (a, b) => (a && b) ? Math.max(0, Math.round((+new Date(b) - +new Date(a))/864e5)) : null;

export const HEAD_DECISIONS = ['Approved','Rework','Rejected'];             // reviewer's final call (PM for sub tasks, Head for milestones)
export const DOC_ACCEPT = '.xls,.xlsx,.pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png,.html,.htm,.zip,.rar,.7z';
export const docIcon = (n) => {
  const e=(n.split('.').pop()||'').toLowerCase();
  if(['xls','xlsx','csv'].includes(e)) return 'fileexcel';
  if(e==='pdf') return 'filepdf';
  if(['doc','docx'].includes(e)) return 'fileword';
  if(['ppt','pptx'].includes(e)) return 'fileword';
  if(['jpg','jpeg','png','gif'].includes(e)) return 'fileimage';
  return 'attachment';
};
// Soft pastel tint per file type so the abstract line-icon still gives an at-a-glance category cue.
export const docIconTone = (n) => {
  const e=(n.split('.').pop()||'').toLowerCase();
  if(['xls','xlsx','csv'].includes(e)) return 'text-emerald-500';
  if(e==='pdf') return 'text-rose-500';
  if(['doc','docx'].includes(e)) return 'text-blue-500';
  if(['ppt','pptx'].includes(e)) return 'text-amber-500';
  if(['jpg','jpeg','png','gif'].includes(e)) return 'text-violet-500';
  return 'text-slate-400';
};

// A fresh item (milestone or sub task) always starts here.
// Sub tasks list oldest deadline first, newest last; undated ones (e.g. a just-added "New Sub Task") go to the
// bottom. Stable, so same-date / undated items keep the order they were created in. Display-only -- the stored
// array order is untouched, and every edit is keyed by id.
export const sortSubtasks = (list: any[] | undefined) => (list||[]).map((x,i)=>({x,i})).sort((a,b)=>{
  const da=a.x.deadline||'', db=b.x.deadline||'';
  if(da && db) return da<db ? -1 : da>db ? 1 : a.i-b.i;
  if(da) return -1; if(db) return 1; return a.i-b.i;
}).map(o=>o.x);
export const newItem = (name) => ({
  id:uid('IT'), name, assignees:[], deadline:'', actualDate:'', status:'Not Started', review:'',
  approved:false, docs:[], headApprovedImpl:false, clientApprovedImpl:false, clientAcceptedDate:'',
  implChain:[], implApprovals:[], // {level} pending chain / {level,by,at} history for the Implemented escalation
  remarks:[], // {id, text, by, at} -- a running comment log, added from the sub task detail modal
});

// Anyone can mark an item Completed — but who does the marking decides whether it still needs a
// review step. Sub Tasks finalize immediately for anyone at L2 or more senior (L1); Milestones &
// Phases finalize immediately only for L1 (see actorQualifies above). Below that, it queues for
// review by whoever holds the project's actual approver level for that kind (approverLevelFor above
// — the target level if it's on this project's team, else the next more senior level that is).
//  - marker qualifies (actorQualifies)     -> finalizes immediately: approved:true, actualDate stamped
//  - marker doesn't qualify                -> queued for review ('Pending Review')
//  - reviewer approves                     -> approved:true, actualDate stamped (today)
//  - reviewer sends back                   -> reopens as "In Progress"
//  - any other status (Not Started / In Progress / On Hold) applies immediately, no approval needed
export const applyStatus = (item, val, kind: 'subtask'|'milestone'|'phase', actorLevel: string) => {
  // Any later status change supersedes a carry-forward still waiting on L1/L2 approval.
  if(val!=='Carry Forwarded' && item.carryApproval?.state==='Pending') item = {...item, carryApproval:{...item.carryApproval, state:'Superseded'}};
  if(val==='Completed'){
    if(actorLevel && actorQualifies(kind, actorLevel)) return {...item, status:'Completed', review:'', approved:true, actualDate:item.actualDate||TODAY_ISO};
    // reviewSince stamps the day it first queued for review, so the Dashboard's approval-bottleneck
    // panel can show a real "days pending" instead of guessing from the deadline.
    return {...item, status:'Completed', review:'Pending Review', reviewSince: item.reviewSince||TODAY_ISO};
  }
  return {...item, status:val, review:'', approved:false, actualDate:'', reviewSince:''};
};
export const isApproved = (item) => !!item.approved;
export const isOverdue = (item) => item.deadline && item.deadline < TODAY_ISO && !isApproved(item);
// The authoritative "done" date for an item — client acceptance (Implemented) supersedes the plain
// Completed-approval date, since phase duration is timestamped against client-accepted milestones.
export const itemDoneDate = (item) => item.clientAcceptedDate || item.actualDate || '';

// ---- phase-level derivation: status, actual completion date and duration are all computed, never
// picked from a dropdown — a phase shows "In Progress" the moment any milestone has started, and
// only becomes "Completed" once the Project Head explicitly confirms it (see confirmPhaseComplete). ----
export const subtasksReady = (ms) => !(ms.subtasks && ms.subtasks.length) || ms.subtasks.every(isApproved);
export const phaseMilestonesReady = (ph) => ph.milestones.length>0 && ph.milestones.every(isApproved);

// ---- "My Pending Approvals" — a per-user, cross-project queue of items genuinely awaiting the
// signed-in account's own approval decision right now: milestone/sub task review, the Implemented
// escalation chain, and phase completion confirmation. Same per-project actor-level logic Phases.tsx's
// own "Needs your action" panel uses (this project's team level, falling back to the account's
// Administration -> Users hierarchy level) — just walked across every project the account can see
// (not only whichever tab happens to be selected there) and without Phases.tsx's 2-day urgency
// filter, since something waiting on YOUR decision is worth surfacing on the Dashboard regardless of
// deadline. Used by Dashboard.tsx's "My Pending Approvals" card and App.tsx's login pop-up
// (PendingApprovalsFlash) — each entry carries `days` (via daysPending, null for a phase confirmation
// since those have no reviewSince) and the ids needed to deep-link straight to the item in Phase
// Management (same {projectId,phaseId,msId,stId} shape Phases.tsx's own deep-link effect reads),
// sorted most-overdue-first so the most urgent items lead in either surface.
// Carry Forwarded by anyone below L2 waits for an L1/L2 decision (item.carryApproval.state === 'Pending').
// `team` (project team or roster, [{name, level}]) lets us also catch carry-forwards made before approvals existed: no
// carryApproval record, but the last carrier is below L2 (or unknown) -> treat as waiting.
export const carryNeedsApproval = (item: any, team?: any[]) => {
  if (item?.status!=='Carry Forwarded') return false;
  if (item.carryApproval) return item.carryApproval.state==='Pending';
  const last = (item.carryForwards||[]).slice(-1)[0];
  if (!last || !team) return false;
  const lvl = (team.find((t: any) => t.name===last.by)||{}).level;
  return !(lvl==='L1' || lvl==='L2');
};
// The pending request for an item, synthesised from the last carry-forward when it predates carryApproval records.
export const carryRequest = (item: any) => {
  if (item?.carryApproval) return item.carryApproval;
  const last = (item?.carryForwards||[]).slice(-1)[0] || {};
  return { state:'Pending', by:last.by||'', byLevel:'', at:last.at||'', from:last.from||'', to:last.to||item?.deadline||'', prevStatus:'In Progress', reason:last.reason||'' };
};
export const carryDays = (item: any): number | null => { const at = carryRequest(item).at; return at ? Math.max(0, Math.floor((Date.now() - new Date(at).getTime())/86400000)) : null; };
// ---- Approval escalation ----
// An approval that sits unanswered for `after` days is escalated to the next more-senior level actually present on the
// project's team; after 2 x `after` days to the most senior level on it. Setting: admin.approvalEscalation = { enabled, afterDays }.
export const escalationAfterDays = (admin: any): number => admin?.approvalEscalation?.enabled === false ? 0 : Math.max(1, Number(admin?.approvalEscalation?.afterDays) || 3);
export const escalationStage = (days: number | null | undefined, after: number): number => (!after || days === null || days === undefined) ? 0 : days >= after * 2 ? 2 : days >= after ? 1 : 0;
export const escalationTarget = (p: any, approverLevel: string, stage: number): string => {
  if (!stage) return '';
  const senior = projectLevelNumsPresent(p).filter((n: number) => n < levelNum(approverLevel)).sort((a: number, b: number) => b - a);
  if (!senior.length) return '';
  return `L${stage === 1 ? senior[0] : senior[senior.length - 1]}`;
};
// Every in-review item on a project with who it is waiting on -- shared by the escalation views and the notifier.
export const approvalQueueFor = (p: any, tree: any): any[] => {
  const out: any[] = [];
  const msApprover = approverLevelFor('milestone', p), stApprover = approverLevelFor('subtask', p);
  (tree[p.id] || []).forEach((ph: any) => (ph.milestones || []).forEach((ms: any) => {
    const mk = (item: any, kind: 'milestone' | 'subtask', stId?: string) => {
      if (item.review === 'Pending Review') out.push({ item, kind, approverLevel: kind === 'milestone' ? msApprover : stApprover, what: kind === 'milestone' ? 'milestone' : 'sub task', phaseId: ph.id, msId: ms.id, stId });
      else if (item.review === 'Implemented Review' && !item.headApprovedImpl && (item.implChain || [])[0]) out.push({ item, kind, approverLevel: item.implChain[0], what: 'Implemented', phaseId: ph.id, msId: ms.id, stId });
    };
    mk(ms, 'milestone');
    (ms.subtasks || []).forEach((st: any) => mk(st, 'subtask', st.id));
  }));
  return out;
};
export const myPendingApprovals = (projects: any[], tree: any, myProfile: any, admin: any) => {
  if (!myProfile) return [];
  const out: any[] = [];
  // A project On Hold contributes nothing to anyone's "awaiting my approval" list until it resumes --
  // whatever it was mid-review on stays frozen in place (Phases.tsx blocks further action on it too),
  // so it would otherwise sit here forever nagging when nobody can actually act on it.
  projects.filter((p: any) => !isProjectInactive(p)).forEach((p: any) => {
    const myEntry = (p.team||[]).find((t: any) => t.name===myProfile.name);
    const myLevel = myEntry?.level || myProfile.level || designationHierarchyLevel(myProfile.designation, admin) || 'L9';
    const msApprover = approverLevelFor('milestone', p);
    const stApprover = approverLevelFor('subtask', p);
    const phApprover = approverLevelFor('phase', p);
    (tree[p.id]||[]).forEach((ph: any) => {
      (ph.milestones||[]).forEach((ms: any) => {
        if (myLevel===msApprover && ms.review==='Pending Review') out.push({ project:p.name, label:`Approve milestone — ${ms.name}`, days:daysPending(ms), projectId:p.id, phaseId:ph.id, msId:ms.id });
        if (ms.review==='Implemented Review' && !ms.headApprovedImpl && (ms.implChain||[])[0]===myLevel) out.push({ project:p.name, label:`Approve Implemented — ${ms.name}`, days:daysPending(ms), projectId:p.id, phaseId:ph.id, msId:ms.id });
        if (carryNeedsApproval(ms, p.team) && (myLevel==='L1'||myLevel==='L2')) out.push({ project:p.name, label:`Approve carry forward — ${ms.name}`, days:carryDays(ms), projectId:p.id, phaseId:ph.id, msId:ms.id });
        (ms.subtasks||[]).forEach((s: any) => {
          if (myLevel===stApprover && s.review==='Pending Review') out.push({ project:p.name, label:`Approve sub task — ${s.name}`, days:daysPending(s), projectId:p.id, phaseId:ph.id, msId:ms.id, stId:s.id });
          if (s.review==='Implemented Review' && !s.headApprovedImpl && (s.implChain||[])[0]===myLevel) out.push({ project:p.name, label:`Approve Implemented — ${s.name}`, days:daysPending(s), projectId:p.id, phaseId:ph.id, msId:ms.id, stId:s.id });
          if (carryNeedsApproval(s, p.team) && (myLevel==='L1'||myLevel==='L2')) out.push({ project:p.name, label:`Approve carry forward — ${s.name}`, days:carryDays(s), projectId:p.id, phaseId:ph.id, msId:ms.id, stId:s.id });
        });
      });
      if (myLevel===phApprover && phaseMilestonesReady(ph) && !ph.headConfirmedComplete && !ph.onHold) out.push({ project:p.name, label:`Confirm phase complete — ${ph.name}`, days:null, projectId:p.id, phaseId:ph.id });
    });
  });
  // Escalations: items that have waited too long with their normal approver and now reach me.
  const after = escalationAfterDays(admin);
  if (after) {
    projects.filter((p: any) => !isProjectInactive(p)).forEach((p: any) => {
      const myEntry = (p.team||[]).find((t: any) => t.name===myProfile.name);
      const myLevel = myEntry?.level || myProfile.level || designationHierarchyLevel(myProfile.designation, admin) || 'L9';
      approvalQueueFor(p, tree).forEach((q: any) => {
        const days = daysPending(q.item); const st = escalationStage(days, after);
        if (!st || q.approverLevel === myLevel || escalationTarget(p, q.approverLevel, st) !== myLevel) return;
        out.push({ project:p.name, label:`Escalated — approve ${q.what}: ${q.item.name} (waiting ${days}d with ${q.approverLevel})`, days, projectId:p.id, phaseId:q.phaseId, msId:q.msId, stId:q.stId, escalated:true });
      });
    });
  }
  return out.sort((a,b)=>(b.days??-1)-(a.days??-1));
};
// Same "what's waiting on me" concept as myPendingApprovals above, for a Client-type account instead
// of staff — mirrors Portal.tsx's own "Pending Your Approval" card filter exactly (Implemented
// Review, the internal chain fully walked to headApprovedImpl, not yet clientApprovedImpl) so the
// two never disagree. `projects` is expected already scoped to what this account can see (App.tsx's
// ProjectsDataContext already filters a client login down to just their own tagged project) — this
// does not re-scope by project itself. Used by App.tsx's login pop-up (PendingApprovalsFlash).
export const clientPendingApprovals = (projects: any[], tree: any): any[] => {
  const out: any[] = [];
  // Same On Hold exclusion as myPendingApprovals above -- Portal.tsx's own sign-off actions are
  // frozen for a held project too (see its `canAct` gate), so nothing here should ask a client to
  // sign off on one anyway.
  projects.filter((p: any) => !isProjectInactive(p)).forEach((p: any) => {
    (tree[p.id]||[]).forEach((ph: any) => {
      (ph.milestones||[]).forEach((ms: any) => {
        if (ms.review==='Implemented Review' && ms.headApprovedImpl && !ms.clientApprovedImpl) out.push({ project:p.name, label:`Sign off milestone — ${ms.name}`, days:daysPending(ms), projectId:p.id, phaseId:ph.id, msId:ms.id });
        (ms.subtasks||[]).forEach((s: any) => {
          if (s.review==='Implemented Review' && s.headApprovedImpl && !s.clientApprovedImpl) out.push({ project:p.name, label:`Sign off sub task — ${s.name}`, days:daysPending(s), projectId:p.id, phaseId:ph.id, msId:ms.id, stId:s.id });
        });
      });
    });
  });
  return out.sort((a,b)=>(b.days??-1)-(a.days??-1));
};

// How many days an item has been sitting in review, based on reviewSince (stamped the moment it
// first queues for review — see applyStatus's Completed branch and Phases.tsx's markImplementedMs/
// markImplementedSt). null when there's no reviewSince to measure from (nothing queued yet). Shared
// by the Dashboard's approval-bottleneck panel, Approvals.tsx's Pending Approvals table, and
// totalPendingApprovals below so all three agree on how long something has actually been stuck.
export const daysPending = (item: any): number | null => item.reviewSince ? Math.max(0, -daysLeft(item.reviewSince)) : null;
// An item counts as genuinely "stuck" (red/urgent) once it's been sitting in review this long. Below
// this it still shows up everywhere it needs to (Approvals.tsx's table, the sidebar badge count) but
// in a neutral color — the point isn't hiding fresh approvals, just not flagging something as urgent
// the instant it's marked Completed by someone who doesn't personally qualify to finalize it.
export const STUCK_APPROVAL_DAYS = 3;
// Threshold for the one-time "welcome back" flash shown when someone (teammate or client) signs in
// after being away for a while -- see App.tsx's login effect (fetchPreviousLoginAt) and Shell's
// InactivityFlash. Compares raw elapsed time against login_logs' most recent PRIOR session (not
// calendar-day buckets), so this is "more than N days" in the literal elapsed-time sense.
export const INACTIVITY_NOTICE_DAYS = 2;
// Total items anywhere in the approval pipeline (Sub Task/Milestone review, the Implemented
// escalation chain, or Client sign-off — anything with a non-empty `review`) across the given
// projects' phase trees, split into `total` (every pending item, shown right away) and `stuck` (been
// sitting in review >= STUCK_APPROVAL_DAYS days, per daysPending above). The sidebar's Phase
// Management/Client Approval notification badge (App.tsx) shows `total` as its number and uses
// `stuck` to decide whether to render red or a neutral color.
export const totalPendingApprovals = (projects: any[], tree: any): { total: number; stuck: number } => {
  let total = 0, stuck = 0;
  const tally = (item: any, team?: any[]) => { if (item.review) { total++; if ((daysPending(item) ?? 0) >= STUCK_APPROVAL_DAYS) stuck++; } else if (carryNeedsApproval(item, team)) { total++; if ((carryDays(item) ?? 0) >= STUCK_APPROVAL_DAYS) stuck++; } };
  // Same On Hold exclusion -- the sidebar's Phase Management/Client Approval badge shouldn't keep
  // counting a held project's frozen-in-place pending items.
  projects.filter((p: any) => !isProjectInactive(p)).forEach((p: any) => {
    (tree[p.id]||[]).forEach((ph: any) => {
      (ph.milestones||[]).forEach((ms: any) => {
        tally(ms, p.team);
        (ms.subtasks||[]).forEach((s: any) => tally(s, p.team));
      });
    });
  });
  return { total, stuck };
};
export const phaseActualEnd = (ph) => {
  const dates = ph.milestones.map(itemDoneDate).filter(Boolean);
  return dates.length ? dates.slice().sort().slice(-1)[0] : '';
};
export const derivedPhaseStatus = (ph) => {
  if(ph.onHold) return 'On Hold';
  if(ph.headConfirmedComplete) return 'Completed';
  const anyStarted = ph.milestones.some(m => m.status!=='Not Started' || isApproved(m));
  return anyStarted ? 'In Progress' : 'Not Started';
};
// Same idea one level down: a milestone reads as "In Progress" the moment it has sub tasks and any
// one of them is actively In Progress, even if the milestone's own stored status is still "Not
// Started" (nobody remembered to flip it manually). This only affects the DISPLAYED badge — the
// stored ms.status is untouched, so the editable status dropdown (StatusControl in Phases.tsx)
// still reflects and edits the real value; only read-only badges show the derived one.
export const derivedMilestoneStatus = (ms) => {
  if (isApproved(ms)) return 'Completed';
  if ((ms.subtasks||[]).length>0 && ms.subtasks.some(s=>s.status==='In Progress')) return 'In Progress';
  return ms.status;
};
export const phaseDurationDays = (ph) => {
  const end = phaseActualEnd(ph);
  if(!ph.start || !end) return null;
  return Math.max(0, Math.round((+new Date(end)-+new Date(ph.start))/864e5));
};

// ---- Gantt Chart: dependency-aware scheduling, team, and critical path --------------------------
// A phase's accountable-for-sign-off person (ph.owner) is set once at creation and never reassigned
// per phase (see Phases.tsx) -- it's almost always just the project's L1 lead on every single row, so
// it doesn't tell a Gantt viewer much about who's actually doing the work. The people who genuinely
// vary phase to phase are whoever's tagged on that phase's milestones/sub tasks -- this pulls that list.
export const phaseTeam = (ph) => {
  const set = new Set();
  (ph.milestones||[]).forEach(ms => {
    (ms.assignees||[]).forEach(a => set.add(a));
    (ms.subtasks||[]).forEach(s => (s.assignees||[]).forEach(a => set.add(a)));
  });
  return Array.from(set);
};

// For every phase, resolves the dates a Gantt should actually draw plus how sure it can be of them:
// 'actual' (both start and end set explicitly in Phase Management), 'estimated' (no explicit dates,
// but at least one milestone deadline to project an end from), or 'unscheduled' (neither -- nothing to
// draw from at all, so it's shown as genuinely unscheduled rather than guessed at). A phase's
// dependency is ph.dependsOn if explicitly set (the "Depends on" picker in Phase Management only ever
// offers EARLIER phases, so a dependency can never point forward -- see there), otherwise it falls back
// to the previous phase in the list, matching what the Gantt already visually implied before this
// existed. Because a dependency is always an earlier phase, processing the list in order guarantees
// each phase's own dependency has already been resolved by the time it's needed.
export const ganttEstimates = (phases) => {
  const out = {};
  phases.forEach((ph, i) => {
    const depId = ph.dependsOn || (i>0 ? phases[i-1].id : null);
    if (ph.start && ph.end) { out[ph.id] = { start: ph.start, end: ph.end, dateSource: 'actual', depId }; return; }
    const depEnd = depId ? ((out[depId] && out[depId].end) || null) : null;
    const deadlines = (ph.milestones||[]).map(m => m.deadline).filter(Boolean);
    if (deadlines.length && depEnd) {
      const latest = deadlines.slice().sort().slice(-1)[0];
      out[ph.id] = { start: depEnd, end: latest > depEnd ? latest : depEnd, dateSource: 'estimated', depId };
    } else {
      out[ph.id] = { start: null, end: null, dateSource: 'unscheduled', depId };
    }
  });
  return out;
};

// The chain of phases that actually determines the project's finish date -- from whichever root phase
// (no dependency) reaches furthest, walking down through whichever child at each branch reaches
// furthest in turn. A phase with no determinable end (dateSource 'unscheduled') simply can't extend a
// path past itself, so it's naturally excluded rather than guessed into the chain. `blockingId` is the
// earliest phase actually ON that path that isn't done yet and whose end has already arrived -- the one
// specific phase worth chasing today, not just "somewhere on the critical path".
export const ganttCriticalPath = (phases, estimates) => {
  const children = {};
  phases.forEach(p => { const dep = estimates[p.id] && estimates[p.id].depId; if (dep) (children[dep] = children[dep]||[]).push(p.id); });
  const cache = {};
  const finishOf = (id) => {
    if (id in cache) return cache[id];
    const est = estimates[id];
    let best = (est && est.end) || null;
    (children[id]||[]).forEach(cid => { const f = finishOf(cid); if (f && (!best || f>best)) best = f; });
    cache[id] = best;
    return best;
  };
  const roots = phases.filter(p => !(estimates[p.id] && estimates[p.id].depId));
  let bestRoot = null, bestFinish = null;
  roots.forEach(r => { const f = finishOf(r.id); if (f && (!bestFinish || f>bestFinish)) { bestFinish = f; bestRoot = r; } });
  const path = new Set<string>();
  let cur = bestRoot;
  while (cur) {
    path.add(cur.id);
    const kids = children[cur.id] || [];
    let next = null, nextF = null;
    kids.forEach(kid => { const f = finishOf(kid); if (f && (!nextF || f>nextF)) { nextF = f; next = phases.find(p=>p.id===kid); } });
    cur = next;
  }
  let blockingId = null;
  for (const id of path) {
    const p = phases.find(pp => pp.id===id);
    const est = estimates[id];
    if (p && !p.headConfirmedComplete && est && est.end && est.end <= TODAY_ISO) { blockingId = id; break; }
  }
  return { path, blockingId };
};

// ---- shared, pure tree-mutation helpers (module scope so Phase Management AND the Client Portal
// mutate the exact same shape of data — approving something in one place is what the other reads) ----
export const mutatePhase = (tree, projId, phId, fn) => ({
  ...tree, [projId]: (tree[projId]||[]).map(ph => ph.id===phId ? fn({...ph}) : ph),
});
export const mutateMs = (tree, projId, phId, msId, fn) => mutatePhase(tree, projId, phId, ph => ({...ph, milestones: ph.milestones.map(m => m.id===msId ? fn({...m}) : m)}));
export const mutateSt = (tree, projId, phId, msId, stId, fn) => mutateMs(tree, projId, phId, msId, m => ({...m, subtasks:(m.subtasks||[]).map(s => s.id===stId ? fn({...s}) : s)}));

/* ---- small reusable pieces shared by Milestone rows & Sub Task rows ---- */
// Pastel accent per hierarchy level so Phases / Milestones / Sub Tasks are easy to tell apart at a glance.
export const LEVEL = {
  phase:     { border:'border-l-sky-300',    ring:'border-sky-200',   chip:'bg-sky-100 text-sky-700',     chipX:'text-sky-400 hover:text-sky-600',     text:'text-sky-600',   link:'text-sky-600 hover:text-sky-700',     solid:'bg-sky-400 hover:bg-sky-500',     badge:'bg-sky-100 text-sky-700',     focus:'focus:border-sky-400',   tint:'bg-sky-50/50',   head:'text-sky-400' },
  milestone: { border:'border-amber-200',    ring:'border-amber-200', chip:'bg-amber-100 text-amber-700', chipX:'text-amber-400 hover:text-amber-600', text:'text-amber-600', link:'text-amber-600 hover:text-amber-700', solid:'bg-amber-400 hover:bg-amber-500', badge:'bg-amber-100 text-amber-700', focus:'focus:border-amber-400', tint:'bg-amber-50/50', head:'text-amber-400' },
  subtask:   { border:'border-blue-200',     ring:'border-blue-200',  chip:'bg-blue-100 text-blue-700',   chipX:'text-blue-400 hover:text-blue-600',   text:'text-blue-600',  link:'text-blue-600 hover:text-blue-700',   solid:'bg-blue-400 hover:bg-blue-500',   badge:'bg-blue-100 text-blue-700',   focus:'focus:border-blue-400',  tint:'bg-blue-50/40',  head:'text-blue-400' },
};
export function AssigneeChips({assignees, roster, onAdd, onRemove, disabled, accent}: any){
  const a = accent || LEVEL.milestone;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(assignees||[]).map(m=>(
        <span key={m} className={`inline-flex items-center gap-1 ${a.chip} rounded-full px-2 py-0.5 text-[11px]`}>
          {m}{!disabled && <button onClick={()=>onRemove(m)} className={a.chipX}>×</button>}
        </span>
      ))}
      {!disabled && (
        <select className={`border border-slate-200 rounded px-1 py-0.5 text-[11px] focus:outline-none ${a.focus}`} value="" onChange={e=>{ if(e.target.value) onAdd(e.target.value); }}>
          <option value="">+ Tag team mate…</option>
          {roster.filter(r=>!(assignees||[]).includes(r.name)).map(r=><option key={r.name} value={r.name}>{r.name} · {r.label}</option>)}
        </select>
      )}
      {(!assignees||assignees.length===0) && disabled && <span className="text-[11px] text-slate-300">Unassigned</span>}
    </div>
  );
}
// `docs` entries carry a real Supabase Storage path (see db.uploadPhaseDoc) once uploaded through
// this component -- d.path present means the filename is clickable and calls onDownload(d). Older
// entries from before real uploads existed only ever had {n: filename} with no path; those still
// render (so nothing already saved disappears) but aren't clickable, since there's no real file
// behind them to fetch.
export function DocsChips({docs, onAttach, onRemove, onDownload, disabled, downloadingId}: any){
  return (
    <div className="flex flex-wrap gap-1 max-w-[170px]">
      {(docs||[]).map((d,i)=>(
        <span key={d.id||i} className="inline-flex items-center gap-1 bg-slate-100 rounded px-1 py-0.5 text-[10px]">
          <Icon name={downloadingId===(d.id||i) ? 'refresh' : docIcon(d.n)} className={`w-3 h-3 shrink-0 ${downloadingId===(d.id||i) ? 'text-brand-500' : docIconTone(d.n)}`}/>
          {d.path && onDownload ? (
            <button type="button" onClick={()=>onDownload(d)} className="truncate max-w-[70px] hover:underline hover:text-brand-700 text-left" title="Download">{d.n}</button>
          ) : (
            <span className="truncate max-w-[70px]" title={d.path ? d.n : `${d.n} — no file on record`}>{d.n}</span>
          )}
          {d.uploadedAt && <span className="text-slate-400 whitespace-nowrap shrink-0" title={`Uploaded ${new Date(d.uploadedAt).toLocaleString('en-US',{dateStyle:'medium', timeStyle:'short'})}`}>{new Date(d.uploadedAt).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</span>}
          {!disabled && <button onClick={()=>onRemove(i)} className="text-red-400">×</button>}
        </span>
      ))}
      {!disabled && (
        <label className="cursor-pointer text-brand-600 hover:text-brand-700 text-[10px] border border-dashed border-brand-300 rounded px-1 py-0.5">+ Attach
          <input type="file" multiple accept={DOC_ACCEPT} className="hidden" onChange={e=>{onAttach(e.target.files); e.target.value='';}}/>
        </label>
      )}
    </div>
  );
}
// A single decision control shared by the two single-stage approvals (up to L2 finalizes Sub Tasks,
// L1 finalizes Milestones & Phases — see approverLevelFor/actorQualifies above) plus the multi-stage
// "Implemented" escalation (every project-team level more senior than whoever pushed it, walked one
// at a time up to L1, then the Client Owner signs off in the Client Portal). `actorLevel` is null for
// a read-only viewer (e.g. a Guest teammate) — every interactive branch below requires a real level
// match, so passing null just renders the status badge with no controls.
export function ApprovalFlow({item, actorLevel, kind, project, admin, onDecide, onMarkImplemented, onChainApprove, onCancelImpl}: any){
  const approverLevel = approverLevelFor(kind, project);
  const approverDesignation = admin ? designationForLevel(approverLevel, admin) : '';
  const approverLabel = approverDesignation ? `${approverLevel} · ${approverDesignation}` : approverLevel;
  const locked = isApproved(item);
  const pendingReview = item.review && item.review!=='Implemented Review';
  const chain = item.implChain || [];
  const nextChainLevel = chain[0];
  const nextChainDesignation = admin && nextChainLevel ? designationForLevel(nextChainLevel, admin) : '';
  const nextChainLabel = nextChainLevel ? (nextChainDesignation ? `${nextChainLevel} · ${nextChainDesignation}` : nextChainLevel) : '';
  return (
    <div className="flex flex-row flex-wrap items-center gap-1">
      {item.review==='Implemented Review'
        ? <Badge cls={statusColor(item.headApprovedImpl ? 'Client Review' : 'Head Review')}>{item.headApprovedImpl ? 'Awaiting Client' : `Pending ${nextChainLabel} approval`}</Badge>
        : pendingReview ? <Badge cls={statusColor('Head Review')}>{`Pending ${approverLabel} approval`}</Badge>
        : item.status==='Implemented' ? <Badge cls={statusColor('Implemented')}><span className="inline-flex items-center gap-1"><Icon name="rocket" className="w-3 h-3"/> Implemented</span></Badge>
        : locked ? <Badge cls={statusColor('Approved')}>✓ Approved</Badge>
        : <span className="text-[11px] text-slate-300">—</span>}

      {pendingReview && actorLevel===approverLevel && (
        <select className="border border-slate-200 rounded px-1 py-0.5 text-[11px] focus:outline-none" defaultValue="" onChange={e=>{ if(e.target.value){ onDecide(e.target.value); e.target.value=''; } }}>
          <option value="">Decision…</option>
          {HEAD_DECISIONS.map(o=><option key={o}>{o}</option>)}
        </select>
      )}

      {item.review==='Implemented Review' && !item.headApprovedImpl && nextChainLevel && actorLevel===nextChainLevel && (
        <div className="flex gap-1">
          <button onClick={onChainApprove} className="bg-indigo-500 text-white rounded px-1.5 py-0.5 text-[10px] whitespace-nowrap">Approve{chain.length>1?` (${chain.length-1} more)`:' → Client'}</button>
          <button onClick={onCancelImpl} className="bg-orange-400 text-white rounded px-1.5 py-0.5 text-[10px]">Cancel</button>
        </div>
      )}
      {item.review==='Implemented Review' && item.headApprovedImpl && (
        <div className="text-[10px] text-violet-600 max-w-[130px] leading-tight">Awaiting Client Owner sign-off in the Client Portal.</div>
      )}

      {locked && !item.review && item.status!=='Implemented' && actorLevel && actorQualifies(kind, actorLevel) && (
        <button onClick={onMarkImplemented} className="bg-violet-500 hover:bg-violet-600 text-white rounded px-1.5 py-0.5 text-[10px] whitespace-nowrap inline-flex items-center gap-1"><Icon name="rocket" className="w-3 h-3"/> Mark Implemented</button>
      )}
    </div>
  );
}


export const gInp = "border border-slate-200 rounded px-1.5 py-1 text-xs w-full focus:outline-none focus:border-brand-400";
export const RAG = ['Low','Medium','High'];

/* ============================ REPORTS: charts ============================
   The recharts-dependent chart wrapper components (BarChartMini, HBarChartMini, LineChartMini,
   DonutChartMini, ChartBlock, CHART_COLORS) that used to live here moved to `chartWidgets.tsx`
   (2026-08-24, perf pass). shared.tsx is imported eagerly by App.tsx on every page load; recharts
   is a large library only actually needed by the Reports screen, so keeping it out of shared.tsx
   keeps it out of the eager bundle. Import from '../chartWidgets' (screens) instead. */

// ---- month-bucket helpers, used by every trend chart above ----
// Ascending list of the last `n` months (oldest first, current month last), as both a 'YYYY-MM' key
// (for matching against stored dates) and a short display label (e.g. 'Jan 26').
export const lastNMonths = (n: number): {key:string,label:string}[] => {
  const out: {key:string,label:string}[] = [];
  const base = new Date(TODAY_ISO+'T00:00:00');
  for (let i=n-1; i>=0; i--) {
    const dt = new Date(base.getFullYear(), base.getMonth()-i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
    out.push({ key, label: dt.toLocaleDateString('en-US',{month:'short', year:'2-digit'}) });
  }
  return out;
};
// How many `items` have `dateField` falling in each of the last-N-months buckets.
export const countByMonth = (items: any[], dateField: string, months: {key:string,label:string}[]) => {
  const counts: Record<string, number> = {};
  months.forEach(m=>counts[m.key]=0);
  (items||[]).forEach(it=>{ const k=String(it[dateField]||'').slice(0,7); if (k in counts) counts[k]++; });
  return months.map(m=>({ month: m.label, count: counts[m.key] }));
};
// Sum of `amountField` for items (optionally filtered by `filterFn`) whose `dateField` falls in each
// month bucket -- the revenue-trend chart's data source.
export const sumByMonth = (items: any[], dateField: string, amountField: string, months: {key:string,label:string}[], filterFn?: (it:any)=>boolean) => {
  const sums: Record<string, number> = {};
  months.forEach(m=>sums[m.key]=0);
  (items||[]).filter(it=>!filterFn || filterFn(it)).forEach(it=>{ const k=String(it[dateField]||'').slice(0,7); if (k in sums) sums[k]+=(Number(it[amountField])||0); });
  return months.map(m=>({ month: m.label, amount: sums[m.key] }));
};

export const REPORT_CATALOG: any = {
  'Executive Reports': [
    { key:'portfolio', label:'Project Portfolio Summary' },
    { key:'revenue', label:'Revenue vs Delivery' },
    { key:'revenuetrend', label:'Revenue Trend (12 Months)' },
    { key:'riskdash', label:'Risk Dashboard' },
    { key:'margin', label:'Margin Analysis' },
    { key:'billingsummary', label:'Billing & Payment Status' },
    { key:'billingaging', label:'Collections Aging' },
    { key:'portfoliomix', label:'Portfolio Mix' },
  ],
  'Project Reports': [
    { key:'phasecompletion', label:'Phase Completion' },
    { key:'deliverablestatus', label:'Deliverable Status' },
    { key:'carryforward', label:'Carry Forwarded Items' },
    { key:'overdue', label:'Overdue Activities' },
    { key:'pendingapprovals', label:'Pending Approvals' },
    { key:'deliverablebudget', label:'Deliverable Budget & Hours' },
    { key:'timeline', label:'Project Timeline (Days Remaining)' },
    { key:'velocity', label:'Delivery Velocity (12 Months)' },
    { key:'riskissuetrend', label:'Risk & Issue Trend (12 Months)' },
  ],
  'Team Reports': [
    { key:'utilization', label:'Consultant Utilization' },
    { key:'deptperf', label:'Department Performance' },
    { key:'availability', label:'Resource Availability' },
    { key:'roleworkload', label:'Workload by Role' },
    { key:'capacityforecast', label:'Capacity Headroom Forecast' },
    { key:'utildist', label:'Utilization Distribution' },
  ],
  'Client Reports': [
    { key:'clientpending', label:'Pending Deliverables' },
    { key:'approvaltracker', label:'Approval Tracker' },
    { key:'clientbilling', label:'Client Billing Summary' },
    { key:'clientrisk', label:'Client Risk & Health' },
    { key:'clientengagement', label:'Client Engagement Footprint' },
    { key:'clientrevenue', label:'Client Revenue Contribution' },
    { key:'clientriskheat', label:'Client Risk Heat' },
    { key:'clientmix', label:'Industry & Engagement Mix' },
  ],
};



// ---- CRM calendar: status, replies (Yes / No / Maybe) and "did it happen?" checks -----------------
export const CRM_EVENT_STATUS: Record<string, { label: string; chip: string; pill: string; bar: string; strike: boolean }> = {
  Upcoming:    { label: 'Upcoming',    chip: 'bg-blue-100 text-blue-700',       pill: 'bg-blue-100 text-blue-700',       bar: 'bg-blue-500',    strike: false },
  Completed:   { label: 'Completed',   chip: 'bg-emerald-100 text-emerald-700', pill: 'bg-emerald-100 text-emerald-700', bar: 'bg-emerald-500', strike: true },
  Cancelled:   { label: 'Cancelled',   chip: 'bg-red-100 text-red-700',         pill: 'bg-red-100 text-red-700',         bar: 'bg-red-500',     strike: true },
  Rescheduled: { label: 'Rescheduled', chip: 'bg-yellow-100 text-yellow-800',   pill: 'bg-yellow-100 text-yellow-800',   bar: 'bg-yellow-400',  strike: true },
};
export const crmEventStatus = (e: any): string => (e?.status && CRM_EVENT_STATUS[e.status]) ? e.status : (e?.done ? 'Completed' : 'Upcoming');
export const fmtClock = (hhmm?: string): string => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || ''); if (!m) return hhmm || '';
  const h = Number(m[1]); return `${h % 12 || 12}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
};
export const crmEventTimeText = (e: any): string => e?.startTime ? `${fmtClock(e.startTime)}${e.endTime ? ' – ' + fmtClock(e.endTime) : ''}` : (e?.time || '');
// The moment the meeting was expected to finish. Older events (only a free-text time) have none, so they are never auto-asked.
export const crmEventEnd = (e: any): Date | null => (e?.date && e?.endTime) ? new Date(`${e.date}T${e.endTime}:00`) : null;
export const crmEventNeedsConfirm = (e: any, now: Date = new Date()): boolean => { const end = crmEventEnd(e); return !!end && crmEventStatus(e) === 'Upcoming' && end.getTime() <= now.getTime(); };
export const crmRsvpKey = (eventId: string, email: string) => `crmrsvp:${eventId}:${(email || '').toLowerCase()}`;
export const crmRsvpMap = (admin: any, eventId: string): Record<string, any> => {
  const pre = `crmrsvp:${eventId}:`; const out: Record<string, any> = {};
  Object.keys(admin || {}).forEach(k => { if (k.startsWith(pre) && admin[k]?.answer) out[k.slice(pre.length)] = admin[k]; });
  return out;
};
export const RSVP_ANSWERS = ['Yes', 'No', 'Maybe'];
export const RSVP_STYLE: Record<string, string> = { Yes: 'bg-emerald-100 text-emerald-700', No: 'bg-red-100 text-red-700', Maybe: 'bg-amber-100 text-amber-700' };
// Save a reply and tell everyone else on the event (the person who created it and everyone tagged).
export function respondToCrmEvent(ctx: { patchAdmin: any; addNotification: any }, ev: { id: string; title: string; date: string; startTime?: string; time?: string; owner?: string; attendees?: string[] },
  answer: string, me: { email: string; name: string }) {
  const email = (me.email || '').toLowerCase(); if (!email || !ev?.id) return;
  ctx.patchAdmin(crmRsvpKey(ev.id, email), { eventId: ev.id, email, name: me.name || email, answer, at: new Date().toISOString() });
  const others = Array.from(new Set([ev.owner || '', ...(ev.attendees || [])].map(x => (x || '').toLowerCase()).filter(x => x && x !== email)));
  if (others.length) ctx.addNotification({ type: 'CRM Event RSVP', priority: 'normal', forEmails: others, eventId: ev.id, eventDate: ev.date,
    message: `${me.name || email} replied ${answer} to "${ev.title}" on ${ev.date.split('-').reverse().join('-')}${crmEventTimeText(ev as any) ? ' (' + crmEventTimeText(ev as any) + ')' : ''}.` });
}
export function RsvpButtons({ ev, compact }: { ev: any; compact?: boolean }) {
  const { admin, patchAdmin } = React.useContext(AdminDataContext) as any;
  const { addNotification } = React.useContext(PhaseDataContext) as any;
  const { email, profile } = React.useContext(CurrentUserContext) as any;
  const mine = admin?.[crmRsvpKey(ev.id, email)]?.answer || '';
  return (
    <div className="flex items-center gap-1.5">
      {!compact && <span className="text-[11px] text-slate-400 mr-0.5">Will you attend?</span>}
      {RSVP_ANSWERS.map(a => (
        <button key={a} type="button" onClick={() => respondToCrmEvent({ patchAdmin, addNotification }, ev, a, { email, name: profile?.name || email })}
          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${mine === a ? RSVP_STYLE[a] + ' border-transparent' : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'}`}>{a}</button>
      ))}
    </div>
  );
}
// Bell items asking the person who created a meeting to confirm what happened once its end time has passed.
export const crmEventConfirmItems = (admin: any, email: string, now: Date = new Date()): any[] => {
  const me = (email || '').toLowerCase(); if (!me) return [];
  const list: any[] = Array.isArray(admin?.[CRM_REMINDERS_KEY]) ? admin[CRM_REMINDERS_KEY] : [];
  return list.filter(e => (e.owner || '').toLowerCase() === me && crmEventNeedsConfirm(e, now)).map(e => ({
    id: `CRMCONF-${e.id}`, type: 'CRM Event Confirm', when: e.date, priority: 'high', local: true, eventId: e.id, eventDate: e.date, forEmails: [me],
    message: `Did "${e.title}" happen? It was due to end at ${fmtClock(e.endTime)}. Confirm it as completed, cancelled or rescheduled.`,
  }));
};

// Bell reminders for Staffing (weekly counts, onboarding approval, visit reports and schedule, statutory filings).
export const staffAlertItems = (admin: any, email: string, today: string = TODAY_ISO): any[] => {
  if (!email || !crmUser(email, admin)) return [];
  const can = (sec: string) => staffCan(email, admin, sec, 'View'), edit = (sec: string) => staffCan(email, admin, sec, 'Edit');
  const wd = workDuty(email, admin, today);
  return staffAlertsFn({ admin, email, today, can, edit, isL1: isL1(email, admin), inCharge: staffIsInCharge(email, admin), roles: staffRoleIds(email, admin), work: { pending: wd.pendingWeeks.length + wd.pendingGeneral.length, review: wd.toReview.length } })
    .map(x => ({ id: x.id, type: 'Staff Alert', when: today, priority: x.priority, local: true, forEmails: [email.toLowerCase()], message: x.message, to: x.to }));
};

// ---- CRM calendar event reminders --------------------------------------------------------------
// The CRM calendar itself (admin_data 'crm:events') is Super Admin only. Events that tag teammates are
// mirrored as a small public list ('crmreminders': title, date, time, who is tagged) so each tagged
// person's own app can show a day-before and same-day reminder without reading any CRM data.
export const CRM_REMINDERS_KEY = 'crmreminders';
export const addDaysISO = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const crmEventReminders = (admin: any, email: string, today: string = TODAY_ISO): any[] => {
  const me = (email || '').toLowerCase(); if (!me) return [];
  const list: any[] = Array.isArray(admin?.[CRM_REMINDERS_KEY]) ? admin[CRM_REMINDERS_KEY] : [];
  const tomorrow = addDaysISO(today, 1); const out: any[] = [];
  list.forEach(e => {
    if (e.done || (e.status && e.status !== 'Upcoming') || !(e.attendees || []).some((a: string) => (a || '').toLowerCase() === me)) return;
    const kind = e.date === today ? 'today' : e.date === tomorrow ? 'tomorrow' : '';
    if (!kind) return;
    out.push({
      id: `CRMREM-${e.id}-${kind}`, type: 'CRM Event Reminder', when: today, priority: kind === 'today' ? 'high' : 'normal', local: true, kind, eventId: e.id,
      eventTitle: e.title, eventDate: e.date, eventTime: e.time || '', owner: e.owner || '', attendees: e.attendees || [], forEmails: [me],
      message: `${kind === 'today' ? 'Today' : 'Tomorrow'}${e.time ? ' at ' + e.time : ''}: ${e.title}${e.eventType ? ' (' + e.eventType + ')' : ''}`,
    });
  });
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'today' ? -1 : 1));
};
