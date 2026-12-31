// Supabase read/write layer for Trace PMT.
//
// The app's screens and shared.tsx mutate helpers all operate on the original in-memory mock
// shapes (camelCase fields, e.g. `noOfSbu`, `billingDueDate`). Rather than rewrite every screen to
// speak snake_case/DB shapes directly, this file is the single translation boundary: `loadAll()`
// fetches every table and maps DB rows back into the exact shapes shared.tsx used to seed locally,
// and the `sync*` helpers take a (previous, next) pair of in-memory state — as already produced by
// the app's existing setState updaters — and persist only what actually changed.
//
// Change detection is by object *reference*, not deep equality: every mutate helper in the app
// (mutatePhase/mutateMs/mutateSt, the `rs.map(r => r.id===id ? {...r,...patch} : r)` pattern used
// throughout Risks/Issues/Changes/etc.) already creates a new object/array only for what actually
// changed and reuses the old reference for everything else. That means `prev[i] !== next[i]` is a
// correct, cheap way to find changed/added rows without a full JSON diff.
import { supabase } from './supabaseClient';
import { merge3 } from './merge';
import { selectAll } from './paging';
import { DEFAULT_PROJECT_SETTINGS, DEFAULT_ADMIN_DATA } from './shared';
import { ROW_LISTS, ROW_TABLES, SHARED_TABLE, groupRows, changedIds, planRowSave } from './rowLists';

// Atomically reserves the next sequential display ID for this account's tenant (e.g. 'R-004',
// 'IS-012') via the next_seq_id() Postgres function -- a real per-tenant counter row locked and
// incremented server-side, instead of the old client-side "scan the loaded list, pick max+1"
// approach, which could hand two people creating a record at the same moment the same next number
// (and since writes are upsert-by-id, the second one would silently overwrite the first).
export async function nextSeqId(prefix: string): Promise<string> {
  const { data, error } = await supabase.rpc('next_seq_id', { p_prefix: prefix });
  if (error) throw error;
  return data as string;
}

/* ============================ tenant context ============================ */
// Set once per session (App.tsx, right after resolving the signed-in user's platform_users row) and
// read by every toDb mapper below so new rows always carry the caller's own tenant_id -- Postgres
// RLS's `with check` clause on every table requires tenant_id = current_tenant_id(), so a write with
// the wrong tenant_id (or none) is rejected server-side regardless of what the client sends.
let TENANT_ID: string | null = null;
export const setTenantId = (id: string | null) => { TENANT_ID = id; };
export const getTenantId = () => TENANT_ID;

// A project loaded before the team[] column existed (or one whose team hasn't been touched since)
// only has the old 4 fixed columns populated -- synthesize a team[] from them (L1=Strategic Lead,
// L2=Project Head, L3=PM, L4=Associate, the same default mapping Administration -> Roles &
// Permissions seeds) so nothing already assigned is lost. Once the project is saved again, projectToDb
// below writes the real team[] column and keeps the 4 legacy columns in sync as a derived courtesy.
const synthesizeTeamFromLegacy = (r: any) => ([
  [r.strategic_lead, 'L1'], [r.project_head, 'L2'], [r.pm, 'L3'], [r.associate, 'L4'],
] as [string, string][]).filter(([name]) => name).map(([name, level]) => ({ name, level }));

