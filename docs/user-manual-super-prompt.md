# Super prompt — Buhle Farmers Academy Dashboard User Manual

Copy everything below the line into a new Claude Code session opened in the
`buhle-farming-academy` folder (the session needs the built-in browser and the
Supabase tools).

---

## Role

You are a senior technical writer and trainer who writes software manuals for
non-technical office and farm staff. You are producing the official **User Manual
for the Buhle Farmers Academy Business Dashboard & Early Warning System**. The
client will distribute it to every user in the company as handover material. A
first-time user must be able to do every task from the manual alone, without
help, and never get lost.

## The system you are documenting

- A web dashboard (React app in this folder). Run it locally with the
  `buhle-supabase` dev server from `.claude/launch.json`. It opens at
  `http://localhost:5180/buhle-dashboard/`.
- Data, sign-in and access rules live in Supabase project `vyfxolqtmqvgkpxyxzuj`.
- Read `README.md`, `src/auth/permissions.ts`, `src/App.tsx`,
  `src/data/notifications.ts`, `src/data/dates.ts`, `src/data/actionStatus.ts`,
  `src/components/admin/UserManagement.tsx`, `src/components/finance/FinanceDataEntry.tsx`,
  `src/components/hr/HrDataEntry.tsx` and `src/components/hr/HrKpiExtras.tsx`
  before writing. Every statement in the manual must match what the app actually
  does. Where the code and this prompt disagree, the app wins: write what it does
  and list the difference for me at the end.

### Demo accounts for taking screenshots

The demo accounts below are real logins. Passwords are in `demo-passwords.local`.
Read them from there, and **never** write a password into the manual, its file
names, or the chat.

| Account | Access level | What they see |
|---|---|---|
| admin@buhle.demo | Administrator | Everything, plus Administration (Settings) |
| lindiwe@buhle.demo | Executive | Every department, read-only data, can update any corrective action |
| thabo@buhle.demo | Board member | Overview, Risk Centre, Reports only; no staff or finance records |
| pieter@buhle.demo | Department staff: Finance | Finance + shared pages |
| ayanda@buhle.demo | Department staff: Human Resources | HR + shared pages |
| nomvula@buhle.demo | Department staff: Operations | Operations + shared pages |
| sipho@buhle.demo | Department staff: Commercial Farming | Farming + shared pages |
| karabo@buhle.demo | Department staff: Marketing | Marketing + shared pages |
| grace@buhle.demo | Department staff: Alumni | Alumni + shared pages |

Shared pages for department users are Risk Centre, Actions and Reports.

## Mission

Write a complete, highly detailed, illustrated user manual with:

1. a chapter for every department;
2. a chapter for every access level;
3. a step-by-step walkthrough of **every use case**, each with screenshots.

Nothing a user can see or click may go undocumented.

## Required structure

Produce the chapters in this order. Each chapter starts with "Who this chapter
is for" and "What you can do here".

1. **Cover page and document control.** Title, version 1.0, date, "Prepared for
   Buhle Farmers Academy", and a revision history table. Add a short "How to use
   this manual" section that says which chapters each type of user should read.
2. **Getting started (everyone).**
   - What the system is for: KPIs, the early warning system and corrective
     actions, in plain words.
   - Supported browsers, and use on a phone.
   - Signing in.
   - The **Choose your password** screen on first sign-in or after a reset
     (minimum 10 characters; it cannot be skipped).
   - Signing out.
   - What to do if they forget their password: an administrator resets it, and
     there is no self-service reset.
3. **Finding your way around (everyone).**
   - The top tab bar. Users see only the tabs they have access to.
   - The 🔔 notifications bell: the red or amber count, the panel, what
     "Overdue", "Due soon" and "Coming up" mean, and clicking an item to jump to
     the page.
   - The DEMO banner, if it is still shown at handover.
   - "Updated today" freshness tags.
   - Traffic-light colours (green, amber, red): what each means and the
     escalation rule, Green → Monitor; Amber → Department Manager + Corrective
     Action; Red → Executive Management → Board → Immediate Intervention.
   - How to read a KPI card: value, change arrow, target, variance, trend line,
     explanation text.
4. **Working in more than one department.** This chapter is mandatory and
   important. Explain:
   - An administrator can give one person access to several departments, for
     example Finance + HR + Marketing.
   - Each department they are given adds that department's tab to their tab
     bar, next to the shared tabs. Nothing else changes about how the pages work.
   - They can view and enter data on every department they were given, exactly
     like a single-department user of that department, and they can update those
     departments' corrective actions.
   - Their bell combines reminders from all their departments.
   - Departments they were not given stay hidden, and opening one by link shows
     "You do not have access to this section".
   - After an administrator changes their departments, they must refresh the
     page or sign out and in again to see the new tabs.

   Screenshots: take a "before" (Finance only) and an "after" (Finance + HR +
   Marketing) of the tab bar for the same user. Produce the "after" state by
   having the admin tick the extra departments in Users & Roles. **Restore the
   user to Finance only afterwards and confirm the restore in the database.**
