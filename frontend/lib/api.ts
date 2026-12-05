// Typed FastAPI client (Phase 5.4 endpoints). All requests flow through
// `request()` — no raw fetch() calls scattered across components.
import { API_BASE_URL, DEFAULT_PROFILE_ID } from "@/lib/config";
import type {
  ApplicationCreatePayload,
  ApplicationItem,
  ApplicationDeleteResponse,
  ApplicationListResponse,
  ApplicationUpdatePayload,
  HealthResponse,
  JobDetail,
  JobListResponse,
  JobSearchParams,
  MatchListResponse,
  ProfileLocation,
  ProfileResponse,
  ProfileRole,
  ProfileScalar,
  ProfileSkill,
  RankingResponse,
  ResumeParseResponse,
  SavedJobIdsResponse,
  SavedJobListResponse,
  SavedJobResponse,
} from "@/types/job";

export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable reason, when the API sent one (e.g. "rate_limited"). */
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** `{detail: {code, message}}` errors (apply kit) carry a message meant for people. */
async function explainedError(response: Response): Promise<ApiError | null> {
  const body = await response.json().catch(() => null);
  const detail = body && typeof body === "object" ? (body as { detail?: unknown }).detail : null;
  if (!detail || typeof detail !== "object") return null;
  const { code, message } = detail as { code?: unknown; message?: unknown };
  if (typeof message !== "string" || !message.trim()) return null;
  return new ApiError(response.status, message.trim().slice(0, 300), typeof code === "string" ? code : undefined);
}

interface QueryParams {
  [key: string]: string | number | boolean | undefined | null;
}

function buildUrl(path: string, params: QueryParams = {}): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }
  const query = search.toString();
  return `${API_BASE_URL}${path}${query ? `?${query}` : ""}`;
}

// Identical GETs already in flight share one network request. React runs
// effects twice in development, and several components can ask for the same
// data at once; without this the slow endpoints (rankings) ran twice in
// parallel and the dashboard took ~3x longer. Requests carrying an
// AbortSignal are never shared (one caller's abort must not cancel another's),
// and a request older than SHARE_WINDOW_MS is not reused, so a hung
// connection can't block a retry.
const SHARE_WINDOW_MS = 15_000;
const inflight = new Map<string, { promise: Promise<unknown>; startedAt: number }>();

function request<T>(path: string, params: QueryParams = {}, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET" || init.signal) return send<T>(path, params, init);
  const key = buildUrl(path, params);
  const existing = inflight.get(key);
  if (existing && Date.now() - existing.startedAt < SHARE_WINDOW_MS) return existing.promise as Promise<T>;
  const entry = { promise: send<T>(path, params, init), startedAt: Date.now() };
  entry.promise
    .finally(() => {
      if (inflight.get(key) === entry) inflight.delete(key);
    })
    .catch(() => undefined); // the caller handles the rejection; this branch only cleans up
  inflight.set(key, entry);
  return entry.promise as Promise<T>;
}

async function send<T>(
  path: string,
  params: QueryParams = {},
  init: RequestInit = {},
): Promise<T> {
  const { headers: initHeaders, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      headers: { Accept: "application/json", ...(initHeaders ?? {}) },
      ...rest,
    });
  } catch {
    // Network failure / backend down — generic message, no internals leaked.
    throw new ApiError(0, "Unable to reach the AI-JobHunter API.");
  }
  if (!response.ok) {
    const explained = await explainedError(response);
    if (explained) throw explained;
    if (response.status === 404) throw new ApiError(404, "Not found.");
    if (response.status === 422) throw new ApiError(422, "Invalid request.");
    if (response.status === 503)
      throw new ApiError(503, "The AI-JobHunter API is temporarily unavailable.");
    throw new ApiError(response.status, "Something went wrong loading data.");
  }
  return (await response.json()) as T;
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>("/api/health", {}, { signal });
}

export function getJobs(params: JobSearchParams = {}): Promise<JobListResponse> {
  const {
    limit = 20,
    offset = 0,
    profileId,
    search,
    role,
    location,
    remote,
    minMatch,
    minTrust,
    recommendation,
    employmentType,
    sort,
  } = params;
  return request<JobListResponse>("/api/jobs", {
    limit,
    offset,
    profile_id: profileId,
    search,
    role,
    location,
    remote,
    min_match: minMatch,
    min_trust: minTrust,
    recommendation,
    employment_type: employmentType,
    sort,
  });
}

export function getProfile(profileId: string = DEFAULT_PROFILE_ID): Promise<ProfileResponse> {
  return request<ProfileResponse>(`/api/profiles/${profileId}`);
}

