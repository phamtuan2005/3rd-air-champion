import { describe, expect, it } from "vitest";
import { tibookStructuredData } from "./tibookStructuredData";
import { roomType } from "./types/roomType";
import { hostType } from "./types/hostType";

// TiBook described for AI assistants and search engines. What it must never do
// is say more than the room cards say to a stranger: the door code, the
// address, check-in instructions, or a guest's own rate.

const room = (over: Partial<roomType>): roomType => ({
  id: "r1",
  name: "King",
  price: 75,
  roomCode: "1224#",
  active: true,
  airbnbUrl: "https://www.airbnb.com/rooms/1586635483950294231",
  checkInInstructions: "Lockbox behind the gate",
  ...over,
});

const host = {
  id: "h1",
  email: "host@example.com",
  name: "Anh-Tuan Pham",
  calendar: "c1",
  doorCode: "9999#",
  airbnbAddress: "1 Secret Lane",
  airbnbRating: 4.9,
  airbnbReviewCount: 120,
} as hostType;

describe("TiBook's structured data", () => {
  const data = tibookStructuredData(
    host,
    [room({}), room({ id: "r2", name: "Cozy", price: 55, roomCode: "0205#", airbnbUrl: "https://www.airbnb.com/rooms/1177648203505001777" }), room({ id: "r3", name: "Old", active: false })],
    "https://example.com/book",
  );
  const json = JSON.stringify(data);

  it("describes each active room with the facts the cards show", () => {
    expect(data.containsPlace.map((p) => p.name)).toEqual(["King", "Cozy"]);
    const king: any = data.containsPlace[0];
    expect(king.occupancy.maxValue).toBe(3);
    expect(king.bed).toBe("1 queen bed, 1 sofa bed");
    // Cozy has no air conditioning; the facts must not borrow King's.
    const cozy: any = data.containsPlace[1];
    expect(cozy.amenityFeature.map((f: any) => f.name)).not.toContain("Air conditioning");
  });

  // Meta's Muse, asked to "book the private room" (2026-12), found nothing to
  // match: "private" was only on some bathroom lines. Every room is a private
  // room, and the bathroom is what differs — both said in those words.
  it("says every room is a private room, and which have their own bathroom", () => {
    const king: any = data.containsPlace[0];
    const cozy: any = data.containsPlace[1];
    expect(king.description).toMatch(/^Private room\./);
    expect(cozy.description).toMatch(/^Private room\./);
    const privateBath = (p: any) => p.amenityFeature.find((f: any) => f.name === "Private bathroom")?.value;
    expect(privateBath(king)).toBe(true);
    expect(privateBath(cozy)).toBe(false);
    expect(data.description).toContain("Every room is a private room with a lock on the door: King has its own bathroom; Cozy shares a bathroom.");
  });

  it("does not claim every room is private when one has no facts to say so", () => {
    const unknown = tibookStructuredData(host, [room({}), room({ id: "r9", name: "Attic", airbnbUrl: undefined })], "https://example.com/book");
    expect(unknown.description).not.toContain("Every room is a private room");
  });

  // The room's own rate, the price a free room is booked at (2026-12-31; a
  // $10 range before, when the host still agreed the price by text).
  it("offers each room at its own nightly rate", () => {
    expect(data.makesOffer[0].priceSpecification).toMatchObject({ price: 75, priceCurrency: "USD", unitText: "night" });
    expect(data.makesOffer[0].priceSpecification).not.toHaveProperty("maxPrice");
  });

  // Mon-Thu nights have their own rate (util/airbnbPrice). The lower one alone
  // told an assistant $68 for a Monday booked at $85 (2026-12-31).
  it("gives both rates of a room whose weeknights cost more", () => {
    const two = tibookStructuredData(host, [room({ price: 68, peakPrice: 85 })], "https://example.com/book");
    expect(two.makesOffer[0].priceSpecification).toMatchObject({ price: 68, minPrice: 68, maxPrice: 85 });
    expect(two.makesOffer[0].description).toContain("$68 on Friday to Sunday nights, $85 on Monday to Thursday nights");
    expect((two as { priceRange?: string }).priceRange).toBe("$68–$85");
  });

  it("says the city, never the street, and the price range across the rooms", () => {
    expect(data.address).toEqual({ "@type": "PostalAddress", addressLocality: "Milpitas", addressRegion: "CA", addressCountry: "US" });
    // King from $75 and Cozy from $55; the inactive room counts for nothing.
    expect((data as { priceRange?: string }).priceRange).toBe("$55–$75");
  });

  it("names the motto as the house's promise to its guests", () => {
    expect(data.description).toContain('Its promise to guests: "Your comfort. Our mission."');
  });

  it("leaves out the door codes, the address and check-in instructions", () => {
    expect(json).not.toMatch(/1224#|0205#|9999#|Secret Lane|Lockbox/);
  });

  it("gives a rating only when there is one to give", () => {
    expect(data.aggregateRating).toMatchObject({ ratingValue: 4.9, reviewCount: 120 });
    const none = tibookStructuredData({ ...host, airbnbRating: undefined }, [], "https://example.com/book");
    expect("aggregateRating" in none).toBe(false);
  });
});
