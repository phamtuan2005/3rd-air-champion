import { visitSite } from "../visitSite";

// The address a TiBook visit came in on. Anyone can call the visit route, so
// the value is held to a host name's shape before it is stored.

describe("the address a visit came in on", () => {
  it("takes the address the page sends, lower-cased", () => {
    expect(visitSite("booktthouse.com", undefined)).toBe("booktthouse.com");
    expect(visitSite("WWW.BookTTHouse.com", undefined)).toBe("www.booktthouse.com");
    expect(visitSite("d1f5i4gx320d8t.cloudfront.net", undefined)).toBe("d1f5i4gx320d8t.cloudfront.net");
    expect(visitSite("localhost:5173", undefined)).toBe("localhost:5173");
  });

  // A TiBook from before `site` was sent.
  it("falls back to the browser's Origin header", () => {
    expect(visitSite(undefined, "https://booktthouse.com")).toBe("booktthouse.com");
    expect(visitSite("", "https://www.booktthouse.com")).toBe("www.booktthouse.com");
  });

  it("prefers what the page says over the Origin", () => {
    expect(visitSite("booktthouse.com", "https://other.example")).toBe("booktthouse.com");
  });

  it("stores nothing that is not a host name", () => {
    expect(visitSite("<script>", undefined)).toBe("");
    expect(visitSite("booktthouse.com/book", undefined)).toBe("");
    expect(visitSite("a b.com", undefined)).toBe("");
    expect(visitSite(42, undefined)).toBe("");
    expect(visitSite("x".repeat(300) + ".com", undefined)).toBe("");
    expect(visitSite(undefined, "not a url")).toBe("");
    expect(visitSite(undefined, undefined)).toBe("");
  });
});
