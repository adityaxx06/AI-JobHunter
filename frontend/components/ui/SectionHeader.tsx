// Section title row used across pages: title, optional description, optional
// action on the right (usually a SectionLink).
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";

export function SectionHeader({
  id,
  title,
  description,
  action,
}: {
  id?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-semibold tracking-tight">
          {title}
        </h2>
        {description ? <p className="mt-0.5 text-sm text-fog">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function SectionLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex shrink-0 items-center gap-1 rounded-md text-sm font-medium text-fog transition-colors hover:text-zinc-100"
    >
      {children}
      <ArrowRightIcon size={14} className="transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
