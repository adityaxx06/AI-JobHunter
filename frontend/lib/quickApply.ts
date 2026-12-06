// Quick apply on the job page: Apply copies the cover note from the apply kit,
// opens the job's site in a new tab, and asks "Did you apply?" when you come
// back. The final Submit always happens on the job's own site, by you.
// Pure helpers here; the page wiring is in components/jobs/useQuickApply.ts.

/** "Did you apply?" makes sense while the job isn't tracked, or is only on the board as Saved. */
export function canMarkApplied(status: string | null | undefined): boolean {
  return !status || status === "saved";
}

/** What happened to the cover note on the last Apply click. */
export type CopyOutcome = "none" | "copying" | "copied" | "failed";

/** The line under "Did you apply?" about the cover note; null when there was none to copy. */
export function copyMessage(outcome: CopyOutcome): string | null {
  if (outcome === "copied") return "Your cover note is copied. Paste it where the form asks for one.";
  if (outcome === "failed") return "Couldn't copy your cover note. Copy it from the kit on this page.";
  return null;
}

/**
 * Calls onReturn once, after the user has left this page (the job's site took
 * over in another tab or window) and come back to it. Returns a function that
 * stops watching. Leaving and returning are seen through window blur/focus and
 * the page's visibility, whichever the browser reports.
 */
export function watchForReturn(onReturn: () => void, win: Window = window): () => void {
  const doc = win.document;
  let left = false;

  const leave = () => {
    left = true;
  };
  const back = () => {
    if (!left || doc.visibilityState === "hidden") return;
    stop();
    onReturn();
  };
  const visibility = () => (doc.visibilityState === "hidden" ? leave() : back());

  function stop() {
    win.removeEventListener("blur", leave);
    win.removeEventListener("focus", back);
    doc.removeEventListener("visibilitychange", visibility);
  }

  win.addEventListener("blur", leave);
  win.addEventListener("focus", back);
  doc.addEventListener("visibilitychange", visibility);
  return stop;
}
