import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Montserrat",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        display: ["Quicksand", "Montserrat", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          DEFAULT: "#4A154B", // Slack aubergine (report-tool accent, matches the DOCX template)
          accent: "#36C5F0",
        },
        // Core Istanbul visual identity (colors sampled from corebhub.com),
        // used on the public home page and sign-in / sign-up flow.
        core: {
          DEFAULT: "#6A1B9A",
          purple: "#6F2B90",
          dark: "#1b0b20",
          ink: "#120918",
          accent: "#F37B27",
        },
      },
    },
  },
  plugins: [],
};

export default config;
