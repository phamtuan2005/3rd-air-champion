import { describe, expect, it } from "vitest";
import { DE } from "../i18n/de";
import { ZH } from "../i18n/zh";
import { KO } from "../i18n/ko";
import { ES } from "../i18n/es";
import { VI } from "../i18n/vi";
import { TRUST_LINES } from "./tibookTrust";
import { PageHouse, PageRoom, PageText, readPageStay, renderRoomPage, renderRoomsIndex, roomJsonLd, Translate } from "./tibookRoomPage";

// TiBook's public room pages (/rooms, /rooms/<room>). Written because a
// guest's assistant asked for a room at TT House found Airbnb and not TiBook
// (Anh-Tuan, 2026-12-17): there was no page about a room to find. The
// promises: each page says what a room card says, with the live range and a
// cancellation DATE; it says nothing a stranger may not read; and every word
// a guest reads is in TiBook's six languages.

const O = "https://tibook.test";
const KING: PageRoom = { name: "King", price: 75, airbnbUrl: "https://www.airbnb.com/rooms/1586635483950294231", photos: [] };
const CHILL: PageRoom = { name: "Chill", price: 55, airbnbUrl: "https://www.airbnb.com/rooms/1400962263132112124", photos: [] };
const HOUSE: PageHouse = { hostFirstName: "Anh-Tuan", fullRefundDays: 7, halfRefundDays: 3, rating: { stars: 4.9, reviews: 120 } };

const fill: Translate = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);
const english: PageText = { lang: "en", t: fill, today: "2027-01-01", maxNights: 60 };
const ldOf = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);

describe("a room's page", () => {
  const html = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING, CHILL], text: english });

  it("is about the room from the first byte: title, description, canonical address, every language", () => {
    expect(html).toContain("<title>King at TT House · Private room · own bathroom · TiBook</title>");
    expect(html).toMatch(/<meta name="description" content="Private room · own bathroom · King sleeps up to 3 · 1 queen bed, 1 sofa bed\. · \$75\/night · Free cancellation up to 7 days before check-in"/);
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/rooms/king" />');
    expect(html).toContain('hreflang="de" href="https://tibook.test/rooms/king?lang=de"');
    expect(html).toContain('hreflang="x-default" href="https://tibook.test/rooms/king"');
    expect(html).not.toContain("noindex");
  });

  it("shows the photos, the facts, what every room shares and the nightly range", () => {
    expect(html.match(/<img /g)!.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("Private attached bathroom");
    expect(html).toContain("65-inch QLED AI smart TV");
    expect(html).toContain("Shared kitchen, open to every guest in the house");
    expect(html).toContain("This room is $75 a night. Pick your dates and book.");
    expect(html).not.toContain("works for you both");
  });

  // Anh-Tuan, 2026-12-29: a guest who finds the page cold decides here
  // whether to trust a house they have never heard of. Under the room's name,
  // above the photos, and never in the footer.
  it("says why to trust the house right under the room's name, in the host's exact words", () => {
    const trust = html.indexOf('<section class="trust"');
    expect(trust).toBeGreaterThan(html.indexOf("<h1>"));
    expect(trust).toBeLessThan(html.indexOf('class="photos"'));
    for (const line of TRUST_LINES) expect(html).toContain(`<li>${line}</li>`);
    expect(html).toContain('<span lang="en">“Best place to stay in the Bay Area! Highly recommend!”</span> — Pratiksha Milind, Dec 28, 2026, 5 stars');
  });

  it("puts a date on the cancellation deadline, in the house's time", () => {
    // A month from today (2027-01-31) minus 7 days.
    expect(html).toContain("For a check-in on Sun, Jan 31, 2027: Free cancellation until 11:59 PM Pacific time on Sun, Jan 24, 2027. After that, cancelling by 11:59 PM on Thu, Jan 28, 2027 costs 50% of the stay, and later the full price.");
  });

  it("says nothing a stranger may not read", () => {
    expect(html).not.toMatch(/\d{4}#|roomCode|Lockbox|check-in instructions/i);
  });

  it("describes the room, its house and its offer in schema.org terms", () => {
    const ld = ldOf(html);
    const [house, room] = ld["@graph"];
    expect(house["@type"]).toBe("LodgingBusiness");
    // The whole house's range, not this room's: King from $75, Chill from $55.
    expect(house.priceRange).toBe("$55–$75");
    expect(house.amenityFeature.map((f: { name: string }) => f.name)).toContain("Self check-in");
    expect(house.aggregateRating.ratingValue).toBe(4.9);
    expect(house.makesOffer[0].priceSpecification).toMatchObject({ price: 75, priceCurrency: "USD", unitText: "night" });
    expect(house.makesOffer[0].additionalProperty[0]).toMatchObject({ name: "Free cancellation, days before check-in", value: 7 });
    expect(room).toMatchObject({ "@type": "HotelRoom", name: "King", url: "https://tibook.test/rooms/king", occupancy: { maxValue: 3 } });
    expect(room.image.length).toBeGreaterThan(0);
  });

  it("names the ways an assistant can book", () => {
    expect(html).toContain("https://tibook.test/api/assistant/mcp");
    expect(html).toContain("https://tibook.test/api/public/v1/openapi.json");
  });

  it("cannot be broken by a room name", () => {
    const odd = renderRoomPage({ origin: O, room: { ...KING, name: 'K"<b>' }, house: HOUSE, rooms: [], text: english });
    expect(odd).not.toContain("<b>");
    expect(() => ldOf(odd)).not.toThrow();
  });
});

