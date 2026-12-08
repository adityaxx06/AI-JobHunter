// Shared frame for dashboard widgets: white card, title + one-line
// description, optional header action, body, optional footer link.
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export function Widget({
  id,
  title,
  sub,
  action,
  footer,
  className,
  bodyClassName,
  children,
}: {
  id: string;
  title: React.ReactNode;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={cn("card flex min-w-0 flex-col p-4 sm:p-5", className)}>
      {/* The action drops under the title when both don't fit on one line (phones). */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 id={id} className="widget-title">
            {title}
          </h2>
          {sub ? <p className="widget-sub">{sub}</p> : null}
        </div>
        {action}
      </div>
      <div className={cn("mt-4 min-w-0 flex-1", bodyClassName)}>{children}</div>
      {footer ? <div className="mt-4 flex items-center">{footer}</div> : null}
    </section>
  );
}

/** "See more →" style link at the bottom of a widget. */
export function WidgetLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-1 rounded-md text-[13px] font-semibold text-accent-soft transition-colors hover:text-zinc-50"
    >
      {children}
      <ArrowRightIcon size={13} className="transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Quiet message for a widget with nothing to show yet. */
export function WidgetEmpty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-ink-850 px-4 py-5 text-sm leading-relaxed text-fog">{children}</p>;
}
