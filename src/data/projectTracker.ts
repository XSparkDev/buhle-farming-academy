// Demo-only project tracker data. It is deliberately not part of the submission
// pipeline: the client said the requirement still needs to be thought through.
// The rows live in component state and reset when the page is refreshed.

export interface TrackedProject {
  id: string;
  project: string;
  funder: string;
  contracted: number;
  recruited: number;
  droppedOut: number;
  replaced: number;
  startDate: string;
  endDate: string;
  status: string;
}

export function blankTrackedProject(): TrackedProject {
  return {
    id: `pt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    project: "",
    funder: "",
    contracted: 0,
    recruited: 0,
    droppedOut: 0,
    replaced: 0,
    startDate: "",
    endDate: "",
    status: "Awaiting funding",
  };
}

export const DEFAULT_TRACKED_PROJECTS: TrackedProject[] = [
  {
    id: "pt-1",
    project: "Nkosi kraal restock (17 farmers)",
    funder: "AgriSETA",
    contracted: 7,
    recruited: 6,
    droppedOut: 0,
    replaced: 0,
    startDate: "2026-08-01",
    endDate: "2026-12-15",
    status: "Implementation",
  },
  {
    id: "pt-2",
    project: "Waterfall irrigation audit",
    funder: "Waterfall Estate",
    contracted: 12,
    recruited: 12,
    droppedOut: 2,
    replaced: 1,
    startDate: "2026-06-01",
    endDate: "2027-03-31",
    status: "Maintenance",
  },
  {
    id: "pt-3",
    project: "Siyazisiza enterprise support",
    funder: "Siyazisiza Co-operative",
    contracted: 4,
    recruited: 4,
    droppedOut: 0,
    replaced: 0,
    startDate: "2026-09-01",
    endDate: "2027-06-30",
    status: "Awaiting funding",
  },
];

/** Plain-language warning for a dummy project. Two rules, both derived from
 *  the row: a shortfall close to the end date, or unreplaced drop-outs. */
export function projectTrackerFlag(project: TrackedProject, today: Date = new Date()): string | null {
  const end = new Date(project.endDate).getTime();
  const daysLeft = Number.isFinite(end) ? (end - today.getTime()) / 86_400_000 : Number.POSITIVE_INFINITY;
  if (project.recruited < project.contracted && daysLeft <= 60) {
    return "Fewer farmers recruited than contracted and the project ends soon.";
  }
  if (project.droppedOut > project.replaced) {
    return "Farmers dropped out without replacement.";
  }
  return null;
}
