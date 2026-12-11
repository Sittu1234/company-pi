import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: "#173B65",
          50: "#E8EEF5",
          100: "#C5D3E4",
          700: "#123055",
          800: "#102A4A",
          900: "#0E2440",
        },
        electric: {
          DEFAULT: "#2563EB",
          50: "#EFF6FF",
          100: "#DBEAFE",
          500: "#3B82F6",
          600: "#2563EB",
          700: "#1D4ED8",
        },
        canvas: "#E8F1FB",
        ink: "#172B4D",
        muted: "#64748B",
      },
      boxShadow: {
        card: "0 8px 30px rgba(37, 99, 235, 0.06), 0 1px 3px rgba(23, 59, 101, 0.04)",
        soft: "0 20px 50px rgba(23, 59, 101, 0.12)",
      },
      borderRadius: {
        "4xl": "2rem",
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