/* ============================ mappers: DB row -> app shape ============================ */
export const projectFromDb = (r: any) => ({
  id: r.id, name: r.name, client: r.client, category: r.category, industry: r.industry,
  noOfSbu: r.no_of_sbu, consultingCategory: r.consulting_category, engagement: r.engagement,
  start: r.start_date, end: r.end_date, monthlyFee: r.monthly_fee, directCost: r.direct_cost,
  strategicLead: r.strategic_lead, projectHead: r.project_head, pm: r.pm, associate: r.associate,
  // Dynamic hierarchy-level team list (Project Master -> Project Team) -- see synthesizeTeamFromLegacy
  // above for pre-existing projects that predate this column.
  team: (r.team && r.team.length) ? r.team : synthesizeTeamFromLegacy(r),
  // Guest Teammates (Project Master -> Guest Teammates) -- names of existing teammates given
  // read-only, Phase-Management-only access to this project without being on its approval-chain team.
  guests: r.guests || [],
  clients: r.clients || [], clientLocation: r.client_location, clientWebsite: r.client_website,
  clientSoftware: r.client_software || [], status: r.status, priority: r.priority, billing: r.billing,
  billingDueDate: r.billing_due_date, completion: r.completion, risk: r.risk, sla: r.sla,
  margin: r.margin, paymentStatus: r.payment_status, visitsMonth: r.visits_month,
  visitsTotal: r.visits_total, confirmed: r.confirmed, extension: r.extension,
  specialRequest: r.special_request, paymentReceipts: r.payment_receipts || [],
  _key: r.id,
});
// supportBy (was "owner") is who's tagged to address/resolve the risk -- only they (or Admin) can
// change status/mitigation or add a remark, see Risks.tsx. addedBy/addedAt record who logged it and
// when, shown read-only in the detail modal. remarks/docs mirror Phase Management's sub task shape
// (`{id,text,by,at}` / `{id,n,path,size,uploadedAt,uploadedBy}`).
export const riskFromDb = (r: any) => ({ id: r.id, project: r.project, desc: r.description, supportBy: r.support_by, addedBy: r.added_by, addedAt: r.added_at, prob: r.prob, impact: r.impact, mitigation: r.mitigation, target: r.target, status: r.status, remarks: r.remarks || [], docs: r.docs || [] });
// desc reuses the existing `root` column (previously "Root Cause", now a free-text issue
// description) rather than adding a new one. tags/remarks are jsonb arrays; pending_status +
// sign_off_* track the assignee-marks-Resolved/Closed -> L1 sign-off flow (see Issues.tsx).
export const issueFromDb = (r: any) => ({ id: r.id, project: r.project, desc: r.root, raisedBy: r.raised_by, assignee: r.assignee, tags: r.tags || [], severity: r.severity, priority: r.priority, due: r.due, status: r.status, pendingStatus: r.pending_status, signOffRequestedBy: r.sign_off_requested_by, signOffRequestedAt: r.sign_off_requested_at, signedOffBy: r.signed_off_by, signedOffAt: r.signed_off_at, addedBy: r.added_by, addedAt: r.added_at, remarks: r.remarks || [] });
export const changeFromDb = (r: any) => ({ id: r.id, desc: r.description, reason: r.reason, impact: r.impact, budget: r.budget, timeline: r.timeline, status: r.status, date: r.request_date });
export const eventFromDb = (r: any) => ({ id: r.id, date: r.event_date, type: r.type, title: r.title, project: r.project, tags: r.tags || [], status: r.status });
export const docFromDb = (r: any) => ({ id: r.id, name: r.name, industry: r.industry, usedIn: r.used_in, function: r.function, addedOn: r.added_on, filePath: r.file_path, fileName: r.file_name, fileSize: r.file_size, uploadedAt: r.uploaded_at, status: r.status, uploadedBy: r.uploaded_by });
export const deliverableFromDb = (r: any) => ({ id: r.id, name: r.name, project: r.project, dept: r.dept, owner: r.owner, reviewer: r.reviewer, approver: r.approver, priority: r.priority, hours: r.hours, budget: r.budget, start: r.start_date, due: r.due_date, status: r.status, revision: r.revision, clientApproval: r.client_approval, internalApproval: r.internal_approval });
const deliverableToDb = (d: any) => ({ tenant_id: TENANT_ID, id: d.id, name: d.name, project: d.project, dept: d.dept, owner: d.owner, reviewer: d.reviewer, approver: d.approver, priority: d.priority, hours: d.hours || 0, budget: d.budget || 0, start_date: d.start || null, due_date: d.due || null, status: d.status, revision: d.revision, client_approval: d.clientApproval, internal_approval: d.internalApproval });
export const teamFromDb = (r: any) => ({ name: r.name, role: r.role, dept: r.dept, util: r.util, avail: r.avail, capacity: r.capacity });
const teamToDb = (t: any) => ({ tenant_id: TENANT_ID, name: t.name, role: t.role, dept: t.dept, util: t.util || 0, avail: t.avail, capacity: t.capacity });
export const invoiceFromDb = (r: any) => ({ id: r.id, project: r.project_id, invoiceDate: r.invoice_date, dueDate: r.due_date, receivedDate: r.received_date, amount: r.amount, status: r.status, recordedBy: r.recorded_by, locked: r.locked, lockedAt: r.locked_at, lockedBy: r.locked_by, autoGenerated: r.auto_generated });
const invoiceToDb = (i: any) => ({ tenant_id: TENANT_ID, id: i.id, project_id: i.project, invoice_date: i.invoiceDate || null, due_date: i.dueDate || null, received_date: i.receivedDate || null, amount: i.amount || 0, status: i.status, recorded_by: i.recordedBy || null, locked: !!i.locked, locked_at: i.lockedAt || null, locked_by: i.lockedBy || null, auto_generated: !!i.autoGenerated });
export const notificationFromDb = (r: any) => ({ ...(r.payload || {}), id: r.id, createdAt: r.created_at });
// Communication messages: same insert-only, jsonb-payload shape as notifications above (id/
// tenant_id/created_at columns, everything else -- projectId, author, body, attachments, mentions,
// parentId for a thread reply -- lives in payload).
export const channelMessageFromDb = (r: any) => ({ ...(r.payload || {}), id: r.id, createdAt: r.created_at });
export async function insertChannelMessage(m: any) {
  const { error } = await supabase.from('channel_messages').insert({ tenant_id: TENANT_ID, id: m.id, payload: m });
  if (error) throw error;
}

// Ping "seen by" read receipts (channel_seen: one row per project+user, see the create_channel_seen
// migration). channelSeenFromDb reassembles the flat row list into { [projectId]: { [email]:
// lastSeenAtISO } }, same nested-map shape monthlyPlan uses above. upsertChannelSeen fires whenever
// someone opens a project's Ping channel (or a new message lands while they have it open) -- see
// markPingRead/App.tsx -- upserting on the (project_id, user_email) primary key so each person only
// ever has exactly one row per project, no growth over time.
export const channelSeenFromDb = (rows: any[]): Record<string, Record<string, string>> => {
  const out: Record<string, Record<string, string>> = {};
  (rows || []).forEach((r: any) => {
    out[r.project_id] = out[r.project_id] || {};
    out[r.project_id][r.user_email] = r.last_seen_at;
  });
  return out;
};
export async function upsertChannelSeen(projectId: string, userEmail: string, at: string) {
  if (!projectId || !userEmail) return;
  const { error } = await supabase.from('channel_seen').upsert(
    { tenant_id: TENANT_ID, project_id: projectId, user_email: userEmail, last_seen_at: at },
    { onConflict: 'project_id,user_email' }
  );
  if (error) throw error;
}

