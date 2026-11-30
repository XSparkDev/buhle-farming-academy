/**
 * Turns a database profile into the app's user: which pages they may open.
 * A profile has one access level and, for department staff and managers, the
 * departments they work in.
 */
import type { AppUser, Role } from "../types";

export interface ProfileRow {
  id: string;
  name: string;
  email: string;
  role: string | null;
  departments: string[] | null;
}

const DEPARTMENT_PAGES: Record<string, string> = {
  business_development: "/business-development",
  marketing: "/marketing",
  finance: "/finance",
  operations: "/operations",
  farm: "/farming",
  hr: "/hr",
  alumni: "/alumni",
};

const SHARED_PAGES = ["/risk-centre", "/actions", "/reports", "/data"];

/** Board members read summaries only. */
const BOARD_PAGES = ["/", "/risk-centre", "/reports"];

export function userFromProfile(profile: ProfileRow): AppUser {
  const base = { id: profile.id, name: profile.name || profile.email, email: profile.email, active: true };
  if (profile.role === "admin" || profile.role === "executive") return { ...base, role: profile.role };
  if (profile.role === "board") return { ...base, role: "executive", access: BOARD_PAGES, subtitle: "Board member" };

  const held = new Set([profile.role ?? "", ...(profile.departments ?? [])]);
  // In page order, so the first department is also where they land.
  const departments = Object.keys(DEPARTMENT_PAGES).filter((id) => held.has(id));
  const role: Role =
    held.has("business_development") && held.has("marketing")
      ? "business_development_marketing"
      : ((departments[0] as Role | undefined) ?? "department_manager");
  return { ...base, role, access: [...departments.map((id) => DEPARTMENT_PAGES[id]), ...SHARED_PAGES] };
}
