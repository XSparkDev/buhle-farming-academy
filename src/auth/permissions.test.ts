import { describe, expect, it } from "vitest";
import { NAV_ITEMS, ROLE_LABELS, canAccess, getHomePath, userCanAccess, userHomePath, accessSubtitle, navItemsFor } from "./permissions";
import { DEMO_USERS } from "../data/demoData";
import type { Role } from "../types";

const ROLES: Role[] = [
  "executive",
  "department_manager",
  "finance",
  "operations",
  "farm",
  "hr",
  "marketing",
  "alumni",
  "business_development",
  "business_development_marketing",
  "admin",
];

/**
 * Regression coverage for the post-login landing page. A department role must
 * land on ITS OWN dashboard: Business Development sits after Training & Alumni
 * in NAV_ITEMS and is permitted into both, so the "first permitted entry" rule
 * alone sent Zamo Shongwe to Grace Mokoena's dashboard.
 */
describe("post-login landing page", () => {
  it("sends the Business Development role to the Business Development dashboard", () => {
    expect(getHomePath("business_development")).toBe("/business-development");
    expect(canAccess("business_development", "/business-development")).toBe(true);
  });

  it("lands every role on a page that role can actually open", () => {
    for (const role of ROLES) {
      const home = getHomePath(role);
      // A role with no navigation access at all falls back to the login screen.
      if (home === "/login") continue;
      expect(canAccess(role, home), `${role} cannot open its own home ${home}`).toBe(true);
    }
  });

  it("keeps each department role on its own department", () => {
    expect(getHomePath("executive")).toBe("/");
    expect(getHomePath("finance")).toBe("/finance");
    expect(getHomePath("operations")).toBe("/operations");
    expect(getHomePath("farm")).toBe("/farming");
    expect(getHomePath("hr")).toBe("/hr");
    expect(getHomePath("marketing")).toBe("/marketing");
    expect(getHomePath("alumni")).toBe("/alumni");
    expect(getHomePath("business_development")).toBe("/business-development");
    expect(getHomePath("business_development_marketing")).toBe("/business-development");
    expect(getHomePath("admin")).toBe("/");
  });

  it("uses Zamo's granted pages rather than her role for access and home", () => {
    const zamo = DEMO_USERS.find((u) => u.id === "u10")!;
    for (const path of ["/business-development", "/marketing", "/farming", "/risk-centre", "/actions", "/reports", "/data"]) {
      expect(userCanAccess(zamo, path), `${path} should be granted`).toBe(true);
    }
    expect(userCanAccess(zamo, "/admin")).toBe(false);
    expect(userCanAccess(zamo, "/")).toBe(false);
    expect(userHomePath(zamo)).toBe("/business-development");
    expect(accessSubtitle(zamo)).toBe("Business Development & Marketing");
  });

  it("respects an explicit access list over the role default and blocks deactivated users", () => {
    const marketingUser = { id: "x", name: "Test", email: "t@buhle.demo", role: "marketing" as const };
    expect(userCanAccess(marketingUser, "/business-development")).toBe(false);
    expect(userCanAccess({ ...marketingUser, access: ["/marketing", "/business-development"] }, "/business-development")).toBe(true);
    expect(userCanAccess({ ...marketingUser, active: false }, "/marketing")).toBe(false);
    expect(userCanAccess(null, "/marketing")).toBe(false);
  });

  it("removes a revoked page from navigation and the route guard", () => {
    const user = { id: "x", name: "Test", email: "t@buhle.demo", role: "marketing" as const, access: ["/marketing"] };
    expect(navItemsFor(user).map((n) => n.path)).toEqual(["/marketing"]);
    expect(userCanAccess(user, "/business-development")).toBe(false);
    expect(userCanAccess({ ...user, access: ["/marketing", "/business-development"] }, "/business-development")).toBe(true);
  });

  it("summarises three or more departments and never says Cross-functional", () => {
    const multi = {
      id: "x",
      name: "Test",
      email: "t@buhle.demo",
      role: "marketing" as const,
      access: ["/marketing", "/finance", "/operations"],
    };
    expect(accessSubtitle(multi)).toBe("Multiple departments");
    expect(accessSubtitle({ ...multi, access: ["/marketing", "/finance"] })).toBe("Marketing & Finance");
    expect(accessSubtitle({ ...multi, access: undefined })).toBe("Marketing");
    expect(accessSubtitle({ ...multi, role: "admin", access: undefined })).toBe("Administration");
    expect(accessSubtitle({ ...multi, access: [] })).toBe("Marketing");
  });

  it("gives every role a readable label, including the combined role", () => {
    for (const role of ROLES) {
      expect(ROLE_LABELS[role]).toBeTruthy();
      expect(ROLE_LABELS[role]).not.toContain("_");
    }
  });

  it("opens both dashboards for the combined BD and Marketing role but not Administration", () => {
    const role = "business_development_marketing";
    expect(canAccess(role, "/business-development")).toBe(true);
    expect(canAccess(role, "/marketing")).toBe(true);
    for (const shared of ["/risk-centre", "/actions", "/reports", "/data"]) {
      expect(canAccess(role, shared)).toBe(true);
    }
    expect(canAccess(role, "/admin")).toBe(false);
    expect(canAccess(role, "/")).toBe(false);
    expect(canAccess(role, "/alumni")).toBe(false);
  });

  it("opens Farmer Support (/farming) for Zamo, Finance, the farm role, Executive and Admin", () => {
    for (const role of ["business_development_marketing", "finance", "farm", "executive", "admin"] as Role[]) {
      expect(canAccess(role, "/farming"), `${role} should see Farmer Support`).toBe(true);
    }
    expect(canAccess("hr", "/farming")).toBe(false);
  });

  it("keeps Training & Alumni out of the Business Development role", () => {
    // Entering an Academy or Alumni submission is Grace Mokoena's; opening the
    // page is what grants it, so the role must not be listed for it.
    expect(canAccess("alumni", "/alumni")).toBe(true);
    expect(canAccess("executive", "/alumni")).toBe(true);
    expect(canAccess("admin", "/alumni")).toBe(true);
    expect(canAccess("business_development", "/alumni")).toBe(false);
    // The shared pages stay open to BD.
    for (const shared of ["/risk-centre", "/actions", "/reports", "/data"]) {
      expect(canAccess("business_development", shared)).toBe(true);
    }
  });

  it("never lands a department role on the access-denied Executive Overview", () => {
    for (const role of ROLES) {
      if (role === "executive" || role === "admin") continue;
      const home = getHomePath(role);
      if (home === "/login") continue;
      expect(home).not.toBe("/");
      // Shared pages are never a department home either.
      const shared = NAV_ITEMS.filter((n) => ["/risk-centre", "/actions", "/reports", "/data"].includes(n.path)).map(
        (n) => n.path
      );
      expect(shared).not.toContain(home);
    }
  });
});
