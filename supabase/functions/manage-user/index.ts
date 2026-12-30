// Supabase Edge Function: manage-user
//
// Server-side counterpart to Administration -> Users AND the Super Admin Panel. The browser app
// only ever holds the anon key, which cannot create/reset/ban/delete Supabase Auth accounts or spin
// up a new tenant's owner account -- that needs the service role key, which must never ship to the
// client. This function holds that key instead.
//
// Multi-tenant authorization model:
//  - hello@rosbinlabs.com (platform_users.is_platform_superadmin = true) can call `createTenant` to
//    provision a brand-new tenant plus its first owner account. That owner is automatically an
//    Active 'Strategic Lead' (Super Admin permission level) inside their own tenant's admin_data.
//  - Every other action (create/resetPassword/setBan/delete/updateProfile) is scoped to the CALLER's
//    own tenant: the caller must be that tenant's owner, or an Active user whose designation maps to
//    the Admin or Super Admin permission level in THAT tenant's admin_data -- checked via
//    platform_users to resolve which tenant's admin_data to even look at, since RLS means the raw
//    admin client can see every tenant's rows and must be told which one is relevant.
//
// Forced password change: every account this function hands an admin-chosen password (a brand-new
// login via `create`/`createTenant`, or an existing login whose password an Admin/Super Admin resets
// via `resetPassword`) is stamped with Auth user_metadata.mustChangePassword = true. App.tsx checks
// that flag right after sign-in and blocks entry behind a forced "set a new password" screen until
// the person changes it themselves (supabase.auth.updateUser, which clears the flag) -- so an admin-
// known password is never the one actually protecting the account going forward. Self-signups
// (Login.tsx's own "Create Account" flow, where the person picks their own password) are NOT
// stamped -- they already chose their own password, there's nothing to force-change.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: any, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

