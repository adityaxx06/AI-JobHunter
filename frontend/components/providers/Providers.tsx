"use client";

// Providers every page needs, signed in or not (mounted once by the root layout).
// MotionConfig "user" makes every animation honour the OS reduce-motion setting.
// The data providers that call the API live in DataProviders, inside the app
// pages' account gate.
import { MotionConfig } from "framer-motion";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/ui/Toast";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <ToastProvider>{children}</ToastProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
