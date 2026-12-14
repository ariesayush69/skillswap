import type { Config } from "tailwindcss";

/**
 * Design direction (UI UX Pro Max rules + shadcn/ui + Tailwind):
 * bold monochrome editorial built around the black/white SKILL/SWAP
 * arrow logo — paper background, ink-black type, one signal-yellow
 * accent, hard offset shadows, uppercase display headings.
 * `brand` = ink + accent; `slate` is remapped to warm neutrals.
 */
const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff6d6", // pale accent wash
          100: "#ffe58a",
          500: "#ffed00", // signal-yellow accent (Juice-1 design)
          600: "#0a0a0a", // ink (primary surfaces/buttons)
          700: "#262626",
          800: "#0a0a0a",
        },
        slate: {
          50: "#fafaf7", // paper
          100: "#f0efe9",
          200: "#e3e1d8",
          300: "#cfcabb",
          400: "#a8a294",
          500: "#6f6a5e",
          600: "#4a463c",
          700: "#33302a",
          800: "#1c1a16",
          900: "#0a0a0a",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-system",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        card: "0 1px 0 rgba(10,10,10,0.08), 0 10px 28px -16px rgba(10,10,10,0.28)",
        hard: "6px 6px 0 #0a0a0a",
      },
    },
  },
  plugins: [],
};

export default config;
