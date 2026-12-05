// Dashboard insights (GET /api/insights/{profile_id}). Mirrors backend/app/schemas/insights.py.

export interface DayCount {
  /** ISO date (India time), e.g. "2026-12-04". */
  date: string;
  count: number;
}

export interface NamedCount {
  name: string;
  count: number;
}

export interface InsightsResponse {
  profile_id: string;
  days: number;
  timezone: string;
  /** New jobs per day for the period, oldest first, zero-filled. */
  jobs_per_day: DayCount[];
  /** Every job in the database (all time). Everything below covers only the period. */
  total_jobs: number;
  jobs_in_period: number;
  /** The equally long period just before this one (for the trend). */
  jobs_previous_period: number;
  analyzed_jobs: number;
  average_match: number | null;
  recommendations: NamedCount[];
  top_locations: NamedCount[];
  top_companies: NamedCount[];
  missing_skills: NamedCount[];
}
