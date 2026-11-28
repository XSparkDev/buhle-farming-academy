# Buhle Farming Academy dashboard

## Supabase setup

Data, sign-in and access rules live in Supabase (project `vyfxolqtmqvgkpxyxzuj`).

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (Supabase dashboard → Project Settings → API). The anon key is public by design; access is enforced by RLS.
2. Any hosted build (Render, GitHub Pages, …) needs the same two variables set **at build time** in the
   host's environment settings — Vite bakes them into the bundle. Without them the app will not start (the console names the missing variable).
3. Database schema, RLS policies and demo seed data are in `supabase/migrations/` (in order).
   `node scripts/dump-seed.mjs` regenerates the seed file from the live database.

### Accounts

The database was cleared for go-live: the only account is the administrator `admin@buhle.demo` (password in
`demo-passwords.local`, kept out of git), who adds everyone else (below). A user's role is set in
`public.profiles.role` and only an admin can change it. New sign-ups get no role and cannot use the app until an
admin assigns one.

### No sample data

KPIs only appear once figures exist: Finance and HR from their data-entry forms, other departments from published
KPI snapshots. Until then pages say "No figures have been entered yet". Early-warning risks are raised only from
KPIs that are amber or red (`risksFromKpis` in `src/data/useLiveKpis.ts`). The sample values in
`src/data/demoData.ts` are used only as KPI definitions (names, owners, targets and limits).

### Adding users and departments

Administrators add people from **Administration → Users & Roles → + Add user**: name, email, an access level (Department staff, Department manager, Executive, Board member or Administrator) and, for staff and managers, as many departments as they work in. The account is created by the `admin-create-user` Edge Function (`supabase/functions/admin-create-user`), which checks the caller is an admin and keeps the service-role key on the server. A temporary password is shown once on screen to pass on privately; if it is lost, **Reset password** on the user's row (same function, `reset-password` action) shows a new one and the old one stops working. Admins cannot reset their own password this way. **Remove** (`delete-user` action) deletes a user's login and profile; anything they changed stays, with their name cleared. Admins cannot remove themselves.

Anyone given a temporary password (new user or reset) is shown a **Choose your password** screen after signing in and cannot use the app until they set their own (at least 10 characters). The flag is `profiles.must_change_password`; the function sets it, and only the database clears it, when the password actually changes (migration 0008), so the screen cannot be skipped.

A person's access is their main role plus every department in `profiles.departments`; the database rules check both (`private.current_app_roles()`, migration 0007). Departments of existing users can be changed in the same table by clicking the department chips.

### Live updates

Signed-in users receive other users' changes through Supabase Realtime. KPIs, thresholds and corrective
actions update in place; on pages with data-entry forms a notice offers "Show latest" instead, so a half-typed
form is never replaced without warning (and a save from an older view only sends the rows that user changed).

HR and Finance KPIs shown to roles that can't read the raw records (e.g. Board) come from `kpi_snapshots`,
which are republished by the browser of an HR, Finance or admin user after their data changes.

### Corrective actions

Status changes are saved for everyone and logged in `corrective_action_history` (who, from, to, when).
A department role can update its own department's actions; executive and admin can update any.

An unfinished action whose due date has passed is shown as **Overdue** everywhere, based on today's date
(`src/data/actionStatus.ts`); "due soon" means within 14 days.

### Notifications (🔔)

The bell counts what needs the signed-in user's attention and lists it: data submissions their department owes
and corrective actions that are overdue or due soon. Monthly figures (Finance entries, HR attendance, payroll) are
due on the 10th of the next month; quarterly HR figures on the 15th of the month after the quarter. The schedule
is `SUBMISSION_SCHEDULE` in `src/data/notifications.ts`. A reminder clears once that period's figures are entered.
This is in-app only — nothing is emailed.

### Data rules

Forms reject impossible or future periods (months `YYYY-MM`, quarters `YYYY-Qn`), negative numbers, and parts
larger than their totals (e.g. correct payroll transactions above the total). The database enforces the same rules
(migration 0009), so they hold for any client.

### Checking access rules

`node scripts/test-rls.mjs` signs in as several demo users and checks what each can and cannot read or write. Those demo users were deleted at go-live, so the script needs test accounts again before it can run.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
