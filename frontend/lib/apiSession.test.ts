// The API client with login on: token header, profile id, 401 hand-over.
// No network and no Supabase: fetch and the token source are stand-ins.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, getInsights, getMe, getRuns, parseResume } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import { activeProfileId, setActiveProfileId, setSignedOutHandler, setTokenSource } from "@/lib/session";

const MINE = "5f0c6a8e-2b7d-4e6a-9c1b-3d2e4f5a6b7c";

function answer(status: number, body: unknown = {}) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function sentHeaders(fetchMock: ReturnType<typeof answer>, call = 0): Record<string, string> {
  const init = (fetchMock.mock.calls[call] as unknown as [string, RequestInit])[1];
  return (init.headers ?? {}) as Record<string, string>;
}

function sentUrl(fetchMock: ReturnType<typeof answer>, call = 0): string {
  return (fetchMock.mock.calls[call] as unknown as [string])[0];
}

afterEach(() => {
  vi.unstubAllGlobals();
  setTokenSource(null);
  setSignedOutHandler(null);
  setActiveProfileId(null);
});

describe("api client with login", () => {
  it("sends no token when login is off", async () => {
    const fetchMock = answer(200, { items: [] });
    await getRuns(11);
    expect(sentHeaders(fetchMock).Authorization).toBeUndefined();
  });

  it("sends the current token with every request", async () => {
    setTokenSource(async () => "token-1");
    const fetchMock = answer(200, { items: [] });
    await getRuns(12);
    expect(sentHeaders(fetchMock).Authorization).toBe("Bearer token-1");
  });

  it("still sends the request when the token can't be read", async () => {
    setTokenSource(async () => {
      throw new Error("storage blocked");
    });
    const fetchMock = answer(200, { items: [] });
    await getRuns(13);
    expect(sentHeaders(fetchMock).Authorization).toBeUndefined();
  });

  it("uses your profile once it's known, and the local one before", async () => {
    expect(activeProfileId()).toBe(DEFAULT_PROFILE_ID);
    setActiveProfileId(MINE);
    const fetchMock = answer(200, {});
    await getInsights(30);
    expect(sentUrl(fetchMock)).toContain(`/api/insights/${MINE}?days=30`);
    setActiveProfileId(null);
    expect(activeProfileId()).toBe(DEFAULT_PROFILE_ID);
  });

  it("hands a 401 to the account gate and keeps the API's message", async () => {
    const signedOut = vi.fn();
    setSignedOutHandler(signedOut);
    setTokenSource(async () => "stale");
    answer(401, { detail: { code: "unauthorized", message: "Your session expired. Sign in again." } });
    const error = await getRuns(14).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect((error as ApiError).message).toBe("Your session expired. Sign in again.");
    expect(signedOut).toHaveBeenCalledTimes(1);
  });

  it("does not sign out on a 403 (someone else's profile)", async () => {
    const signedOut = vi.fn();
    setSignedOutHandler(signedOut);
    answer(403, { detail: { code: "forbidden", message: "That profile belongs to another account." } });
    await expect(getMe()).rejects.toThrow("That profile belongs to another account.");
    expect(signedOut).not.toHaveBeenCalled();
  });

  it("sends the token with a resume upload too, and handles its 401", async () => {
    const signedOut = vi.fn();
    setSignedOutHandler(signedOut);
    setTokenSource(async () => "token-2");
    const fetchMock = answer(401, {});
    const file = new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" });
    await expect(parseResume(file, MINE)).rejects.toThrow("Sign in to continue.");
    expect(sentHeaders(fetchMock).Authorization).toBe("Bearer token-2");
    expect(signedOut).toHaveBeenCalledTimes(1);
  });
});
