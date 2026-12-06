"use client";

// Quick apply state for the job page (helpers in lib/quickApply):
//   begin()  — call from the Apply click, before the new tab opens. Copies the
//              cover note (when there is one) and starts watching for your
//              return, unless the job is already tracked as applied.
//   asking   — true once you're back: the page shows "Did you apply?".
// Nothing is saved until you answer Yes.
import { useCallback, useEffect, useRef, useState } from "react";
import { copyToClipboard } from "@/lib/clipboard";
import { canMarkApplied, watchForReturn, type CopyOutcome } from "@/lib/quickApply";

export interface QuickApply {
  asking: boolean;
  copy: CopyOutcome;
  begin: () => void;
  dismiss: () => void;
}

export function useQuickApply(coverNote: string | null, status: string | null): QuickApply {
  const [asking, setAsking] = useState(false);
  const [copy, setCopy] = useState<CopyOutcome>("none");
  const stopWatching = useRef<(() => void) | null>(null);
  const live = useRef(true);
  const askable = canMarkApplied(status);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stopWatching.current?.();
      stopWatching.current = null;
    };
  }, []);

  // Tracked as applied (here or on the board): nothing left to ask.
  useEffect(() => {
    if (askable) return;
    stopWatching.current?.();
    stopWatching.current = null;
    setAsking(false);
  }, [askable]);

  const begin = useCallback(() => {
    setAsking(false);
    if (coverNote) {
      setCopy("copying");
      void copyToClipboard(coverNote).then((ok) => {
        if (live.current) setCopy(ok ? "copied" : "failed");
      });
    } else {
      setCopy("none");
    }
    if (!askable) return;
    stopWatching.current?.();
    stopWatching.current = watchForReturn(() => {
      stopWatching.current = null;
      if (live.current) setAsking(true);
    });
  }, [coverNote, askable]);

  const dismiss = useCallback(() => setAsking(false), []);

  return { asking, copy, begin, dismiss };
}
