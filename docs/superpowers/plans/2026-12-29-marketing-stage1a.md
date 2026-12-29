# Marketing stage 1a Implementation Plan

> Execute inline with superpowers:executing-plans. Steps use checkboxes.

**Goal:** Marketing department, access rules and a results dashboard on labelled sample data.
**Architecture:** Same pattern as CRM/Staffing (department in deptMap, rules in admin_data `mktAccess`). Pure figures logic in `src/marketing.ts`.
**Spec:** ../specs/2026-12-29-marketing-section-design.md
**Global constraints:** brands `hsjb`, `teemar`; no access without department mapping; no SQL in this stage (tables and RLS arrive with 1b, written against real Meta responses).

## Review Focus
- Mapped to Marketing but no brand assigned: sees an explanation, no figures.
- Department mapping never saved: only Super Admin sees Marketing.
- Previous period is zero: no percentage, no divide-by-zero.
- "Both" for a one-brand person never adds the other brand.
- Marketing-only L1 does not become PMS oversight for notifications.

### Task 1: access rules (`shared.tsx`, `noticeScope.ts`, test `__tests__/marketingAccess.test.ts`)
Produces `BRANDS`, `MKT_ACCESS_KEY`, `MKT_SECTIONS`, `mktRight(email, admin, section)`, `mktCan(email, admin, section, min)`, `mktBrands(email, admin): string[]`.
- [ ] failing tests, implement, pass, commit

### Task 2: figures (`marketing.ts`, test `__tests__/marketing.test.ts`)
Produces `sampleData(today)`, `summarize(data, brands, days, today)`.
- [ ] failing tests, implement, pass, commit

### Task 3: screen, menu, route and Administration (`screens/marketing/MktDashboard.tsx`, `App.tsx`, `DeptRoles.tsx`, `icons.ts`)
- [ ] build, type check `tsc -p tsconfig.app.json`, tests, smoke render and screenshot, commit
