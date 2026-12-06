"use client";

// Shared Apply/Save actions (single implementation for cards + detail page).
// Apply opens the real backend URL in a new tab; on the job page onApply runs
// first (Quick apply copies the cover note there). Save toggles through
// SavedJobsContext via the parent's handler; the bookmark pops when saved.
import { AnimatePresence, motion } from "framer-motion";
import { BookmarkFilledIcon, BookmarkIcon, ExternalIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function ApplyButton({
  applyUrl,
  title,
  className,
  onApply,
}: {
  applyUrl: string | null;
  title: string | null;
  className?: string;
  /** Runs on click, just before the new tab opens. */
  onApply?: () => void;
}) {
  const label = `Apply for ${title ?? "this role"}`;
  if (!applyUrl) {
    return (
      <button
        type="button"
        disabled
        title="No application link provided for this role"
        className={cn(
          "inline-flex cursor-not-allowed items-center justify-center gap-1.5 rounded-lg border border-line bg-ink-850 px-3.5 py-2 text-sm font-medium text-fog-dim",
          className,
        )}
      >
        Apply Now
        <ExternalIcon size={14} />
      </button>
    );
  }
  return (
    <a
      href={applyUrl}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onApply}
      aria-label={`${label} (opens in a new tab)`}
      className={cn("btn-primary", className)}
    >
      Apply Now
      <ExternalIcon size={14} />
    </a>
  );
}

export function SaveButton({
  saved,
  pending,
  onToggle,
  title,
  className,
  compact = false,
}: {
  saved: boolean;
  pending: boolean;
  onToggle: () => void;
  title: string | null;
  className?: string;
  compact?: boolean;
}) {
  return (
    <motion.button
      type="button"
      onClick={onToggle}
      disabled={pending}
      whileTap={{ scale: 0.94 }}
      aria-pressed={saved}
      aria-label={`${saved ? "Unsave" : "Save"} ${title ?? "this role"}`}
      title={saved ? "Saved — click to remove" : "Save for later"}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg border text-sm font-medium transition-colors disabled:opacity-60",
        compact ? "h-[34px] w-[34px]" : "px-3.5 py-2",
        saved
          ? "border-line bg-ink-850 text-accent-soft"
          : "border-line bg-ink-900 text-fog hover:bg-ink-800 hover:text-zinc-100",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={saved ? "saved" : "unsaved"}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="flex"
        >
          {saved ? <BookmarkFilledIcon size={15} /> : <BookmarkIcon size={15} />}
        </motion.span>
      </AnimatePresence>
      {!compact && (pending ? "Saving…" : saved ? "Saved" : "Save")}
    </motion.button>
  );
}
