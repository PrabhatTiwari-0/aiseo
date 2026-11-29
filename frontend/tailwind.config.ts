import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg)",
        surface: "var(--surface)",
        subtle: "var(--surface-2)",
        ink: "var(--text)",
        "ink-2": "var(--text-2)",
        muted: "var(--muted)",
        line: "var(--border)",
        accent: "var(--accent)",
        "accent-hover": "var(--accent-hover)",
        "accent-fg": "var(--accent-fg)",
        success: "var(--success)",
        warning: "var(--warning)",
        error: "var(--error)",
      },
      borderRadius: {
        control: "6px",
        btn: "8px",
        card: "10px",
        panel: "14px",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "monospace"],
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
