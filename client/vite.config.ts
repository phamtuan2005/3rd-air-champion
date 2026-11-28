import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: {
    // The browser only ever talks to /api on its own origin. The API key stays
    // on the server; nothing Claude-related is compiled into the client bundle.
    proxy: { "/api": "http://127.0.0.1:3001" },
  },
});
