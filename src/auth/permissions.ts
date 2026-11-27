import type { AppUser, Department, Role } from "../types";

export interface NavItem {
  path: string;
  label: string;
  shortLabel: string; // compact label for the top pill nav
  roles: Role[]; // roles permitted to see this nav item / page
}

// Section 26/32: role-based navigation. Admin and Executive see everything;
// department roles see their own area plus shared Risk/Actions/Reports views.
export const NAV_ITEMS: NavItem[] = [
  { path: "/", label: "Executive Overview", shortLabel: "Overview", roles: ["executive", "admin"] },
  { path: "/finance", label: "Finance", shortLabel: "Finance", roles: ["executive", "finance", "admin"] },
  { path: "/operations", label: "Operations", shortLabel: "Operations", roles: ["executive", "operations", "admin"] },
  {
    path: "/farming",
    label: "Farmer Support",
    shortLabel: "Farmer Support",
    roles: ["executive", "farm", "finance", "business_development_marketing", "admin"],
  },
  { path: "/hr", label: "Human Resources", shortLabel: "HR", roles: ["executive", "hr", "admin"] },
  { path: "/marketing", label: "Marketing", shortLabel: "Marketing", roles: ["executive", "marketing", "business_development_marketing", "admin"] },
  { path: "/alumni", label: "Training & Alumni", shortLabel: "Training & Alumni", roles: ["executive", "alumni", "admin"] },
  { path: "/business-development", label: "Business Development", shortLabel: "BD", roles: ["executive", "business_development", "business_development_marketing", "admin"] },
  {
    path: "/risk-centre",
    label: "Early Warning / Risk Centre",
    shortLabel: "Risk Centre",
    roles: ["executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "business_development", "business_development_marketing", "admin"],
  },
  {
    path: "/actions",
    label: "Corrective Actions",
    shortLabel: "Actions",
    roles: ["executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "business_development", "business_development_marketing", "admin"],
  },
  {
    path: "/reports",
    label: "Reports",
    shortLabel: "Reports",
    roles: ["executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "business_development", "business_development_marketing", "admin"],
  },
  {
    path: "/data",
    label: "Data / Submissions",
    shortLabel: "Data",
    roles: ["executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "business_development", "business_development_marketing", "admin"],
  },
  { path: "/admin", label: "Administration", shortLabel: "Settings", roles: ["admin"] },
];

/** Readable role names, shared by the login picker and the Administration user
 *  table so a multi-word role never prints with raw underscores. */
export const ROLE_LABELS: Record<Role, string> = {
  executive: "Executive Management",
  department_manager: "Department Manager",
  finance: "Finance",
  operations: "Operations / Academic",
  farm: "Farmer Support",
  hr: "Human Resources",
  marketing: "Marketing",
  alumni: "Training / Academy & Alumni",
  business_development: "Business Development",
  business_development_marketing: "Business Development & Marketing",
  admin: "System Administrator",
};

export function canAccess(role: Role, path: string): boolean {
  const item = NAV_ITEMS.find((n) => n.path === path);
  if (!item) return true;
  return item.roles.includes(role);
}

/** Per-user access wins over the role default. Admin always has everything;
 *  a deactivated user has nothing. This is the single check used by route
 *  guards, navigation and the login list. */
export function userCanAccess(user: AppUser | null | undefined, path: string): boolean {
  if (!user || user.active === false) return false;
  if (user.role === "admin") return true;
  if (user.access) return user.access.includes(path);
  return canAccess(user.role, path);
}

export function navItemsFor(user: AppUser | null | undefined) {
  return NAV_ITEMS.filter((n) => userCanAccess(user, n.path));
}

export function userHomePath(user: AppUser | null | undefined): string {
  if (!user) return "/login";
  if (user.access) return user.access[0] ?? "/login";
  return getHomePath(user.role);
}

/** Department pages, used only to turn an access list into a readable subtitle.
 *  Shared pages (Risk Centre, Actions, Reports, Data) are deliberately absent:
 *  they are not a department. */
const DEPARTMENT_PATHS: Record<string, string> = {
  "/": "Executive",
  "/finance": "Finance",
  "/operations": "Operations",
  "/farming": "Farmer Support",
  "/hr": "Human Resources",
  "/marketing": "Marketing",
  "/alumni": "Training & Alumni",
  "/business-development": "Business Development",
  "/admin": "Administration",
};

const ROLE_DEPARTMENTS: Record<Role, string[]> = {
  executive: ["Executive"],
  department_manager: [],
  finance: ["Finance"],
  operations: ["Operations"],
  farm: ["Farmer Support"],
  hr: ["Human Resources"],
  marketing: ["Marketing"],
  alumni: ["Training & Alumni"],
  business_development: ["Business Development"],
  business_development_marketing: ["Business Development", "Marketing"],
  admin: ["Administration"],
};

/** Display label derived from granted pages rather than a hard-coded phrase.
 *
 *  One or two department pages are named; three or more are summarised as
 *  "Multiple departments". A user whose role owns two departments keeps that
 *  pair even when a shared page such as Farmer Support is also visible - the
 *  login card is describing the job, not every page the person may open. */
export function accessSubtitle(user: AppUser): string {
  if (user.subtitle) return user.subtitle;

  if (user.access) {
    const departments = [
      ...new Set(
        user.access
          .map((path) => DEPARTMENT_PATHS[path])
          .filter((label): label is string => Boolean(label))
      ),
    ];
    if (departments.length >= 3) {
      const owned = ROLE_DEPARTMENTS[user.role].filter((d) => departments.includes(d));
      if (owned.length === 2) return owned.join(" & ");
      return "Multiple departments";
    }
    if (departments.length > 0) return departments.join(" & ");
  }

  if (user.role === "admin") return "Administration";
  const owned = ROLE_DEPARTMENTS[user.role];
  return owned.length > 0 ? owned.join(" & ") : (user.department ?? "User");
}

// Where to land a role right after login - normally the first NAV_ITEMS
// entry that role is actually permitted to see. Executive Overview is
// executive/admin-only, so department roles need their own department page
// as home, or they'd land on "/" and immediately hit the access-denied wall.
//
// The "first permitted entry" rule is not enough on its own: a role that is
// also allowed into another department's page would land there instead of on
// its own dashboard. That is what Business Development hit - it was permitted
// into Academy & Alumni, which is listed before its own page, so Zamo Shongwe
// logged straight into Grace Mokoena's dashboard. (That access has since been
// removed: entering an Academy submission belongs to Grace.) The override is
// kept so a later permission change cannot quietly move another department's
// dashboard back in front of this role.
const ROLE_HOME_OVERRIDES: Partial<Record<Role, string>> = {
  business_development: "/business-development",
  business_development_marketing: "/business-development",
};

export function getHomePath(role: Role): string {
  const override = ROLE_HOME_OVERRIDES[role];
  if (override) return override;
  const item = NAV_ITEMS.find((n) => n.roles.includes(role));
  return item?.path ?? "/login";
}

// PII visibility rules (Section 27/35 - learner, alumni and employee
// personal information) are not yet defined per-role. TO CONFIRM.
export function canViewPII(_role: Role): boolean {
  return true;
}

/** The department behind each department page. */
const PAGE_DEPARTMENTS: Record<string, Department[]> = {
  "/finance": ["Finance"],
  "/operations": ["Operations"],
  "/farming": ["Commercial Farming"],
  "/hr": ["Human Resources"],
  "/marketing": ["Marketing"],
  "/alumni": ["Academy", "Alumni"],
  "/business-development": ["Business Development"],
};

/**
 * Whose figures a user may read on the shared pages (Risk Centre, Reports,
 * Data / Submissions, Corrective Actions). Null means every department, which
 * is for administrators and executives only. Everyone else sees the
 * departments whose pages they can open, and nobody signed in sees none.
 */
export function visibleDepartments(user: AppUser | null | undefined): Department[] | null {
  if (!user || user.active === false) return [];
  if (user.role === "admin" || user.role === "executive") return null;
  return [
    ...new Set(
      Object.entries(PAGE_DEPARTMENTS).flatMap(([path, departments]) => (userCanAccess(user, path) ? departments : []))
    ),
  ];
}

/** A test for whether a record belonging to a department may be shown. */
export function departmentFilter(user: AppUser | null | undefined): (department: string) => boolean {
  const visible = visibleDepartments(user);
  return visible === null ? () => true : (department) => (visible as string[]).includes(department);
}
