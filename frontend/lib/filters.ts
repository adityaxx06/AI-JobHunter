// Centralized explorer filter/sort options (Phase 5.5C). Single place only —
// no role/location list is duplicated across components. Role and location
// options prefer the profile endpoint at runtime (see JobExplorer) and fall
// back to these presentation lists, which mirror the seeded profile.

export interface OptionItem {
  value: string;
  label: string;
}

export const ROLE_OPTIONS: string[] = [
  "Software Developer",
  "Software Engineer",
  "Java Developer",
  "Backend Developer",
  "Backend Engineer",
  "Full Stack Developer",
  "Web Developer",
  "Python Developer",
  "AI/ML Intern",
  "AI Engineer Intern",
  "Machine Learning Intern",
];

export const LOCATION_OPTIONS: string[] = [
  "India",
  "Chennai",
  "Bangalore",
  "Hyderabad",
  "Pune",
  "Mumbai",
  "Delhi NCR",
  "Gurgaon",
  "Noida",
  "Kolkata",
  "Remote",
];

// Quick filters (one-tap buttons on the Jobs page).
export const REMOTE_OPTIONS: OptionItem[] = [
  { value: "all", label: "Any" },
  { value: "remote", label: "Remote" },
  { value: "not-remote", label: "On-site" },
];

export const MATCH_OPTIONS: OptionItem[] = [
  { value: "", label: "Any" },
  { value: "60", label: "60+" },
  { value: "70", label: "70+" },
  { value: "80", label: "80+" },
  { value: "90", label: "90+" },
];

// "More filters" (dropdowns).
export const TRUST_OPTIONS: OptionItem[] = [
  { value: "", label: "Any trust" },
  { value: "90", label: "90+ High Trust" },
  { value: "80", label: "80+ Trusted" },
  { value: "70", label: "70+ Moderate+" },
];

export const RECOMMENDATION_OPTIONS: OptionItem[] = [
  { value: "", label: "All" },
  { value: "APPLY", label: "Apply" },
  { value: "CONSIDER", label: "Consider" },
  { value: "REVIEW", label: "Review" },
  { value: "AVOID", label: "Avoid" },
];

/** Label for a filter value, falling back to the raw value. */
export function optionLabel(options: OptionItem[], value: string): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export const EMPLOYMENT_OPTIONS: OptionItem[] = [
  { value: "", label: "Any job type" },
  { value: "Internship", label: "Internship" },
  { value: "Full-time", label: "Full-time" },
  { value: "Part-time", label: "Part-time" },
  { value: "Contract", label: "Contract" },
];

export const SORT_OPTIONS: { value: "match" | "trust" | "newest"; label: string }[] = [
  { value: "match", label: "Best Match" },
  { value: "trust", label: "Highest Trust" },
  { value: "newest", label: "Newest" },
];

export const EXPLORER_PAGE_SIZE = 20;