describe("dates on a room's page", () => {
  const stay = (taken: string[] = []) => ({ ok: true as const, checkIn: "2027-02-10", checkOut: "2027-02-12", nights: ["2027-02-10", "2027-02-11"], takenNights: taken });

  it("says the room is free, what the stay comes to and the exact deadline", () => {
    const html = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING], stay: stay(), text: english });
    expect(html).toContain("King is free every night from check-in Wed, Feb 10, 2027 to check-out Fri, Feb 12, 2027.");
    expect(html).toContain("About $150 for the whole stay.");
    expect(html).toContain("Free cancellation until 11:59 PM Pacific time on Wed, Feb 3, 2027.");
    expect(html).toContain("After that, cancelling by 11:59 PM on Sun, Feb 7, 2027 costs 50% of the stay, and later the full price.");
    // For the reader who asked, not for an index; the canonical stays undated.
    expect(html).toContain('<meta name="robots" content="noindex, follow" />');
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/rooms/king" />');
    expect(ldOf(html)["@graph"][0].makesOffer[0].availability).toBe("https://schema.org/InStock");
  });

  it("says which nights are taken, never by whom", () => {
    const html = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING], stay: stay(["2027-02-11"]), text: english });
    expect(html).toContain("King is taken on Thu, Feb 11, 2027.");
    expect(ldOf(html)["@graph"][0].makesOffer[0].availability).toBe("https://schema.org/SoldOut");
  });

  it("reads only real stays from today on, the same cap as the connector", () => {
    expect(readPageStay(undefined, undefined, "2027-01-01", 60)).toBeNull();
    expect(readPageStay("2027-02-10", "2027-02-12", "2027-01-01", 60)).toEqual({ ok: true, checkIn: "2027-02-10", checkOut: "2027-02-12", nights: ["2027-02-10", "2027-02-11"] });
    expect(readPageStay("2027-02-12", "2027-02-10", "2027-01-01", 60)).toMatchObject({ ok: false, problem: "order" });
    expect(readPageStay("2026-12-30", "2027-01-02", "2027-01-01", 60)).toMatchObject({ ok: false, problem: "range" });
    expect(readPageStay("2027-02-10", "2027-05-10", "2027-01-01", 60)).toMatchObject({ ok: false, problem: "range" });
    expect(readPageStay("next friday", "2027-02-12", "2027-01-01", 60)).toMatchObject({ ok: false, problem: "range" });
  });
});

