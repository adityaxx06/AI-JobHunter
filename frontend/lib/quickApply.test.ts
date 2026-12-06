// Quick apply helpers: when to ask "Did you apply?", the cover-note line, and
// noticing that you left for the job's site and came back.
import { afterEach, describe, expect, it, vi } from "vitest";
import { canMarkApplied, copyMessage, watchForReturn } from "./quickApply";

let visibility: DocumentVisibilityState = "visible";
Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });

function setVisibility(value: DocumentVisibilityState) {
  visibility = value;
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  visibility = "visible";
});

describe("canMarkApplied", () => {
  it("asks for untracked and saved jobs only", () => {
    expect(canMarkApplied(null)).toBe(true);
    expect(canMarkApplied(undefined)).toBe(true);
    expect(canMarkApplied("saved")).toBe(true);
    for (const status of ["applied", "assessment", "interview", "offer", "rejected", "withdrawn"]) {
      expect(canMarkApplied(status)).toBe(false);
    }
  });
});

describe("copyMessage", () => {
  it("speaks only when there was a note to copy", () => {
    expect(copyMessage("copied")).toMatch(/cover note is copied/);
    expect(copyMessage("failed")).toMatch(/Couldn't copy/);
    expect(copyMessage("none")).toBeNull();
    expect(copyMessage("copying")).toBeNull();
  });
});

describe("watchForReturn", () => {
  it("fires once after the window loses and regains focus", () => {
    const onReturn = vi.fn();
    const stop = watchForReturn(onReturn);
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("blur"));
    window.dispatchEvent(new Event("focus"));
    expect(onReturn).toHaveBeenCalledTimes(1);
    stop();
  });

  it("fires when the tab is hidden and shown again", () => {
    const onReturn = vi.fn();
    const stop = watchForReturn(onReturn);
    setVisibility("hidden");
    expect(onReturn).not.toHaveBeenCalled();
    setVisibility("visible");
    window.dispatchEvent(new Event("focus"));
    expect(onReturn).toHaveBeenCalledTimes(1);
    stop();
  });

  it("ignores a focus without leaving first", () => {
    const onReturn = vi.fn();
    const stop = watchForReturn(onReturn);
    window.dispatchEvent(new Event("focus"));
    setVisibility("visible");
    expect(onReturn).not.toHaveBeenCalled();
    stop();
  });

  it("does nothing once stopped", () => {
    const onReturn = vi.fn();
    const stop = watchForReturn(onReturn);
    window.dispatchEvent(new Event("blur"));
    stop();
    window.dispatchEvent(new Event("focus"));
    expect(onReturn).not.toHaveBeenCalled();
  });
});