// User Login Log Book (Administration -> last tab, Super Admin only). Both tables are plain flat
// columns (not the notifications table's jsonb payload shape) since every row here needs to be
// filtered/sorted by user and time directly — see the create_login_logs_and_activity_logs migration.
export const loginLogFromDb = (r: any) => ({ id: r.id, userEmail: r.user_email, userName: r.user_name, at: r.at });
export const activityLogFromDb = (r: any) => ({ id: r.id, userEmail: r.user_email, userName: r.user_name, module: r.module, action: r.action, project: r.project, at: r.at });

// The 4 legacy single-name columns, derived from team[] (L1/L2/L3/L4 respectively) purely so the
// database row stays informative/backward-compatible -- the app itself reads project.team
// everywhere now, these are never read back for logic.
const legacyRolesFromTeam = (team: any[]) => {
  const find = (lvl: string) => (team || []).find((t: any) => t.level === lvl)?.name || null;
  return { strategic_lead: find('L1'), project_head: find('L2'), pm: find('L3'), associate: find('L4') };
};

/* ============================ mappers: app shape -> DB row ============================ */
const projectToDb = (p: any) => ({
  tenant_id: TENANT_ID,
  id: p.id, name: p.name, client: p.client, category: p.category, industry: p.industry,
  no_of_sbu: p.noOfSbu || null, consulting_category: p.consultingCategory, engagement: p.engagement,
  start_date: p.start || null, end_date: p.end || null, monthly_fee: p.monthlyFee || 0, direct_cost: p.directCost || 0,
  ...legacyRolesFromTeam(p.team || []), team: p.team || [], guests: p.guests || [],
  clients: p.clients || [], client_location: p.clientLocation, client_website: p.clientWebsite,
  client_software: p.clientSoftware || [], status: p.status, priority: p.priority, billing: p.billing,
  billing_due_date: p.billingDueDate || null, completion: p.completion || 0, risk: p.risk, sla: p.sla,
  margin: p.margin, payment_status: p.paymentStatus, visits_month: p.visitsMonth || 0,
  visits_total: p.visitsTotal || 0, confirmed: !!p.confirmed, extension: p.extension || null,
  special_request: p.specialRequest || null, payment_receipts: p.paymentReceipts || [],
});
const riskToDb = (r: any) => ({ tenant_id: TENANT_ID, id: r.id, project: r.project, description: r.desc, support_by: r.supportBy || null, added_by: r.addedBy || null, added_at: r.addedAt || null, prob: r.prob, impact: r.impact, mitigation: r.mitigation, target: r.target || null, status: r.status, remarks: r.remarks || [], docs: r.docs || [] });
const issueToDb = (i: any) => ({ tenant_id: TENANT_ID, id: i.id, project: i.project, root: i.desc, raised_by: i.raisedBy, assignee: i.assignee, tags: i.tags || [], severity: i.severity, priority: i.priority, due: i.due || null, status: i.status, pending_status: i.pendingStatus || null, sign_off_requested_by: i.signOffRequestedBy || null, sign_off_requested_at: i.signOffRequestedAt || null, signed_off_by: i.signedOffBy || null, signed_off_at: i.signedOffAt || null, added_by: i.addedBy || null, added_at: i.addedAt || null, remarks: i.remarks || [] });
const changeToDb = (c: any) => ({ tenant_id: TENANT_ID, id: c.id, description: c.desc, reason: c.reason, impact: c.impact, budget: c.budget, timeline: c.timeline, status: c.status, request_date: c.date || null });
const eventToDb = (e: any) => ({ tenant_id: TENANT_ID, id: e.id, event_date: e.date || null, type: e.type, title: e.title, project: e.project, tags: e.tags || [], status: e.status });
const docToDb = (d: any) => ({ tenant_id: TENANT_ID, id: d.id, name: d.name, industry: d.industry, used_in: d.usedIn, function: d.function, added_on: d.addedOn || null, file_path: d.filePath || null, file_name: d.fileName || null, file_size: d.fileSize || null, uploaded_at: d.uploadedAt || null, status: d.status || 'Pending Approval', uploaded_by: d.uploadedBy || null });

/* ============================ initial load ============================ */
// Every row of a one-row-per-record list, in the order the records were added (the server returns at most 1000 a call).
async function loadRowList(table: string): Promise<any[]> {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select('data').order('seq').range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []).map((r: any) => r.data));
    if ((data || []).length < 1000) return out;
  }
}