describe("the rooms page", () => {
  it("lists every room to compare, and on dates, which are free", () => {
    const stays = new Map([
      ["King", { ok: true as const, checkIn: "2027-02-10", checkOut: "2027-02-11", nights: ["2027-02-10"], takenNights: [] }],
      ["Chill", { ok: true as const, checkIn: "2027-02-10", checkOut: "2027-02-11", nights: ["2027-02-10"], takenNights: ["2027-02-10"] }],
    ]);
    const html = renderRoomsIndex({ origin: O, house: HOUSE, rooms: [KING, CHILL], stays, text: english });
    expect(html).toContain('href="https://tibook.test/rooms/king?check_in=2027-02-10&amp;check_out=2027-02-11"');
    expect(html).toContain("King is free every night");
    expect(html).toContain("Chill is taken on Wed, Feb 10, 2027.");
    expect(html).toContain("Private room · shared bathroom");
    expect(ldOf(html)["@graph"][0].containsPlace).toHaveLength(2);
  });
});

describe("in TiBook's languages", () => {
  // Every sentence the pages can show, gathered by rendering them every way
  // they can be drawn, must have each language's line: a page half in German
  // and half in English is what a dictionary gap looks like to a guest.
  const asked = new Set<string>();
  const record: Translate = (s, vars) => {
    asked.add(s);
    return fill(s, vars);
  };
  const text = { ...english, t: record };
  const stays = (taken: string[]) => ({ ok: true as const, checkIn: "2027-01-02", checkOut: "2027-01-03", nights: ["2027-01-02"], takenNights: taken });
  for (const room of [KING, CHILL]) {
    renderRoomPage({ origin: O, room, house: HOUSE, rooms: [KING, CHILL], text });
    for (const taken of [[], ["2027-01-02"]]) renderRoomPage({ origin: O, room, house: HOUSE, rooms: [KING], stay: stays(taken), text });
    renderRoomPage({ origin: O, room, house: { ...HOUSE, halfRefundDays: 0 }, rooms: [KING], stay: stays([]), text: { ...text, today: "2026-12-31" } });
    renderRoomPage({ origin: O, room, house: HOUSE, rooms: [KING], stay: { ok: false, checkIn: "", checkOut: "", problem: "order" }, text });
    renderRoomPage({ origin: O, room, house: HOUSE, rooms: [KING], stay: { ok: false, checkIn: "", checkOut: "", problem: "range" }, text });
  }
  renderRoomsIndex({ origin: O, house: HOUSE, rooms: [KING, CHILL], text });
  renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING], stay: { ...stays([]), checkIn: "2027-01-08" }, text: { ...text, today: "2027-01-04" } });
  renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING], stay: { ...stays([]), checkIn: "2027-01-03" }, text: { ...text, today: "2027-01-02" } });

  it.each([
    ["German", DE],
    ["Chinese", ZH],
    ["Korean", KO],
    ["Spanish", ES],
    ["Vietnamese", VI],
  ])("has the %s for every line", (_name, dict) => {
    expect([...asked].filter((s) => !(s in dict))).toEqual([]);
  });

  it("writes dates the reader's way", () => {
    const tr: Translate = (s, vars) => fill(DE[s] ?? s, vars);
    const html = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: [KING], text: { ...english, lang: "de", t: tr } });
    expect(html).toContain('<html lang="de">');
    expect(html).toContain("King im TT House");
    expect(html).toMatch(/Kostenlose Stornierung bis So\., 24\. Jan\. 2027, 23:59 Uhr \(Pazifikzeit\)\./);
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/rooms/king?lang=de" />');
  });
});

it("gives the room's schema.org the live range when it has one and none when it has not", () => {
  expect((roomJsonLd(O, { ...KING, price: 0 }, HOUSE)["@graph"][0] as Record<string, unknown>).makesOffer).toBeUndefined();
});
