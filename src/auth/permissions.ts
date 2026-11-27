import type { Role } from "../types";

export interface NavItem {
  path: string;
  label: string;
  shortLabel: string; // compact label for the top pill nav
  roles: Role[]; // roles permitted to see this nav item / page
}

// Section 26/32: role-based navigation. Admin and Executive see everything;
// department roles see their own area plus shared Risk/Actions/Reports views.
export const NAV_ITEMS: NavItem[] = [
  { path: "/", label: "Executive Overview", shortLabel: "Overview", roles: ["board", "executive", "admin"] },
  { path: "/finance", label: "Finance", shortLabel: "Finance", roles: ["executive", "finance", "admin"] },
  { path: "/operations", label: "Operations", shortLabel: "Operations", roles: ["executive", "operations", "admin"] },
  { path: "/farming", label: "Commercial Farming", shortLabel: "Farming", roles: ["executive", "farm", "admin"] },
  { path: "/hr", label: "Human Resources", shortLabel: "HR", roles: ["executive", "hr", "admin"] },
  { path: "/marketing", label: "Marketing", shortLabel: "Marketing", roles: ["executive", "marketing", "admin"] },
  { path: "/alumni", label: "Alumni", shortLabel: "Alumni", roles: ["executive", "alumni", "admin"] },
  {
    path: "/risk-centre",
    label: "Early Warning / Risk Centre",
    shortLabel: "Risk Centre",
    roles: ["board", "executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "admin"],
  },
  {
    path: "/actions",
    label: "Corrective Actions",
    shortLabel: "Actions",
    roles: ["executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "admin"],
  },
  {
    path: "/reports",
    label: "Reports",
    shortLabel: "Reports",
    roles: ["board", "executive", "finance", "operations", "farm", "hr", "marketing", "alumni", "admin"],
  },
  { path: "/admin", label: "Administration", shortLabel: "Settings", roles: ["admin"] },
];

export function canAccess(role: Role, path: string): boolean {
  const item = NAV_ITEMS.find((n) => n.path === path);
  if (!item) return true;
  return item.roles.includes(role);
}

// Board members must not see individual staff/student PII (Section 27).
export function canViewPII(role: Role): boolean {
  return role !== "board";
}

// Who may read the underlying records. These mirror the database RLS policies
// exactly (RLS is the real enforcement; this decides what the client attempts
// to load). Roles outside these sets get department KPIs from kpi_snapshots.
export function canReadHrData(role: Role): boolean {
  return role === "hr" || role === "executive" || role === "admin";
}
export function canReadFinanceData(role: Role): boolean {
  return role === "finance" || role === "executive" || role === "admin";
}
// Who may publish KPI snapshots for a department (mirrors kpi_snapshots RLS
// plus: a role can only publish what it can compute from data it can read).
export function canPublishKpiDepartment(role: Role, department: string): boolean {
  if (department === "Human Resources") return role === "hr" || role === "admin";
  if (department === "Finance") return role === "finance" || role === "admin";
  return false;
}

// Who may edit the records (mirrors the write RLS policies). Roles that can read
// but not write (e.g. executive) see the data entry sections read-only.
export function canWriteHrData(role: Role): boolean {
  return role === "hr" || role === "admin";
}
export function canWriteFinanceData(role: Role): boolean {
  return role === "finance" || role === "admin";
}

// Corrective action status (mirrors the corrective_actions update RLS policy):
// executive/admin on any action, a department role on its own department's actions.
export function canUpdateAction(role: Role, departmentRole: Role | undefined): boolean {
  return role === "executive" || role === "admin" || (!!departmentRole && role === departmentRole);
}
