import { describe, expect, it } from "vitest";
import { ZH } from "../i18n/zh";
import {
  HOUSE_LAUNDRY,
  NEAR_THE_HOUSE,
  TECH_COMPANIES,
  WORK_PLACES,
  guideLangOf,
  renderGreatMallGuide,
  renderPrivateBathroomGuide,
  renderWorkStaysGuide,
} from "./tibookGuidePages";
import { PageHouse, PageRoom, PageText, Translate, renderRoomPage } from "./tibookRoomPage";

// TiBook's guide pages. Written because a cold search — "private room private
// bathroom Milpitas book direct", in English and in Chinese — found the
// house's Airbnb listing and never TiBook (Anh-Tuan, 2026-12-17). The
// promises: each page answers its guest in the guest's words and lists only
// the rooms that fit; it says nothing a stranger may not read; and it says
// nothing the host has not said — no drive time, no laundry rule, until the
// host gives one.

const O = "https://tibook.test";
const room = (name: string, price: number, listing: string): PageRoom => ({
  name,
  price,
  airbnbUrl: `https://www.airbnb.com/rooms/${listing}`,
  photos: [],
});
const KING = room("King", 75, "1586635483950294231");
const QUEEN = room("Queen", 70, "1591510685354579225");
const CUTE = room("Cute", 65, "1144526275550691711");
const CHILL = room("Chill", 55, "1400962263132112124");
const COZY = room("Cozy", 50, "1177648203505001777");
const ROOMS = [KING, QUEEN, CUTE, CHILL, COZY];
const HOUSE: PageHouse = { hostFirstName: "Anh-Tuan", fullRefundDays: 7, halfRefundDays: 3, rating: { stars: 4.9, reviews: 120 } };

