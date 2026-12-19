// CloudFront Function (runtime cloudfront-js-2.0), VIEWER REQUEST.
//
// TiBook's pages answered on three names after booktthouse.com went live
// (2026-12-17): the bare domain, www., and the old CloudFront address
// d1f5i4gx320d8t.cloudfront.net that the QR codes, Meta's Muse and old
// bookmarks still carry. Nothing sent anyone on, so the house had two sites:
// search engines saw two copies, and the visitor counter met the same phone as
// a stranger on each name, because the visitor id lives in the browser's
// storage, which is kept per address (Anh-Tuan's spec, 2026-12-18).
//
// This sends TiBook's PAGES on the other two names to https://booktthouse.com,
// keeping the path and the query (/book?lang=zh, /rooms/king). It is pasted
// into the CloudFront console by hand, so it can import nothing: the domain is
// written out below, and a test (tibookDomainRedirect.test.ts) fails if it ever
// stops matching TIBOOK_ORIGIN in src/util/tibookSite.ts.
//
// What it deliberately leaves alone, on every name:
// - /api/* and anything that is not GET or HEAD. Assistants were given the old
//   address for the connector (POST /api/assistant/mcp) and the public API.
//   A 308 keeps the method and body in theory, but not every MCP client
//   follows a redirect on a POST, and a client that does not just breaks.
//   The old address keeps answering instead. Attach this function to the S3
//   and /rooms behaviors only, not /api/*; the check below is a second guard.
// - /mag, /login, /work and the files the app loads (/assets/..., sw.js,
//   manifests). TiMag and TiWork are signed in and installed on staff phones
//   AT the old address, and that sign-in does not travel to another address,
//   so moving them would sign everyone out and pull installed apps into a
//   browser tab. A page loaded on the old address must also keep loading its
//   own scripts from there. Only the pages below move.
var HOME = "booktthouse.com";

// The names that move. The CloudFront name is listed exactly, not as
// *.cloudfront.net, so a second distribution someday is never sent here.
var OLD_NAMES = {
  "www.booktthouse.com": true,
  "d1f5i4gx320d8t.cloudfront.net": true,
};

// TiBook's pages: /book, every /rooms page (the room pages and the guide pages
// under it), and the files that tell search engines and assistants about the
// site.
//
// NOT "/". It is TiBook since 2026-12-17, but for years it was TiMag on the
// old address, and TiMag icons installed then can still open it. Here nobody
// can tell whether the visitor is signed in to TiMag, so a 301 would drop the
// host on booktthouse.com signed out. index.html's own move covers "/" for
// guests, since the page can see the sign-in and skip the host.
var TIBOOK_PAGE = /^\/(?:book\/?|rooms(?:\/.*)?|llms\.txt|robots\.txt|sitemap\.xml)$/;

// The query string as it arrived. CloudFront hands the values over still
// encoded, so they are joined back as they are: encoding them again would
// turn %20 into %2520 and change what the page reads.
function queryString(querystring) {
  var parts = [];
  for (var name in querystring) {
    var q = querystring[name];
    var values = q.multiValue ? q.multiValue : [q];
    for (var i = 0; i < values.length; i++) {
      parts.push(values[i].value === "" ? name : name + "=" + values[i].value);
    }
  }
  return parts.join("&");
}

function handler(event) {
  var request = event.request;
  var host = request.headers.host ? request.headers.host.value.toLowerCase() : "";

  if (!OLD_NAMES[host]) return request;
  if (request.method !== "GET" && request.method !== "HEAD") return request;
  if (!TIBOOK_PAGE.test(request.uri)) return request;

  var query = queryString(request.querystring || {});
  return {
    statusCode: 301,
    statusDescription: "Moved Permanently",
    headers: {
      location: { value: "https://" + HOME + request.uri + (query ? "?" + query : "") },
      // Browsers keep a 301 for good unless told otherwise. A day is long
      // enough for search engines and short enough to undo a mistake.
      "cache-control": { value: "max-age=86400" },
    },
  };
}
