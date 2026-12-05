// Lets any button open the Ctrl+K quick-search palette (Shell listens).
export const OPEN_SEARCH_EVENT = "jh:open-search";

export function openQuickSearch(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}
