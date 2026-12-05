// "Needs attention": strong recommendations the user hasn't acted on yet.
// Derived entirely from data the dashboard already loads (ranked jobs +
// saved IDs + tracker statuses); no extra fetch, nothing invented.
import type { RankedJob } from "@/types/job";

/** Tracker statuses that mean the user already acted on the job. */
const TRACKED_THROUGH = new Set(["applied", "assessment", "interview", "offer", "rejected", "withdrawn"]);

export function selectNeedsAttention(
  jobs: RankedJob[],
  savedIds: Set<string>,
  statusByJobId: Map<string, string>,
  limit = 3,
): RankedJob[] {
  return jobs
    .filter(
      (job) =>
        job.recommendation === "APPLY" &&
        !savedIds.has(job.job_id) &&
        !TRACKED_THROUGH.has(statusByJobId.get(job.job_id) ?? ""),
    )
    .slice(0, Math.max(0, limit));
}