const fill: Translate = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);
const english: PageText = { lang: "en", t: fill, today: "2027-01-01", maxNights: 60 };
const ldOf = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
const words = (html: string) => html.replace(/<style>[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ");

describe("the private-bathroom page", () => {
  const html = renderPrivateBathroomGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: english });

  it("says the guest's words from the first byte: title, heading, description", () => {
    expect(html).toContain("<title>Private room with a private bathroom in Milpitas · TT House · TiBook</title>");
    expect(html).toContain("<h1>A private room with its own bathroom in Milpitas</h1>");
    expect(html).toMatch(/<meta name="description" content="Private rooms with their own bathroom and a smart toilet in Milpitas, Silicon Valley · King, Queen and Cute · \$65–\$85\/night · Book direct with Anh-Tuan on TiBook"/);
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/rooms/milpitas-private-room-private-bathroom" />');
  });

  it("lists only the rooms with their own bathroom, each linked to its page", () => {
    for (const name of ["king", "queen", "cute"]) expect(html).toContain(`href="https://tibook.test/rooms/${name}"`);
    expect(html).not.toContain("https://tibook.test/rooms/chill");
    expect(html).not.toContain("https://tibook.test/rooms/cozy");
    expect(words(html)).toContain("King, Queen and Cute each have their own bathroom, attached to the room.");
  });

  it("says the bathroom once, not once per room", () => {
    expect(words(html).match(/Private attached bathroom, with a smart toilet/g)).toHaveLength(1);
    expect(html).toContain("King, Queen and Cute: Private attached bathroom");
  });

  it("names the desk, the parking, the kitchen, the price, the cancellation and booking direct", () => {
    const text = words(html);
    expect(text).toContain("Dedicated workspace");
    expect(text).toContain("Free, safe street parking outside");
    expect(text).toContain("Shared kitchen");
    expect(text).toContain("These rooms are $65–$85 a night.");
    expect(text).toContain("Free cancellation up to 7 days before check-in");
    expect(text).toContain("Book direct");
    expect(html).toContain('href="https://tibook.test/book"');
  });

  it("points an assistant to the connector and llms.txt", () => {
    expect(html).toContain("https://tibook.test/api/assistant/mcp");
    expect(html).toContain('href="/llms.txt"');
  });

  it("is in English and Chinese, each naming the other, and no other language", () => {
    expect(html).toContain('hreflang="zh-Hans" href="https://tibook.test/rooms/milpitas-private-room-private-bathroom?lang=zh"');
    expect(html).not.toContain("?lang=de");
    expect(guideLangOf("privateBathroom", "de")).toBe("en");
    expect(guideLangOf("privateBathroom", "zh")).toBe("zh");
  });

  it("describes the page, the house in Milpitas and the three rooms in schema.org terms", () => {
    const [page, house] = ldOf(html)["@graph"];
    expect(page["@type"]).toBe("WebPage");
    expect(page.mainEntity.itemListElement.map((i: { item: { "@id": string } }) => i.item["@id"])).toEqual([
      "https://tibook.test/rooms/king#room",
      "https://tibook.test/rooms/queen#room",
      "https://tibook.test/rooms/cute#room",
    ]);
    expect(house.address).toEqual({ "@type": "PostalAddress", addressLocality: "Milpitas", addressRegion: "CA", addressCountry: "US" });
    expect(house.containsPlace[0].amenityFeature[0]).toMatchObject({ name: "Private bathroom", value: true });
    expect(house.makesOffer).toHaveLength(3);
  });

  it("says nothing a stranger may not read", () => {
    expect(html).not.toMatch(/\d{4}#|roomCode|Lockbox|streetAddress|check-in instructions/i);
  });
});

describe("the private-bathroom page in Chinese", () => {
  const asked = new Set<string>();
  const record: Translate = (s, vars) => {
    asked.add(s);
    return fill(ZH[s] ?? s, vars);
  };
  const html = renderPrivateBathroomGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: { ...english, lang: "zh", t: record } });

  it("has the Chinese for every line, so no guest reads half a page in English", () => {
    expect([...asked].filter((s) => !(s in ZH))).toEqual([]);
  });

  it("uses the words of the Chinese search that lost to Airbnb", () => {
    // "Milpitas 私人房间 独立卫生间 住宿", tested 2026-12-17.
    expect(html).toContain('<html lang="zh-Hans">');
    for (const w of ["Milpitas", "私人房间", "独立卫生间", "住宿"]) expect(words(html)).toContain(w);
    expect(words(html)).toContain("King、Queen 和 Cute");
    expect(html).toContain('<link rel="canonical" href="https://tibook.test/rooms/milpitas-private-room-private-bathroom?lang=zh" />');
  });
});

describe("the Great Mall page", () => {
  const html = renderGreatMallGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: english });

  it("is about the places the guest plans around, and every room", () => {
    expect(html).toContain("<title>Private room in Milpitas near the Great Mall and Milpitas BART · TT House · TiBook</title>");
    for (const place of ["Great Mall", "Milpitas BART and VTA light rail station", "Levi&#39;s Stadium", "San José airport (SJC)"]) expect(html).toContain(place);
    for (const r of ROOMS) expect(html).toContain(`https://tibook.test/rooms/${r.name.toLowerCase()}`);
  });

  it("is in English only, with no language switch", () => {
    expect(html).not.toContain("hreflang=\"zh-Hans\" href=\"https://tibook.test/near-great-mall");
    expect(html).not.toContain('class="langs"');
    expect(guideLangOf("greatMall", "zh")).toBe("en");
  });

  it("gives no drive time the host has not measured", () => {
    // The spec: host-verified drive times only. A place the host gave no time for shows none.
    for (const p of NEAR_THE_HOUSE) {
      if (p.driveMinutes == null) expect(words(html)).not.toMatch(new RegExp(`${p.name.replace(/[()]/g, ".").replace("'", "&#39;")}: about`));
    }
    if (NEAR_THE_HOUSE.every((p) => p.driveMinutes == null)) expect(words(html)).not.toMatch(/minutes?\b/);
  });

  it("gives a time once the host has measured it", () => {
    const before = NEAR_THE_HOUSE[0].driveMinutes;
    NEAR_THE_HOUSE[0].driveMinutes = 9;
    try {
      const timed = renderGreatMallGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: english });
      expect(timed).toContain("<li>Great Mall: about 9 minutes by car</li>");
      expect(words(timed)).toContain("as Anh-Tuan has measured them");
    } finally {
      NEAR_THE_HOUSE[0].driveMinutes = before;
    }
  });

  it("keeps every time a whole number of minutes, or none", () => {
    for (const p of [...NEAR_THE_HOUSE, ...WORK_PLACES]) {
      expect(p.driveMinutes === null || (Number.isInteger(p.driveMinutes) && p.driveMinutes > 0)).toBe(true);
    }
    const range = TECH_COMPANIES.typicalDriveMinutes;
    if (range) expect(range.every((m) => Number.isInteger(m) && m > 0) && range[0] < range[1]).toBe(true);
  });
});

