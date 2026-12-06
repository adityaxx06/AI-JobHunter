import { describe, expect, it } from "vitest";
import { confirmDestination, isPublicPath, isSignedOutOnly, loginPath, safeNext } from "@/lib/auth/paths";

describe("which pages need a login", () => {
  it("keeps the landing and login pages public", () => {
    for (const path of ["/", "/login", "/login/", "/forgot-password", "/reset-password", "/auth/confirm"]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("guards every app page", () => {
    for (const path of ["/dashboard", "/jobs", "/jobs/abc", "/profile", "/applications", "/saved", "/news", "/loginx", "/authx"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });

  it("sends signed-in people past the login and forgot pages, not the reset page", () => {
    expect(isSignedOutOnly("/login")).toBe(true);
    expect(isSignedOutOnly("/forgot-password/")).toBe(true);
    expect(isSignedOutOnly("/reset-password")).toBe(false);
    expect(isSignedOutOnly("/")).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps plain paths on this site, with their query", () => {
    expect(safeNext("/jobs?remote=true&sort=match")).toBe("/jobs?remote=true&sort=match");
    expect(safeNext("/jobs/123")).toBe("/jobs/123");
    expect(safeNext("/")).toBe("/");
  });

  it.each([
    null,
    undefined,
    "",
    "dashboard",
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/%0a/evil.example".replace("%0a", "\n"),
    "javascript:alert(1)",
    " //evil.example",
  ])("refuses %j", (value) => {
    expect(safeNext(value)).toBe("/dashboard");
  });

  it("never comes back to the login pages", () => {
    expect(safeNext("/login")).toBe("/dashboard");
    expect(safeNext("/login?next=/jobs")).toBe("/dashboard");
    expect(safeNext("/reset-password")).toBe("/dashboard");
    expect(safeNext("/auth/confirm?token_hash=x")).toBe("/dashboard");
    expect(safeNext("/forgot-password", "/jobs")).toBe("/jobs");
  });

  it("lets an email link open the reset page, and nothing outside the site", () => {
    expect(confirmDestination("/reset-password")).toBe("/reset-password");
    expect(confirmDestination("/jobs")).toBe("/jobs");
    expect(confirmDestination("https://evil.example/reset-password")).toBe("/dashboard");
    expect(confirmDestination(null)).toBe("/dashboard");
  });
});

describe("loginPath", () => {
  it("remembers where you were going", () => {
    expect(loginPath("/jobs?remote=true")).toBe("/login?next=%2Fjobs%3Fremote%3Dtrue");
  });

  it("leaves out the default and anything unsafe", () => {
    expect(loginPath("/dashboard")).toBe("/login");
    expect(loginPath("//evil.example")).toBe("/login");
    expect(loginPath(null)).toBe("/login");
  });

  it("can say why you're there", () => {
    expect(loginPath(null, "signed-out")).toBe("/login?notice=signed-out");
    expect(loginPath("/saved", "expired")).toBe("/login?next=%2Fsaved&notice=expired");
  });
});
