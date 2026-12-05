// Theme constants shared by the server layout and the client provider.
// (Kept out of "use client" files so the server layout can inline the script.)

export type Theme = "dark" | "light";

/**
 * Where the user's own choice is remembered. Renamed (from "jh-theme") when
 * light became the default, so a dark choice saved while testing the old look
 * doesn't hide the new default; any choice made from now on sticks.
 */
export const THEME_STORAGE_KEY = "jh-theme-v2";

export const DEFAULT_THEME: Theme = "light";

/**
 * Runs before first paint: applies the saved theme (light when nothing is
 * saved) to <html>, so the page never flashes the wrong colours.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t='${DEFAULT_THEME}'}var e=document.documentElement;e.classList.remove('dark','light');e.classList.add(t);e.style.colorScheme=t}catch(_){}})();`;