export async function loadAll() {
  const ownTable = Promise.all(Object.entries(ROW_LISTS).filter(([, table]) => table !== SHARED_TABLE)
    .map(async ([key, table]) => [key, await loadRowList(table)] as [string, any[]]));
  const sharedTable = selectAll(() => supabase.from(SHARED_TABLE).select('list,data').order('seq'))
    .then(({ data, error }) => { if (error) throw error; return groupRows(data || []); });
  const rowListsLoading = Promise.all([ownTable, sharedTable]).then(([a, b]) => [...a, ...b]);
  rowListsLoading.catch(() => {}); // reported where it is awaited below
  const [projects, phaseTrees, risks, issues, changes, events, docs, deliverables, team, admin, settings, notifications, invoices, monthlyPlans, channelMessages, channelSeenRows] = await Promise.all([
    selectAll(() => supabase.from('projects').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('phase_trees').select('*').order('project_id')),
    selectAll(() => supabase.from('risks').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('issues').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('change_requests').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('calendar_events').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('library_docs').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('deliverables').select('*').order('id')),
    selectAll(() => supabase.from('team').select('*').order('tenant_id').order('name')),
    selectAll(() => supabase.from('admin_data').select('*').order('tenant_id').order('key')),
    supabase.from('app_settings').select('*').maybeSingle(),
    // Capped (2026-08-24, perf pass): notifications is the largest and only unboundedly-growing
    // table loaded here (login_logs/activity_logs are already fetched separately with their own
    // .limit() elsewhere in this file). The notification bell (shared.tsx) only ever shows what's
    // currently loaded and marks it read client-side via localStorage -- it never needs full history,
    // so capping to the most recent 300 is safe and just protects against this query growing
    // unbounded as the tenant accumulates activity over time.
    supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(300),
    selectAll(() => supabase.from('invoices').select('*').order('created_at').order('id')),
    selectAll(() => supabase.from('monthly_plans').select('*').order('project_id').order('month')),
    // Newest 1500 only (2026-12 perf pass): Ping history grows forever and every user downloaded all of it on
    // every load. Fetched newest-first so the cap keeps the recent ones, then flipped back to oldest-first below.
    selectAll(() => supabase.from('channel_messages').select('*').order('created_at', { ascending: false }).order('id'), 1500),
    // Tiny table (one row per user per project, not per message) -- see channel_seen migration.
    selectAll(() => supabase.from('channel_seen').select('*').order('project_id').order('user_email')),
  ]);

  for (const r of [projects, phaseTrees, risks, issues, changes, events, docs, deliverables, team, admin, settings, notifications, invoices, monthlyPlans, channelMessages, channelSeenRows]) {
    if (r.error) throw r.error;
  }

  if (channelMessages.data) channelMessages.data = channelMessages.data.slice().reverse();

  const tree: any = {};
  (phaseTrees.data || []).forEach((row: any) => { tree[row.project_id] = row.tree || []; });

  // Monthly Plan (Delivery -> Monthly Plan): keyed two levels deep, project then month ('YYYY-MM'),
  // same nesting Dashboard-style screens use for tree -- one row per (project, month) in the DB,
  // reassembled here into monthlyPlans[projectId][month] = rows[].
  const monthlyPlan: any = {};
  (monthlyPlans.data || []).forEach((row: any) => {
    monthlyPlan[row.project_id] = monthlyPlan[row.project_id] || {};
    monthlyPlan[row.project_id][row.month] = row.rows || [];
  });

  // Merge over DEFAULT_ADMIN_DATA / DEFAULT_PROJECT_SETTINGS so a key with no row yet (e.g. right
  // after clearing the database) falls back to a safe empty/default shape instead of `undefined` —
  // the Administration and Project Master screens read these fields unguarded.
  const adminData: any = { ...DEFAULT_ADMIN_DATA };
  (admin.data || []).forEach((row: any) => { adminData[row.key] = row.value; });
  const rowLists = await rowListsLoading;
  rowLists.forEach(([key, list]) => { adminData[key] = list; });
  // Clients can't read the full 'users' row (it lists every account in the tenant) -- the database
  // hides it from them and serves just themselves + their own project's people through this RPC.
  // For everyone else the row is present and this never runs. If the RPC isn't deployed yet the
  // call simply errors and the (still-readable) row is used as before.
  if (!(admin.data || []).some((row: any) => row.key === 'users')) {
    const r = await supabase.rpc('client_visible_users');
    if (!r.error && Array.isArray(r.data)) adminData.users = r.data;
  }
  // Clients can't read the projects table either (it carries fees, cost and receipts): the database
  // serves their own project through this RPC, with only what their screens use. Same test as above.
  let projectRows: any[] = projects.data || [];
  if (!(admin.data || []).some((row: any) => row.key === 'users')) {
    const r = await supabase.rpc('client_projects');
    if (!r.error && Array.isArray(r.data)) projectRows = r.data;
  }
  // Same for announcements: clients get only the live ones addressed to clients or everyone, not the row
  // that also holds the staff-only ones.
  if (!(admin.data || []).some((row: any) => row.key === 'users')) {
    const r = await supabase.rpc('client_flash_messages');
    if (!r.error && Array.isArray(r.data)) adminData.flashMessages = r.data;
  }

  return {
    projects: projectRows.map(projectFromDb),
    tree,
    risks: (risks.data || []).map(riskFromDb),
    issues: (issues.data || []).map(issueFromDb),
    changes: (changes.data || []).map(changeFromDb),
    events: (events.data || []).map(eventFromDb),
    docs: (docs.data || []).map(docFromDb),
    deliverables: (deliverables.data || []).map(deliverableFromDb),
    team: (team.data || []).map(teamFromDb),
    admin: adminData,
    settings: { ...DEFAULT_PROJECT_SETTINGS, ...(settings.data?.data || {}) },
    notifications: (notifications.data || []).map(notificationFromDb),
    invoices: (invoices.data || []).map(invoiceFromDb),
    monthlyPlan,
    channelMessages: (channelMessages.data || []).map(channelMessageFromDb),
    channelSeen: channelSeenFromDb(channelSeenRows.data || []),
  };
}

/* ============================ write-through sync helpers ============================ */
function diffArray(prevArr: any[], nextArr: any[], idKey = 'id') {
  const prevIds = new Set((prevArr || []).map((x) => x[idKey]));
  const nextIds = new Set((nextArr || []).map((x) => x[idKey]));
  const toDelete = [...prevIds].filter((id) => !nextIds.has(id));
  const toUpsert = (nextArr || []).filter((x) => {
    const p = (prevArr || []).find((y) => y[idKey] === x[idKey]);
    return !p || p !== x;
  });
  return { toDelete, toUpsert };
}

