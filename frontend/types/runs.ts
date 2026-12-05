// Daily-run history (GET /api/runs), written by the worker after every run.
export type RunResult = "ok" | "failed" | "crashed";

export interface RunEntry {
  started_at: string | null;
  finished_at: string | null;
  seconds: number | null;
  /** False for a manual dry run (nothing saved or sent). */
  live: boolean;
  result: RunResult;
  failure: string;
  found: number;
  kept: number;
  new_jobs: number;
  /** "sent", "send failed" or "not sent (reason)". */
  email: string;
  emailed_jobs: number;
  emailed_news: number;
  upcoming: number;
  follow_ups: number;
}

export interface RunListResponse {
  runs: RunEntry[];
  count: number;
  /** False until the first run writes its history file. */
  available: boolean;
}
