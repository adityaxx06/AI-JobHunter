// Compatibility wrapper. The real frame (sidebar, header, background) now
// lives once in the root layout (components/layout/Shell.tsx) so it stays
// mounted between pages; the header derives the title from the route.
// Pages may keep wrapping their content in <AppShell title="…">.
export function AppShell({ children }: { title?: string; children: React.ReactNode }) {
  return <>{children}</>;
}
