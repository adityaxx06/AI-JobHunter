"use client";

// Shared saved-jobs state, mounted once in the root layout so Dashboard and
// Job Explorer stay consistent. Loads the profile's saved IDs once; toggling
// is guarded against rapid double-submits and reverts with an honest message
// on failure (raw API errors never surface).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { getSavedJobIds, saveJob, unsaveJob } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";

export interface SavedJobsState {
  savedIds: Set<string>;
  /** True once the first load finished (or failed). */
  loaded: boolean;
  pendingId: string | null;
  error: string | null;
  toggleSave: (jobId: string) => void;
}

const SavedJobsContext = createContext<SavedJobsState | null>(null);

export function SavedJobsProvider({ children }: { children: React.ReactNode }) {
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const profileId = DEFAULT_PROFILE_ID;
  const { toast } = useToast();

  useEffect(() => {
    const current = ++requestId.current;
    getSavedJobIds(profileId)
      .then((response) => {
        if (current !== requestId.current) return;
        setSavedIds(new Set(response.job_ids));
        setLoaded(true);
      })
      .catch(() => {
        // Saving stays usable — failures surface per-action, not page-wide.
        if (current === requestId.current) setLoaded(true);
      });
    return () => {
      requestId.current += 1;
    };
  }, [profileId]);

  const toggleSave = useCallback(
    (jobId: string) => {
      if (pendingId !== null) return; // prevent duplicate rapid submissions
      setError(null);
      setPendingId(jobId);
      setSavedIds((previous) => {
        const optimistic = new Set(previous);
        if (optimistic.has(jobId)) {
          optimistic.delete(jobId);
        } else {
          optimistic.add(jobId);
        }
        return optimistic;
      });
      const wasSaved = savedIds.has(jobId);
      const action = wasSaved ? unsaveJob(jobId, profileId) : saveJob(jobId, profileId);
      action
        .then((response) => {
          setSavedIds((previous) => {
            const next = new Set(previous);
            if (response.saved) {
              next.add(jobId);
            } else {
              next.delete(jobId);
            }
            return next;
          });
          toast(
            response.saved
              ? { title: "Saved for later", description: "Find it again from Jobs any time.", tone: "success" }
              : { title: "Removed from saved", tone: "info" },
          );
        })
        .catch(() => {
          // Revert the optimistic update so state matches the server.
          setSavedIds((previous) => {
            const next = new Set(previous);
            if (wasSaved) {
              next.add(jobId);
            } else {
              next.delete(jobId);
            }
            return next;
          });
          setError("Unable to save this job. Try again.");
          toast({ title: "Couldn't save this job", description: "Try again in a moment.", tone: "error" });
        })
        .finally(() => {
          setPendingId(null);
        });
    },
    [pendingId, savedIds, profileId, toast],
  );

  const value = useMemo(
    () => ({ savedIds, loaded, pendingId, error, toggleSave }),
    [savedIds, loaded, pendingId, error, toggleSave],
  );
  return <SavedJobsContext.Provider value={value}>{children}</SavedJobsContext.Provider>;
}

export function useSavedJobs(): SavedJobsState {
  const state = useContext(SavedJobsContext);
  if (state === null) {
    throw new Error("useSavedJobs must be used inside SavedJobsProvider");
  }
  return state;
}
