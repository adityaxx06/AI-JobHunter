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
