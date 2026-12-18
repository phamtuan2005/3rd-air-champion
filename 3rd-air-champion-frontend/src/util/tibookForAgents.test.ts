import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  bookHtml,
  cleanOrigin,
  connectorUrl,
  frontDoorScript,
  isPlaceholderOrigin,
  llmsTxt,
  PLACEHOLDER_ORIGIN,
  TIBOOK_ORIGIN,
  robotsTxt,
  sitemapXml,
} from "./tibookForAgents";
import { STRUCTURED_DATA_ID, tibookStructuredData } from "./tibookStructuredData";
import { INDEXNOW_KEY } from "./tibookSite";

// What an AI assistant reads about TiBook without running it. Written after
// Muse said TiBook had "no special access for external AI agents through API,
// MCP or llms.txt" (2026-12-13), while the connector was live and unmentioned.
// The promises: it names the connector everywhere an assistant looks, /book is
// TiBook from the first byte, and it says nothing a room card would not.

const O = "https://tibook.test";
const INDEX = readFileSync(resolve(__dirname, "../../index.html"), "utf8");

describe("the address", () => {
  it("is TiBook's real address unless the build sets another, and a placeholder is caught", () => {
    expect(cleanOrigin(undefined)).toBe(TIBOOK_ORIGIN);
    expect(isPlaceholderOrigin(TIBOOK_ORIGIN)).toBe(false);
    expect(isPlaceholderOrigin(PLACEHOLDER_ORIGIN)).toBe(true);
    expect(isPlaceholderOrigin("https://ttbook.com")).toBe(false);
  });

  it("puts the connector under the site's own /api, without a doubled slash", () => {
    expect(connectorUrl("https://tibook.test/")).toBe("https://tibook.test/api/assistant/mcp");
  });
});

