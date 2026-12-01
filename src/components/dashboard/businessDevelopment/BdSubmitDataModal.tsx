import { formatMoney } from "../../../data/format";
import { quickSubmitToast, reportPeriod, type ReportAuditEvent } from "../../../data/reportSubmission";
import { QUICK_SUBMIT_UNDO_MS, withoutSubmission } from "./quickSubmit";
import { localDate, reportRowsFor, withSubmission } from "../../../data/businessDevelopmentEngine";
import { useDataNote } from "../../../data/useDataNote";
import { useCloseKeepingDraft } from "../useCloseKeepingDraft";
import { useEffect, useMemo, useRef, useState } from "react";
import { SubmissionModal } from "../SubmissionModal";
import { Modal } from "../../common/Modal";
import { HowItWorksPanel } from "../../common/HowItWorksPanel";
import { StatusBadge } from "../../kpi/StatusBadge";
import { useDataStore } from "../../../data/DataStoreContext";
import { useAuth } from "../../../auth/AuthContext";
import { useToast } from "../../common/ToastContext";
import { computeNextDueDate, getOpenBdCycle } from "../../../data/cycleEngine";
import { createBlankBdReport } from "../../../data/businessDevelopmentSeed";
import {
  BD_SECTION_KPIS,
  bdKpisNeedingExplanation,
  combineBdCommentary,
  computeBdKpis,
  projectForConvertedLead,
  previewBdStatus,
  projectToLead,
  withGeneratedCommentary,
} from "../../../data/businessDevelopmentEngine";
import {
  summariseBdIssues,
  validateBdReport,
  type BdValidationIssue,
} from "../../../data/businessDevelopmentValidation";
import { migrateBdReport } from "../../../data/businessDevelopmentMigration";
import {
  BD_SECTION_KEYS,
  BD_SECTION_LABELS,
  type BdReport,
  type BdSectionKey,
  type Lead,
  type Opportunity,
} from "../../../types/businessDevelopment";
import type { Kpi } from "../../../types";
import {
  LeadSection,
  OpportunitySection,
  type LeadEditState,
  type OpportunityEditState,
} from "./BdSections";
import type { RegisterEditHandle } from "../useRegisterEditor";

type Step = BdSectionKey | "review";

const DONE_STATES = ["complete", "not_applicable"] as const;

const stateStyles: Record<string, string> = {
  complete: "bg-emerald-50 text-emerald-700 border-emerald-200",
  incomplete: "bg-white text-ink-soft/50 border-dashed border-ink/20",
  attention: "bg-butter text-ink border-butter-dark",
  not_applicable: "bg-ink/[0.04] text-ink-soft/40 border-ink/10",
};

const stateLabel: Record<string, string> = {
  complete: "Complete",
  incomplete: "Incomplete",
  attention: "Attention Required",
  not_applicable: "Not Applicable",
};

/**
 * ============================================================================
 * BUSINESS DEVELOPMENT DATA SUBMISSION - the BD side of the BD dashboard.
 * ============================================================================
 *
 * Shaped like the Marketing, Operations, Alumni and Academy submissions: two
 * registers, a progress strip, a live Early Warning preview per section, a
 * review page, and one submit that validates, derives every BD KPI, evaluates
 * Early Warning and opens the next cycle. Nothing derived - not the win rate,
 * not the active project value, not the stall count - is typeable.
 */
