# Marketing section (approved 2026-12-29)

## Intent
Run HSJB and TEEMAR's own Meta accounts from inside Trace, with leads ending up in CRM.

## Stages (agreed order)
1. Accounts and results dashboard (1a screens and access with sample data; 1b live sync)
2. Post scheduling: draft, approve, auto-publish
3. Ad reports: spend, leads, cost per lead by campaign
4. WhatsApp shared inbox; ad-form leads and WhatsApp enquiries into CRM

## Approaches
- Direct Meta connection through Supabase Edge Functions (chosen): leads land in CRM, keys stay server-side.
- Outside scheduling tool: quicker posting, but no leads or ad figures inside Trace.

## Rules
- Brand switch HSJB / TEEMAR / Both; each person sees only assigned brands. Super Admin sees both.
- Marketing department with its own designations, levels, permissions and users. Never open without a mapping.
- L1 and L2 approve posts, connect accounts and see ad spend (stages 1b-3).
- Own accounts only: no Meta App Review planned.
- Access keys are Supabase secrets; never in the browser, the repo or chat.
- Sample figures are always labelled as sample.

## Meta setup (user)
Developer app in the business portfolio; system user with both Pages, Instagram and ad accounts; key saved as a Supabase secret.
