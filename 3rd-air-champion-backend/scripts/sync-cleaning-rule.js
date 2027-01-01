#!/usr/bin/env node
//
// Copy TiMag's cleaning rule into the backend, so TiWork answers "which rooms
// need cleaning" with the SAME code rather than its own version of it.
//
// TiWork showed Henry 4 rooms for a morning TiMag showed 3. TiMag's Plan tab
// never counts assignments directly: it walks the entries getCleaningEntriesFor
// produces and credits whoever is assigned to each, so an assignment on a room
// that does not turn over is simply not counted. The backend had no such rule
// at all and listed every assignment it found.
//
// The obvious fix -- write the rule again in the backend -- is the one thing
// not to do: two implementations of one question are two chances to answer it
// differently, which is exactly the bug being fixed. The backend cannot import
// the frontend file either, because its tsconfig has rootDir "./src" and
// reaching outside it would move dist/server.js and break the deploy runbook.
//
// So the frontend file stays the ONE source and this copies it in, following
// its relative imports so nothing is missed by hand. tests/generatedCleaningRule
// fails if the copy drifts from the source, and `npm run build` regenerates it,
// so what ships is always what TiMag runs.
//
// date-fns differs between the two projects (frontend ^3.6.0, backend ^4.1.0).
// The rule uses only addDays and startOfToday, which behave identically in both.
//
// TiBook's "is this night free" rule (util/nightStatus.ts) is copied the same
// way. The backend tells wish-list guests when a night they wanted opens up
// (jobs/wishListNotify.ts), and a guest the chat tells "Nov 3 is free" must
// find Nov 3 free on the calendar — a second availability rule is how the two
// would come to disagree (TIBOOK.md rule 1). It uses isBefore and startOfToday,
// also identical in both.
//
// Usage:  node scripts/sync-cleaning-rule.js          write the copy
//         node scripts/sync-cleaning-rule.js --check  fail if it is stale

const fs = require("fs");
const path = require("path");

const SRC_ROOT = path.resolve(__dirname, "../../3rd-air-champion-frontend/src");
const OUT_ROOT = path.resolve(__dirname, "../src/shared/generated");
const ENTRIES = [
  "util/cleaningTasks.ts",
  // Back-to-back nights by one guest are one stay (util/joinStays.ts).
  "util/joinStays.ts",
  "util/nightStatus.ts",
  // The TiBook connector for AI assistants (route/assistantRoute.ts) says what
  // TiBook says: the same room facts, the same price range for a guest with
  // no agreed rate, the same cancellation wording. Copied rather than
  // retyped, for the reason this script exists.
  "util/roomFactsData.ts",
  "util/priceRange.ts",
  // A room's TiBook price from its AirBnB price: TiMag shows it as the host
  // types, and the server saves it (graphql/resolvers/room.ts).
  "util/airbnbPrice.ts",
  // One night's price with the price the host set on that room-night
  // (2026-12-31): the booking, TiBook and TT price a night by one rule.
  "util/nightPrice.ts",
  // What a request nobody has answered will cost: TiMag's Requests list, the
  // To Do and the matching of payments to requests name one figure.
  "util/requestPrice.ts",
  "util/cancellationPolicy.ts",
  // And TT's scrub, so the house rules and review summaries the connector
  // hands out are cleaned exactly as TT cleans them.
  "util/guestScrub.ts",
  // The guest reminder's wording, so the phone that texts reminders by itself
  // (route/reminderPhoneRoute) sends what TiMag's Send Reminder button sends.
  "util/reminderMessage.ts",
  // TiBook's public room pages and public API (route/roomPagesRoute,
  // route/publicApiRoute): the address TiBook lives at, the page itself and
  // its words in TiBook's six languages. The frontend's llms.txt and sitemap
  // name the same address and the same pages, so they are one copy, not two.
  "util/tibookSite.ts",
  "util/tibookRoomPage.ts",
  // The guide pages (route/roomPagesRoute, guidePagesRouter), written beside
  // the room pages they link to.
  "util/tibookGuidePages.ts",
  // Why a guest can trust the house, in the same words on every public page
  // and in the connector's descriptions.
  "util/tibookTrust.ts",
  // The booking confirmation and the welcome text. Since 2026-12-17 the
  // server books a guest's request by itself and the host's phone texts them
  // (util/autoBookRequest), so the guest reads the words TiMag's own Book
  // Rooms and Add Guest buttons would have sent.
  "util/confirmationText.ts",
  "util/welcomeMessage.ts",
  // Which room a listing's name means, and the guest count in a guest's name,
  // for the alerts AirBnB sends the host's phone (util/airbnbAlertText).
  "util/airbnbReservation.ts",
  "i18n/de/index.ts",
  "i18n/zh/index.ts",
  "i18n/ko/index.ts",
  "i18n/es/index.ts",
  "i18n/vi/index.ts",
];

const header = (relPath) =>
  [
    "// GENERATED FILE — DO NOT EDIT.",
    "//",
    `// Copied from 3rd-air-champion-frontend/src/${relPath} by`,
    "// scripts/sync-cleaning-rule.js, so the apps and the backend answer this",
    "// question with one piece of code instead of two that can disagree.",
    "//",
    "// Change the rule in the FRONTEND file and run `npm run build` (or",
    "// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by",
    "// the next build, and the drift test will fail in the meantime.",
    "",
    "",
  ].join("\n");

// Follow relative imports out of the entry file, so a rule that grows a new
// dependency later is copied whole rather than half.
const collect = (relPath, seen = new Map()) => {
  if (seen.has(relPath)) return seen;
  const abs = path.join(SRC_ROOT, relPath);
  const source = fs.readFileSync(abs, "utf8");
  seen.set(relPath, source);

  const importRe = /from\s+"(\.[^"]+)"/g;
  let m;
  while ((m = importRe.exec(source)) !== null) {
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), m[1]));
    collect(`${target}.ts`, seen);
  }
  return seen;
};

const files = new Map();
for (const entry of ENTRIES) collect(entry, files);
const check = process.argv.includes("--check");
const stale = [];

for (const [relPath, source] of files) {
  const outPath = path.join(OUT_ROOT, relPath);
  const contents = header(relPath) + source;

  if (check) {
    const current = fs.existsSync(outPath) ? fs.readFileSync(outPath, "utf8") : null;
    // Line endings are normalised before comparing. Git rewrites these files to
    // CRLF in the working tree on Windows while this script writes LF, so a byte
    // comparison reports drift the moment anyone changes branch. Noise in THIS
    // test is worse than no test: it is the one that says whether TiMag and
    // TiWork still share a rule.
    const CR = String.fromCharCode(13);
    const sameRule =
      current !== null && current.split(CR).join("") === contents.split(CR).join("");
    if (!sameRule) stale.push(relPath);
    continue;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, contents);
}

if (check) {
  if (stale.length > 0) {
    console.error(
      "The copied rules are out of date:\n" +
        stale.map((f) => `  - ${f}`).join("\n") +
        "\n\nRun: node scripts/sync-cleaning-rule.js",
    );
    process.exit(1);
  }
  console.log(`cleaning rule copy is current (${files.size} files)`);
} else {
  console.log(`cleaning rule copied (${files.size} files) -> src/shared/generated`);
}
