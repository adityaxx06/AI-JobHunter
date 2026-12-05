"use client";

// All client-side providers in one place (mounted once by the root layout).
// MotionConfig "user" makes every animation honour the OS reduce-motion setting.
import { MotionConfig } from "framer-motion";
import { ApplicationStatusProvider } from "@/components/applications/ApplicationStatusContext";
import { NewsProvider } from "@/components/providers/NewsProvider";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { SavedJobsProvider } from "@/components/saved/SavedJobsContext";
import { ToastProvider } from "@/components/ui/Toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>
          <NewsProvider>
            <SavedJobsProvider>
              <ApplicationStatusProvider>{children}</ApplicationStatusProvider>
            </SavedJobsProvider>
          </NewsProvider>
        </ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
