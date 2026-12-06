// The credit line at the foot of every page: copyright on one side,
// "Designed & developed by Aditya Soni" on the other. "spread" puts them at
// opposite ends (landing, app); "center" keeps them together (sign-in pages).
// Phones always stack them, centred.
import { cn } from "@/lib/utils";

export const DEVELOPER_NAME = "Aditya Soni";
export const DEVELOPER_URL = "https://github.com/adityaxx06";

export function SiteCredit({ layout = "spread", className }: { layout?: "spread" | "center"; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1 text-center text-xs text-fog-dim sm:flex-row sm:gap-2",
        layout === "spread" ? "sm:justify-between" : "sm:justify-center",
        className,
      )}
    >
      {/* The year can differ between a page built last year and today's
          browser; the browser's year wins without a hydration warning. */}
      <span suppressHydrationWarning>© {new Date().getFullYear()} AI-JobHunter</span>
      {layout === "center" ? (
        <span aria-hidden className="hidden text-fog-faint sm:inline">
          ·
        </span>
      ) : null}
      <span>
        Designed &amp; developed by{" "}
        <a
          href={DEVELOPER_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-fog underline-offset-4 transition-colors hover:text-accent-soft hover:underline"
        >
          {DEVELOPER_NAME}
        </a>
      </span>
    </div>
  );
}