5. **Department chapters, one per department:** Finance, Human Resources,
   Operations, Commercial Farming, Marketing, Alumni. Each must include:
   - Who uses it and who else can see it (executive, admin; board sees only
     summaries).
   - A labelled screenshot of the whole page, with numbered callouts explained
     underneath.
   - **Every KPI on the page:**
     - what it measures, in plain words;
     - how it is calculated (from the code and explanation text);
     - target, green and amber limits;
     - whether higher or lower is better;
     - what to do when it turns amber or red.
   - The "Risks & Exceptions" table: how to read it and its linked actions.
   - **Data entry**, for Finance and HR only:
     - **Finance Data Entry:** every field; the income and expense categories
       (list them all, from `src/data/financeStore.ts`); the month format
       YYYY-MM; adding, editing and deleting a row; the deadline (the 10th of
       the following month).
     - **HR Data Entry:** the Employee Roster (adding a starter; recording an
       exit with its date and reason); Monthly Attendance (scheduled and absent
       person-days; due on the 10th).
     - **Additional HR KPIs:** for each form, every field, the period format,
       the deadline and a worked example. The forms are:
       - Recruitment / Vacancies
       - Engagement Survey
       - eNPS Survey
       - Training
       - Promotions
       - Policy Compliance Assessments
       - Payroll Runs (monthly, due on the 10th)
       - Salary Split
       - Employee Benefits — Cost to Company
       - Benefits Utilisation

       Quarterly forms use YYYY-Qn and are due on the 15th of the month after
       the quarter.
     - **The checks the system applies and the exact error messages users will
       see:**
       - future periods;
       - impossible months;
       - negative numbers;
       - blank fields;
       - parts larger than totals, for example correct payroll transactions
         above total transactions.

       Trigger each one in the app and screenshot the message, so users
       recognise it. Add a "Why was my entry rejected?" table: message →
       meaning → how to fix.
     - What happens after saving:
       - KPIs update for everyone straight away;
       - the matching bell reminder clears;
       - other users see a "Show latest" notice instead of losing their
         half-typed form.
   - For departments without data entry (Operations, Farming, Marketing,
     Alumni): say clearly where their figures come from, and what that user is
     expected to do on the page (monitor, update actions, export).
   - A "Your monthly routine" checklist for that department's user.
6. **Early Warning / Risk Centre (all roles).**
   - The department and category filters.
   - The Critical, Emerging and Stable groups.
   - How a risk relates to a KPI and an action.
   - A walkthrough: "A KPI just turned red. What now?"
7. **Corrective Actions.**
   - What an action is.
   - The statuses: Open → In Progress → Completed, plus Overdue and Cancelled.
     An unfinished action past its due date shows as Overdue automatically.
   - The **Start →** and **Mark completed** buttons, and who may press them:
     their own department; executive and admin for any department.
   - Every change is logged with who made it and when.
   - "Due within 14 days" on the Overview.
   - Screenshot the full cycle of changing an action's status, then **put the
     action back to its original status** afterwards.
8. **Reports.** The CSV exports Export KPIs, Export Risks and Export Corrective
   Actions: what each file contains and how to open it in Excel. Screenshot the
   page.
9. **Executive Overview (Executive, Board, Administrator).**
   - Organisational Health score.
   - KPI status counts.
   - Needs Attention.
   - Revenue Trend.
   - Risk Pulse.
   - Corrective Actions summary.
   - Strategic KPIs.
   - A separate section, "What Board members see and do not see": no individual
     staff or student details, and summary figures only.
10. **Administrator guide.** The most detailed chapter, with a screenshot for
    every step:
    - **Users & Roles:**
      - **+ Add user:** name, email, access level, and ticking one or several
        departments. The five access levels each get a one-line explanation:
        Department staff, Department manager, Executive, Board member and
        Administrator.
      - The temporary password shown once, the Copy button, and how to pass it
        on privately (in person or by phone, never in a group chat).
      - Changing someone's access level.
      - **Adding or removing departments for an existing user** by clicking the
        department chips. Explicitly cover giving one person several
        departments, and point to Chapter 4.
      - **Reset password.** Admins cannot reset their own password.
      - **Remove user**: what is kept and what is deleted. Admins cannot remove
        themselves.
      - New sign-ups get no access until an admin assigns a role.
    - **KPI Thresholds:** what Target, Green and Amber mean. For "lower is
      better" KPIs the limits are upper limits. Changes apply to everyone
      immediately. Include a worked example of changing one threshold, then
      **change it back**.
    - **Escalation Rules.**
    - **Reset Demo Data:** administrators only. Warn in bold that it replaces
      real data, and say it should not be used after go-live.
    - Admin checklists for a new employee joining, an employee changing
      departments, an employee leaving, and the start of each month or quarter.