export function BdSubmitDataModal({ open, onClose,
  initialStep,
}: {
  open: boolean;
  onClose: () => void;
  /** The step to start on, when a dashboard card opened the submission. */
  initialStep?: string;
}) {
  const { cycles, kpis, bdConfig, bdReports, submitBdReport, saveBdDraft, recordBdStatusChanges, recordReportAudit } = useDataStore();
  const { user } = useAuth();
  const { note: dataNote } = useDataNote();
  const toast = useToast();

  const cycle = useMemo(() => getOpenBdCycle(cycles), [cycles]);
  const [report, setReport] = useState<BdReport | null>(null);
  // A saved record is part of the working draft, so its status changes are
  // audited now. Entries are keyed by change, so repeating this adds nothing.
  const recordChanges = useRef(recordBdStatusChanges);
  const actorName = user?.name ?? "Unknown";
  useEffect(() => {
    recordChanges.current = recordBdStatusChanges;
  });
  useEffect(() => {
    if (report) recordChanges.current(report, actorName);
  }, [report, actorName]);
  const requestClose = useCloseKeepingDraft(report, (draft) => saveBdDraft(draft, user?.name ?? "Unknown"), handleClose);
  const [step, setStep] = useState<Step>((initialStep as Step | undefined) ?? "leads");
  const [showReview, setShowReview] = useState(false);
  const [issues, setIssues] = useState<BdValidationIssue[]>([]);
  const [done, setDone] = useState<{ submittedPeriod: string; nextDueDate?: string; nextPeriod?: string; warnings: number } | null>(null);
  // One open record per register, held here rather than inside the section so
  // a half-typed record survives a move to another step and the modal can
  // offer to save or discard it when the user tries to close.
  const [leadEdit, setLeadEdit] = useState<LeadEditState | null>(null);
  const [projectEdit, setProjectEdit] = useState<OpportunityEditState | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const leadEditRef = useRef<RegisterEditHandle | null>(null);
  const projectEditRef = useRef<RegisterEditHandle | null>(null);

  const working = useMemo(() => {
    if (!cycle) return null;
    const base =
      report && report.cycleId === cycle.cycleId
        ? report
        : bdReports.find((r) => r.cycleId === cycle.cycleId && r.status !== "Submitted") ??
          createBlankBdReport({
            cycleId: cycle.cycleId,
            reportingPeriod: cycle.reportingPeriod,
            dueDate: cycle.dueDate,
          });
    return withGeneratedCommentary(migrateBdReport(base), bdConfig);
  }, [cycle, report, bdReports, bdConfig]);

  const validation = useMemo(
    () => (working ? validateBdReport(working, { config: bdConfig }) : null),
    [working, bdConfig]
  );

  const computation = useMemo(
    () => (working ? computeBdKpis(working, kpis, bdConfig) : null),
    [working, kpis, bdConfig]
  );

  const sectionStates = useMemo(() => {
    const states = {} as Record<BdSectionKey, string>;
    if (!validation || !computation) return states;
    for (const key of BD_SECTION_KEYS) {
      const section = validation.bySection[key];
      if (section.state === "not_applicable") states[key] = "not_applicable";
      else if (section.issues.length > 0) states[key] = "incomplete";
      else {
        const worst = computation.entries
          .filter((e) => BD_SECTION_KPIS[key].includes(e.kpiId))
          .some((e) => {
            const status = previewBdStatus(kpis.find((k) => k.id === e.kpiId), e.value).status;
            return status === "amber" || status === "red";
          });
        states[key] = worst ? "attention" : "complete";
      }
    }
    return states;
  }, [validation, computation, kpis]);

  const completedCount = BD_SECTION_KEYS.filter((k) => DONE_STATES.includes(sectionStates[k] as never)).length;
  const progressPct = Math.round((completedCount / BD_SECTION_KEYS.length) * 100);

  const nextDueDate = useMemo(() => (cycle ? computeNextDueDate(cycle) : ""), [cycle]);

  const needsExplanation = useMemo(
    () => (computation ? bdKpisNeedingExplanation(computation, kpis) : []),
    [computation, kpis]
  );

  function update(patch: Partial<BdReport>) {
    setReport((prev) => {
      const baseReport = prev && working && prev.cycleId === working.cycleId ? prev : working;
      return baseReport ? { ...baseReport, ...patch } : prev;
    });
  }

  /** Builds on the latest draft, so it holds when several saves happen at once. */
  function revise(change: (current: BdReport) => BdReport) {
    setReport((prev) => {
      const current = prev && working && prev.cycleId === working.cycleId ? prev : working;
      return current ? change(current) : prev;
    });
  }

  // ---- project reports ---------------------------------------------------
  // The Undo button outlives the render it was made in, so it reads the latest
  // draft, and every change builds on the latest draft rather than a copy.
  const latestWorking = useRef(working);
  useEffect(() => {
    latestWorking.current = working;
  });
  const undoToasts = useRef<string[]>([]);
  const dismissUndo = () => {
    undoToasts.current.forEach(toast.dismiss);
    undoToasts.current = [];
  };

  function setReportSchedule(
    projectId: string,
    next: (reporting: NonNullable<Opportunity["reporting"]>) => NonNullable<Opportunity["reporting"]>
  ) {
    const apply = (project: Opportunity) =>
      project.reporting ? { ...project, reporting: next(project.reporting) } : project;
    revise((current) => ({
      ...current,
      opportunities: {
        ...current.opportunities,
        opportunities: current.opportunities.opportunities.map((p) => (p.id === projectId ? apply(p) : p)),
      },
    }));
    // An open edit of the same project must not undo this when it is saved.
    setProjectEdit((edit) => (edit?.id === projectId ? { ...edit, draft: apply(edit.draft) } : edit));
  }

  const savedReport = (projectId: string, rowId: string) => {
    const project = latestWorking.current?.opportunities.opportunities.find((p) => p.id === projectId);
    return { project, row: reportRowsFor(project?.reporting).find((r) => r.id === rowId) };
  };

  function quickSubmit(projectId: string, rowId: string) {
    const { project, row } = savedReport(projectId, rowId);
    if (!project?.reporting || !row || row.submittedDate) return;
    const at = new Date();
    const event: ReportAuditEvent = {
      kind: "quick",
      projectId,
      projectName: project.opportunityName || project.client || "Untitled project",
      rowId,
      reportType: row.reportType,
      period: reportPeriod(project.reporting.frequency, row.dueDate),
      dueDate: row.dueDate,
      submittedDate: localDate(at),
      at: at.toISOString(),
    };
    const before = project.reporting;
    setReportSchedule(projectId, (reporting) => withSubmission(reporting, rowId, event.submittedDate));
    recordReportAudit(event, actorName);
    undoToasts.current.push(
      toast.success(quickSubmitToast(event), {
        label: "Undo",
        durationMs: QUICK_SUBMIT_UNDO_MS,
        onClick: () => undoQuickSubmit.current(event, before),
      })
    );
  }

  const undoQuickSubmit = useRef((_event: ReportAuditEvent, _before: NonNullable<Opportunity["reporting"]>) => {});
  useEffect(() => {
    undoQuickSubmit.current = (event, before) => {
      // A date changed by hand since then is left alone.
      if (savedReport(event.projectId, event.rowId).row?.submittedDate !== event.submittedDate) {
        toast.error("This report has changed since it was submitted, so it was not undone.");
        return;
      }
      setReportSchedule(event.projectId, (reporting) => withoutSubmission(reporting, event.rowId, event.submittedDate, before));
      recordReportAudit({ ...event, kind: "undo" }, actorName);
    };
  });

  function convertLead(lead: Lead) {
    const project = working && projectForConvertedLead(working, lead);
    if (!project) return;
    revise((current) =>
      current.opportunities.opportunities.some((o) => o.sourceLeadId === lead.id)
        ? current
        : {
            ...current,
            opportunities: {
              ...current.opportunities,
              notApplicable: false,
              opportunities: [project, ...current.opportunities.opportunities],
            },
          }
    );
    toast.success("Active Project created from the converted lead");
    openProject(project.id);
  }

  function removeLead(lead: Lead, alsoProject: boolean) {
    revise((current) => ({
      ...current,
      leads: { ...current.leads, leads: current.leads.leads.filter((l) => l.id !== lead.id) },
      opportunities: {
        ...current.opportunities,
        opportunities: alsoProject
          ? current.opportunities.opportunities.filter((o) => o.sourceLeadId !== lead.id)
          : current.opportunities.opportunities.map((o) =>
              o.sourceLeadId === lead.id ? { ...o, sourceLeadId: undefined } : o
            ),
      },
    }));
  }

  function openProject(id: string) {
    setShowReview(false);
    setStep("opportunities");
    setHighlightId(id);
  }

  function returnProjectToLeads(project: Opportunity) {
    if (!working) return;
    const source = working.leads.leads.find((l) => l.id === project.sourceLeadId);
    const fresh = projectToLead(project, bdConfig);
    // A project that came from a lead reopens that lead instead of copying it.
    const reopened: Lead | undefined = source && {
      ...source,
      status: "Qualified",
      statusChanges: [
        ...(source.statusChanges ?? []),
        { from: source.status, to: "Qualified", at: new Date().toISOString(), by: actorName },
      ],
      notes: [source.notes, fresh.notes].filter(Boolean).join(" "),
    };
    if (!reopened && working.leads.leads.some((l) => l.id === fresh.id)) return;
    update({
      leads: {
        ...working.leads,
        leads: reopened
          ? working.leads.leads.map((l) => (l.id === reopened.id ? reopened : l))
          : [...working.leads.leads, fresh],
      },
      opportunities: {
        ...working.opportunities,
        opportunities: working.opportunities.opportunities.filter((o) => o.id !== project.id),
      },
    });
    toast.success("Returned to Leads");
  }

  function handleReview() {
    if (!validation) return;
    if (!validation.valid) {
      setIssues(validation.issues);
      toast.error("Business Development submission could not be completed. The blocking issues are listed on each section.");
      const first = validation.issues[0]?.section;
      if (first && first !== "general") setStep(first);
      return;
    }
    setIssues([]);
    setShowReview(true);
  }

  async function handleSubmit() {
    if (!working) return;
    // What is being sent can no longer be undone from a confirmation.
    dismissUndo();
    const outcome = await submitBdReport(working, user?.name ?? "Unknown");
    if (!outcome.ok) {
      setIssues(outcome.issues);
      setShowReview(false);
      const first = outcome.issues[0]?.section;
      if (first && first !== "general") setStep(first);
      toast.error("Business Development submission could not be completed. The blocking issues are listed on each section.");
      return;
    }
    const warningCount = bdKpisNeedingExplanation(outcome.computation, kpis).length;
    toast.success(
      warningCount > 0
        ? `Business Development submission saved with ${warningCount} warning${warningCount === 1 ? "" : "s"} detected`
        : "Business Development submission saved successfully"
    );
    setDone({ submittedPeriod: working.reportingPeriod, nextDueDate: outcome.nextDueDate, nextPeriod: outcome.nextReportingPeriod, warnings: warningCount });
    setReport(null);
    setShowReview(false);
  }

  function handleClose() {
    dismissUndo();
    setReport(null);
    setShowReview(false);
    setIssues([]);
    setStep("leads");
    setDone(null);
    setLeadEdit(null);
    setProjectEdit(null);
    leadEditRef.current = null;
    projectEditRef.current = null;
    onClose();
  }


  if (!cycle || !working || !validation || !computation) {
    return (
      <Modal open={open} onClose={requestClose} title="Submit Business Development Data" subtitle="No open BD reporting cycle.">
        <p className="text-sm text-ink-soft/60">
          There is no open Business Development reporting cycle to submit against. An administrator can open one from
          Data / Submissions.
        </p>
      </Modal>
    );
  }
  const isSectionStep = (candidate: Step): candidate is BdSectionKey =>
    (BD_SECTION_KEYS as readonly string[]).includes(candidate);
  const stepIndex = isSectionStep(step) ? BD_SECTION_KEYS.indexOf(step) : -1;

  return (
    <>
    <SubmissionModal
      alsoOpen={[
        ...(projectEdit ? [{ label: BD_SECTION_LABELS.opportunities, handle: () => projectEditRef.current }] : []),
        ...(leadEdit ? [{ label: BD_SECTION_LABELS.leads, handle: () => leadEditRef.current }] : []),
      ]}
      open={open}
      onClose={requestClose}
      size="xl"
      title="Business Development Data Submission"
      subtitle={`Reporting period: ${done?.submittedPeriod ?? working.reportingPeriod} - ${dataNote}`}
    >
      {done ? (
        <SuccessPanel done={done} period={done.submittedPeriod} onClose={requestClose} />
      ) : (
        <div className="flex flex-col gap-5">
          <HowItWorksPanel area="bd" />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">
                Progress: {completedCount} / {BD_SECTION_KEYS.length} sections completed
              </span>
              <span className="text-sm font-bold text-ink">{progressPct}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full bg-butter transition-all" style={{ width: `${progressPct}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {BD_SECTION_KEYS.map((key) => {
                const state = sectionStates[key];
                const active = step === key && !showReview;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setShowReview(false);
                      setStep(key);
                    }}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active ? "border-ink bg-ink text-butter" : "border-ink/10 bg-white text-ink-soft/70 hover:bg-ink/5"
                    }`}
                  >
                    {BD_SECTION_LABELS[key]}
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-butter/25 text-butter" : stateStyles[state]}`}
                    >
                      {stateLabel[state]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {issues.length > 0 && (
            <IssuePanel
              issues={issues}
              onJump={(section) => {
                setShowReview(false);
                setStep(section);
              }}
              onDismiss={() => setIssues([])}
            />
          )}

          {showReview ? (
            <ReviewPanel
              report={working}
              computation={computation}
              kpis={kpis}
              sectionStates={sectionStates}
              needsExplanation={needsExplanation}
              nextDueDate={nextDueDate}
              onEdit={(section) => {
                setShowReview(false);
                setStep(section);
              }}
            />
          ) : (
            <div className="min-h-[320px]">
              {step === "leads" && (
                <LeadSection
                  report={working}
                  data={working.leads}
                  onChange={(leads) => update({ leads })}
                  kpis={kpis}
                  config={bdConfig}
                  actor={user?.name ?? "Unknown"}
                  edit={leadEdit}
                  setEdit={setLeadEdit}
                  editRef={leadEditRef}
                  onConverted={convertLead}
                  onRemoveLead={removeLead}
                  onJumpToProject={openProject}
                />
              )}
              {step === "opportunities" && (
                <OpportunitySection
                  report={working}
                  data={working.opportunities}
                  onChange={(opportunities) => update({ opportunities })}
                  kpis={kpis}
                  config={bdConfig}
                  actor={user?.name ?? "Unknown"}
                  edit={projectEdit}
                  setEdit={setProjectEdit}
                  editRef={projectEditRef}
                  onReturnToLeads={returnProjectToLeads}
                  onQuickSubmit={quickSubmit}
                  onReportDatesEntered={(events) => events.forEach((event) => recordReportAudit(event, actorName))}
                  onJumpToProject={openProject}
                  highlightId={highlightId}
                  onHighlightDone={() => setHighlightId(null)}
                  onJumpToLead={() => {
                    setShowReview(false);
                    setStep("leads");
                  }}
                />
              )}
            </div>
          )}

          <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-ink/10 bg-white px-4 py-4 backdrop-blur">
            <div className="flex items-center gap-2">
              {showReview ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowReview(false)}
                    className="rounded-full border border-ink/10 px-4 py-2 text-sm font-medium text-ink-soft/70 hover:bg-ink/5"
                  >
                    Back to sections
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="whitespace-nowrap rounded-full bg-ink px-6 py-2 text-sm font-semibold text-butter hover:bg-ink-soft"
                  >
                    Submit BD Data
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIndex > 0) setStep(BD_SECTION_KEYS[stepIndex - 1]);
                    }}
                    className="rounded-full border border-ink/10 px-4 py-2 text-sm font-medium text-ink-soft/70 hover:bg-ink/5 disabled:opacity-30"
                    disabled={stepIndex <= 0}
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (stepIndex === BD_SECTION_KEYS.length - 1) handleReview();
                      else if (stepIndex >= 0) setStep(BD_SECTION_KEYS[stepIndex + 1]);
                    }}
                    className="rounded-full border border-ink/15 px-4 py-2 text-sm font-medium text-ink hover:bg-ink/5"
                  >
                    {stepIndex === BD_SECTION_KEYS.length - 1 ? "Review Submission →" : "Next →"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </SubmissionModal>
    </>
  );
}

