"use client";

// Persistent application frame (mounted once in the root layout):
// collapsible desktop sidebar, mobile slide-over menu, header, the credit
// footer, the phone tab bar and the Ctrl+K palette. Pages render only their
// own content.
import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { SiteCredit } from "@/components/layout/SiteCredit";
import { TabBar } from "@/components/layout/TabBar";
import { cn } from "@/lib/utils";
import { OPEN_SEARCH_EVENT } from "@/lib/quickSearch";

const COLLAPSE_KEY = "jh-sidebar-collapsed";

export function Shell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      // ignore
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, value ? "0" : "1");
      } catch {
        // ignore
      }
      return !value;
    });
  }, []);

  // Close the mobile menu on navigation.
  useEffect(() => setMenuOpen(false), [pathname]);

  // Ctrl+K / ⌘K opens quick search from anywhere.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
    }
    function onOpenSearch() {
      setPaletteOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SEARCH_EVENT, onOpenSearch);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpenSearch);
    };
  }, []);

  const closePalette = useCallback(() => setPaletteOpen(false), []);

  return (
    <div className="relative min-h-screen">
      {/* Mobile slide-over menu */}
      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-black/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
            />
            <motion.div
              className="absolute inset-y-0 left-0 w-72 max-w-[85vw] p-3"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
            >
              <Sidebar onNavigate={() => setMenuOpen(false)} layoutGroup="mobile" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Desktop sidebar: a floating panel 12px from the window edges.
          Plain CSS width transition (same timing as the content padding below);
          identical server/client markup, so no hydration mismatch. */}
      <div
        className="fixed inset-y-3 left-3 z-30 hidden transition-[width] duration-300 ease-out lg:block"
        style={{ width: collapsed ? 72 : 240 }}
      >
        <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </div>

      <div
        className={cn(
          "relative z-10 flex min-h-screen flex-col transition-[padding] duration-300",
          collapsed ? "lg:pl-[84px]" : "lg:pl-[252px]",
        )}
      >
        <Header onMenu={() => setMenuOpen(true)} onSearch={() => setPaletteOpen(true)} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-12 pt-4 sm:px-6 lg:px-6 lg:pt-5">{children}</main>
        {/* .app-footer: globals.css makes room for the phone tab bar or the job page's Apply bar. */}
        <footer className="app-footer mx-auto w-full max-w-[1400px] px-4 pb-6 sm:px-6 lg:px-6">
          <SiteCredit className="border-t border-line/70 pt-5" />
        </footer>
      </div>

      <TabBar />
      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
