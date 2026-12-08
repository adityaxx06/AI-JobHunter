"use client";

// Phone navigation: the five main pages one tap away at the bottom of the
// screen (from the same NAV list as the sidebar). Profile, quick search and
// the run status stay in the menu. Hidden on a job's page, which keeps its
// own Apply bar there. data-tab-bar: the footer and toasts leave room for it
// (globals.css).
import { motion } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV, isActive } from "@/components/layout/routes";
import { useNews } from "@/components/providers/NewsProvider";
import { cn } from "@/lib/utils";

const TABS = NAV.filter((entry) => entry.href && entry.tab);

/** A job's own page ("/jobs/<id>") has its own bottom bar. */
export function showsTabBar(pathname: string): boolean {
  return !/^\/jobs\/[^/]+/.test(pathname);
}

export function TabBar() {
  const pathname = usePathname();
  const { unreadCount } = useNews();
  if (!showsTabBar(pathname)) return null;

  return (
    <nav
      aria-label="Main pages"
      data-tab-bar
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[rgb(var(--header-bg)/0.92)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg px-1">
        {TABS.map((entry) => {
          const Icon = entry.icon;
          const active = isActive(pathname, entry.href);
          const badge = entry.badge === "news" ? unreadCount : 0;
          return (
            <li key={entry.label} className="min-w-0 flex-1">
              <Link
                href={entry.href as string}
                aria-current={active ? "page" : undefined}
                aria-label={badge > 0 ? `${entry.label}, ${badge} new` : entry.label}
                className={cn(
                  "flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[11px] font-medium outline-none transition-colors",
                  active ? "text-zinc-50" : "text-fog hover:text-zinc-100",
                )}
              >
                <span className="relative flex h-7 w-12 items-center justify-center">
                  {active ? (
                    <motion.span
                      layoutId="tab-bar-active"
                      className="absolute inset-0 rounded-full bg-accent/[0.18]"
                      transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    />
                  ) : null}
                  <Icon size={19} className={cn("relative", active && "text-accent-soft")} />
                  {badge > 0 ? (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 top-0 min-w-[16px] rounded-full bg-accent px-1 text-center text-[10px] font-semibold leading-4 tabular-nums text-accent-ink ring-2 ring-ink-950"
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  ) : null}
                </span>
                <span className={cn("max-w-full truncate px-0.5", active && "font-semibold")}>{entry.tab}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
