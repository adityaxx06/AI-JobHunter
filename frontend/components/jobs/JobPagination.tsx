"use client";

// Compact page-number pagination with prev/next, ellipsis for large sets,
// and meaningful aria labels. No page-size control (fixed server limit).
export function JobPagination({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  if (totalPages <= 1) return null;

  const numbers: (number | "gap")[] = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i++) numbers.push(i);
  } else {
    numbers.push(1);
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    if (start > 2) numbers.push("gap");
    for (let i = start; i <= end; i++) numbers.push(i);
    if (end < totalPages - 1) numbers.push("gap");
    numbers.push(totalPages);
  }

  const buttonClass = (active: boolean) =>
    `h-9 min-w-9 rounded-xl border px-2.5 text-sm tabular-nums transition-colors ${
      active
        ? "border-accent bg-accent font-semibold text-accent-ink"
        : "border-line bg-ink-900 text-fog hover:bg-ink-800 hover:text-zinc-100"
    }`;
  const stepClass =
    "h-9 rounded-xl border border-line bg-ink-900 px-3 text-sm font-medium text-zinc-200 transition-colors hover:bg-ink-800 disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav aria-label="Job results pages" className="flex flex-wrap items-center justify-center gap-1.5">
      <button
        type="button"
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
        className={stepClass}
      >
        ← Prev
      </button>
      {numbers.map((number, index) =>
        number === "gap" ? (
          <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-fog-faint">
            …
          </span>
        ) : (
          <button
            key={number}
            type="button"
            onClick={() => onPage(number)}
            disabled={number === page}
            aria-label={`Page ${number}`}
            aria-current={number === page ? "page" : undefined}
            className={buttonClass(number === page)}
          >
            {number}
          </button>
        ),
      )}
      <button
        type="button"
        onClick={() => onPage(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
        className={stepClass}
      >
        Next →
      </button>
    </nav>
  );
}
