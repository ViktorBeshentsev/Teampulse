import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#00a6eb", light: "#81d0f4", dark: "#2a668e" },
        danger: { DEFAULT: "#e60036", light: "#ef958c", dark: "#951b3c" },
        accent: "#937c8a",
        ink: "#302a40",
        surface: "#ffffff",
      },
    },
  },
  plugins: [],
} satisfies Config;
