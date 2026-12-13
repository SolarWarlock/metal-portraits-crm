/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        aura: {
          obsidian: "#07120E",
          surface: "#0C1D16",
          elevated: "#11261D",
          forest: "#173528",
          silk: "#1D3F31",
          emerald: "#2B6249",
          platinum: "#D8E5DF",
          ivory: "#F3F8F5",
          mist: "#8FA99E",
          border: "rgba(196, 224, 211, 0.13)",
          "border-strong": "rgba(216, 229, 223, 0.28)",
        },
      },
      fontFamily: {
        display: ['"Montserrat"', "Inter", "system-ui", "sans-serif"],
        sans: ['"Inter"', "system-ui", "-apple-system", "sans-serif"],
      },
      boxShadow: {
        "aura-glow": "0 8px 30px -12px rgba(43, 98, 73, 0.55)",
        "aura-card": "0 20px 50px -24px rgba(0, 0, 0, 0.75)",
      },
    },
  },
  plugins: [],
};
