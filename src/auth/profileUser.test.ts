import { describe, expect, it } from "vitest";
import { userCanAccess, userHomePath, visibleDepartments } from "./permissions";
import { userFromProfile, type ProfileRow } from "./profileUser";

const profile = (role: string, departments: string[] = []): ProfileRow => ({
  id: "x",
  name: "Test Person",
  email: "t@example.com",
  role,
  departments,
});

describe("database profile to app user", () => {
  it("gives an administrator every page and an executive all but Administration", () => {
    expect(userCanAccess(userFromProfile(profile("admin")), "/admin")).toBe(true);
    const executive = userFromProfile(profile("executive"));
    expect(userCanAccess(executive, "/business-development")).toBe(true);
    expect(userCanAccess(executive, "/admin")).toBe(false);
  });

  it("opens only the ticked departments and the shared pages", () => {
    const user = userFromProfile(profile("finance", ["finance"]));
    expect(userHomePath(user)).toBe("/finance");
    expect(userCanAccess(user, "/data")).toBe(true);
    expect(userCanAccess(user, "/business-development")).toBe(false);
    expect(userCanAccess(user, "/farming")).toBe(false);
    expect(visibleDepartments(user)).toEqual(["Finance"]);
  });

  it("treats Business Development with Marketing as the combined role, landing on BD", () => {
    const user = userFromProfile(profile("marketing", ["marketing", "business_development"]));
    expect(user.role).toBe("business_development_marketing");
    expect(userHomePath(user)).toBe("/business-development");
  });

  it("keeps a board member to summary pages", () => {
    const user = userFromProfile(profile("board"));
    expect(userHomePath(user)).toBe("/");
    for (const page of ["/finance", "/actions", "/data", "/admin"]) expect(userCanAccess(user, page)).toBe(false);
  });

  it("gives a manager with no departments no department page", () => {
    const user = userFromProfile(profile("department_manager"));
    expect(userCanAccess(user, "/finance")).toBe(false);
    expect(visibleDepartments(user)).toEqual([]);
  });
});
