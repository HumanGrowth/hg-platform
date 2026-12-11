import { describe, expect, it } from "vitest";

import type { User } from "@/lib/types";

import { isActive, showTeam, sideNavItemsForRole } from "../items";

function user(partial: Partial<Pick<User, "role" | "reports_count">>): Pick<User, "role" | "reports_count"> {
  return { role: "collaborator", reports_count: 0, ...partial } as Pick<User, "role" | "reports_count">;
}

function hrefs(u: Parameters<typeof sideNavItemsForRole>[0]): string[] {
  return sideNavItemsForRole(u).map((i) => i.href);
}

describe("sideNavItemsForRole (TASK polish-04)", () => {
  it("collaborator sees the base items + Eventos, but not team/admin", () => {
    const items = hrefs(user({ role: "collaborator" }));
    expect(items).toEqual(["/home", "/path", "/modulos", "/plan-accion", "/eventos", "/perfil"]);
    expect(items).not.toContain("/team");
    expect(items).not.toContain("/admin/org");
  });

  it("Soporte no está en la navegación para ningún rol (vive en el menú de perfil, AJ-A01)", () => {
    for (const role of ["collaborator", "manager", "admin", "superadmin", "company_admin"] as const) {
      expect(hrefs(user({ role }))).not.toContain("/soporte");
    }
  });

  it("includes Eventos in the desktop sidebar for every role", () => {
    for (const role of ["collaborator", "manager", "admin", "superadmin"] as const) {
      expect(hrefs(user({ role }))).toContain("/eventos");
    }
  });

  it("shows 'Mi equipo' for managers regardless of reports (empty state en /team)", () => {
    expect(hrefs(user({ role: "manager", reports_count: 3 }))).toContain("/team");
    expect(hrefs(user({ role: "manager", reports_count: 0 }))).toContain("/team");
    expect(hrefs(user({ role: "collaborator", reports_count: 5 }))).not.toContain("/team");
  });

  it("shows 'Modo admin' only for admin/superadmin", () => {
    expect(hrefs(user({ role: "admin" }))).toContain("/admin/org");
    expect(hrefs(user({ role: "superadmin" }))).toContain("/admin/org");
    expect(hrefs(user({ role: "manager", reports_count: 3 }))).not.toContain("/admin/org");
  });

  it("hides everything role-gated for an anonymous/null user", () => {
    const items = hrefs(null);
    expect(items).toContain("/eventos");
    expect(items).not.toContain("/team");
    expect(items).not.toContain("/admin/org");
  });
});

describe("showTeam", () => {
  it("is true for any manager/admin, regardless of reports_count", () => {
    expect(showTeam(user({ role: "manager", reports_count: 2 }))).toBe(true);
    expect(showTeam(user({ role: "manager", reports_count: 0 }))).toBe(true);
    expect(showTeam(user({ role: "admin", reports_count: 0 }))).toBe(true);
    expect(showTeam(user({ role: "collaborator", reports_count: 9 }))).toBe(false);
    expect(showTeam(null)).toBe(false);
  });
});

describe("isActive", () => {
  it("matches exact path and nested sub-routes", () => {
    expect(isActive("/eventos", "/eventos")).toBe(true);
    expect(isActive("/eventos/abc", "/eventos")).toBe(true);
    expect(isActive("/modulos", "/eventos")).toBe(false);
    // no false-positive por prefijo parcial de segmento
    expect(isActive("/eventos-live", "/eventos")).toBe(false);
  });
});
