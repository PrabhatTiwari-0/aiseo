import type { Config } from "tailwindcss";

const token = (name: string) =>
  `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Tokens are CSS variables (light/dark in globals.css). Wrapping them in color-mix
        // with <alpha-value> makes opacity modifiers like bg-success/10 or border-accent/30
        // work; with a bare var() Tailwind silently drops those utilities.
        canvas: token("--bg"),
        surface: token("--surface"),
        subtle: token("--surface-2"),
        ink: token("--text"),
        "ink-2": token("--text-2"),
        muted: token("--muted"),
        line: token("--border"),
        accent: token("--accent"),
        "accent-hover": token("--accent-hover"),
        "accent-fg": token("--accent-fg"),
        success: token("--success"),
        warning: token("--warning"),
        error: token("--error"),
        "accent-solid": token("--accent-solid"),
        "accent-ink": token("--accent-ink"),
        "success-ink": token("--success-ink"),
        "warning-ink": token("--warning-ink"),
        "error-ink": token("--error-ink"),
        "success-subtle": "var(--success-subtle)",
        "warning-subtle": "var(--warning-subtle)",
        "error-subtle": "var(--error-subtle)",
        "neutral-subtle": token("--neutral-subtle"),
        competitor: token("--competitor"),
      },
      fontSize: {
        caption: ["12px", { lineHeight: "16px", fontWeight: "500" }],
        "body-sm": ["13px", { lineHeight: "20px", fontWeight: "400" }],
        body: ["14px", { lineHeight: "20px", fontWeight: "400" }],
        "title-sm": ["16px", { lineHeight: "24px", fontWeight: "600" }],
        title: ["20px", { lineHeight: "28px", fontWeight: "600" }],
        kpi: ["28px", { lineHeight: "32px", fontWeight: "600" }],
        hero: ["40px", { lineHeight: "44px", fontWeight: "600" }],
      },
      borderRadius: {
        control: "6px",
        btn: "8px",
        card: "10px",
        panel: "14px",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      keyframes: {
        rise: {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        rise: "rise 360ms cubic-bezier(0.2, 0.7, 0.2, 1) both",
      },
      boxShadow: {
        quiet: "0 1px 2px rgba(23, 25, 22, 0.04), 0 4px 12px rgba(23, 25, 22, 0.03)",
        "quiet-lg": "0 8px 24px rgba(23, 25, 22, 0.06), 0 1px 3px rgba(23, 25, 22, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
