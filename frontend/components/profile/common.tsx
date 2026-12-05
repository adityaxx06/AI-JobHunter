// Shared building blocks for the Profile page: card, field styles, chips,
// the add-a-thing row and the edit bar that opens under a chip list.
import type { ReactNode } from "react";
import { PlusIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export const CARD = "card p-5 sm:p-6";
export const TITLE = "widget-title";
export const SUBTITLE = "widget-sub";
export const LABEL = "mb-1.5 block text-xs font-medium text-fog";
export const INPUT =
  "w-full rounded-xl border border-line bg-ink-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-fog-dim focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-60";
export const BTN_PRIMARY = "btn-primary";
export const BTN_GHOST = "btn-ghost";
export const BTN_DANGER =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-ink-900 px-3.5 py-2 text-sm font-medium text-fog transition-colors hover:border-danger/50 hover:text-danger disabled:opacity-60";

export function Section({
  title,
  blurb,
  action,
  className,
  children,
}: {
  title: string;
  blurb: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(CARD, "animate-rise flex flex-col", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={TITLE}>{title}</h2>
          <p className={SUBTITLE}>{blurb}</p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}

export function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="mt-2 text-sm text-danger">
      {message}
    </p>
  );
}

/** Text box + Add button on one line (Enter adds too). */
export function AddField({
  id,
  label,
  value,
  onChange,
  onAdd,
  placeholder,
  busy,
  extra,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onAdd: () => void;
  placeholder: string;
  busy: boolean;
  /** Extra control between the box and the button (e.g. a Remote toggle). */
  extra?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        className={cn(INPUT, "w-auto min-w-[12rem] flex-1")}
        value={value}
        disabled={busy}
        placeholder={placeholder}
        maxLength={80}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") onAdd();
        }}
      />
      <div className="flex items-center gap-2">
        {extra}
        <button type="button" className="btn-ghost shrink-0" disabled={busy || !value.trim()} onClick={onAdd}>
          <PlusIcon size={15} /> Add
        </button>
      </div>
    </div>
  );
}

/** A clickable chip; `selected` marks the one open in the edit bar. */
export function Chip({
  selected,
  dashed,
  onClick,
  label,
  children,
}: {
  selected: boolean;
  /** Dashed honey outline (e.g. skills you're still learning). */
  dashed?: boolean;
  onClick: () => void;
  /** Accessible name, e.g. "Edit Python". */
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-sm font-medium transition-colors",
        selected
          ? "border-accent bg-accent/[0.16] text-zinc-50"
          : dashed
            ? "border-dashed border-accent/60 bg-transparent text-zinc-200 hover:bg-accent/[0.08]"
            : "border-line bg-ink-900 text-zinc-200 hover:border-accent/50 hover:bg-ink-850",
      )}
    >
      {children}
    </button>
  );
}

/** Small grey tag inside a chip (level, priority…). */
export function ChipTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("rounded-md bg-ink-850 px-1.5 text-[11px] font-medium text-fog", className)}>{children}</span>;
}

/** Edit bar shown under a chip list for the selected chip. */
export function EditBar({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/40 bg-accent/[0.06] p-3" role="group" aria-label="Edit">
      <span className="mr-1 min-w-0 truncate text-sm font-semibold text-zinc-50">{title}</span>
      {children}
    </div>
  );
}

export const SMALL_SELECT =
  "rounded-lg border border-line bg-ink-900 px-2 py-1.5 text-xs font-medium text-zinc-200 focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20";
export const SMALL_BTN = "inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60";
