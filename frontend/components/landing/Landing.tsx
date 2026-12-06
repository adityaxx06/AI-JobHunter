// The public landing page at "/". It says what AI-JobHunter does and leads
// to sign-in (or straight to the dashboard when you're already signed in, or
// when this copy runs without login). No real data appears on it.
import Link from "next/link";
import { Brand } from "@/components/landing/Brand";
import { DashboardPreview } from "@/components/landing/DashboardPreview";
import { SiteCredit } from "@/components/layout/SiteCredit";
import {
  ApplicationsIcon,
  ArrowRightIcon,
  LockIcon,
  MailIcon,
  NewsIcon,
  SearchIcon,
  ShieldIcon,
  SparkIcon,
  TargetIcon,
} from "@/components/ui/icons";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    icon: SearchIcon,
    title: "It searches for you",
    body: "Twice a day it looks through job listings for the roles, places and work mode in your profile, internships and entry-level roles first.",
  },
  {
    icon: SparkIcon,
    title: "AI scores every job",
    body: "Each new job is checked against your skills and gets a match score, plus a trust score that flags listings that look off.",
  },
  {
    icon: MailIcon,
    title: "You get the shortlist",
    body: "The best matches arrive by email in the morning and evening. The dashboard keeps every job searchable.",
  },
];

const FEATURES = [
  {
    icon: MailIcon,
    title: "Daily digest",
    body: "Morning and evening emails with only the new jobs worth opening, best match first.",
    wide: true,
  },
  {
    icon: TargetIcon,
    title: "Match and trust scores",
    body: "See at a glance how well a job fits you, and whether the listing looks genuine.",
  },
  {
    icon: SparkIcon,
    title: "Apply kit",
    body: "A cover note and resume pointers written for one job, when you ask. Quick apply copies the note before the form opens.",
  },
  {
    icon: ApplicationsIcon,
    title: "Application tracker",
    body: "Move jobs from saved to applied to interview, with notes and a reminder for the next step.",
  },
  {
    icon: NewsIcon,
    title: "Hiring news",
    body: "Internship drives, fresher hiring and hiring challenges from companies in India.",
  },
];

function primaryAction(loginEnabled: boolean, signedIn: boolean) {
  return loginEnabled && !signedIn
    ? { href: "/login", label: "Sign in" }
    : { href: "/dashboard", label: "Open dashboard" };
}

export function Landing({ loginEnabled, signedIn }: { loginEnabled: boolean; signedIn: boolean }) {
  const action = primaryAction(loginEnabled, signedIn);

  return (
    <div className="min-h-screen">
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-[rgb(var(--header-bg)/0.85)] backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
          <Brand />
          <nav aria-label="Page sections" className="ml-6 hidden items-center gap-1 text-sm text-fog md:flex">
            <a href="#how" className="rounded-lg px-3 py-1.5 transition-colors hover:bg-ink-800 hover:text-zinc-100">
              How it works
            </a>
            <a href="#features" className="rounded-lg px-3 py-1.5 transition-colors hover:bg-ink-800 hover:text-zinc-100">
              Features
            </a>
            <a href="#private" className="rounded-lg px-3 py-1.5 transition-colors hover:bg-ink-800 hover:text-zinc-100">
              Privacy
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="h-9 w-9 rounded-xl border border-line bg-ink-900" />
            <Link href={action.href} className="btn-primary">
              {action.label}
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto w-full max-w-6xl px-4 pb-14 pt-14 sm:px-6 sm:pt-20">
          <div className="mx-auto max-w-3xl animate-rise text-center">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-line bg-ink-900 px-3 py-1 text-xs font-medium text-fog">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              A personal job radar for India
            </p>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-zinc-50 sm:text-5xl sm:leading-[1.08]">
              The jobs worth your time,
              <br className="hidden sm:block" /> without the daily search.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-fog sm:text-lg">
              AI-JobHunter searches for internships and entry-level roles twice a day, scores each one against your
              skills, and sends you a short list of the best matches.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-2 sm:flex-row">
              <Link href={action.href} className="btn-primary w-full px-5 py-2.5 text-[15px] sm:w-auto">
                {action.label}
                <ArrowRightIcon size={16} />
              </Link>
              <a href="#how" className="btn-ghost w-full px-5 py-2.5 text-[15px] sm:w-auto">
                See how it works
              </a>
            </div>
          </div>
          <div className="mx-auto mt-12 max-w-5xl animate-rise sm:mt-16">
            <DashboardPreview />
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 border-t border-line/70 bg-ink-900/40">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
            <p className="eyebrow text-center">How it works</p>
            <h2 className="mt-2 text-center text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
              Three steps, and the first two run on their own
            </h2>
            <ol className="mt-10 grid gap-3 md:grid-cols-3">
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="card p-5 sm:p-6">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/[0.16] text-accent-soft">
                        <Icon size={17} />
                      </span>
                      <span className="text-xs font-semibold tabular-nums text-fog-dim">Step {index + 1}</span>
                    </div>
                    <h3 className="mt-4 text-[15px] font-semibold text-zinc-50">{step.title}</h3>
                    <p className="mt-1.5 text-sm text-fog">{step.body}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
          <p className="eyebrow text-center">Features</p>
          <h2 className="mt-2 text-center text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            Everything from first look to offer
          </h2>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className={cn("card card-hover p-5 sm:p-6", feature.wide && "lg:col-span-2")}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-850 text-zinc-200">
                    <Icon size={17} />
                  </span>
                  <h3 className="mt-4 text-[15px] font-semibold text-zinc-50">{feature.title}</h3>
                  <p className="mt-1.5 max-w-prose text-sm text-fog">{feature.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Private */}
        <section id="private" className="scroll-mt-20 mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="card flex flex-col gap-6 p-6 sm:p-8 md:flex-row md:items-center">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-ink">
              <LockIcon size={22} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-semibold tracking-tight text-zinc-50">Private by design</h2>
              <p className="mt-1.5 max-w-2xl text-sm text-fog">
                One owner and no public sign-up. Every page and every API request needs your login, and the database
                hands your profile, saved jobs and applications to you alone.
              </p>
            </div>
            <ul className="space-y-1.5 text-sm text-zinc-200 md:w-72">
              <li className="flex items-center gap-2">
                <ShieldIcon size={15} className="text-positive" /> Passwords handled by Supabase Auth
              </li>
              <li className="flex items-center gap-2">
                <ShieldIcon size={15} className="text-positive" /> Sessions expire and refresh safely
              </li>
              <li className="flex items-center gap-2">
                <ShieldIcon size={15} className="text-positive" /> Reset links work once
              </li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-4 py-8 text-sm text-fog sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <Brand />
              <span className="hidden text-fog-dim sm:inline">Personal job intelligence</span>
            </div>
            <Link href={action.href} className="font-medium text-accent-soft underline-offset-4 hover:underline">
              {action.label}
            </Link>
          </div>
          <SiteCredit className="border-t border-line/70 py-5" />
        </div>
      </footer>
    </div>
  );
}