async function syncArray(table: string, prevArr: any[], nextArr: any[], toDb: (x: any) => any, idKey = 'id') {
  const { toDelete, toUpsert } = diffArray(prevArr, nextArr, idKey);
  if (toDelete.length) {
    const { error } = await supabase.from(table).delete().in(idKey, toDelete);
    if (error) throw error;
  }
  if (toUpsert.length) {
    const { error } = await supabase.from(table).upsert(toUpsert.map(toDb));
    if (error) throw error;
  }
}

export const syncProjects = (prev: any[], next: any[]) => syncArray('projects', prev, next, projectToDb);
export const syncRisks = (prev: any[], next: any[]) => syncArray('risks', prev, next, riskToDb);
export const syncIssues = (prev: any[], next: any[]) => syncArray('issues', prev, next, issueToDb);
export const syncChanges = (prev: any[], next: any[]) => syncArray('change_requests', prev, next, changeToDb);
export const syncEvents = (prev: any[], next: any[]) => syncArray('calendar_events', prev, next, eventToDb);
export const syncDocs = (prev: any[], next: any[]) => syncArray('library_docs', prev, next, docToDb);

/* ============================ file storage (Document Library + Phase Management) ============================ */
// Every file-attaching feature in the app shares this same shape: a private Supabase Storage bucket,
// one object per <tenant_id>/... path, RLS policies that only let a signed-in user read/write/delete
// objects under their own tenant's folder (mirrors every other table's tenant_id RLS), and downloads
// through a short-lived signed URL rather than a public link -- so a file is never reachable by
// anyone outside the tenant even if the link leaked. 'library-docs' backs Document Library;
// 'phase-docs' backs milestone/sub task attachments in Phase Management.
async function uploadToBucket(bucket: string, id: string, file: File) {
  if (!TENANT_ID) throw new Error('No tenant context to upload into.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const path = `${TENANT_ID}/${id}-${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
  if (error) throw error;
  return { path, name: file.name, size: file.size };
}
// `downloadName`: when given, the link is served as an attachment under that file name, so the browser
// SAVES the file instead of showing it. Without it, Supabase serves an uploaded .html file as plain text
// and a new tab just displays its source code. Left off for anything shown inline (voice notes, images).
async function getBucketDownloadUrl(bucket: string, path: string, expiresIn = 60, downloadName?: string) {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn, downloadName ? { download: downloadName } : undefined);
  if (error) throw error;
  return data.signedUrl as string;
}
async function deleteFromBucket(bucket: string, path: string) {
  if (!path) return;
  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) throw error;
}

export async function uploadLibraryDoc(docId: string, file: File) {
  const r = await uploadToBucket('library-docs', docId, file);
  return { filePath: r.path, fileName: r.name, fileSize: r.size };
}
export const getLibraryDocDownloadUrl = (filePath: string, name?: string) => getBucketDownloadUrl('library-docs', filePath, 60, name || filePath.split('/').pop());
export const deleteLibraryDocFile = (filePath: string) => deleteFromBucket('library-docs', filePath);

// Phase Management: milestone/sub task attachments. `id` is a fresh per-file id (S.uid('DOC')) so
// several files attached to the same item never collide on path even if uploaded back to back.
export async function uploadPhaseDoc(id: string, file: File) {
  const r = await uploadToBucket('phase-docs', id, file);
  return { id, path: r.path, name: r.name, size: r.size };
}
export const getPhaseDocDownloadUrl = (path: string, name?: string) => getBucketDownloadUrl('phase-docs', path, 60, name || path.split('/').pop());
export const deletePhaseDocFile = (path: string) => deleteFromBucket('phase-docs', path);

// Communication: file attachments and recorded voice notes posted in a project's channel, same
// private/tenant-scoped bucket pattern as phase-docs. Chat attachments get a longer (1hr, vs the
// usual 60s) signed-URL lifetime -- a voice note sits rendered in the feed waiting to be played,
// possibly long after the message was posted, unlike a document that's downloaded the moment it's
// clicked.
export async function uploadChatFile(id: string, file: File) {
  const r = await uploadToBucket('chat-files', id, file);
  return { id, path: r.path, name: r.name, size: r.size };
}
export const getChatFileDownloadUrl = (path: string, name?: string) => getBucketDownloadUrl('chat-files', path, 3600, name);

// Risk Management: attachments on a risk entry (evidence, mitigation plans, etc.), same
// private/tenant-scoped bucket pattern as phase-docs.
export async function uploadRiskDoc(id: string, file: File) {
  const r = await uploadToBucket('risk-docs', id, file);
  return { id, path: r.path, name: r.name, size: r.size };
}
export const getRiskDocDownloadUrl = (path: string, name?: string) => getBucketDownloadUrl('risk-docs', path, 60, name || path.split('/').pop());
export const deleteRiskDocFile = (path: string) => deleteFromBucket('risk-docs', path);
export const syncDeliverables = (prev: any[], next: any[]) => syncArray('deliverables', prev, next, deliverableToDb);
export const syncTeam = (prev: any[], next: any[]) => syncArray('team', prev, next, teamToDb, 'name');
export const syncInvoices = (prev: any[], next: any[]) => syncArray('invoices', prev, next, invoiceToDb);

