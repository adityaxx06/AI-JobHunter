// When the next email digest goes out (matches automation/schedules/install_task.ps1).
export const DIGEST_HOURS = [8, 19];

function hourLabel(hour: number): string {
  const twelve = hour % 12 || 12;
  return `${twelve}:00 ${hour < 12 ? "AM" : "PM"}`;
}

/** "Today 7:00 PM" / "Tomorrow 8:00 AM". */
export function nextDigestLabel(now: Date): string {
  for (const hour of DIGEST_HOURS) {
    if (now.getHours() < hour) return `Today ${hourLabel(hour)}`;
  }
  return `Tomorrow ${hourLabel(DIGEST_HOURS[0])}`;
}
