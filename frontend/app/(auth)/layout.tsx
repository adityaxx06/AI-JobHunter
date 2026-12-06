// Frame for the sign-in pages (/login, /forgot-password, /reset-password):
// logo and theme switch on top, one centred card. No sidebar, no app data.
import { Brand } from "@/components/landing/Brand";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
        <Brand />
        <ThemeToggle className="h-9 w-9 rounded-xl border border-line bg-ink-900" />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center sm:pb-24 sm:pt-0">
        <div className="w-full max-w-[400px] animate-rise">{children}</div>
      </main>
    </div>
  );
}