// Confirming a Payment Receipt (ProjectMaster's confirmReceipt) is a single discrete button click, not
// a typing burst -- it doesn't need the 700ms debounce that setInvoices/useDebouncedArraySync applies
// to protect against per-keystroke sync storms (see useDebouncedArraySync's comment in App.tsx). Going
// through the debounced path only anyway meant a page refresh/close in that 700ms window silently
// dropped the write -- the local UI showed "Received" (it's in the project's own payment_receipts
// column) but no matching row ever reached the invoices table, so Total Collection and the Billing
// Tracker never saw it. This fires the upsert immediately, in parallel with the existing debounced
// setInvoices call (which still drives local/optimistic state and Realtime); the later debounced write
// just re-upserts the same row and is a harmless no-op.
export async function upsertInvoiceNow(inv: any) {
  const { error } = await supabase.from('invoices').upsert(invoiceToDb(inv));
  if (error) throw error;
}
export async function deleteInvoiceNow(id: string) {
  if (!TENANT_ID) return;
  const { error } = await supabase.from('invoices').delete().eq('id', id).eq('tenant_id', TENANT_ID);
  if (error) throw error;
}

// After a save had to merge in somebody else's concurrent change, the app is told so it can show the merged result
// (otherwise this browser would keep showing its own un-merged copy until the next refresh).
export const mergeHandlers: { tree?: (pid: string, mine: any, merged: any) => void; plan?: (pid: string, month: string, mine: any, merged: any) => void; admin?: (key: string, mine: any, merged: any) => void } = {};
const sameJson = (a: any, b: any) => a === b || JSON.stringify(a) === JSON.stringify(b);

export async function syncTree(prevTree: any, nextTree: any) {
  const keys = new Set([...Object.keys(prevTree || {}), ...Object.keys(nextTree || {})]);
  const changed: any[] = [];
  keys.forEach((k) => {
    const p = prevTree?.[k];
    const n = nextTree?.[k];
    if (p !== n) changed.push({ tenant_id: TENANT_ID, project_id: k, tree: n ?? [] });
  });
  if (changed.length) {
    // 3-way merge against what is on the server right now, so a teammate's edit to another sub task / field of the same
    // project saved a moment ago is not overwritten by this save.
    const { data: serverRows, error: readError } = await supabase.from('phase_trees').select('project_id,tree').eq('tenant_id', TENANT_ID).in('project_id', changed.map((c) => c.project_id));
    if (readError) throw readError;
    const serverBy: Record<string, any> = {};
    (serverRows || []).forEach((r: any) => { serverBy[r.project_id] = r.tree; });
    const mineBy: Record<string, any> = {};
    changed.forEach((c) => {
      mineBy[c.project_id] = c.tree;
      if (c.project_id in serverBy) c.tree = merge3(prevTree?.[c.project_id], c.tree, serverBy[c.project_id]);
    });
    const { error } = await supabase.from('phase_trees').upsert(changed);
    if (error) throw error;
    changed.forEach((c) => { if (!sameJson(c.tree, mineBy[c.project_id])) mergeHandlers.tree?.(c.project_id, mineBy[c.project_id], c.tree); });
  }
}

// Monthly Plan: same "diff the nested object, upsert only what changed" approach as syncTree,
// one level deeper (project -> month -> rows[]). No delete path -- clearing a month's plan down to
// zero rows is still a real (empty) plan, upserted as `rows: []`, not a removed record.
export async function syncMonthlyPlan(prevPlan: any, nextPlan: any) {
  const keys = new Set<string>();
  Object.keys(prevPlan || {}).forEach((pid) => Object.keys(prevPlan[pid] || {}).forEach((m) => keys.add(`${pid}::${m}`)));
  Object.keys(nextPlan || {}).forEach((pid) => Object.keys(nextPlan[pid] || {}).forEach((m) => keys.add(`${pid}::${m}`)));
  const changed: any[] = [];
  keys.forEach((k) => {
    const [pid, month] = k.split('::');
    const p = prevPlan?.[pid]?.[month];
    const n = nextPlan?.[pid]?.[month];
    if (p !== n && n !== undefined) changed.push({ tenant_id: TENANT_ID, project_id: pid, month, rows: n });
  });
  if (changed.length) {
    const { data: serverRows, error: readError } = await supabase.from('monthly_plans').select('project_id,month,rows').eq('tenant_id', TENANT_ID).in('project_id', Array.from(new Set(changed.map((c) => c.project_id))));
    if (readError) throw readError;
    const serverBy: Record<string, any> = {};
    (serverRows || []).forEach((r: any) => { serverBy[`${r.project_id}::${r.month}`] = r.rows; });
    const mineBy: Record<string, any> = {};
    changed.forEach((c) => {
      const k = `${c.project_id}::${c.month}`; mineBy[k] = c.rows;
      if (k in serverBy) c.rows = merge3(prevPlan?.[c.project_id]?.[c.month], c.rows, serverBy[k]);
    });
    const { error } = await supabase.from('monthly_plans').upsert(changed);
    if (error) throw error;
    changed.forEach((c) => { const k = `${c.project_id}::${c.month}`; if (!sameJson(c.rows, mineBy[k])) mergeHandlers.plan?.(c.project_id, c.month, mineBy[k], c.rows); });
  }
}

const refusedError = () => Object.assign(new Error('permission denied'), { code: '42501' });