export interface ProfilePatch {
  full_name?: string | null;
  education?: string | null;
  experience_level?: string | null;
  preferred_work_mode?: string | null;
  relocation_allowed?: boolean;
  minimum_stipend?: number | null;
  /** Needs migration 004 (the API answers 409 before it). */
  projects_experience?: string | null;
}

export function patchProfile(
  profileId: string = DEFAULT_PROFILE_ID,
  body: ProfilePatch,
): Promise<ProfileScalar> {
  return request<ProfileScalar>(`/api/profiles/${profileId}`, {}, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export interface SkillCreate {
  skill_name: string;
  skill_level?: string | null;
  is_learning?: boolean;
}

export interface SkillUpdate {
  skill_level?: string | null;
  is_learning?: boolean;
}

export interface SkillResult {
  skill: ProfileSkill;
  duplicate: boolean;
}

export function addSkill(
  profileId: string = DEFAULT_PROFILE_ID,
  body: SkillCreate,
): Promise<SkillResult> {
  return request<SkillResult>(`/api/profiles/${profileId}/skills`, {}, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function patchSkill(
  profileId: string = DEFAULT_PROFILE_ID,
  skillId: string,
  body: SkillUpdate,
): Promise<ProfileSkill> {
  return request<ProfileSkill>(`/api/profiles/${profileId}/skills/${skillId}`, {}, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteSkill(
  profileId: string = DEFAULT_PROFILE_ID,
  skillId: string,
): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/profiles/${profileId}/skills/${skillId}`, {}, {
    method: "DELETE",
  });
}

export interface RoleCreate {
  role_name: string;
  priority?: number;
}

export interface RoleUpdate {
  role_name?: string;
  priority?: number;
}

export interface RoleResult {
  role: ProfileRole;
  duplicate: boolean;
}

export function addRole(
  profileId: string = DEFAULT_PROFILE_ID,
  body: RoleCreate,
): Promise<RoleResult> {
  return request<RoleResult>(`/api/profiles/${profileId}/roles`, {}, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function patchRole(
  profileId: string = DEFAULT_PROFILE_ID,
  roleId: string,
  body: RoleUpdate,
): Promise<ProfileRole> {
  return request<ProfileRole>(`/api/profiles/${profileId}/roles/${roleId}`, {}, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteRole(
  profileId: string = DEFAULT_PROFILE_ID,
  roleId: string,
): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/profiles/${profileId}/roles/${roleId}`, {}, {
    method: "DELETE",
  });
}

export interface LocationCreate {
  location_name: string;
  is_remote?: boolean;
  priority?: number;
}

export interface LocationUpdate {
  location_name?: string;
  is_remote?: boolean;
  priority?: number;
}

export interface LocationResult {
  location: ProfileLocation;
  duplicate: boolean;
}

export function addLocation(
  profileId: string = DEFAULT_PROFILE_ID,
  body: LocationCreate,
): Promise<LocationResult> {
  return request<LocationResult>(`/api/profiles/${profileId}/locations`, {}, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function patchLocation(
  profileId: string = DEFAULT_PROFILE_ID,
  locationId: string,
  body: LocationUpdate,
): Promise<ProfileLocation> {
  return request<ProfileLocation>(`/api/profiles/${profileId}/locations/${locationId}`, {}, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteLocation(
  profileId: string = DEFAULT_PROFILE_ID,
  locationId: string,
): Promise<{ deleted: boolean }> {
  return request<{ deleted: boolean }>(`/api/profiles/${profileId}/locations/${locationId}`, {}, {
    method: "DELETE",
  });
}

export async function parseResume(
  file: File,
  profileId: string = DEFAULT_PROFILE_ID,
  signal?: AbortSignal,
): Promise<ResumeParseResponse> {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await fetch(
    `${API_BASE_URL}/api/profiles/${profileId}/resume/parse`,
    { method: "POST", headers: { Accept: "application/json" }, body: form, signal },
  ).catch(() => {
    throw new ApiError(0, "Unable to reach the AI-JobHunter API.");
  });
  if (!response.ok) {
    if (response.status === 404) throw new ApiError(404, "Not found.");
    if (response.status === 422) {
      const detail = await response.json().catch(() => null);
      const message =
        typeof detail?.detail === "string" ? detail.detail : "This resume file cannot be used.";
      throw new ApiError(422, message);
    }
    if (response.status === 413) throw new ApiError(413, "File too large. Resumes must be 5 MB or smaller.");
    if (response.status === 409) throw new ApiError(409, "This name is already used.");
    if (response.status === 503)
      throw new ApiError(503, "The AI-JobHunter API is temporarily unavailable.");
    throw new ApiError(response.status, "Something went wrong loading data.");
  }
  return (await response.json()) as ResumeParseResponse;
}

export function getJob(jobId: string, profileId: string = DEFAULT_PROFILE_ID): Promise<JobDetail> {
  return request<JobDetail>(`/api/jobs/${jobId}`, { profile_id: profileId });
}

export function getMatches(
  profileId: string = DEFAULT_PROFILE_ID,
  options: { limit?: number; offset?: number } = {},
): Promise<MatchListResponse> {
  const { limit = 20, offset = 0 } = options;
  return request<MatchListResponse>(`/api/matches/${profileId}`, { limit, offset });
}

export function getRankings(
  profileId: string = DEFAULT_PROFILE_ID,
  options: { limit?: number; eligibleOnly?: boolean } = {},
): Promise<RankingResponse> {
  const { limit = 20, eligibleOnly = false } = options;
  return request<RankingResponse>(`/api/rankings/${profileId}`, {
    limit,
    ...(eligibleOnly ? { eligible_only: true } : {}),
  });
}

export function getApplications(
  profileId: string = DEFAULT_PROFILE_ID,
  options: { limit?: number; offset?: number; status?: string } = {},
): Promise<ApplicationListResponse> {
  const { limit = 20, offset = 0, status } = options;
  return request<ApplicationListResponse>(`/api/applications/${profileId}`, {
    limit,
    offset,
    status,
  });
}

export function getSavedJobIds(
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<SavedJobIdsResponse> {
  return request<SavedJobIdsResponse>(`/api/saved-jobs/${profileId}`);
}

/** Saved jobs with details and the AI match, newest save first (Saved page). */
export function getSavedJobs(
  profileId: string = DEFAULT_PROFILE_ID,
  limit = 100,
  signal?: AbortSignal,
): Promise<SavedJobListResponse> {
  return request<SavedJobListResponse>(`/api/saved-jobs/${profileId}/jobs`, { limit }, { signal });
}

export function saveJob(
  jobId: string,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<SavedJobResponse> {
  return request<SavedJobResponse>(
    `/api/saved-jobs/${profileId}/${jobId}`,
    {},
    { method: "POST" },
  );
}

export function unsaveJob(
  jobId: string,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<SavedJobResponse> {
  return request<SavedJobResponse>(
    `/api/saved-jobs/${profileId}/${jobId}`,
    {},
    { method: "DELETE" },
  );
}

function jsonInit(method: string, payload: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  };
}

export function getApplication(
  jobId: string,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<ApplicationItem> {
  return request<ApplicationItem>(`/api/applications/${profileId}/${jobId}`);
}

export function createApplication(
  payload: ApplicationCreatePayload,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<ApplicationItem> {
  return request<ApplicationItem>(
    `/api/applications/${profileId}`,
    {},
    jsonInit("POST", payload),
  );
}

export function updateApplication(
  jobId: string,
  payload: ApplicationUpdatePayload,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<ApplicationItem> {
  return request<ApplicationItem>(
    `/api/applications/${profileId}/${jobId}`,
    {},
    jsonInit("PATCH", payload),
  );
}

/** Take a job off the tracker (its notes go with it). 404 means it was already gone. */
export function deleteApplication(
  jobId: string,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<ApplicationDeleteResponse> {
  return request<ApplicationDeleteResponse>(
    `/api/applications/${profileId}/${jobId}`,
    {},
    { method: "DELETE" },
  );
}

// --- Hiring news (Phase 12) -------------------------------------------------------

export function getNews(
  query: import("@/types/news").NewsQuery = {},
  signal?: AbortSignal,
): Promise<import("@/types/news").NewsListResponse> {
  const { search, company, type, days = 30, limit = 20, offset = 0 } = query;
  return request("/api/news", { search, company, type, days, limit, offset }, { signal });
}

// --- Daily runs ---------------------------------------------------------------------

/** Recent daily runs, newest first (read from the worker's local history file, not the database). */
export function getRuns(limit = 10): Promise<import("@/types/runs").RunListResponse> {
  return request("/api/runs", { limit });
}

// --- Apply kit ----------------------------------------------------------------------

/** One Gemini call: tailored application help for one job. Never cached here. */
export function createApplyKit(
  jobId: string,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<import("@/types/applyKit").ApplyKitResponse> {
  return request(`/api/apply-kit/${profileId}/${jobId}`, {}, { method: "POST" });
}

// --- Dashboard insights -------------------------------------------------------------

/** Aggregates for the dashboard widgets over the last `days` days (7–90). */
export function getInsights(
  days = 30,
  profileId: string = DEFAULT_PROFILE_ID,
): Promise<import("@/types/insights").InsightsResponse> {
  return request(`/api/insights/${profileId}`, { days });
}
