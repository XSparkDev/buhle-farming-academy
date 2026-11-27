# Phase 24 — Proposals and New Business fold into Leads

**Status: BUILT in phase F3.** This replaces the earlier plan, which proposed keeping a hidden proposals register and showing the proposal only on Converted leads. That did not match the client review.

## What the user sees
- The BD submission has two steps: **Leads** and **Active Projects**.
- Lead statuses, in order: New, Contacted, Qualified, Proposal, Converted, Closed - Lost.
- At **Proposal** a second, indigo dropdown appears: Not set, Drafted, Submitted, Under review, Negotiation, Won, Lost. A stage must be chosen before the lead can be saved ("Not set" counts).
- The proposal fields (value, date submitted, expected decision, what was won, lost reason) show only at Proposal. Once recorded they stay on the lead and can be read afterwards.
- Every saved change of status or stage is listed on the lead and written to the audit log.
- Saving a lead as **Converted** creates its Active Project, opens that step and highlights it. One lead has one project (`sourceLeadId`). The lead shows "Moved to project: …" and the project shows "From lead: …".
- Removing a linked lead offers: lead only, lead and project, or cancel. Removing a linked project warns first; saving the lead as Converted again creates a new project.
- Return to Leads on a project that came from a lead reopens that lead as Qualified, instead of adding a copy.
- Administration edits lead statuses and proposal stages. The values the app depends on are locked, and a value saved leads use cannot be renamed or removed.

## Data
- `Lead` carries the proposal fields and `proposalStageChanges`. `Opportunity` carries `awardDate` and `businessCategory`.
- The `proposals` and `newBusiness` registers are gone. `migrateBdReport` converts an older draft: each proposal becomes a lead with a stage; each new business row becomes a Converted lead with a project that takes the category and award date.

## Figures
| KPI | Now calculated from |
| --- | --- |
| Proposals Submitted | Leads whose stage is not "Not set" or "Drafted" |
| Proposal Win Rate | Won ÷ (Won + Lost) |
| Proposal Conversion Rate | Won ÷ proposals submitted |
| New Business Won | Value of projects created from converted leads, awarded from the first day of the reporting month |
| New Contracts Won | Retired |

All other BD KPIs are unchanged. The old Proposals Submitted figure also counted drafts; the new one does not.