describe("the engineers and nurses page", () => {
  const html = renderWorkStaysGuide({
    origin: O,
    house: HOUSE,
    rooms: ROOMS,
    text: english,
    houseRules: "Quiet after 10pm.\n<script>alert(1)</script>",
  });

  it("answers the weekday and long-stay guest: desk, kitchen, parking, the drive to work", () => {
    expect(html).toContain("<h1>A private room for engineers and nurses working in Silicon Valley</h1>");
    const text = words(html);
    expect(text).toContain("Every room has a dedicated workspace and Wifi.");
    expect(text).toContain("Shared kitchen, open to every guest in the house");
    expect(text).toContain("Kaiser Permanente Santa Clara Medical Center");
    // The host's words (Dec 18): the big tech companies, typically 10 to 20 minutes.
    expect(text).toContain("Google, Samsung, Tesla and Nvidia: typically 10 to 20 minutes by car");
    expect(text).toContain("Kaiser Permanente Santa Clara Medical Center: about 25 minutes by car");
    expect(text).toContain("Working somewhere else? Tell Anh-Tuan where");
    expect(html).toMatch(/<meta name="description" content="[^"]*Google, Samsung, Tesla and Nvidia typically 10 to 20 minutes by car/);
    expect(text).toContain("Stay the week, or a month and more.");
  });

  it("shows the house rules as TiBook shows them, as text", () => {
    expect(html).toContain("Quiet after 10pm.");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(renderWorkStaysGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: english })).not.toContain("House rules");
  });

  it("says nothing about laundry until the host has said how it works", () => {
    if (HOUSE_LAUNDRY === null) expect(words(html).toLowerCase()).not.toMatch(/laundry|washer|dryer/);
    else expect(html).toContain(HOUSE_LAUNDRY);
  });
});

describe("the links to the guides", () => {
  it("are on every room page, in the reader's language, to the Chinese page where there is one", () => {
    const en = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: ROOMS, text: english });
    expect(en).toContain('<a hreflang="en" href="https://tibook.test/rooms/milpitas-private-room-private-bathroom">Private room with a private bathroom in Milpitas</a>');
    expect(en).toContain('href="https://tibook.test/rooms/engineers-nurses-silicon-valley"');
    const zh = renderRoomPage({ origin: O, room: KING, house: HOUSE, rooms: ROOMS, text: { ...english, lang: "zh", t: (s, v) => fill(ZH[s] ?? s, v) } });
    expect(zh).toContain('href="https://tibook.test/rooms/milpitas-private-room-private-bathroom?lang=zh"');
    expect(zh).toContain('<a hreflang="en" href="https://tibook.test/rooms/near-great-mall-milpitas-bart">靠近 Great Mall 和 Milpitas BART 站</a>');
  });

  it("leave a guide's own page out of its list of the others", () => {
    const html = renderGreatMallGuide({ origin: O, house: HOUSE, rooms: ROOMS, text: english });
    expect(html).toContain('href="https://tibook.test/rooms/milpitas-private-room-private-bathroom"');
    expect(html).not.toMatch(/<a [^>]*href="https:\/\/tibook\.test\/rooms\/near-great-mall-milpitas-bart"/);
  });
});
