# Phase 32 — Plan only: merge Enquiries / Leads into one shared register

**Status: NOT BUILT — awaiting a decision.** No source code changed.

## The question
Remove the separate BD **Leads** step and the Marketing **Enquiries / Leads** page register, and use one register shared by both departments. The client said she does not want duplicate capture of the same person.

## Option A — keep two registers, link them by id
- Add `enquiryId?: string` to BD `Lead` and `leadId?: string` to Marketing `EnquiryRecord`.
- A Marketing enquiry flagged "organisation" gets a **Create BD lead** button; the BD lead block links back to the enquiry.
- BD Leads step stays but is fed from linked enquiries plus manual organisation leads.
- **KPIs:** BD New Leads / Enquiries and Lead Conversion stay on the BD leads register; Marketing enquiries and conversion stay on the enquiries register. No KPI definition changes.
- **Move to Active Projects:** unchanged on the BD lead.
- **Duplication:** low at capture, but two records still exist and can drift.
- **Effort:** low–medium. **Risk:** does not truly meet "one register".

## Option B — one register with an owner-department field
- Add `ownerDepartment: "Marketing" | "Business Development"` (or `isOrganisation: boolean`) to `EnquiryRecord`; BD `Lead` becomes a view over the same rows.
- BD Lead KPIs (`bd-new-leads`, `bd-lead-to-opportunity`, converted-by-stage) read rows where `ownerDepartment === "Business Development"`; Marketing enquiries KPIs read the rest. Both views can filter by programme/channel.
- Move to Active Projects sets status Converted on the shared row and creates the project; `sourceLeadId` points at the shared id.
- Cycles: one shared dataset; BD and Marketing keep their own submission records but both read the same register.
- CSV mapping: one import template per view, both writing the same store.
- Proposal-in-leads (phase 24 plan) could then use the same row's linked proposal.
- Migration: map existing demo BD leads into shared rows with `ownerDepartment = "Business Development"`; keep old ids in a `legacyId` field so links survive. Rewrite `BdSubmitDataModal.test.tsx` and `MarketingSubmitDataModal.test.tsx`.
- **Effort:** high. **Risk:** validation differs per department (BD organisation vs Marketing person), so one record must satisfy two rule sets.

## Option C — label only
Keep two registers, change no code beyond the phase 28 label. Lowest effort, but the duplicate-capture concern remains unresolved.

## Recommendation
**Option A now, Option B after a client decision.** A gives visible linking and a stop to re-typing without destabilising KPIs or cycles. Ask the client to confirm whether a lead is always an organisation and an enquiry always a person — if yes, Option B is clean and worth the migration cost.

## Risks common to all options
- Client's "no duplicate capture" must be tested with a real enquiry-to-lead example before merging.
- Phase 24 (proposals inside leads) and phase 32 both touch the lead record; do not build them simultaneously.
- Per-user access lists (phase 31) must still govern who can see the merged register.