async function saveRowList(key: string, base: any, value: any) {
  const table = ROW_LISTS[key];
  const shared = table === SHARED_TABLE;
  // the shared table holds several lists, so every read and delete stays inside this one
  const scoped = (q: any) => (shared ? q.eq('list', key) : q);
  const ids = changedIds(base, value);
  if (!ids.length) return;
  const server: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await scoped(supabase.from(table).select('data').eq('tenant_id', TENANT_ID)).in('id', ids.slice(i, i + 100));
    if (error) throw error;
    server.push(...(data || []).map((r: any) => r.data));
  }
  const { upserts, deletes } = planRowSave(base, value, server);
  if (upserts.length) {
    const at = new Date().toISOString();
    const { error } = await supabase.from(table).upsert(upserts.map((x) => ({ tenant_id: TENANT_ID, ...(shared ? { list: key } : {}), id: x.id, data: x, updated_at: at })), { onConflict: shared ? 'tenant_id,list,id' : 'tenant_id,id' });
    if (error) throw error;
  }
  for (let i = 0; i < deletes.length; i += 100) {
    const part = deletes.slice(i, i + 100);
    const { data, error } = await scoped(supabase.from(table).delete().eq('tenant_id', TENANT_ID)).in('id', part).select('id');
    if (error) throw error;
    // a delete the database does not allow removes nothing and reports no error
    if ((data || []).length < part.length) throw refusedError();
  }
}

// `base` = the value this browser had before the edit. When given, the save is merged with whatever is on the server now
// (see merge.ts) so concurrent edits to different parts of the same record are both kept.
export async function saveAdminKey(key: string, value: any, base?: any) {
  if (ROW_LISTS[key]) return saveRowList(key, base, value);
  let out = value;
  if (base !== undefined && value !== null && typeof value === 'object') {
    const { data, error: readError } = await supabase.from('admin_data').select('value').eq('tenant_id', TENANT_ID).eq('key', key).maybeSingle();
    if (readError) throw readError;
    if (data && data.value !== undefined && data.value !== null) out = merge3(base, value, data.value);
  }
  const { error } = await supabase.from('admin_data').upsert({ tenant_id: TENANT_ID, key, value: out });
  if (error) throw error;
  if (out !== value && !sameJson(out, value)) mergeHandlers.admin?.(key, value, out);
}

export async function saveSettings(data: any) {
  const { error } = await supabase.from('app_settings').upsert({ tenant_id: TENANT_ID, data });
  if (error) throw error;
}

export async function insertNotification(n: any) {
  const { error } = await supabase.from('notifications').insert({ tenant_id: TENANT_ID, id: n.id, payload: n });
  if (error) throw error;
}

