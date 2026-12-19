import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TIBOOK_ORIGIN } from "./tibookSite";

// Anh-Tuan's spec, 2026-12-18: TiBook answered on booktthouse.com, www. and
// the old CloudFront address with no redirect, so search engines saw two sites
// and one phone on two addresses counted as two first looks. These are the
// spec's acceptance tests, run against the CloudFront Function itself
// (cloudfront/tibook-domain-redirect.js, pasted into the console as it is)
// and the page's own fallback for a phone whose service worker answers first.

const OLD = "d1f5i4gx320d8t.cloudfront.net";
const FN_SOURCE = readFileSync(resolve(__dirname, "../../cloudfront/tibook-domain-redirect.js"), "utf8");
const handler = new Function(`${FN_SOURCE}\nreturn handler;`)() as (event: unknown) => any;

type Query = Record<string, { value: string; multiValue?: { value: string }[] }>;

const viewerRequest = (host: string, uri: string, querystring: Query = {}, method = "GET") => {
  const request = { method, uri, querystring, headers: { host: { value: host } } };
  return { request, result: handler({ version: "1.0", context: { eventType: "viewer-request" }, viewer: { ip: "1.2.3.4" }, request }) };
};

const locationOf = (result: any) => result.headers.location.value;

describe("the CloudFront Function", () => {
  it("names the same domain as TIBOOK_ORIGIN, which it cannot import", () => {
    expect(FN_SOURCE).toContain(`var HOME = "${new URL(TIBOOK_ORIGIN).host}";`);
  });

  it("sends the old /book to https://booktthouse.com/book, keeping the query", () => {
    const { result } = viewerRequest(OLD, "/book", { lang: { value: "zh" } });
    expect(result.statusCode).toBe(301);
    expect(locationOf(result)).toBe("https://booktthouse.com/book?lang=zh");
  });

  it("sends an old room page to the same room on booktthouse.com", () => {
    const { result } = viewerRequest(OLD, "/rooms/king", { check_in: { value: "2027-01-04" }, check_out: { value: "2027-01-06" } });
    expect(result.statusCode).toBe(301);
    expect(locationOf(result)).toBe("https://booktthouse.com/rooms/king?check_in=2027-01-04&check_out=2027-01-06");
  });

  it("moves every TiBook page, on www. too", () => {
    for (const uri of ["/book", "/book/", "/rooms", "/rooms/", "/rooms/near-great-mall-milpitas-bart", "/llms.txt", "/robots.txt", "/sitemap.xml"]) {
      for (const host of [OLD, "www.booktthouse.com", "WWW.booktthouse.com"]) {
        const { result } = viewerRequest(host, uri);
        expect(result.statusCode, `${host}${uri}`).toBe(301);
        expect(locationOf(result)).toBe(`https://booktthouse.com${uri}`);
      }
    }
  });

  // CloudFront hands values over still encoded; encoding again would change
  // what the page reads.
  it("keeps an encoded or repeated query exactly as it came", () => {
    const { result } = viewerRequest(OLD, "/book", {
      q: { value: "two%20words" },
      tag: { value: "a", multiValue: [{ value: "a" }, { value: "b" }] },
      flag: { value: "" },
    });
    expect(locationOf(result)).toBe("https://booktthouse.com/book?q=two%20words&tag=a&tag=b&flag");
  });

  it("answers a HEAD the same way", () => {
    expect(viewerRequest(OLD, "/book", {}, "HEAD").result.statusCode).toBe(301);
  });

  // Assistants were given the old address for the connector. It keeps
  // answering there, and on the domain, rather than being redirected.
  it("leaves the connector and the API alone, on every address and method", () => {
    for (const host of [OLD, "www.booktthouse.com", "booktthouse.com"]) {
      for (const method of ["POST", "GET", "DELETE"]) {
        const { request, result } = viewerRequest(host, "/api/assistant/mcp", {}, method);
        expect(result, `${method} ${host}`).toBe(request);
      }
      const { request, result } = viewerRequest(host, "/api/public/v1/rooms");
      expect(result).toBe(request);
    }
  });

  it("never redirects a POST, even to a page address", () => {
    const { request, result } = viewerRequest(OLD, "/book", {}, "POST");
    expect(result).toBe(request);
  });

  // TiMag and TiWork are signed in and installed at the old address, and a
  // page loaded there must keep loading its own scripts from there.
  // "/" too: TiMag icons installed when "/" was TiMag still open it, and only
  // the page (index.html) can see the host is signed in and skip the move.
  it("leaves TiMag, TiWork and the app's own files where they are", () => {
    for (const uri of ["/", "/mag", "/login", "/work", "/assets/index-abc123.js", "/sw.js", "/manifest.webmanifest", "/index.html", "/booking", "/roomsx"]) {
      const { request, result } = viewerRequest(OLD, uri);
      expect(result, uri).toBe(request);
    }
  });

  it("passes booktthouse.com itself, and any other name, straight through", () => {
    for (const host of ["booktthouse.com", "other.cloudfront.net", ""]) {
      const { request, result } = viewerRequest(host, "/book");
      expect(result).toBe(request);
    }
  });
});

const INDEX = readFileSync(resolve(__dirname, "../../index.html"), "utf8");
const pageScript = INDEX.match(/<script>(\s*\/\/ TiBook on an old address[\s\S]*?)<\/script>/)![1];

const openPage = (
  href: string,
  { token = null as string | null, standalone = false } = {},
): string | null => {
  const url = new URL(href);
  let movedTo: string | null = null;
  const window = {
    location: {
      hostname: url.hostname,
      pathname: url.pathname,
      search: url.search,
      hash: url.hash,
      replace: (to: string) => {
        movedTo = to;
      },
    },
    localStorage: { getItem: (k: string) => (k === "token" ? token : null) },
    navigator: {},
    matchMedia: () => ({ matches: standalone }),
  };
  new Function("window", pageScript)(window);
  return movedTo;
};

describe("the page's own move, for a phone whose service worker answers first", () => {
  it("names the same domain as TIBOOK_ORIGIN", () => {
    expect(pageScript).toContain(`var HOME = '${new URL(TIBOOK_ORIGIN).host}';`);
  });

  it("moves TiBook in a browser tab on an old address, keeping the query", () => {
    expect(openPage(`https://${OLD}/book?lang=zh#rooms`)).toBe("https://booktthouse.com/book?lang=zh#rooms");
    expect(openPage(`https://${OLD}/`)).toBe("https://booktthouse.com/");
    expect(openPage("https://www.booktthouse.com/book")).toBe("https://booktthouse.com/book");
  });

  it("stays on booktthouse.com itself", () => {
    expect(openPage("https://booktthouse.com/book")).toBeNull();
  });

  it("leaves a browser signed in to TiMag, which / sends on to /mag", () => {
    expect(openPage(`https://${OLD}/`, { token: "a.b.c" })).toBeNull();
  });

  it("leaves TiBook installed as an app, rather than throw the guest into a browser", () => {
    expect(openPage(`https://${OLD}/book`, { standalone: true })).toBeNull();
  });

  it("leaves TiMag and TiWork pages alone", () => {
    for (const p of ["/mag", "/login", "/work"]) expect(openPage(`https://${OLD}${p}`)).toBeNull();
  });
});
