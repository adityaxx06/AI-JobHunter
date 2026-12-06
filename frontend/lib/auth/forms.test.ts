import { describe, expect, it } from "vitest";
import {
  RESET_LINK_SENT,
  emailProblem,
  loginNotice,
  newPasswordMessage,
  newPasswordProblem,
  passwordProblem,
  resetRequestMessage,
  signInMessage,
} from "@/lib/auth/forms";

describe("form checks", () => {
  it("wants a real-looking email", () => {
    expect(emailProblem("")).toBe("Enter your email.");
    expect(emailProblem("   ")).toBe("Enter your email.");
    expect(emailProblem("name")).toMatch(/valid email/);
    expect(emailProblem("name@example")).toMatch(/valid email/);
    expect(emailProblem("na me@example.com")).toMatch(/valid email/);
    expect(emailProblem(" name@example.com ")).toBeNull();
  });

  it("wants a password to sign in", () => {
    expect(passwordProblem("")).toBe("Enter your password.");
    expect(passwordProblem("x")).toBeNull();
  });

  it("checks a new password and its repeat", () => {
    expect(newPasswordProblem("short", "short")).toEqual({ field: "password", message: "Use at least 8 characters." });
    expect(newPasswordProblem("        ", "        ")?.message).toMatch(/only spaces/);
    expect(newPasswordProblem("a".repeat(73), "a".repeat(73))?.message).toMatch(/shorter/);
    // 72 bytes is the limit, not 72 characters: "é" is two bytes.
    expect(newPasswordProblem("é".repeat(37), "é".repeat(37))?.field).toBe("password");
    expect(newPasswordProblem("long enough", "long enougj")).toEqual({ field: "confirm", message: "The passwords don't match." });
    expect(newPasswordProblem("long enough", "long enough")).toBeNull();
  });
});

describe("messages", () => {
  it("never says which half of a sign-in was wrong", () => {
    const wrong = signInMessage({ code: "invalid_credentials", status: 400 });
    expect(wrong).toBe(signInMessage({ status: 400 }));
    expect(wrong).not.toMatch(/no account|not found|unknown/i);
  });

  it("explains rate limits and network trouble", () => {
    expect(signInMessage({ status: 429 })).toMatch(/Too many/);
    expect(signInMessage({ code: "over_request_rate_limit" })).toMatch(/Too many/);
    expect(signInMessage({ name: "AuthRetryableFetchError" })).toMatch(/Couldn't reach/);
    expect(signInMessage({ status: 500 })).toMatch(/Try again/);
  });

  it("answers a reset request the same way whether or not the email has an account", () => {
    expect(resetRequestMessage(null)).toBeNull();
    expect(resetRequestMessage({ code: "user_not_found", status: 400 })).toBeNull();
    expect(resetRequestMessage({ code: "over_email_send_rate_limit", status: 429 })).toMatch(/Too many/);
    expect(resetRequestMessage({ status: 0 })).toMatch(/Couldn't reach/);
    expect(RESET_LINK_SENT).toMatch(/If an account exists/);
  });

  it("explains why a new password wasn't saved", () => {
    expect(newPasswordMessage({ code: "same_password" })).toMatch(/current password/);
    expect(newPasswordMessage({ code: "weak_password" })).toMatch(/too easy/);
    expect(newPasswordMessage({ status: 401 })).toMatch(/expired/);
  });

  it("turns ?notice= into a note, and ignores anything else", () => {
    expect(loginNotice("signed-out")?.text).toBe("You're signed out.");
    expect(loginNotice("expired")?.tone).toBe("info");
    expect(loginNotice("link")?.tone).toBe("error");
    expect(loginNotice("<script>")).toBeNull();
    expect(loginNotice(null)).toBeNull();
  });
});
