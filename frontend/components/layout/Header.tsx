"use client";

// Top bar: page title + one-line description, live API status, theme switch.
// On desktop it sits on the page background with no bar of its own (the
// sidebar holds search and the profile); on phones it is a sticky bar with
// the menu and search buttons.
import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { routeSubtitle, routeTitle } from "@/components/layout/routes";
import { MenuIcon, SearchIcon } from "@/components/ui/icons";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getHealth } from "@/lib/api";
import { cn } from "@/lib/utils";

type ApiState = "checking" | "online" | "offline";

function useApiStatus(): ApiState {
  const [state, setState] = useState<ApiState>("checking");
  useEffect(() => {
    let cancelled = false;
    const check = () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      getHealth(controller.signal)
        .then(() => !cancelled && setState("online"))
        .catch(() => !cancelled && setState("offline"))
        .finally(() => clearTimeout(timer));
    };
    check();
    const interval = setInterval(check, 60000); // re-check every minute
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);
  return state;
}

function ApiStatus() {
  const state = useApiStatus();
  const label =
    state === "online" ? "Intelligence engine online" : state === "offline" ? "API unavailable" : "Checking API status";
  const dot = state === "online" ? "bg-positive" : state === "offline" ? "bg-danger" : "bg-caution";
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className="inline-flex h-9 items-center gap-2 rounded-xl px-2 text-xs font-medium text-fog sm:border sm:border-line sm:bg-ink-900 sm:px-3"
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} />
      <span className="hidden sm:inline">{state === "online" ? "Online" : state === "offline" ? "API offline" : "Checking…"}</span>
    </span>
  );
}

export function Header({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const pathname = usePathname();
  const title = routeTitle(pathname);
  const subtitle = routeSubtitle(pathname);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-[rgb(var(--header-bg)/0.85)] backdrop-blur-md lg:static lg:border-0 lg:bg-transparent lg:backdrop-blur-none">
      <div className="mx-auto flex h-14 w-full max-w-[1400px] items-center gap-3 px-4 sm:px-6 lg:h-auto lg:px-6 lg:pt-6">
        <button
          type="button"
          onClick={onMenu}
          aria-label="Open navigation menu"
          className="rounded-lg p-1.5 text-fog transition-colors hover:bg-ink-800 hover:text-zinc-100 lg:hidden"
        >
          <MenuIcon size={20} />
        </button>

        <div className="relative min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={title}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <h1 className="truncate text-[15px] font-semibold tracking-tight lg:text-2xl">{title}</h1>
              {subtitle ? <p className="mt-0.5 hidden truncate text-sm text-fog lg:block">{subtitle}</p> : null}
            </motion.div>
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={onSearch}
          aria-label="Search"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-ink-900 text-fog lg:hidden"
        >
          <SearchIcon size={15} />
        </button>

        <ApiStatus />
        <ThemeToggle className="h-9 w-9 rounded-xl border border-line bg-ink-900" />
      </div>
    </header>
  );
}
