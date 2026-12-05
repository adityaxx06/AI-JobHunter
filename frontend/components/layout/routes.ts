// Navigation entries + page titles (single source for sidebar, header and
// the Ctrl+K palette). An entry without href is shown as "Soon".
import {
  ApplicationsIcon,
  BookmarkIcon,
  BriefcaseIcon,
  DashboardIcon,
  NewsIcon,
  UserIcon,
} from "@/components/ui/icons";

export interface NavEntry {
  label: string;
  href?: string;
  description: string;
  icon: (props: { size?: number; className?: string }) => React.JSX.Element;
  /** "news": honey badge with unread stories. "saved": quiet count of saved jobs. */
  badge?: "news" | "saved";
}

export const NAV: NavEntry[] = [
  { label: "Dashboard", href: "/dashboard", description: "Overview and top matches", icon: DashboardIcon },
  { label: "Jobs", href: "/jobs", description: "Search and filter every job", icon: BriefcaseIcon },
  { label: "News", href: "/news", description: "Company hiring announcements", icon: NewsIcon, badge: "news" },
  { label: "Saved", href: "/saved", description: "Jobs you bookmarked for later", icon: BookmarkIcon, badge: "saved" },
  { label: "Applications", href: "/applications", description: "Track where you applied", icon: ApplicationsIcon },
  { label: "Profile", href: "/profile", description: "Skills and preferences", icon: UserIcon },
];

export function routeTitle(pathname: string): string {
  if (pathname.startsWith("/dashboard")) return "Welcome back, Aditya";
  if (pathname.startsWith("/jobs/")) return "Job details";
  if (pathname.startsWith("/news")) return "Hiring news";
  if (pathname.startsWith("/saved")) return "Saved jobs";
  const entry = NAV.find((item) => item.href && pathname.startsWith(item.href));
  return entry?.label ?? "AI-JobHunter";
}

/** One line under the page title in the header. */
export function routeSubtitle(pathname: string): string {
  if (pathname.startsWith("/dashboard")) return "Here's how your job search is going";
  if (pathname.startsWith("/jobs/")) return "Full description and the AI's analysis";
  if (pathname.startsWith("/news")) return "Internship drives, fresher hiring and challenges from companies in India";
  const entry = NAV.find((item) => item.href && pathname.startsWith(item.href));
  return entry?.description ?? "";
}

export function isActive(pathname: string, href?: string): boolean {
  return href !== undefined && (pathname === href || pathname.startsWith(`${href}/`));
}
