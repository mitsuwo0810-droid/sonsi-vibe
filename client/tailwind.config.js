export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        vibe: {
          bg: "#070814",
          panel: "#11132a",
          pink: "#ff3dbd",
          purple: "#8b5cf6",
          cyan: "#23d5ff"
        }
      },
      boxShadow: {
        neon: "0 0 30px rgba(255, 61, 189, 0.35)"
      }
    }
  },
  plugins: []
};
