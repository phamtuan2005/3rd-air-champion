// Tells the IndexNow engines (Bing, Yandex, Seznam, Naver and the others that
// share it) which TiBook pages are new or changed, so they look now instead of
// whenever they next crawl. Run after a deploy, from this folder:
//
//   npm run indexnow                 every page in dist/sitemap.xml
//   npm run indexnow -- <url> ...    only these pages
//
// After a deploy, not before: the engine reads the key back from the live
// site (/<key>.txt, written by the build), and a page that isn't live yet
// would be crawled as a 404. So this checks the key file first and stops if
// it isn't there.
//
// Not part of `npm run deploy`, because IndexNow asks for changed pages only;
// pinging all of them on every deploy would be noise it learns to ignore.
// Google doesn't use IndexNow: it reads the sitemap through Search Console.
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));

// The key, from the one place it is set (src/util/tibookSite.ts).
const site = readFileSync(join(here, "src/util/tibookSite.ts"), "utf8");
const key = site.match(/export const INDEXNOW_KEY = "([A-Za-z0-9-]{8,128})"/)?.[1];
if (!key) throw new Error("INDEXNOW_KEY not found in src/util/tibookSite.ts");

// The pages and the address, from the sitemap the last build wrote, so the
// ping names exactly what was deployed.
let sitemap;
try {
  sitemap = readFileSync(join(here, "dist/sitemap.xml"), "utf8");
} catch {
  console.error("No dist/sitemap.xml. Run `npm run deploy` (or `npm run build`) first.");
  process.exit(1);
}
const inSitemap = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
const origin = new URL(inSitemap[0]).origin;

const asked = process.argv.slice(2);
const urls = [...new Set(asked.length > 0 ? asked : inSitemap)];
const elsewhere = urls.filter((u) => {
  try {
    return new URL(u).origin !== origin;
  } catch {
    return true;
  }
});
if (elsewhere.length > 0) {
  console.error(`These are not on ${origin}, and IndexNow only takes the site's own pages:\n  ${elsewhere.join("\n  ")}`);
  process.exit(1);
}

const keyLocation = `${origin}/${key}.txt`;
const live = await fetch(keyLocation, { cache: "no-store" })
  .then(async (r) => (r.ok ? (await r.text()).trim() : ""))
  .catch(() => "");
if (live !== key) {
  console.error(`${keyLocation} doesn't show the key yet. Deploy first (npm run deploy), then run this again.`);
  process.exit(1);
}

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(origin).host, key, keyLocation, urlList: urls }),
}).catch((e) => {
  console.error(`Couldn't reach api.indexnow.org (${e.cause?.code ?? e.message}). Nothing was sent; try again.`);
  process.exit(1);
});

// The codes IndexNow documents, in words.
const meaning = {
  200: "Accepted.",
  202: "Received. The key is still being checked; the pages are queued.",
  400: "The request was malformed.",
  403: "The key didn't match the file on the site.",
  422: "Some pages aren't on this site, or the key doesn't fit the format.",
  429: "Too many requests. Try again later.",
};
console.log(`IndexNow: ${res.status} ${meaning[res.status] ?? res.statusText}`);
console.log(`${urls.length} page(s) on ${origin}`);
if (!res.ok) process.exit(1);
