// send-push — delivers a Trace PMT notification as a Web Push message to every device of every
// person it is addressed to.
//
// Called by the app right after it inserts a row into `notifications`:
//   supabase.functions.invoke('send-push', { body: { notificationId } })
//
// Security: the caller's JWT is verified (verify_jwt is on by default), the notification is looked up
// only inside the CALLER'S tenant, and recipients are resolved server-side from the notification's own
// tags — the browser never chooses who gets pushed.
//
// Secrets (supabase secrets set --env-file supabase/.env.push):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// Email alerts (Resend) -- optional, silently skipped when RESEND_API_KEY is not set:
//   RESEND_API_KEY, EMAIL_FROM (e.g. 'Trace PMT <alerts@rosbinlabs.com>', domain verified in Resend), APP_URL
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

// Only the app's own origin may call this from a browser. Set ALLOWED_ORIGIN (e.g. https://trace.rosbinlabs.com)
// via `supabase secrets set ALLOWED_ORIGIN=...`.
const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') || 'https://trace.rosbinlabs.com',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') || 'mailto:hello@rosbinlabs.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
);

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const norm = (s: unknown) => String(s || '').trim().toLowerCase();

// Defaults for notification types the admin has not configured (mirror of S.NOTIFICATION_EVENTS in
// src/shared.tsx -- keep in step). Administration -> Notifications overrides these per type, per audience.
const DEFAULTS: Record<string, Record<'teammates' | 'clients', { push: boolean; email: boolean }>> = {
  "Status Update": { teammates: { push: true, email: false }, clients: { push: true, email: false } },
  "Sub Task Completed": { teammates: { push: true, email: false }, clients: { push: false, email: false } },
  "Milestone Completed": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Phase Completed": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Pending Review": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Remark Added": { teammates: { push: true, email: false }, clients: { push: true, email: false } },
  "Carry Forwarded": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Implemented": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Client Requested Changes": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Client Remark": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Issue Raised": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Issue Assigned": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Issue Tagged": { teammates: { push: true, email: false }, clients: { push: false, email: false } },
  "Issue Pending Sign-off": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Issue Resolved": { teammates: { push: true, email: false }, clients: { push: false, email: false } },
  "Issue Closed": { teammates: { push: true, email: false }, clients: { push: false, email: false } },
  "Risk Support Assigned": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Calendar Reminder": { teammates: { push: true, email: false }, clients: { push: true, email: false } },
  "Calendar Cancelled": { teammates: { push: true, email: true }, clients: { push: true, email: false } },
  "Mentioned": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Project Termination Request": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Project Terminated": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Project Termination Rejected": { teammates: { push: true, email: false }, clients: { push: false, email: false } },
  "Billing Due Soon": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Subscription Renewal Reminder": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
  "Subscription Payment Overdue": { teammates: { push: true, email: true }, clients: { push: false, email: false } },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// One individual email per recipient (so nobody sees anyone else's address), via Resend's batch endpoint.
// Never throws: a mail problem must not break push delivery or the in-app notification.
async function sendEmails(to: string[], title: string, body: string, project: string): Promise<number> {
  const key = Deno.env.get('RESEND_API_KEY');
  if (!key || !to.length) return 0;
  const from = Deno.env.get('EMAIL_FROM') || 'Trace PMT <alerts@rosbinlabs.com>';
  const appUrl = Deno.env.get('APP_URL') || 'https://trace.rosbinlabs.com';
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1e293b">
<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#64748b;margin-bottom:8px">Trace PMT${project ? ' &middot; ' + esc(project) : ''}</div>
<div style="font-size:18px;font-weight:600;margin-bottom:12px">${esc(title)}</div>
<div style="font-size:14px;line-height:1.6;margin-bottom:20px">${esc(body)}</div>
<a href="${esc(appUrl)}" style="display:inline-block;background:#3b5bdb;color:#fff;text-decoration:none;font-size:14px;font-weight:500;padding:10px 18px;border-radius:8px">Open Trace PMT</a>
<div style="font-size:11px;color:#94a3b8;margin-top:24px">You can change or turn off email alerts from your profile menu in Trace PMT.</div></div>`;
  const text = `${title}\n\n${body}\n\nOpen Trace PMT: ${appUrl}\n\nChange or turn off email alerts from your profile menu in Trace PMT.`;
  const mails = to.map((addr) => ({ from, to: [addr], subject: title, html, text }));
  let sent = 0;
  try {
    for (let i = 0; i < mails.length; i += 100) {
      const chunk = mails.slice(i, i + 100);
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(chunk),
      });
      if (res.ok) sent += chunk.length; else console.error('resend failed', res.status, await res.text());
    }
  } catch (e) { console.error('resend error', e); }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    // 1. Who is calling, and which tenant are they in?
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u, error: uErr } = await admin.auth.getUser(token);
    if (uErr || !u?.user?.email) return json({ error: 'unauthorized' }, 401);
    const senderEmail = norm(u.user.email);
    const { data: pu } = await admin.from('platform_users').select('tenant_id').eq('email', senderEmail).maybeSingle();
    if (!pu?.tenant_id) return json({ error: 'no tenant' }, 403);
    const tenantId = pu.tenant_id;

    // 2. The notification (must belong to the caller's tenant).
    const { notificationId } = await req.json();
    const { data: row } = await admin.from('notifications').select('id, payload').eq('tenant_id', tenantId).eq('id', notificationId).maybeSingle();
    if (!row) return json({ error: 'notification not found' }, 404);
    const n: any = row.payload || {};

    // 3. Recipients: people named in tags (the project roster), else the project's team; Admin/Super
    //    Admin people for admin-audience notices (and billing notices). Client contacts named in tags
    //    are resolved from the project's clients list.
    const { data: adminRows } = await admin.from('admin_data').select('key, value').eq('tenant_id', tenantId).in('key', ['users', 'designationLevel', 'designationHierarchyLevel', 'deptMap', 'notifications']);
    const users: any[] = (adminRows || []).find((r: any) => r.key === 'users')?.value || [];
    const levels: Record<string, string> = (adminRows || []).find((r: any) => r.key === 'designationLevel')?.value || {};
    const settings: any = (adminRows || []).find((r: any) => r.key === 'notifications')?.value || {};
    const permissionOf = (usr: any) => String(usr?.permissionOverride || levels[usr?.designation] || '');
    const isAdminPerson = (usr: any) => /admin/i.test(permissionOf(usr));
    // Billing notices are not for every admin: the project team, Accounts, Super Admin and PMS L1 (mirrors src/noticeScope.ts).
    const hierarchy: Record<string, string> = (adminRows || []).find((r: any) => r.key === 'designationHierarchyLevel')?.value || {};
    const deptMap: any = (adminRows || []).find((r: any) => r.key === 'deptMap')?.value || {};
    const mapOn = !!deptMap && Array.isArray(deptMap.members) && deptMap.enabled !== false;
    const inList = (list: any[], usr: any, dept: string) => (list || []).some((m: any) => m.deptId === dept && norm(m.email) === norm(usr?.email));
    const otherDeptOnly = (usr: any) => mapOn && !inList(deptMap.members, usr, 'pms') && (inList(deptMap.members, usr, 'staffing') || inList(deptMap.members, usr, 'bd'));
    const billingExtra = (usr: any) => permissionOf(usr) === 'Super Admin'
      || /(^|[^a-z])accounts?([^a-z]|$|ant)/i.test(`${usr?.dept || ''} ${usr?.designation || ''}`)
      || ((usr?.level || hierarchy[usr?.designation]) === 'L1' && !otherDeptOnly(usr));

    const tagged = new Set<string>((n.tags || []).map((t: string) => norm(t)));
    let proj: any = null;
    if (n.projectId) {
      const r = await admin.from('projects').select('team, clients').eq('tenant_id', tenantId).eq('id', n.projectId).maybeSingle();
      proj = r.data;
    }
    if (!tagged.size && n.audience !== 'admins' && proj) for (const t of proj.team || []) tagged.add(norm(t?.name));

    const emails = new Set<string>();
    for (const usr of users) {
      if (usr?.status && usr.status !== 'Active') continue;
      // Someone taken out of PMS gets no project alerts.
      if (n.projectId && n.type !== 'Billing Due Soon' && mapOn && inList(deptMap.excluded, usr, 'pms')) continue;
      if ((n.audience === 'admins' && isAdminPerson(usr)) || (n.type === 'Billing Due Soon' && billingExtra(usr))
        || (n.audience !== 'admins' && tagged.has(norm(usr?.name)))) emails.add(norm(usr?.email));
    }
    if (proj && n.audience !== 'admins') {
      for (const c of (proj.clients as any[]) || []) if (c?.email && tagged.has(norm(c.name))) emails.add(norm(c.email));
    }
    // Teammate or client? Client logins are users of type 'Client'; the project's client contacts count as clients too.
    const groupOf = new Map<string, 'teammates' | 'clients'>();
    for (const usr of users) { const e = norm(usr?.email); if (e) groupOf.set(e, usr?.type === 'Client' ? 'clients' : 'teammates'); }
    if (proj) for (const c of (proj.clients as any[]) || []) { const e = norm(c?.email); if (e && !groupOf.has(e)) groupOf.set(e, 'clients'); }
    // Administration -> Notifications decides, per notification type and audience, whether push / email go out.
    // Unknown types: push everyone, email high-priority teammates only (the previous behaviour).
    const isHigh = n.priority === 'high';
    const allowed = (e: string, channel: 'push' | 'email'): boolean => {
      const g = groupOf.get(e) || 'teammates';
      const saved = settings?.events?.[n.type]?.[g]?.[channel];
      if (typeof saved === 'boolean') return saved;
      const d = DEFAULTS[n.type]?.[g]?.[channel];
      if (typeof d === 'boolean') return d;
      return channel === 'push' ? true : (g === 'teammates' && isHigh);
    };
    emails.delete(senderEmail);           // don't buzz the person who just did the thing
    emails.delete('');
    if (!emails.size) return json({ sent: 0, reason: 'no recipients' });

    const title = [n.type, n.project].filter(Boolean).join(' · ') || 'Trace PMT';
    const body = String(n.message || n.text || n.title || n.desc || n.body || n.type || 'You have a new notification').slice(0, 180);

    // 4a. Email alerts. The admin rules above decide whether this type is emailed to this person's audience;
    //     on top of that each person can pick 'off' | 'high' (important only) | 'all' in email_prefs (default 'all').
    const { data: prefRows } = await admin.from('email_prefs').select('user_email, mode').eq('tenant_id', tenantId).in('user_email', [...emails]);
    const modeOf = new Map((prefRows || []).map((r: any) => [norm(r.user_email), r.mode]));
    const mailTo = [...emails].filter((e) => allowed(e, 'email')).filter((e) => { const m = modeOf.get(e) || 'all'; return m === 'all' || (m === 'high' && isHigh); });
    const emailed = await sendEmails(mailTo, title, body, String(n.project || ''));

    // 4b. Their devices.
    const { data: subs } = await admin.from('push_subscriptions').select('endpoint, p256dh, auth, user_email').eq('tenant_id', tenantId).in('user_email', [...emails]);
    const pushSubs = (subs || []).filter((s: any) => allowed(norm(s.user_email), 'push'));
    if (!pushSubs.length) return json({ sent: 0, emailed, reason: 'no subscribed devices (or push is switched off for these recipients)' });
    const payload = JSON.stringify({ title, body, url: '/', tag: String(n.id || row.id) });

    // 5. Send; prune devices that have unsubscribed (404/410 from the push service).
    let sent = 0; const dead: string[] = [];
    await Promise.all(pushSubs.map(async (s: any) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24 });
        sent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.endpoint);
        else console.error('push failed', e?.statusCode, e?.body);
      }
    }));
    if (dead.length) await admin.from('push_subscriptions').delete().in('endpoint', dead);
    return json({ sent, emailed, pruned: dead.length });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
