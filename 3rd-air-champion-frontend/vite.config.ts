import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { bookHtml, cleanOrigin, isPlaceholderOrigin, llmsTxt, robotsTxt, sitemapXml } from "./src/util/tibookForAgents";
import { INDEXNOW_KEY } from "./src/util/tibookSite";
import { STRUCTURED_DATA_ID } from "./src/util/tibookStructuredData";

// TiBook as AI assistants can read it without running it: /llms.txt,
// /robots.txt, /sitemap.xml, and index.html itself with TiBook's head and a
// plain-words <noscript>. Why, and what each says: src/util/tibookForAgents.
//
// index.html is TiBook's page, not TiMag's, since 2026-12-18: "/" is TiBook,
// and chatbots reading booktthouse.com (which never run the app) named it
// "TiMag" from the old <title>. TiMag (/mag) and TiWork (/work) get the same
// file and rename the tab from index.html's own script before React boots.
// `dist/book` is a copy, so /book stays TiBook from the first byte too.
//
// `book` has no extension on purpose. S3 serves the object named "book" for a
// request to /book, so the page gets its own head without touching CloudFront;
// deploy.mjs uploads it as text/html, uncached like index.html (it names the
// same hashed scripts). A path with no object still falls back to index.html,
// as before.
const tibookForAgents = () => {
  let outDir = "dist";
  return {
    name: "tibook-for-agents",
    apply: "build" as const,
    configResolved(config: { root: string; build: { outDir: string } }) {
      outDir = resolve(config.root, config.build.outDir);
    },
    // Here rather than in closeBundle: the service worker precaches index.html,
    // and it must cache the page as served.
    transformIndexHtml(html: string) {
      return bookHtml(html, cleanOrigin(process.env.TIBOOK_PUBLIC_ORIGIN), STRUCTURED_DATA_ID);
    },
    closeBundle() {
      const origin = cleanOrigin(process.env.TIBOOK_PUBLIC_ORIGIN);
      if (isPlaceholderOrigin(origin)) {
        // Loud, not fatal: a placeholder build still runs everywhere, it just
        // tells assistants an address that does not exist.
        console.warn(
          `\n⚠  tibook-for-agents: TiBook's public address is the placeholder ${origin}.\n` +
            `   Build with TIBOOK_PUBLIC_ORIGIN=https://<tibook domain> before deploying, or llms.txt and /book point nowhere.\n`,
        );
      }
      writeFileSync(resolve(outDir, "book"), readFileSync(resolve(outDir, "index.html"), "utf8"));
      writeFileSync(resolve(outDir, "llms.txt"), llmsTxt(origin));
      writeFileSync(resolve(outDir, "robots.txt"), robotsTxt(origin));
      writeFileSync(resolve(outDir, "sitemap.xml"), sitemapXml(origin));
      // IndexNow reads the key back from here to trust a ping (tibookSite).
      writeFileSync(resolve(outDir, `${INDEXNOW_KEY}.txt`), INDEXNOW_KEY);
    },
  };
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    tibookForAgents(),
    {
      name: "remove-duplicate-manifest",
      transformIndexHtml: {
        order: "post" as const,
        handler(html: string) {
          const matches = [...html.matchAll(/<link rel="manifest"[^>]*>/g)];
          if (matches.length > 1) {
            const last = matches[matches.length - 1];
            html = html.slice(0, last.index) + html.slice(last.index! + last[0].length);
          }
          return html;
        },
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["timag-icon-192.png", "timag-icon-512.png", "tibook-icon-192.png", "tibook-icon-512.png", "Anh-Tuan.jpg", "Cindy.jpg"],
      manifest: {
        name: "TiMag – TT House",
        short_name: "TiMag",
        description: "Manage your TT House property",
        // id "/" is what TiMag's identity already was (it defaults to
        // start_url), so a TiMag already installed stays the same app. TiBook
        // and TiWork declare their own id and scope (/book, /work) in their
        // manifests: without one, a manifest's scope defaults to "/", every
        // app claimed the whole site, and with TiMag installed a phone opened
        // /book as TiMag and never offered to install TiBook (Samsung Internet,
        // host, 2026-10-11).
        id: "/",
        // /mag since "/" became TiBook (2026-12-18). The id stays "/" so the
        // TiMag already on the host's phone is still the same app; an old
        // install that still opens "/" is sent on to /mag by routes/Front.
        start_url: "/mag",
        display: "standalone",
        background_color: "#ffffff",
        theme_color: "#4f46e5",
        icons: [
          { src: "timag-icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "timag-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // Pages that are not the app. The worker answers every navigation it
        // controls with the cached app shell, so without this a guest who has
        // TiBook installed and taps a link to /rooms/king (a room's public
        // page, served by the backend) would get TiMag instead. Search engines
        // and assistants have no worker and were never affected.
        // /.well-known/ holds files for machines (the MCP Registry's key), and
        // a phone with TiBook installed opening one should see the file.
        navigateFallbackDenylist: [/^\/rooms(?:\/|$|\?)/, /^\/api\//, /^\/(?:llms|robots)\.txt$/, /^\/sitemap\.xml$/, /^\/\.well-known\//],
        // The one JS bundle passed workbox's 2 MiB default (2026-10-06, the TT
        // reviews commit took it to 2.10 MB) and the build FAILED, so nothing
        // could be deployed. Skipping the file instead would be worse than
        // failing: the main bundle would not be precached, and a phone with a
        // cached shell would fetch it fresh on every load. 4 MiB leaves room;
        // the real fix when it nears that is to code-split the app.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ["**/*.{js,css,html,png,jpg,svg}"],
        // Throw away precaches from earlier builds when a new worker activates.
        // Without this a browser kept serving a shell whose asset hashes no
        // longer existed — and CloudFront answers a missing path with
        // index.html and a 200, so the page tried to run HTML as JavaScript and
        // came up blank. It stranded Samsung Internet while Chrome, which had
        // already taken a fresh shell, was fine.
        cleanupOutdatedCaches: true,
        // Take over on the first load rather than waiting for every tab to
        // close. A guest with TiBook open on their phone never closes the tab,
        // so "waiting" meant waiting forever.
        skipWaiting: true,
        clientsClaim: true,
        // Phone alerts for new booking requests: the push and tap handlers
        // live in public/push-sw.js and are pulled into the generated worker.
        importScripts: ["push-sw.js"],
      },
    }),
  ],
  server: {
    host: true,
    proxy: {
      "/api": {
        // The server's Elastic IP. It was 13.59.73.109 — an auto-assigned
        // address, not a reserved one — until the box was stopped on
        // 2026-10-16 and came back on another; 3.131.53.9 stays through any
        // stop and start.
        target: "http://3.131.53.9:8080",
        changeOrigin: true,
        headers: { origin: "http://localhost:5173" },
      },
    },
  },
});