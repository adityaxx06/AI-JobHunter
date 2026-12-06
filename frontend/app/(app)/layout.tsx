// The app pages (dashboard, jobs, news, saved, applications, profile).
// The account gate checks who is signed in and which profile is theirs
// before any data loads; then the sidebar frame stays mounted between pages.
// The (app) folder name is a route group: it doesn't appear in URLs.
import { AccountGate } from "@/components/auth/AccountGate";
import { Shell } from "@/components/layout/Shell";
import { DataProviders } from "@/components/providers/DataProviders";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AccountGate>
      <DataProviders>
        <Shell>{children}</Shell>
      </DataProviders>
    </AccountGate>
  );
}