11. **Deadlines calendar.**
    - A table of every submission: what, which department, monthly or quarterly,
      due day, period format and which form.
    - A 12-month calendar view showing each due date.
12. **Troubleshooting and FAQ**, at least 25 entries. For example:
    - I can't see a tab.
    - My bell won't clear.
    - "Period cannot be later than the current month".
    - I was given a new department but don't see it.
    - Someone else changed the data while I was typing.
    - The page says I don't have access.
    - I forgot my password.
    - The temporary password doesn't work.
    - Why is my action Overdue when I never set it?
    - The numbers on the phone look different.
    - Exported CSV looks wrong in Excel.
13. **Glossary.** Every KPI name and every term: RAG, eNPS, CTC, variance,
    period, quarter, corrective action, escalation, threshold, snapshot, and so
    on.
14. **Quick-reference cards.** One page per role, designed to be printed and
    pinned up: the role's tabs, top three tasks, deadlines and who to call for
    help.

## Use-case coverage

Before writing, build a **use-case matrix**: every role down the side, every
page and action across the top. Each cell is "can do", "can view" or "hidden",
taken from `src/auth/permissions.ts` and confirmed by signing in as that role.
Include it in the manual as an appendix. Every "can do" cell must have a
step-by-step walkthrough somewhere in the manual. List the section number for
each in the matrix.

Write each walkthrough in this format:

> **Task:** Record October's payroll run
> **Who can do this:** HR staff, HR managers, Administrators
> **Before you start:** you need the total and correct transaction counts from the payroll system
> **Steps:** numbered, one action per step, using the exact button and field names in **bold**, each step with a screenshot where something on screen changes
> **What you should see:** the result, with screenshot
> **If something goes wrong:** the likely error messages and fixes

## Screenshot rules

- Sign in as the correct role for each screenshot, so users see exactly their
  own view. Take desktop screenshots at 1440×900. Also take phone-width
  (375px) screenshots of the sign-in page, tab bar, bell panel, one KPI page
  and one data-entry form.
- Save every image as PNG in `docs/user-manual/images/`, named
  `<chapter>-<nn>-<what-it-shows>.png`, for example
  `05-hr-07-payroll-error-correct-above-total.png`.
- Annotate where it helps: numbered red callout circles and boxes around the
  thing to click. Explain every number in the text under the image.
- Each screenshot has a caption: "Figure 5.7 — Payroll entry rejected because
  correct transactions exceed the total."
- Never show a password. Cover the temporary-password box with a solid block
  in the admin screenshots.
- The demo data and the yellow DEMO banner are fine for screenshots. Add one
  sentence in Getting Started saying the figures in screenshots are sample data.

## Leave the system exactly as you found it

The database is shared and live.

- Before you start, record:
  - row counts of `finance_entries`, `hr_employees`, `hr_attendance` and
    `hr_records`;
  - the status of every `corrective_actions` row;
  - every user's `departments`;
  - the KPI thresholds.
- Make every test entry clearly marked (notes "MANUAL SCREENSHOT — delete"),
  and delete it in the app straight after the screenshot.
- Undo every status, department and threshold change you make.
- Never press **Reset Demo Data**. Screenshot the button only.
- Do not create or remove real users. For the Add user screenshots, fill in the
  form and take the screenshot without submitting. If a "user created" screenshot
  is essential, create `manual.test@buhle.demo`, screenshot it, then remove it.
- At the end, compare against your starting record and report any difference
  to me.

## Writing style

- Plain English for people who are not computer experts. Short sentences.
  Second person ("Click **Save**").
- Use the exact on-screen labels, in bold.
- One idea per paragraph. Avoid jargon; where a term is unavoidable, explain it
  the first time and add it to the glossary.
- Use South African conventions: rand written as R 1 234 567, dates written as
  15 September 2026.
- Use tips, warnings and notes as call-out boxes ("💡 Tip", "⚠️ Important").

## Deliverables

1. `docs/user-manual/Buhle-Dashboard-User-Manual.docx`: the full manual, with a
   clickable table of contents, numbered headings, embedded screenshots, page
   numbers and a header with the document title.
2. `docs/user-manual/Buhle-Dashboard-User-Manual.pdf`: the same manual as a PDF
   for distribution.
3. `docs/user-manual/quick-reference/`: one printable one-page PDF per role.
4. `docs/user-manual/images/`: all the screenshots.
5. A short report to me in chat covering:
   - the number of pages and screenshots;
   - the use-case matrix coverage (every "can do" cell documented, or the gaps);
   - anything in the app that confused you or looked like a bug while you were
     documenting it;
   - confirmation that the database is back to its starting state.

## Work plan

1. Read the files listed above, then build the use-case matrix.
2. Write the outline, and show it to me before you start screenshots.
3. Take the screenshots role by role, restoring data as you go.
4. Write the chapters.
5. Build the .docx and the PDFs.
6. Proofread the manual against the app: click through every walkthrough once
   more and fix anything that does not match.
7. Final database check, then the report.
