import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/providers/Providers";
import { DEFAULT_THEME, THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: {
    default: "AI-JobHunter — Personal Job Intelligence",
    template: "%s · AI-JobHunter",
  },
  description: "AI-evaluated internships and entry-level roles, ranked by match and trust.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The inline script sets dark/light before first paint (no theme flash),
    // so the class React renders may differ: suppressHydrationWarning.
    <html lang="en" className={`${DEFAULT_THEME} ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        {/* Public pages (landing, sign-in) render bare; app pages add the
            sidebar frame in app/(app)/layout.tsx. */}
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