function IssuePanel({
  issues,
  onJump,
  onDismiss,
}: {
  issues: BdValidationIssue[];
  onJump: (section: BdSectionKey) => void;
  onDismiss: () => void;
}) {
  const grouped = summariseBdIssues(issues);
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
          {issues.length} issue(s) must be fixed before this can be submitted
        </p>
        <button type="button" onClick={onDismiss} className="text-[11px] text-rose-600 underline">
          Hide
        </button>
      </div>
      <div className="mt-2 flex flex-col gap-2">
        {grouped.map((group) => (
          <div key={group.section} className="rounded-xl bg-white/70 p-3">
            <button
              type="button"
              onClick={() => onJump(group.section as BdSectionKey)}
              className="text-xs font-semibold text-ink underline decoration-ink/20"
            >
              {group.label}
            </button>
            <ul className="mt-1 flex flex-col gap-0.5">
              {group.lines.map((line, i) => (
                <li key={i} className="text-[11px] text-ink-soft/70">
                  • {line}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewPanel({
  report,
  computation,
  kpis,
  sectionStates,
  needsExplanation,
  nextDueDate,
  onEdit,
}: {
  report: BdReport;
  computation: ReturnType<typeof computeBdKpis>;
  kpis: Kpi[];
  sectionStates: Record<BdSectionKey, string>;
  needsExplanation: { kpiId: string; name: string; value: number; status: "amber" | "red" }[];
  nextDueDate: string;
  onEdit: (section: BdSectionKey) => void;
}) {
  const derived = computation.entries
    .map((entry) => {
      const kpi = kpis.find((k) => k.id === entry.kpiId);
      if (!kpi) return null;
      const { status, thresholdNote } = previewBdStatus(kpi, entry.value);
      return { ...entry, kpi, status, thresholdNote };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const renderValue = (unit: string, value: number) => {
    if (unit === "percent") return `${value.toFixed(1)}%`;
    if (unit === "currency") return formatMoney(value);
    if (unit === "days") return `${Math.round(value)} days`;
    return value.toLocaleString("en-ZA");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">
          Review before submitting - nothing has been saved yet
        </p>
        <p className="mt-1 text-xs text-ink-soft/60">{report.reportingPeriod}</p>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Sections</p>
        <ul className="mt-2 flex flex-col gap-1">
          {BD_SECTION_KEYS.map((key) => (
            <li key={key} className="flex items-center justify-between gap-2 text-xs">
              <button type="button" onClick={() => onEdit(key)} className="font-semibold text-ink underline decoration-ink/20">
                {BD_SECTION_LABELS[key]}
              </button>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] ${stateStyles[sectionStates[key]]}`}>
                {stateLabel[sectionStates[key]]}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">Combined commentary</p>
        {combineBdCommentary(report) ? (
          <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-soft/70">
            {combineBdCommentary(report)}
          </p>
        ) : (
          <p className="mt-2 text-xs text-ink-soft/50">Nothing written yet.</p>
        )}
      </div>

      <div className="rounded-2xl border border-ink/10 bg-white/60 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">KPIs that will be calculated</p>
        {derived.length === 0 ? (
          <p className="mt-2 text-xs text-ink-soft/50">
            Nothing can be calculated from this submission. Every KPI will be reported as not derivable.
          </p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {derived.map(({ kpiId, value, kpi, status, thresholdNote }) => (
              <li key={kpiId} className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-ink">{kpi.name}</p>
                  <p className="text-[11px] text-ink-soft/50">{renderValue(kpi.unit, value)}</p>
                  {thresholdNote && <p className="text-[11px] text-butter">{thresholdNote}</p>}
                </div>
                <StatusBadge status={status} compact />
              </li>
            ))}
          </ul>
        )}
      </div>

      {computation.skipped.length > 0 && (
        <div className="rounded-2xl border border-dashed border-ink/20 bg-white/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft/50">
            Not reported from this submission ({computation.skipped.length})
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {computation.skipped.map((s) => (
              <li key={s.kpiId} className="text-[11px] text-ink-soft/60">
                • {s.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {needsExplanation.length > 0 && (
        <div className="rounded-2xl border border-butter-dark/40 bg-butter/15 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink">
            {needsExplanation.length} figure(s) will raise an Early Warning
          </p>
          <p className="mt-1 text-[11px] text-ink-soft/60">
            A Risk record and a staged Corrective Action will be created for each. Explain them in the relevant section
            commentary before you submit.
          </p>
        </div>
      )}

      <p className="text-[11px] text-ink-soft/45">
        On submission the next Business Development cycle opens for {new Date(nextDueDate).toLocaleDateString("en-ZA")}.
      </p>
    </div>
  );
}

function SuccessPanel({
  done,
  period,
  onClose,
}: {
  done: { submittedPeriod: string; nextDueDate?: string; nextPeriod?: string; warnings: number };
  period: string;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">✓</div>
      <h3 className="text-lg font-semibold text-ink">Business Development data submitted</h3>
      <p className="max-w-md text-xs leading-relaxed text-ink-soft/60">
        {period} has been submitted. The BD KPIs were calculated from the Leads and Active Projects registers, the Early Warning System has been evaluated, and the next cycle is open.
      </p>
      {done.warnings > 0 && (
        <p className="rounded-xl bg-butter/20 px-3 py-2 text-xs text-ink-soft/70">
          {done.warnings} figure(s) raised a warning. The risks are on the Early Warning System.
        </p>
      )}
      {done.nextDueDate && (
        <p className="text-xs text-ink-soft/50">
          Next submission due {new Date(done.nextDueDate).toLocaleDateString("en-ZA")}
          {done.nextPeriod ? ` (${done.nextPeriod})` : ""}
        </p>
      )}
      <button
        type="button"
        onClick={onClose}
        className="mt-2 rounded-full bg-ink px-6 py-2 text-sm font-semibold text-butter hover:bg-ink-soft"
      >
        Close
      </button>
    </div>
  );
}
