"use client";

// Primary navigation as a floating panel: brand, quick search, menu, next
// digest and the profile card. The active item gets a honey-tinted pill that
// slides between items (shared layout animation). Entries without an href
// stay non-interactive "Soon" placeholders so no link can ever be broken.
// `collapsed` (desktop only) shrinks the panel to icons with tooltips.
import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/auth/AccountGate";
import { LastRunStatus } from "@/components/dashboard/RecentRuns";
import { NAV, isActive } from "@/components/layout/routes";
import { useNews } from "@/components/providers/NewsProvider";
import { useSavedJobs } from "@/components/saved/SavedJobsContext";
import { ChevronLeftIcon, ClockIcon, LogOutIcon, SearchIcon, SparkIcon } from "@/components/ui/icons";
import { nextDigestLabel } from "@/lib/digest";
import { openQuickSearch } from "@/lib/quickSearch";
import { cn } from "@/lib/utils";

export function Sidebar({
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
  layoutGroup = "desktop",
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  layoutGroup?: string;
}) {
  const pathname = usePathname();
  const { unreadCount } = useNews();
  const { savedIds } = useSavedJobs();
  const account = useAccount();
  const [nextDigest, setNextDigest] = useState<string>("");
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    setNextDigest(nextDigestLabel(new Date()));
    setIsMac(/mac/i.test(navigator.platform || navigator.userAgent));
  }, []);

  function search() {
    onNavigate?.();
    openQuickSearch();
  }

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-ink-900 shadow-card">
      {/* Brand */}
      <div className={cn("flex items-center gap-2.5 pb-3 pt-4", collapsed ? "justify-center px-3" : "px-4")}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
          <SparkIcon size={17} />
        </span>
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[15px] font-semibold tracking-tight">AI-JobHunter</p>
            <p className="truncate text-[11px] text-fog-dim">Job intelligence</p>
          </div>
        )}
      </div>

      {/* Quick search (opens the Ctrl+K palette) */}
      <div className={cn("pb-2", collapsed ? "px-2" : "px-3")}>
        <button
          type="button"
          onClick={search}
          aria-label="Search jobs, pages and actions"
          title={collapsed ? "Search" : undefined}
          className={cn(
            "flex w-full items-center gap-2 rounded-xl border border-line bg-ink-850 text-sm text-fog-dim transition-colors hover:border-ink-700 hover:text-fog",
            collapsed ? "h-9 justify-center" : "py-2 pl-3 pr-2",
          )}
        >
          <SearchIcon size={15} />
          {!collapsed && (
            <>
              <span className="flex-1 text-left">Search</span>
              <kbd className="rounded-md border border-line bg-ink-900 px-1.5 py-px font-sans text-[10px] font-medium text-fog">
                {isMac ? "⌘" : "Ctrl"} K
              </kbd>
            </>
          )}
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary" className={cn("flex-1 overflow-y-auto pb-3 pt-2", collapsed ? "px-2" : "px-3")}>
        {!collapsed && <p className="eyebrow mb-1.5 px-2.5">Menu</p>}
        <div className="space-y-0.5">
          {NAV.map((entry) => {
            const Icon = entry.icon;
            const active = isActive(pathname, entry.href);
            const badge = entry.badge === "news" && unreadCount > 0 ? unreadCount : 0;
            const count = entry.badge === "saved" ? savedIds.size : 0;

            if (!entry.href) {
              return (
                <span
                  key={entry.label}
                  aria-disabled="true"
                  title={`${entry.label} (coming soon)`}
                  className={cn(
                    "flex cursor-not-allowed items-center gap-2.5 rounded-xl py-2 text-sm text-fog-dim/70",
                    collapsed ? "justify-center px-0" : "px-2.5",
                  )}
                >
                  <Icon size={17} />
                  {!collapsed && (
                    <>
                      <span className="flex-1">{entry.label}</span>
                      <span className="text-[10px] font-medium uppercase tracking-wide">Soon</span>
                    </>
                  )}
                </span>
              );
            }

            return (
              <Link
                key={entry.label}
                href={entry.href}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                title={collapsed ? entry.label : undefined}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-xl py-2 text-sm outline-none transition-colors",
                  collapsed ? "justify-center px-0" : "px-2.5",
                  active ? "font-semibold text-zinc-50" : "text-fog hover:bg-ink-850 hover:text-zinc-100",
                )}
              >
                {active && (
                  <motion.span
                    layoutId={`nav-active-${layoutGroup}`}
                    className="absolute inset-0 rounded-xl bg-accent/[0.16]"
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                  />
                )}
                <span className={cn("relative flex", active && "text-accent-soft")}>
                  <Icon size={17} />
                  {collapsed && badge > 0 && (
                    <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-ink-900" />
                  )}
                </span>
                {!collapsed && <span className="relative flex-1">{entry.label}</span>}
                {!collapsed && badge > 0 && (
                  <span
                    className="relative rounded-md bg-accent px-1.5 py-px text-[11px] font-semibold tabular-nums text-accent-ink"
                    aria-label={`${badge} new`}
                  >
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
                {!collapsed && count > 0 && (
                  <span className="relative text-xs tabular-nums text-fog-dim" aria-label={`${count} saved`}>
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Digest info */}
      {!collapsed && nextDigest && (
        <div className="mx-3 mb-3 rounded-xl bg-ink-850 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-fog-dim">
            <ClockIcon size={12} /> Next email digest
          </p>
          <p className="mt-0.5 text-sm font-semibold text-zinc-100">{nextDigest}</p>
          <LastRunStatus onNavigate={onNavigate} />
        </div>
      )}

      {/* Profile + collapse */}
      <div className={cn("flex items-center gap-2 border-t border-line-soft p-2.5", collapsed && "flex-col")}>
        <Link
          href="/profile"
          onClick={onNavigate}
          title={account?.email ? `Aditya · ${account.email}` : "Aditya · MCA Student"}
          className={cn("flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1.5 transition-colors hover:bg-ink-850", collapsed && "justify-center")}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-800 text-sm font-semibold text-zinc-200">
            A
          </span>
          {!collapsed && (
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">Aditya</span>
              <span className="mt-0.5 inline-block rounded bg-accent/[0.18] px-1.5 py-px text-[10px] font-semibold text-accent-soft">
                MCA Student
              </span>
            </span>
          )}
        </Link>
        {account && (
          <button
            type="button"
            onClick={account.signOut}
            aria-label="Sign out"
            title="Sign out"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fog-dim transition-colors hover:bg-ink-850 hover:text-zinc-100"
          >
            <LogOutIcon size={15} />
          </button>
        )}
        {onToggleCollapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fog-dim transition-colors hover:bg-ink-850 hover:text-zinc-100"
          >
            <ChevronLeftIcon size={15} className={cn("transition-transform duration-200", collapsed && "rotate-180")} />
          </button>
        )}
      </div>
    </aside>
  );
}
