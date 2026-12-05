// /profile — candidate profile workspace. One bundle fetch (profile +
// skills + roles + locations); every section mutates through the profile
// API and refreshes local state. Read-only until the bundle loads; every
// failure surfaces inline with a retry — never a fake number.
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DashboardError } from "@/components/dashboard/DashboardError";
import { ProfileLocations } from "@/components/profile/ProfileLocations";
import { ProfileOverview } from "@/components/profile/ProfileOverview";
import { ProfilePreferences } from "@/components/profile/ProfilePreferences";
import { ProfileProjects } from "@/components/profile/ProfileProjects";
import { ProfileResume } from "@/components/profile/ProfileResume";
import { ProfileRoles } from "@/components/profile/ProfileRoles";
import { ProfileSaveState, IDLE_SAVE, type SaveState } from "@/components/profile/ProfileSaveState";
import { ProfileSkills } from "@/components/profile/ProfileSkills";
import { Skeleton } from "@/components/ui/Skeleton";
import { getProfile } from "@/lib/api";
import { DEFAULT_PROFILE_ID } from "@/lib/config";
import type { ProfileLocation, ProfileRole, ProfileScalar, ProfileSkill } from "@/types/job";

type PageStatus = "loading" | "ready" | "error";

/** Card-shaped placeholders in the same grid as the real page. */
function ProfileSkeleton() {
  const card = (lines: number, key: string, className = "") => (
    <div key={key} className={`card space-y-3 p-5 sm:p-6 ${className}`}>
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-3 w-56" />
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
  return (
    <div className="space-y-4" role="status" aria-label="Loading your profile">
      <div className="grid gap-4 xl:grid-cols-2">
        {card(2, "about")}
        {card(2, "resume")}
      </div>
      {card(2, "prefs")}
      {card(1, "skills")}
      <div className="grid gap-4 xl:grid-cols-2">
        {card(1, "roles")}
        {card(1, "locations")}
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const [status, setStatus] = useState<PageStatus>("loading");
  const [profile, setProfile] = useState<ProfileScalar | null>(null);
  const [skills, setSkills] = useState<ProfileSkill[]>([]);
  const [roles, setRoles] = useState<ProfileRole[]>([]);
  const [locations, setLocations] = useState<ProfileLocation[]>([]);
  // False until migration 004; the projects card stays hidden until then.
  const [supportsProjects, setSupportsProjects] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>(IDLE_SAVE);
  const requestId = useRef(0);

  const load = useCallback(() => {
    const current = ++requestId.current;
    setStatus("loading");
    getProfile(DEFAULT_PROFILE_ID)
      .then((response) => {
        if (current !== requestId.current) return;
        setProfile(response.profile);
        setSkills(response.skills);
        setRoles(response.target_roles);
        setLocations(response.target_locations);
        setSupportsProjects(response.supports_projects_experience === true);
        setStatus("ready");
      })
      .catch(() => {
        if (current !== requestId.current) return;
        setStatus("error");
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (status === "loading") {
    return (
      <AppShell title="Profile">
        <ProfileSkeleton />
      </AppShell>
    );
  }

  if (status === "error" || profile === null) {
    return (
      <AppShell title="Profile">
        <DashboardError onRetry={load} />
      </AppShell>
    );
  }

  return (
    <AppShell title="Profile">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-fog">
          What the search and the matcher know about you. Changes apply from the next run.
        </p>
        <ProfileSaveState state={saveState} />
      </div>
      <div className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-2">
          <ProfileOverview profile={profile} onSaved={setProfile} onSaveState={setSaveState} />
          <ProfileResume
            onProfileChanged={load}
            projectsExperience={supportsProjects ? (profile.projects_experience ?? "") : null}
          />
        </div>
        <ProfilePreferences profile={profile} onSaved={setProfile} onSaveState={setSaveState} />
        <ProfileSkills skills={skills} onChanged={setSkills} onSaveState={setSaveState} />
        {supportsProjects ? (
          <ProfileProjects profile={profile} onSaved={setProfile} onSaveState={setSaveState} />
        ) : null}
        <div className="grid gap-4 xl:grid-cols-2">
          <ProfileRoles roles={roles} onChanged={setRoles} onSaveState={setSaveState} />
          <ProfileLocations locations={locations} onChanged={setLocations} onSaveState={setSaveState} />
        </div>
      </div>
    </AppShell>
  );
}
