import type { Config } from "tailwindcss";

// Every colour is a CSS variable (RGB channels) defined per theme in
// app/globals.css (`html.dark` / `html.light`), so one class name such as
// `bg-ink-900` or `text-fog` renders correctly in both themes.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
    "./hooks/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: {
          950: v("ink-950"), // app background
          900: v("ink-900"), // surface
          850: v("ink-850"), // raised surface / inputs
          800: v("ink-800"), // hover / elevated
          700: v("ink-700"), // borders on filled areas
        },
        line: {
          DEFAULT: v("line"),
          soft: v("line-soft"),
        },
        accent: {
          DEFAULT: v("accent"),
          hover: v("accent-hover"),
          soft: v("accent-soft"), // accent used as text
          ink: v("accent-ink"), // text on an accent fill
          dim: "rgb(var(--accent) / 0.14)",
        },
        // Data marks (bars, meters); validated against the card colour per theme.
        chart: {
          DEFAULT: v("chart"),
          track: v("chart-track"),
        },
        positive: v("positive"),
        caution: v("caution"),
        danger: v("danger"),
        info: v("info"),
        fog: {
          DEFAULT: v("fog"), // muted text
          dim: v("fog-dim"),
          faint: v("fog-faint"),
        },
        // Text greys flip with the theme (light text on dark, dark text on light).
        zinc: {
          50: v("text-50"),
          100: v("text-100"),
          200: v("text-200"),
          300: v("text-300"),
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"],
        display: ["var(--font-sans)", "Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        card: "var(--shadow-card)",
        pop: "var(--shadow-pop)",
      },
      borderRadius: {
        xl2: "0.875rem",
        "4xl": "1.75rem",
      },
      keyframes: {
        shimmer: {
          "0%": { backgroundPosition: "-400px 0" },
          "100%": { backgroundPosition: "400px 0" },
        },
        rise: {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        shimmer: "shimmer 1.6s linear infinite",
        rise: "rise 0.3s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
