"use client";

// Shared app data (news, saved jobs, application statuses). These load from
// the API as soon as they mount, so they sit inside the account gate: by then
// the session and your profile id are known.
import { ApplicationStatusProvider } from "@/components/applications/ApplicationStatusContext";
import { NewsProvider } from "@/components/providers/NewsProvider";
import { SavedJobsProvider } from "@/components/saved/SavedJobsContext";

export function DataProviders({ children }: { children: React.ReactNode }) {
  return (
    <NewsProvider>
      <SavedJobsProvider>
        <ApplicationStatusProvider>{children}</ApplicationStatusProvider>
      </SavedJobsProvider>
    </NewsProvider>
  );
}
