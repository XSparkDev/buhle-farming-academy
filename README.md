# Buhle Farming Academy dashboard

## Supabase setup

Data, sign-in and access rules live in Supabase (project `vyfxolqtmqvgkpxyxzuj`).

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (Supabase dashboard → Project Settings → API). The anon key is public by design; access is enforced by RLS.
2. Any hosted build (Render, GitHub Pages, …) needs the same two variables set **at build time** in the
   host's environment settings — Vite bakes them into the bundle. Without them the app will not start (the console names the missing variable).
3. Database schema, RLS policies and demo seed data are in `supabase/migrations/` (in order).
   `0011_business_development.sql` was applied to the live project on 30 November 2026, with the `admin-create-user`
   Edge Function redeployed. It was run as SQL, so it is not listed in Supabase's migration history.
   `node scripts/dump-seed.mjs` regenerates the seed file from the live database.

### Accounts

The database was cleared for go-live: the only account is the administrator `admin@buhle.demo` (password in
`demo-passwords.local`, kept out of git), who adds everyone else (below). A user's role is set in
`public.profiles.role` and only an admin can change it. New sign-ups get no role and cannot use the app until an
admin assigns one.

### What uses the database

The app is the `bussinessdev` application with Supabase connected for **sign-in and user accounts only**
(`profiles`, Supabase Auth and the `admin-create-user` Edge Function). Everything else (department submissions and
drafts, corrective action status, thresholds, due dates, the audit log) is held in memory by
`src/data/DataStoreContext.tsx` and resets when the page is refreshed. The other tables in `supabase/migrations/`
are not read or written by this version. There are no tables yet for several kinds of submission (for example
Business Development leads and projects, or Marketing records).

An earlier interface that did save some figures to these tables is kept on the local branch
`backup/supabase-before-restore`.

### Adding users and departments

Administrators add people from **Administration → Users & Roles → + Add user**: name, email, an access level (Department staff, Department manager, Executive, Board member or Administrator) and, for staff and managers, as many departments as they work in. The account is created by the `admin-create-user` Edge Function (`supabase/functions/admin-create-user`), which checks the caller is an admin and keeps the service-role key on the server. A temporary password is shown once on screen to pass on privately; if it is lost, **Reset password** on the user's row (same function, `reset-password` action) shows a new one and the old one stops working. Admins cannot reset their own password this way. **Remove** (`delete-user` action) deletes a user's login and profile; anything they changed stays, with their name cleared. Admins cannot remove themselves.

Anyone given a temporary password (new user or reset) is shown a **Choose your password** screen after signing in and cannot use the app until they set their own (at least 10 characters). The flag is `profiles.must_change_password`; the function sets it, and only the database clears it, when the password actually changes (migration 0008), so the screen cannot be skipped.

A person's access is their main role plus every department in `profiles.departments`; the database rules check both (`private.current_app_roles()`, migration 0007). Departments of existing users can be changed in the same table by clicking the department chips.

### Data

The application always runs on real data: the KPI definitions and datasets to report, with no sample figures or
records (`src/data/dataMode.ts`). **Submissions are not saved to the database yet** - only users and their access
are. Anything else entered is held in the browser tab and cleared on refresh. The sample set (`mode="sample"`) is
used by the automated tests only.

### Text copy protection

`src/lib/copyProtection.ts` and `src/index.css` stop on-screen text being selected, copied, cut, dragged or
right-clicked. Form fields and anything marked `data-allow-copy` (the temporary password) are exempt. It deters
casual copying only; screenshots, printing and browser developer tools still reach the text.

### Page access

`src/auth/profileUser.ts` turns a profile into the pages a person may open: administrators everything, executives
all but Administration, board members Overview, Risk Centre and Reports, and department staff and managers their
departments plus Risk Centre, Actions, Reports and Data.

`src/auth/AuthContext.tsx` and `src/pages/Login.tsx` are the demo sign-in used by the automated tests; the app
itself uses `SupabaseAuthProvider.tsx` and `src/pages/SignIn.tsx`. Tests: `npm test`.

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