async function findUserIdByEmail(admin: any, email: string): Promise<string | null> {
  const target = (email || '').toLowerCase();
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u: any) => (u.email || '').toLowerCase() === target);
    if (match) return match.id;
    if (data.users.length < 200) return null;
    page++;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    const callerClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !caller) return json({ error: 'Not authenticated' }, 401);

    const admin = createClient(supabaseUrl, serviceKey);
    const callerEmail = (caller.email || '').toLowerCase();

    const { data: callerPU } = await admin.from('platform_users').select('*').eq('email', callerEmail).maybeSingle();
    const isPlatformSuperadmin = !!callerPU?.is_platform_superadmin;

    const body = await req.json();
    const action = body.action;

    if (action === 'createTenant') {
      if (!isPlatformSuperadmin) return json({ error: 'Only the platform super admin can create tenants.' }, 403);
      const { tenantName, tenantSlug, ownerName, ownerEmail, ownerPassword } = body;
      if (!tenantName || !tenantSlug || !ownerName || !ownerEmail || !ownerPassword || ownerPassword.length < 8) {
        return json({ error: 'Tenant name, slug, owner name/email and an 8+ character password are required.' }, 400);
      }
      const slug = String(tenantSlug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
      if (!slug) return json({ error: 'Slug must contain at least one letter or number.' }, 400);

      const { data: existingTenant } = await admin.from('tenants').select('id').eq('slug', slug).maybeSingle();
      if (existingTenant) return json({ error: `A tenant with the code "${slug}" already exists.` }, 400);

      const { data: existingPU } = await admin.from('platform_users').select('email').eq('email', ownerEmail.toLowerCase()).maybeSingle();
      if (existingPU) return json({ error: 'That owner email is already in use by another account.' }, 400);

      const tenantId = 'TEN-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const { error: tErr } = await admin.from('tenants').insert({ id: tenantId, name: tenantName, slug, status: 'Active', owner_email: ownerEmail.toLowerCase() });
      if (tErr) return json({ error: tErr.message }, 400);

      const { data: created, error: cErr } = await admin.auth.admin.createUser({ email: ownerEmail, password: ownerPassword, email_confirm: true, user_metadata: { name: ownerName, mustChangePassword: true } });
      if (cErr) { await admin.from('tenants').delete().eq('id', tenantId); return json({ error: cErr.message }, 400); }

      await admin.from('platform_users').insert({ email: ownerEmail.toLowerCase(), tenant_id: tenantId, is_platform_superadmin: false, is_tenant_owner: true });

      const ownerProfile = { id: 'USR-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: ownerName, email: ownerEmail.toLowerCase(), phone: '', designation: 'Strategic Lead', status: 'Active', joined: new Date().toISOString().slice(0, 10) };
      await admin.from('admin_data').insert({ tenant_id: tenantId, key: 'users', value: [ownerProfile] });

      return json({ ok: true, tenantId, userId: created.user?.id });
    }

    // Everything below acts within a single tenant -- the caller's own, unless the caller is the
    // platform superadmin acting on a specified tenant (e.g. helping a locked-out tenant owner).
    const targetTenantId = isPlatformSuperadmin ? (body.tenantId || callerPU?.tenant_id) : callerPU?.tenant_id;
    if (!targetTenantId) return json({ error: 'No tenant context for this account.' }, 403);

    const [{ data: usersRow }, { data: levelRow }] = await Promise.all([
      admin.from('admin_data').select('value').eq('tenant_id', targetTenantId).eq('key', 'users').maybeSingle(),
      admin.from('admin_data').select('value').eq('tenant_id', targetTenantId).eq('key', 'designationLevel').maybeSingle(),
    ]);
    const users: any[] = usersRow?.value || [];
    const levels: any = levelRow?.value || {};
    const callerProfile = users.find((u: any) => (u.email || '').toLowerCase() === callerEmail);
    const callerLevel = callerProfile ? levels[callerProfile.designation] : null;
    const isAuthorized = isPlatformSuperadmin
      || !!callerPU?.is_tenant_owner
      || (!!callerProfile && callerProfile.status === 'Active' && (callerLevel === 'Admin' || callerLevel === 'Super Admin'));

    if (!isAuthorized) return json({ error: 'Not authorized -- Admin, Super Admin or tenant owner required.' }, 403);

    // Every action on an existing account must stay inside the caller's own company. This database is
    // shared with other apps, so an email alone says nothing about who the account belongs to.
    if (['resetPassword', 'setBan', 'updateProfile', 'delete'].includes(action) && !isPlatformSuperadmin) {
      const email = String(body.email || '').toLowerCase();
      const { data: target, error: targetErr } = await admin.from('platform_users').select('tenant_id, is_platform_superadmin').eq('email', email).maybeSingle();
      if (targetErr) return json({ error: targetErr.message }, 500);
      const inCompany = !!target && target.tenant_id === targetTenantId && !target.is_platform_superadmin;
      // A listed person with no login anywhere can still be removed or deactivated.
      const noAccount = !target && (action === 'setBan' || action === 'delete') && !(await findUserIdByEmail(admin, email));
      if (!inCompany && !noAccount) return json({ error: 'You can only manage accounts that belong to your own company.' }, 403);
    }

    if (action === 'create') {
      const { email, password, name } = body;
      if (!email || !password || password.length < 8) return json({ error: 'Email and an 8+ character password are required.' }, 400);
      const { data: existingPU } = await admin.from('platform_users').select('email').eq('email', email.toLowerCase()).maybeSingle();
      if (existingPU) return json({ error: 'That email is already in use by another account.' }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name, mustChangePassword: true } });
      if (error) return json({ error: error.message }, 400);
      await admin.from('platform_users').insert({ email: email.toLowerCase(), tenant_id: targetTenantId, is_platform_superadmin: false, is_tenant_owner: false });
      return json({ ok: true, userId: data.user?.id });
    }

    if (action === 'resetPassword') {
      // Super Admin (or Admin/tenant owner, per the isAuthorized check above) can reset any user's
      // password at any time. The new password is admin-chosen, same as account creation, so it's
      // stamped mustChangePassword=true the same way -- the person is forced to set their own new
      // password the next time they sign in, rather than continuing to use the one the admin just typed.
      //
      // 2026-08-31: this used to send `password` and `user_metadata` in ONE updateUserById call and
      // trust a non-error response as proof both applied. In practice that call could come back 200
      // with neither the password nor the metadata actually persisted (observed live: the account's
      // OLD password kept working, and mustChangePassword stayed false, after a "successful" reset).
      // Now the password and the metadata are two separate, independently-checked admin calls, and
      // the whole thing is verified by re-reading the user back before reporting success -- a silent
      // partial failure now surfaces as a real error instead of a false "ok" the admin has no way to
      // catch.
      const { email, password } = body;
      if (!password || password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400);
      const uid = await findUserIdByEmail(admin, email);
      if (!uid) return json({ error: 'No login found for that email -- use Add User to create one.' }, 404);

      const { error: pwErr } = await admin.auth.admin.updateUserById(uid, { password });
      if (pwErr) return json({ error: pwErr.message }, 400);

      const { data: existing } = await admin.auth.admin.getUserById(uid);
      const mergedMeta = { ...(existing?.user?.user_metadata || {}), mustChangePassword: true };
      const { error: metaErr } = await admin.auth.admin.updateUserById(uid, { user_metadata: mergedMeta });
      if (metaErr) return json({ error: metaErr.message }, 400);

      const { data: verify } = await admin.auth.admin.getUserById(uid);
      if (verify?.user?.user_metadata?.mustChangePassword !== true) {
        return json({ error: 'The reset did not take effect on the server -- please try again, and let support know if it keeps happening.' }, 500);
      }
      return json({ ok: true });
    }

    if (action === 'setBan') {
      const { email, banned } = body;
      const uid = await findUserIdByEmail(admin, email);
      if (!uid) return json({ ok: true, note: 'No matching login to ban/unban -- profile status still updated.' });
      const { error } = await admin.auth.admin.updateUserById(uid, { ban_duration: banned ? '876000h' : 'none' });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (action === 'updateProfile') {
      // Edits a user's Name and/or Email from Administration -> Users. Name changes only touch this
      // tenant's admin_data.users record (done client-side, no Auth call needed) -- if the caller also
      // passes newName here it's mirrored onto the Auth user_metadata for consistency, but that's a
      // nicety, not the source of truth. Email is different: it's the Supabase Auth sign-in identifier
      // AND the platform_users lookup key, so BOTH must be updated together via the service role key,
      // or the account would be split between an old login email and a new profile email.
      const { email, newEmail, newName } = body;
      if (!email) return json({ error: 'The current email of the user being edited is required.' }, 400);
      const uid = await findUserIdByEmail(admin, email);
      if (!uid) return json({ error: 'No login found for that email.' }, 404);

      const trimmedNewEmail = (newEmail || '').trim().toLowerCase();
      const emailChanged = !!trimmedNewEmail && trimmedNewEmail !== email.toLowerCase();

      if (emailChanged) {
        const { data: existingPU } = await admin.from('platform_users').select('email').eq('email', trimmedNewEmail).maybeSingle();
        if (existingPU) return json({ error: 'That email is already in use by another account.' }, 400);
      }

      const authUpdates: any = {};
      if (typeof newName === 'string' && newName.trim()) {
        const { data: existing } = await admin.auth.admin.getUserById(uid);
        authUpdates.user_metadata = { ...(existing?.user?.user_metadata || {}), name: newName.trim() };
      }
      if (emailChanged) { authUpdates.email = trimmedNewEmail; authUpdates.email_confirm = true; }

      if (Object.keys(authUpdates).length) {
        const { error } = await admin.auth.admin.updateUserById(uid, authUpdates);
        if (error) return json({ error: error.message }, 400);
      }

      if (emailChanged) {
        const { error: puErr } = await admin.from('platform_users').update({ email: trimmedNewEmail }).eq('email', email.toLowerCase());
        if (puErr) return json({ error: puErr.message }, 400);
      }

      return json({ ok: true, email: emailChanged ? trimmedNewEmail : email.toLowerCase() });
    }

    if (action === 'delete') {
      const { email } = body;
      const uid = await findUserIdByEmail(admin, email);
      if (uid) {
        const { error } = await admin.auth.admin.deleteUser(uid);
        if (error) return json({ error: error.message }, 400);
      }
      await admin.from('platform_users').delete().eq('email', (email || '').toLowerCase());
      return json({ ok: true });
    }

    return json({ error: `Unknown action "${action}".` }, 400);
  } catch (e) {
    return json({ error: e?.message || String(e) }, 500);
  }
});
