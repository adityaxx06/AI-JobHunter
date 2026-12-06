// The account gate with login on. Supabase and the API are stand-ins: no
// network, no real session.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountGate, useAccount } from "./AccountGate";
import { getMe } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import { accessToken, activeProfileId, hasTokenSource, setActiveProfileId } from "@/lib/session";

vi.mock("@/lib/auth/config", () => ({ LOGIN_ENABLED: true, SUPABASE_URL: "https://demo.supabase.co", SUPABASE_ANON_KEY: "public" }));

const auth = {
  getSession: vi.fn(async () => ({ data: { session: { access_token: "token-from-supabase" } } })),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  signOut: vi.fn(async () => ({ error: null })),
};
vi.mock("@/lib/supabase/client", () => ({ browserSupabase: () => ({ auth }) }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  getMe: vi.fn(),
}));

const USER = "5f0c6a8e-2b7d-4e6a-9c1b-3d2e4f5a6b7c";
const MINE = "0b9f3c55-6f1e-4c51-9a3d-2f7e8a1b4c6d";
const me = vi.mocked(getMe);

function Page() {
  const account = useAccount();
  return <p>App page for {account?.email ?? "nobody"}</p>;
}

function renderGate() {
  return render(
    <AccountGate>
      <Page />
    </AccountGate>,
  );
}

beforeEach(() => {
  me.mockReset();
  setActiveProfileId(null);
});

afterEach(() => {
  cleanup();
});

describe("AccountGate", () => {
  it("opens the app with your own profile and hands the API your token", async () => {
    me.mockResolvedValue({ auth_enabled: true, user_id: USER, email: "owner@example.com", profile_id: MINE });
    renderGate();
    expect(screen.getByText("Opening your workspace…")).toBeTruthy();
    await screen.findByText("App page for owner@example.com");
    expect(activeProfileId()).toBe(MINE);
    expect(hasTokenSource()).toBe(true);
    expect(await accessToken()).toBe("token-from-supabase");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("explains the one-line fix when no profile is linked yet", async () => {
    me.mockResolvedValue({ auth_enabled: true, user_id: USER, email: "owner@example.com", profile_id: null });
    renderGate();
    await screen.findByText("Link your profile to this account");
    expect(screen.getByText(new RegExp(`SET user_id = '${USER}'`))).toBeTruthy();
    expect(screen.queryByText(/App page/)).toBeNull();

    me.mockResolvedValue({ auth_enabled: true, user_id: USER, email: "owner@example.com", profile_id: MINE });
    fireEvent.click(screen.getByRole("button", { name: "I've run it, try again" }));
    await screen.findByText("App page for owner@example.com");
  });

  it("warns when the API isn't checking logins", async () => {
    me.mockResolvedValue({ auth_enabled: false, user_id: null, email: null, profile_id: null });
    renderGate();
    await screen.findByText("App page for nobody");
    expect(screen.getByRole("alert").textContent).toMatch(/isn't checking logins/);
    expect(activeProfileId()).toBe(DEFAULT_PROFILE_ID);
  });

  it("offers a retry when the API can't be reached", async () => {
    me.mockRejectedValueOnce(new Error("Unable to reach the AI-JobHunter API."));
    me.mockResolvedValueOnce({ auth_enabled: true, user_id: USER, email: "owner@example.com", profile_id: MINE });
    renderGate();
    await screen.findByText("Couldn't open your workspace");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByText("App page for owner@example.com")).toBeTruthy());
    expect(me).toHaveBeenCalledTimes(2);
  });
});