describe("/llms.txt", () => {
  const txt = llmsTxt(O);

  it("leads with the house and names the connector and its tools", () => {
    expect(txt.startsWith("# TT House — TiBook\n")).toBe(true);
    expect(txt).toContain("https://tibook.test/api/assistant/mcp");
    expect(txt).toContain("prepare_booking_request");
    expect(txt).toContain(`https://tibook.test/book`);
  });

  it("carries the rules that have cost the house before: the check-out morning and the 1am arrival", () => {
    expect(txt).toContain("The check-out day is the morning the guest leaves; it is not a night.");
    expect(txt).toContain("1am on Tuesday is booked from Monday night");
    expect(txt).toContain("A request is not a booking");
  });

  it("names the motto as a promise to guests", () => {
    expect(txt).toContain('Its promise to guests: "Your comfort. Our mission."');
  });

  it("says every room is private and which share a bathroom — the question Muse could not answer", () => {
    expect(txt).toContain("Every room is a private room with a lock on the door");
    // Each room links its own page (2026-12-17), so the name is a link now.
    expect(txt).toMatch(/- \[King\]\(https:\/\/tibook\.test\/rooms\/king\): up to 3 guests; 1 queen bed, 1 sofa bed; own bathroom/);
    expect(txt).toMatch(/- \[Chill\]\(https:\/\/tibook\.test\/rooms\/chill\): up to 2 guests; 1 queen bed; shared bathroom/);
    expect(txt).not.toContain(" ");
  });

  // Anh-Tuan, 2026-12-17: a guest's Muse found Airbnb, not TiBook. An agent
  // that cannot add a connector needs a plain JSON way in, and a date it can
  // compare for cancelling.
  it("names the room pages, the public API and its OpenAPI description, and where the deadline is", () => {
    expect(txt).toContain("https://tibook.test/rooms/<room>");
    expect(txt).toContain("https://tibook.test/api/public/v1/openapi.json");
    expect(txt).toContain("GET https://tibook.test/api/public/v1/availability?check_in=yyyy-MM-dd&check_out=yyyy-MM-dd");
    expect(txt).toContain("POST https://tibook.test/api/public/v1/booking-requests/send");
    expect(txt).toMatch(/only after the guest has read the read_back and said yes/);
    expect(txt).toMatch(/end of that day in Pacific time/);
  });

  it("gives no door code, street address or price figure", () => {
    expect(txt).not.toMatch(/\d{4}#|\$\d/);
    expect(txt).toContain("street address is sent once the host confirms");
  });
});

describe("/robots.txt and /sitemap.xml", () => {
  it("lets TiBook and llms.txt be read, keeps TiWork out, and points to the sitemap", () => {
    const robots = robotsTxt(O);
    expect(robots).toContain("Allow: /book\n");
    expect(robots).toContain("Disallow: /work\n");
    expect(robots).toContain("Sitemap: https://tibook.test/sitemap.xml");
    expect(sitemapXml(O)).toContain("<loc>https://tibook.test/book</loc>");
  });

  // IndexNow trusts a ping only if it can read the key back from the site,
  // so the key must be in IndexNow's format and robots.txt must not hide it.
  it("has an IndexNow key the engines accept, and leaves its file readable", () => {
    expect(INDEXNOW_KEY).toMatch(/^[A-Za-z0-9-]{8,128}$/);
    const disallowed = robotsTxt(O).split("\n").filter((l) => l.startsWith("Disallow: ")).map((l) => l.slice(10));
    expect(disallowed.some((path) => `/${INDEXNOW_KEY}.txt`.startsWith(path))).toBe(false);
  });

  it("lets the room pages and the public API be read", () => {
    const robots = robotsTxt(O);
    expect(robots).toContain("Allow: /rooms\n");
    expect(robots).toContain("Allow: /api/public/\n");
  });

  it("lists every room's page in every language TiBook speaks, each naming the others", () => {
    const xml = sitemapXml(O);
    expect(xml).toContain("<loc>https://tibook.test/rooms</loc>");
    for (const room of ["king", "queen", "cute", "chill", "cozy"]) {
      expect(xml).toContain(`<loc>https://tibook.test/rooms/${room}</loc>`);
      expect(xml).toContain(`<loc>https://tibook.test/rooms/${room}?lang=de</loc>`);
    }
    expect(xml).toContain('hreflang="zh-Hans" href="https://tibook.test/rooms/king?lang=zh"');
    // /book, six room addresses in six languages, and the guide pages: the
    // private-bathroom one in English and Chinese, the other two in English.
    expect(xml.match(/<url>/g)).toHaveLength(1 + 6 * 6 + 4);
  });

  // Anh-Tuan, 2026-12-17: a cold search ("private room private bathroom
  // Milpitas") found Airbnb, never TiBook. The guide pages answer it, and a
  // page no sitemap or link names is a page a search engine is slow to find.
  it("lists the guide pages, the Chinese one naming the English one, and lets them be read", () => {
    const xml = sitemapXml(O);
    expect(xml).toContain("<loc>https://tibook.test/rooms/milpitas-private-room-private-bathroom</loc>");
    expect(xml).toContain("<loc>https://tibook.test/rooms/milpitas-private-room-private-bathroom?lang=zh</loc>");
    expect(xml).toContain('hreflang="zh-Hans" href="https://tibook.test/rooms/milpitas-private-room-private-bathroom?lang=zh"');
    expect(xml).toContain("<loc>https://tibook.test/rooms/near-great-mall-milpitas-bart</loc>");
    expect(xml).toContain("<loc>https://tibook.test/rooms/engineers-nurses-silicon-valley</loc>");
    expect(xml).not.toContain("near-great-mall-milpitas-bart?lang=");
    const robots = robotsTxt(O);
    expect(robots).toContain("Allow: /rooms/milpitas-private-room-private-bathroom\n");
    expect(robots).toContain("Allow: /rooms/engineers-nurses-silicon-valley\n");
    expect(llmsTxt(O)).toContain("- [Near the Great Mall and Milpitas BART](https://tibook.test/rooms/near-great-mall-milpitas-bart)");
    expect(bookHtml(INDEX, O, STRUCTURED_DATA_ID)).toContain('<a href="https://tibook.test/rooms/engineers-nurses-silicon-valley">');
  });
});

describe("the /book page", () => {
  const html = bookHtml(INDEX, O, STRUCTURED_DATA_ID);

  it("is TiBook from the first byte, not TiMag's shell", () => {
    expect(html).toContain("<title>TiBook — book a room at TT House, Silicon Valley</title>");
    expect(html).not.toContain("<title>TiMag</title>");
    expect(html).toContain('<meta name="description"');
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/book" />');
    expect(html).toContain('href="/llms.txt"');
    expect(html).toContain('<link rel="service-desc" type="application/openapi+json" href="https://tibook.test/api/public/v1/openapi.json" />');
  });

  it("keeps the app: the same root and the same script", () => {
    expect(html).toContain('<div id="root"></div>');
    expect(html).toContain('<script type="module" src="/src/main.tsx"></script>');
  });

  it("describes the house in schema.org terms under the id TiBook replaces once it loads", () => {
    const m = html.match(new RegExp(`<script type="application/ld\\+json" id="${STRUCTURED_DATA_ID}">(.*?)</script>`));
    expect(m).not.toBeNull();
    const data = JSON.parse(m![1]);
    expect(data.name).toBe("TT House");
    expect(data.containsPlace).toHaveLength(5);
    expect(JSON.stringify(data.potentialAction)).toContain("https://tibook.test/api/assistant/mcp");
  });

  it("tells a reader without JavaScript about the connector and the rooms", () => {
    const noscript = html.slice(html.indexOf("<noscript>"), html.indexOf("</noscript>"));
    expect(noscript).toContain("api/assistant/mcp");
    expect(noscript).toContain('<a href="https://tibook.test/rooms/cozy">Cozy</a>: up to 1');
    expect(noscript).toContain("api/public/v1");
  });

  it("breaks the build rather than ship /book as TiMag if index.html changes shape", () => {
    expect(() => bookHtml("<html></html>", O, STRUCTURED_DATA_ID)).toThrow(/not found in index.html/);
  });
});

describe("TiBook's live structured data", () => {
  it("offers the connector and the public API beside TiBook as ways to ask to book", () => {
    const data = tibookStructuredData(null, [], "https://tibook.test/book");
    const targets = (data.potentialAction as any).target.map((t: any) => t.urlTemplate);
    expect(targets).toEqual([
      "https://tibook.test/book",
      "https://tibook.test/api/assistant/mcp",
      "https://tibook.test/api/public/v1/booking-requests/prepare",
    ]);
  });
});

// Anh-Tuan: "Should be https://booktthouse.com". A guest types the bare domain,
// and "/" is TiMag in this app, so the domain has to open TiBook on its own.
describe("the front door on TiBook's own domain", () => {
  const run = (script: string, href: string) => {
    const url = new URL(href);
    let went: string | null = null;
    const location = {
      hostname: url.hostname,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      replace: (to: string) => {
        went = to;
      },
    };
    new Function("location", script.replace(/^<script>|<\/script>$/g, ""))(location);
    return went;
  };
  const door = frontDoorScript("https://booktthouse.com");

  it("sends the bare domain and its www. name to TiBook, keeping the language", () => {
    expect(run(door, "https://booktthouse.com/")).toBe("/book");
    expect(run(door, "https://www.booktthouse.com/?lang=vi")).toBe("/book?lang=vi");
  });

  it("leaves every other path alone, so the host still reaches TiMag's sign-in there", () => {
    for (const href of ["https://booktthouse.com/book", "https://booktthouse.com/login", "https://booktthouse.com/work"]) {
      expect(run(door, href)).toBeNull();
    }
  });

  it("never touches the CloudFront address, where / is the host's TiMag", () => {
    expect(run(door, "https://d1f5i4gx320d8t.cloudfront.net/")).toBeNull();
    expect(frontDoorScript("https://d1f5i4gx320d8t.cloudfront.net")).toBe("");
    expect(frontDoorScript(PLACEHOLDER_ORIGIN)).toBe("");
  });
});
