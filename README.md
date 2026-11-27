# Buhle Farming Academy dashboard

## Supabase setup

Data, sign-in and access rules live in Supabase (project `vyfxolqtmqvgkpxyxzuj`).

1. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
   (Supabase dashboard → Project Settings → API). The anon key is public by design; access is enforced by RLS.
2. Any hosted build (Render, GitHub Pages, …) needs the same two variables set **at build time** in the
   host's environment settings — Vite bakes them into the bundle. Without them the app will not start (the console names the missing variable).
3. Database schema, RLS policies and demo seed data are in `supabase/migrations/` (in order).
   `node scripts/dump-seed.mjs` regenerates the seed file from the live database.

### Demo users

Nine demo users (`*@buhle.demo`) are real Supabase Auth accounts; their role is set in `public.profiles.role`
and only an admin can change it (Administration → Users & Roles). New sign-ups get no role and cannot use the app
until an admin assigns one. Passwords are kept out of git in `demo-passwords.local`.

### Live updates

Signed-in users receive other users' changes through Supabase Realtime. KPIs, thresholds and corrective
actions update in place; on pages with data-entry forms a notice offers "Show latest" instead, so a half-typed
form is never replaced without warning (and a save from an older view only sends the rows that user changed).

HR and Finance KPIs shown to roles that can't read the raw records (e.g. Board) come from `kpi_snapshots`,
which are republished by the browser of an HR, Finance or admin user after their data changes.

### Corrective actions

Status changes are saved for everyone and logged in `corrective_action_history` (who, from, to, when).
A department role can update its own department's actions; executive and admin can update any.

### Checking access rules

`node scripts/test-rls.mjs` signs in as several demo users and checks what each can and cannot read or write.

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
