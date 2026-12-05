// Apply kit (POST /api/apply-kit/{profile}/{job}): tailored help for one job.

export interface KitGap {
  skill: string;
  advice: string;
}

export interface KitQuestion {
  question: string;
  hint: string;
}

export interface ApplyKit {
  fit_summary: string;
  /** Always skills from the profile (the API drops anything else). */
  highlight_skills: string[];
  gaps: KitGap[];
  /** Empty unless the profile has projects & experience (migration 004). */
  resume_points: string[];
  /** No name or sign-off; the page adds the name locally. */
  cover_note: string;
  interview_questions: KitQuestion[];
}

export interface ApplyKitResponse {
  profile_id: string;
  job_id: string;
  generated_at: string;
  used_projects: boolean;
  kit: ApplyKit;
}
