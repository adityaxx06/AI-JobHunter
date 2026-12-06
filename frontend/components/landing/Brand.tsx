// The logo mark and name, linking home. Used on the landing and sign-in pages.
import Link from "next/link";
import { SparkIcon } from "@/components/ui/icons";

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-xl" aria-label="AI-JobHunter home">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink">
        <SparkIcon size={17} />
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-zinc-50">AI-JobHunter</span>
    </Link>
  );
}
