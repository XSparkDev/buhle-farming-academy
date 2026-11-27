# Phase 24 — Plan only: fold Proposals into Leads

**Status: NOT BUILT — awaiting approval.** No source code changed.

## Reading of the request
Remove the separate **Proposals** step and its section chip from the BD submission modal. The proposal status vocabulary (Draft, Submitted, Under review, Negotiation, Won, Lost, Withdrawn) becomes a second, small colour-coded dropdown **inside the lead record**, shown only once the lead status is **Converted**.

## Data model — recommended
- Keep the `Proposal` type and the `proposals` register in `BdReport` (do not delete data or ids).
- Add an optional `leadId?: string` to `Proposal` and `proposalId?: string` to `Lead`; link one proposal to one converted lead.
- The lead block edits the linked proposal's fields in place; the proposals register is fed from those links at report assembly time, so existing KPIs and validation still see a proposals register.
- Keep `whatWasWon`, `won`, `lostReason` and `statusChanges` on the proposal.

## KPIs and validation
- `bd-proposals-submitted`, `bd-proposal-win-rate`, `bd-proposal-conversion` keep reading `report.proposals.proposals` unchanged.
- `validateBdReport` keeps its `proposals` section; the issues are re-labelled as "Lead <n> — Proposal …" and still block submission.
- Section coverage for "proposals" is derived from the linked proposal rows, so a converted lead without a proposal stays incomplete.

## Won → New Business / Active Projects
- `carryProposalForward()` is unchanged; it is still triggered when the inline proposal status becomes Won with "What was won" filled. Navigation/highlight from phase 21 remains.
- `proposalId` links on the carried rows remain intact.

## Migration of demo data and tests
- `createDemoBdDraft()` keeps its five proposals and gains `leadId` links for the two converted leads. Old drafts without links load; those leads show the inline dropdown only after the user links or recreates a proposal.
- Tests that open the Proposals chip move to opening a converted lead block and editing the inline proposal. KPI/engine tests stay as-is because the register shape is unchanged.

## Flow conflict to decide
She said the proposal comes **before** the conversion status ("sending them a proposal" then "once they are converted"), but the current lead status order puts **Converted** first. Showing the proposal dropdown only when status is Converted hides it during the stage where she actually uses it.

**Recommended:** show the inline proposal dropdown when the lead status is **Qualified OR Converted**, and on Converted keep it editable. This matches her sequence without moving status values.

## Risks
- One lead with several proposals is not supported by a single inline dropdown; use a small repeatable proposal list if that becomes a requirement.
- Removing a lead must confirm before removing its linked proposal (reuse the phase 21 ConfirmDialog pattern).
- CSV mapping and the derived client list must still read from proposals.

## Effort
Medium–large: UI in `BdSections.tsx` plus modal chip removal, link migration in `businessDevelopmentSeed.ts`, test rewrites in `BdSubmitDataModal.test.tsx`. No engine or KPI work beyond validation labels.

## Alternative
Keep a hidden Proposals register with no chip, and expose proposals only through the lead block. Lower effort, but Administration and reporting still refer to a step users cannot see, which may confuse the next review.
