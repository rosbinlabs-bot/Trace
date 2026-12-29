# Marketing section: setting up the Meta connection

Do these once, in order. Never paste a key, token or app secret into a chat, the app or the code.
Project ref: `eqnfgixhzyvxfdpoijwt`.

## 1. Database
Supabase → SQL editor: run `supabase/migrations/20261230_marketing.sql`.

## 2. Publish the app (Mac Terminal)
    cd ~/"Claude/Projects/Rosbin PMT/trace-pmt-app"
    git push origin main

## 3. Meta app and keys (developers.facebook.com and business.facebook.com)
1. Create an app of type **Business** inside your business portfolio. Add the products **Marketing API**, **Webhooks** and **WhatsApp**.
2. Business settings → Users → System users: add one. Assign it the app, both companies' Pages, Instagram accounts and ad accounts.
3. Generate its token with these permissions:
   `pages_show_list, pages_read_engagement, pages_manage_posts, pages_manage_metadata, pages_manage_ads, read_insights,
   instagram_basic, instagram_content_publish, instagram_manage_insights, ads_read, ads_management, leads_retrieval,
   business_management, whatsapp_business_messaging, whatsapp_business_management`
   (`ads_management` is what Meta asks for to read ad-form leads. Trace only reads ads.)
4. Each Page must allow the system user to read leads: Business settings → Integrations → Leads access.

## 4. Secrets
Supabase → Edge Functions → Secrets
(https://supabase.com/dashboard/project/eqnfgixhzyvxfdpoijwt/functions/secrets):

| Name | Value |
|---|---|
| `META_TOKEN_HSJB` | system user token (HSJB) |
| `META_TOKEN_TEEMAR` | system user token (TEEMAR). Same token if one system user covers both |
| `CRON_SECRET` | a long random value, for example from `openssl rand -hex 24` |
| `META_APP_SECRET` | app settings → Basic → App secret (needed for WhatsApp) |
| `WA_VERIFY_TOKEN` | any random word you choose (needed for WhatsApp) |

Optional: `META_API_VERSION` (default `v25.0`), `WA_TOKEN_HSJB` / `WA_TOKEN_TEEMAR` if WhatsApp uses a different token.

## 5. Server functions (Mac Terminal, in the project folder)
    supabase functions deploy mkt-wa-send --project-ref eqnfgixhzyvxfdpoijwt
    supabase functions deploy mkt-sync mkt-publish mkt-whatsapp --no-verify-jwt --project-ref eqnfgixhzyvxfdpoijwt

The last three check the caller themselves (signed-in person, the cron secret, or Meta's signature).

## 6. Scheduled jobs
SQL editor: open `supabase/migrations/20261230b_marketing_schedule_jobs.sql`, replace `PASTE_CRON_SECRET` (two places), run it.
Do not save the edited file. Figures refresh every 6 hours; approved posts go out within 5 minutes of their time.

## 7. In Trace PMT
1. Administration → Roles & Permissions → Marketing: add designations, levels and users. Then tick each person's company under Permissions.
2. Marketing → Results Dashboard → **Accounts**: pick each company's Page and ad account, and Save.
3. Press **Refresh from Meta**. Anything Meta refuses is listed in a yellow box with Meta's own reason.

## 8. WhatsApp (when you have a spare number)
1. In the Meta app, WhatsApp → API setup: add the number. It must not be in use on the normal WhatsApp app.
2. WhatsApp → Configuration: callback URL `https://eqnfgixhzyvxfdpoijwt.supabase.co/functions/v1/mkt-whatsapp`,
   verify token = `WA_VERIFY_TOKEN`, then subscribe to the **messages** field.
3. In Trace → Accounts, enter the number and its **phone number ID**.

Replies are possible only within 24 hours of the customer's last message. Starting a chat needs Meta-approved
templates, which Trace does not send yet.
