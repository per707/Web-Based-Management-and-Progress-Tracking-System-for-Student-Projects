import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        canvas: "var(--surface-canvas)",
        surface: "var(--surface-card)",
        "surface-tonal": "var(--surface-tonal)",
        "surface-tonal-strong": "var(--surface-tonal-strong)",
        ink: "var(--ink-primary)",
        "ink-secondary": "var(--ink-secondary)",
        "ink-muted": "var(--ink-muted)",
        hairline: "var(--border-hairline)",
        primary: {
          DEFAULT: "var(--primary)",
          hover: "var(--primary-hover)",
          container: "var(--primary-container)",
          "on-container": "var(--on-primary-container)",
        },
        status: {
          "neutral-bg": "var(--status-neutral-bg)",
          "neutral-fg": "var(--status-neutral-fg)",
          "neutral-dot": "var(--status-neutral-dot)",
          "info-bg": "var(--status-info-bg)",
          "info-fg": "var(--status-info-fg)",
          "info-dot": "var(--status-info-dot)",
          "success-bg": "var(--status-success-bg)",
          "success-fg": "var(--status-success-fg)",
          "success-dot": "var(--status-success-dot)",
          "warning-bg": "var(--status-warning-bg)",
          "warning-fg": "var(--status-warning-fg)",
          "warning-dot": "var(--status-warning-dot)",
          "danger-bg": "var(--status-danger-bg)",
          "danger-fg": "var(--status-danger-fg)",
          "danger-dot": "var(--status-danger-dot)",
        },
      },
    },
  },
  plugins: [],
};
export default config;