// User Login Log Book — writes only, never read back into live app state (see ActivityLogContext in
// shared.tsx). fetchLoginLogs/fetchActivityLogs are called on demand by Administration.tsx's Login
// Log Book tab, not by the app's normal startup load, since this data is Super Admin-only and could
// grow large over a tenant's lifetime — no reason to make every sign-in pay for it.
export async function insertLoginLog(row: { id: string; userEmail: string; userName?: string }) {
  const { error } = await supabase.from('login_logs').insert({ tenant_id: TENANT_ID, id: row.id, user_email: row.userEmail, user_name: row.userName || null });
  if (error) throw error;
}
// Most recent login_logs timestamp for this user BEFORE the row insertLoginLog is about to write --
// null if they have no prior row at all (first-ever session). Used for the one-time "welcome back"
// notice (see App.tsx's session-start effect): callers must await this BEFORE calling insertLoginLog
// for the same sign-in, or the comparison would just find the row this very session is about to write.
export async function fetchPreviousLoginAt(email: string): Promise<string | null> {
  const { data, error } = await supabase.from('login_logs').select('at').eq('user_email', email).order('at', { ascending: false }).limit(1);
  if (error) throw error;
  return data && data[0] ? data[0].at : null;
}
// Log retention: the Login Log Book only ever shows the last LOG_RETENTION_DAYS days. Older rows are
// also purged server-side (see supabase/migrations/20261127_log_retention.sql).
export const LOG_RETENTION_DAYS = 10;
const logCutoffIso = () => new Date(Date.now() - LOG_RETENTION_DAYS * 86400000).toISOString();
export async function fetchLoginLogs(limit = 1000) {
  const { data, error } = await supabase.from('login_logs').select('*').gte('at', logCutoffIso()).order('at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data || []).map(loginLogFromDb);
}
export async function insertActivityLog(row: { id: string; userEmail: string; userName?: string; module: string; action: string; project?: string }) {
  const { error } = await supabase.from('activity_logs').insert({ tenant_id: TENANT_ID, id: row.id, user_email: row.userEmail, user_name: row.userName || null, module: row.module, action: row.action, project: row.project || null });
  if (error) throw error;
}
export async function fetchActivityLogs(limit = 1000) {
  const { data, error } = await supabase.from('activity_logs').select('*').gte('at', logCutoffIso()).order('at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data || []).map(activityLogFromDb);
}

/* ============================ multi-tenant: platform users, tenants, sign-up ============================ */
// Resolves the signed-in email's platform_users row -- tells App.tsx whether this is the platform
// superadmin (hello@rosbinlabs.com, routed to the Super Admin Panel instead of a tenant), a tenant
// owner, or a regular tenant member, and which tenant_id to scope every other query/write to.
export async function loadPlatformUser(email: string) {
  const { data, error } = await supabase.from('platform_users').select('*').eq('email', (email || '').toLowerCase()).maybeSingle();
  if (error) throw error;
  return data; // null if this email has no platform_users row yet (brand-new sign-up, not yet provisioned)
}

// Called right after a self sign-up, once the person is signed in but has no platform_users row yet.
// See self_provision_signup() in the database -- it validates the company code against a real tenant
// and creates both the platform_users row and a Pending Approval admin_data.users entry atomically.
export async function selfProvisionSignup(companyCode: string, name: string, phone: string, designation: string) {
  const { data, error } = await supabase.rpc('self_provision_signup', { p_company_code: companyCode, p_name: name, p_phone: phone, p_designation: designation });
  if (error) throw error;
  return data as string; // the tenant_id they were provisioned into
}

// Super Admin Panel: list every tenant (platform superadmin only -- RLS only returns all rows for
// that account; a regular tenant member's query would just return their own tenant's row).
export async function listTenants() {
  const { data, error } = await supabase.from('tenants').select('*').order('created_at');
  if (error) throw error;
  return data || [];
}

export async function createTenant(tenantName: string, tenantSlug: string, ownerName: string, ownerEmail: string, ownerPassword: string) {
  return callManageUser({ action: 'createTenant', tenantName, tenantSlug, ownerName, ownerEmail, ownerPassword });
}

/* ============================ user account management (manage-user edge function) ============================ */
// Everything here proxies to the manage-user Edge Function, which holds the service role key the
// browser can never have. The function itself re-checks that the caller is an Active Admin/Super
// Admin before doing anything — this client-side call is not the security boundary, just plumbing.
async function callManageUser(payload: any) {
  const { data, error } = await supabase.functions.invoke('manage-user', { body: payload });
  if (error) {
    // supabase-js surfaces non-2xx responses as a generic FunctionsHttpError; the function's own
    // { error: "..." } body (with the actual reason) is on error.context, not `error.message`.
    let msg = error.message;
    try { const body = await error.context?.json?.(); if (body?.error) msg = body.error; } catch (_e) {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
/* ============================ realtime: live sync across signed-in users ============================ */
// Without this, every screen only ever reflects what was on the server the moment *this* browser
// tab loaded (db.loadAll() runs once per session/tenant switch) — so if teammate A edits a
// milestone date, teammate B tagged to the same project won't see it until B manually reloads the
// page. Supabase Realtime's postgres_changes feed pushes every insert/update/delete on these tables
// to every other subscribed client in the same tenant as it happens, live, no polling or refresh
// needed. RLS still applies to what a client is allowed to *receive* (same policies as the initial
// select), and the tenant_id filter below narrows the feed to just this tenant for efficiency.
export type RealtimeTable =
  | 'projects' | 'phase_trees' | 'risks' | 'issues' | 'change_requests' | 'calendar_events'
  | 'library_docs' | 'deliverables' | 'team' | 'admin_data' | 'app_settings' | 'notifications' | 'invoices'
  | 'monthly_plans' | 'channel_messages' | 'channel_seen' | `crm_${string}` | 'staff_rows';

export function subscribeRealtime(tenantId: string, handlers: Partial<Record<RealtimeTable, (payload: any) => void>>) {
  const channel = supabase.channel(`tenant-live-${tenantId}`);
  (Object.keys(handlers) as RealtimeTable[]).forEach((table) => {
    channel.on(
      'postgres_changes' as any,
      { event: '*', schema: 'public', table, filter: `tenant_id=eq.${tenantId}` },
      handlers[table] as any
    );
    // deletes cannot be filtered by company, so row lists listen for them separately (the handler checks tenant_id)
    if (ROW_TABLES.includes(table)) channel.on('postgres_changes' as any, { event: 'DELETE', schema: 'public', table }, handlers[table] as any);
  });
  channel.subscribe();
  return () => { supabase.removeChannel(channel); };
}

export const createUserAccount = (email: string, password: string, name: string) => callManageUser({ action: 'create', email, password, name });
export const resetUserPassword = (email: string, password: string) => callManageUser({ action: 'resetPassword', email, password });
export const setUserBanned = (email: string, banned: boolean) => callManageUser({ action: 'setBan', email, banned });
export const deleteUserAccount = (email: string) => callManageUser({ action: 'delete', email });
// currentEmail identifies which login to update; newEmail/newName are optional -- omit whichever didn't change.
export const updateUserProfile = (currentEmail: string, updates: { name?: string; email?: string }) =>
  callManageUser({ action: 'updateProfile', email: currentEmail, newName: updates.name, newEmail: updates.email });

// ---- Staffing Client Portal and Client Tickets (see supabase/migrations/20261229_client_portal.sql) ----
const portalError = (e: any) => new Error(/does not exist|could not find the function|schema cache/i.test(e?.message || '') ? 'The Client Portal database update has not been run yet (20261229_client_portal.sql).' : e?.message || 'Something went wrong. Please try again.');
export const staffPortalData = async (clientId?: string): Promise<any> => { const { data, error } = await supabase.rpc('staff_portal_data', { p_client: clientId || null }); if (error) throw portalError(error); return data; };
export const staffTicketsList = async (): Promise<any[]> => { const { data, error } = await supabase.rpc('staff_tickets_list'); if (error) throw portalError(error); return Array.isArray(data) ? data : []; };
export const staffTicketAction = async (action: string, id: string | null, data: Record<string, any> = {}): Promise<string> => { const { data: r, error } = await supabase.rpc('staff_ticket_action', { p_action: action, p_id: id, p_data: data }); if (error) throw portalError(error); return r as string; };
