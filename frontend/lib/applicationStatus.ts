// Centralized application-status vocabulary (Phase 5.5E). Single place only.
// Values match the database CHECK constraint exactly; labels are display-only.
// Unknown values from the API fall back to neutral styling, never crash.
export const APPLICATION_STATUSES = [
  "saved",
  "applied",
  "assessment",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

const STATUS_LABELS: Record<string, string> = {
  saved: "Saved",
  applied: "Applied",
  assessment: "Assessment",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

// --- Applications board ----------------------------------------------------------

export interface BoardColumn {
  id: string;
  label: string;
  /** Statuses that land in this column. */
  statuses: ApplicationStatus[];
  /** Status a card gets when moved into this column. */
  moveTo: ApplicationStatus;
}

/** Left to right: the usual path of an application. Rejected and withdrawn share "Closed". */
export const BOARD_COLUMNS: BoardColumn[] = [
  { id: "saved", label: "Saved", statuses: ["saved"], moveTo: "saved" },
  { id: "applied", label: "Applied", statuses: ["applied"], moveTo: "applied" },
  { id: "assessment", label: "Assessment", statuses: ["assessment"], moveTo: "assessment" },
  { id: "interview", label: "Interview", statuses: ["interview"], moveTo: "interview" },
  { id: "offer", label: "Offer", statuses: ["offer"], moveTo: "offer" },
  { id: "closed", label: "Closed", statuses: ["rejected", "withdrawn"], moveTo: "rejected" },
];

function updatedTime(iso: string | null): number {
  const time = iso ? new Date(iso).getTime() : Number.NaN;
  return Number.isNaN(time) ? Number.NEGATIVE_INFINITY : time;
}

/**
 * Items per column id, most recently updated first. Unknown statuses land in
 * "Applied" so a card never disappears from the board.
 */
export function groupByColumn<T extends { status: string; updated_at: string | null }>(
  items: T[],
): Record<string, T[]> {
  const groups: Record<string, T[]> = Object.fromEntries(BOARD_COLUMNS.map((column) => [column.id, [] as T[]]));
  for (const item of items) {
    const column =
      BOARD_COLUMNS.find((entry) => (entry.statuses as readonly string[]).includes(item.status)) ?? BOARD_COLUMNS[1];
    groups[column.id].push(item);
  }
  for (const id of Object.keys(groups)) {
    groups[id].sort((a, b) => updatedTime(b.updated_at) - updatedTime(a.updated_at));
  }
  return groups;
}

// --- Reminders on the board ------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days with no news after which an "applied" card asks for a follow-up (matches the email). */
export const FOLLOW_UP_AFTER_DAYS = 7;

function timeOf(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const time = new Date(iso).getTime();
  return Number.isNaN(time) ? null : time;
}

/**
 * True when an application has sat at "applied" for a week or more with no
 * change since, the same rule the morning email uses for its "Follow up" list.
 */
export function needsFollowUp(
  item: { status: string; applied_at: string | null; updated_at: string | null },
  now: Date = new Date(),
  days: number = FOLLOW_UP_AFTER_DAYS,
): boolean {
  if (item.status !== "applied") return false;
  const applied = timeOf(item.applied_at) ?? timeOf(item.updated_at);
  if (applied === null) return false;
  const updated = timeOf(item.updated_at) ?? applied;
  const cutoff = now.getTime() - days * DAY_MS;
  return applied <= cutoff && updated <= cutoff;
}

/**
 * "Today, 3:00 PM", "Tomorrow, 10:30 AM" or "Fri 4 Dec, 3:00 PM" for an
 * upcoming step; null when there is none, it is invalid, or it has passed.
 */
export function nextStepLabel(iso: string | null | undefined, now: Date = new Date()): string | null {
  const time = timeOf(iso);
  if (time === null || time < now.getTime()) return null;
  const date = new Date(time);
  const hours = date.getHours();
  // A no-break space keeps "11:00 AM" together when a narrow card wraps the label.
  const clock = `${hours % 12 || 12}:${pad(date.getMinutes())}\u00a0${hours < 12 ? "AM" : "PM"}`;
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const dayDiff = Math.round((startOf(date) - startOf(now)) / DAY_MS);
  if (dayDiff === 0) return `Today, ${clock}`;
  if (dayDiff === 1) return `Tomorrow, ${clock}`;
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}, ${clock}`;
}

/** True when a step is due within the next `hours` hours (the card highlights it). */
export function nextStepIsSoon(iso: string | null | undefined, now: Date = new Date(), hours = 48): boolean {
  const time = timeOf(iso);
  return time !== null && time >= now.getTime() && time - now.getTime() <= hours * 60 * 60 * 1000;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** ISO time to the "YYYY-MM-DDTHH:mm" a datetime-local input shows, in local time. */
export function toDateTimeInput(iso: string | null | undefined): string {
  const time = timeOf(iso);
  if (time === null) return "";
  const d = new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (local time) to ISO; "" or invalid gives null. */
export function fromDateTimeInput(value: string): string | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}
