// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/tibookGuidePages.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { bathroomTypeOf, getRoomFacts, houseBathrooms, houseKitchen, houseParking } from "./roomFactsData";
import { priceRangeOf, priceRangeText } from "./priceRange";
import { cancellationDeadlineLines, cancellationHeadline, cancellationTiers, shiftDayKey } from "./cancellationPolicy";
import { GuideKey, cleanOrigin, connectorUrl, guideHref, guideLang, guidePage, roomPageUrl, roomsUrl } from "./tibookSite";
import {
  HOUSE_CITY,
  PAGE_LANG_TAGS,
  PageHouse,
  PageLang,
  PageRoom,
  PageText,
  agentsSection,
  datesForm,
  deadlinesFor,
  esc,
  exampleCheckInFrom,
  guidesSection,
  houseNode,
  kindLine,
  offerOf,
  pageDate,
  photosOf,
  plain,
  shell,
  spanOf,
  trustSection,
  withLang,
} from "./tibookRoomPage";

// TiBook's guide pages: plain HTML pages, each answering one guest who
// is searching without knowing TT House exists, then linking to the rooms
// that fit them. Served by the backend (route/roomPagesRoute, guidePagesRouter)
// with the live price range and cancellation terms, like the room pages.
//
// Why (Anh-Tuan, 2026-12-17, "Generic discovery, part 2"): once the room pages
// existed, a search for TT House or TiBook by name found TiBook. A cold search
// did not. "private room private bathroom Milpitas book direct" — and the same
// in Chinese — put the house's own Airbnb listing first and TiBook nowhere;
// "room near Great Mall Milpitas engineer weekday stay" and "private room near
// Kaiser Santa Clara nurse" found hotels, Airbnb and travel-nurse sites. The
// pages that won used the guest's words: private bathroom, Great Mall, BART,
// Kaiser, engineer, nurse, workspace, parking. TiBook's pages said room names.
//
// What every guide has, whoever it is for (Anh-Tuan, 2026-12-29), put on by
// page() below so that a new guide cannot be written without it: the trust
// block under the heading, a way to see which rooms are free on real dates, the
// cancellation deadline as a date and time with what it costs after, the way
// to book, and the four questions every guest asks. The questions are also
// given as schema.org FAQPage data, from the same strings the page shows.
//
// Not keyword pages. Each says what is true for that guest, from the same
// facts the room cards read (roomFactsData), and nothing a stranger may not
// read: the city, never the street; free or taken, never who.

// ── What only the host can say ───────────────────────────────────────────────
//
// Drive times and the laundry arrangement are not in any listing or in the
// database, and a guess here is a promise a guest plans a shift around. So
// each starts empty and the page says NOTHING about it until the host has
// given it (the spec: "host-verified drive times only; do not invent
// distances"). A place with no time is named without one; a null laundry
// line leaves laundry off the page. Fill these from the host's own word, and
// write in the comment beside each when and how it was measured.

export interface AreaPlace {
  name: string;
  /** Minutes by car from the house, as the host measured it; null until then. */
  driveMinutes: number | null;
}

// What the Great Mall page is about: the places a guest searching
// "near Great Mall Milpitas BART" plans around.
// Times are the host's own (Dec 18), never a map's: the spec allows no others.
export const NEAR_THE_HOUSE: AreaPlace[] = [
  { name: "Great Mall", driveMinutes: 5 },
  { name: "Milpitas BART and VTA light rail station", driveMinutes: 7 },
  { name: "Levi's Stadium", driveMinutes: 15 },
  { name: "San José airport (SJC)", driveMinutes: 20 },
];

// Where the engineers and nurses who stay work. Kaiser Santa Clara is the
// one the tested search named; its time is the host's own (Dec 18).
export const WORK_PLACES: AreaPlace[] = [{ name: "Kaiser Permanente Santa Clara Medical Center", driveMinutes: 25 }];

// The tech companies the host says guests drive to, and the drive the host
// gives for them, typically 10 to 20 minutes (Dec 18). One range for the
// group, as the host said it: each company has several sites and the host
// named none, so a time per company would be a guess.
export const TECH_COMPANIES: { names: string[]; typicalDriveMinutes: [number, number] | null } = {
  names: ["Google", "Samsung", "Tesla", "Nvidia"],
  typicalDriveMinutes: [10, 20],
};

const techDrive = () => {
  const range = TECH_COMPANIES.typicalDriveMinutes;
  return range ? `typically ${range[0]} to ${range[1]} minutes by car` : "";
};

// The laundry, for guests staying a week or more, because a long-stay guest
// packs by it. The host's answer (Dec 18) is laundry on demand; nothing is
// said about machines, times or cost because the host hasn't said it.
export const HOUSE_LAUNDRY: string | null = "Laundry is available on request. Just ask your host.";

// ── Pieces ───────────────────────────────────────────────────────────────────

// "King, Queen and Cute" / "King、Queen 和 Cute". Written out rather than
// Intl.ListFormat, which is newer than the ES2020 both apps compile for; only
// the guides' two languages need it.
const LIST_WORDS: Partial<Record<PageLang, { sep: string; and: string }>> = {
  en: { sep: ", ", and: " and " },
  zh: { sep: "、", and: " 和 " },
};
const listOf = (lang: PageLang, names: string[]) => {
  const w = LIST_WORDS[lang] ?? LIST_WORDS.en!;
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(w.sep)}${w.and}${names[names.length - 1]}`;
};

const hasHighlight = (room: PageRoom, highlight: string) => getRoomFacts(room.airbnbUrl)?.highlights.includes(highlight) ?? false;

const ownBathroom = (room: PageRoom) => {
  const facts = getRoomFacts(room.airbnbUrl);
  return facts ? bathroomTypeOf(facts) === "private" : false;
};

/** Room names by the bathroom line they share, in the rooms' order. */
const bathroomGroups = (rooms: PageRoom[]) => {
  const groups = new Map<string, string[]>();
  for (const r of rooms) {
    const bathroom = getRoomFacts(r.airbnbUrl)?.bathroom;
    if (bathroom) groups.set(bathroom, [...(groups.get(bathroom) ?? []), r.name]);
  }
  return groups;
};

/** Only places the host has timed; the rest are named without a number. */
const placesList = (places: AreaPlace[]) =>
  `<ul>${places
    .map((p) =>
      p.driveMinutes != null && p.driveMinutes > 0
        ? `<li>${esc(p.name)}: about ${p.driveMinutes} minutes by car</li>`
        : `<li>${esc(p.name)}</li>`,
    )
    .join("")}</ul>`;

const anyTimed = (places: AreaPlace[]) => places.some((p) => p.driveMinutes != null && p.driveMinutes > 0);

/** The rooms a guide points to: a card each, linked to the room's own page. */
const roomCards = (origin: string, rooms: PageRoom[], text: PageText) => {
  const { t, lang } = text;
  return rooms
    .map((room) => {
      const facts = getRoomFacts(room.airbnbUrl);
      const kind = kindLine(facts, t);
      const range = priceRangeOf(room.price);
      const photo = photosOf(room)[0];
      const href = withLang(roomPageUrl(origin, room.name), lang);
      return [
        '<div class="card">',
        photo
          ? `<a href="${esc(href)}"><img src="${esc(photo)}" alt="${esc(room.name)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:10px" loading="lazy" /></a>`
          : "",
        `<h3><a href="${esc(href)}">${esc(room.name)}</a></h3>`,
        kind ? `<p class="kind">${esc(kind)}</p>` : "",
        facts
          ? `<p>${esc(t("{room} sleeps up to {max} · {beds}.", { room: room.name, max: facts.maxGuests, beds: facts.beds.map((b) => t(b.label)).join(", ") }))}</p>`
          : "",
        range ? `<p>${esc(priceRangeText(range))}${esc(t("/night"))}</p>` : "",
        "</div>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");
};

// The words only the guides use, in the languages they are written in. Not in
// i18n/, where a line must be in all of TiBook's languages: no guide is in
// Korean or Spanish yet, and one that is will need its own words here anyway.
interface GuideWords {
  /** The link that opens the calendar on real dates. */
  freeOn: (from: string, to: string) => string;
  faq: string;
  parkingQ: string;
  parkingA: (parking: string) => string;
  kitchenQ: string;
  kitchenA: (kitchen: string) => string;
  workQ: string;
  workAll: string;
  workSome: (rooms: string) => string;
  checkInQ: string;
  checkInA: (host: string) => string;
}
const EN: GuideWords = {
  freeOn: (from, to) => `See which rooms are free from ${from} to ${to}`,
  faq: "Questions guests ask",
  parkingQ: "Is there parking?",
  parkingA: (parking) => `Yes. ${parking}.`,
  kitchenQ: "Can I use the kitchen?",
  kitchenA: (kitchen) => `Yes. ${kitchen}.`,
  workQ: "Is there a workspace in the room?",
  workAll: "Yes. Every room on this page has a dedicated workspace and Wifi.",
  workSome: (rooms) => `Yes, in ${rooms}: a dedicated workspace and Wifi.`,
  checkInQ: "How does check-in work?",
  checkInA: (host) =>
    `Every room has self check-in. ${host} confirms check-in and check-out times with the booking, and the street address is sent once your stay is confirmed.`,
};
const ZH: GuideWords = {
  freeOn: (from, to) => `查看${from}至${to}有哪些空房`,
  faq: "常见问题",
  parkingQ: "可以停车吗？",
  parkingA: (parking) => `可以。${parking}。`,
  kitchenQ: "可以用厨房吗？",
  kitchenA: (kitchen) => `可以。${kitchen}。`,
  workQ: "房间里有办公的地方吗？",
  workAll: "有。本页的每个房间都有专用办公区和无线网络。",
  workSome: (rooms) => `有，${rooms} 有专用办公区和无线网络。`,
  checkInQ: "怎么办理入住？",
  checkInA: (host) => `每个房间都可以自助入住。${host} 会在预订时与您确认入住和退房时间；入住确认后，会把详细地址发给您。`,
};
const wordsFor = (lang: PageLang) => (lang === "zh" ? ZH : EN);

// Which rooms are free, asked of the live calendar: a link that already has
// dates in it, so a guest or their assistant sees an answer in one step, and
// the form for their own. Both land on /rooms, which reads the calendar.
const datesSection = (origin: string, text: PageText) => {
  const date = pageDate(text.lang);
  const checkIn = exampleCheckInFrom(text.today);
  const checkOut = shiftDayKey(checkIn, 2);
  const href = withLang(roomsUrl(origin), text.lang, { check_in: checkIn, check_out: checkOut });
  return [
    `<h2 id="dates">${esc(text.t("Check your dates"))}</h2>`,
    '<div class="card">',
    datesForm(`${roomsUrl(origin)}#dates`, text),
    `<p><a href="${esc(href)}">${esc(wordsFor(text.lang).freeOn(date(checkIn), date(checkOut)))}</a></p>`,
    "</div>",
  ].join("\n");
};

// The deadline as a date and a time, for a check-in a month away, the same
// example the room pages use; the rule it comes from follows it.
const cancellationSection = (house: PageHouse, text: PageText) => {
  const { t } = text;
  if (house.fullRefundDays == null || house.halfRefundDays == null) return "";
  const date = pageDate(text.lang);
  const checkIn = exampleCheckInFrom(text.today);
  const deadlines = deadlinesFor(house, checkIn, text.today)!;
  return [
    `<h2>${esc(t("Cancellation"))}</h2>`,
    `<p><strong>${esc(cancellationHeadline(house.fullRefundDays, t))}</strong></p>`,
    `<p>${esc(t("For a check-in on {date}:", { date: date(checkIn) }))} ${esc(cancellationDeadlineLines(deadlines, house.halfRefundDays, date, t).join(text.lang === "zh" ? "" : " "))}</p>`,
    `<p>${esc(cancellationTiers(house.fullRefundDays, house.halfRefundDays, t))}</p>`,
  ].join("\n");
};

/** The questions and answers, once, for the page and for its FAQPage data. */
const faqOf = (rooms: PageRoom[], house: PageHouse, { lang, t }: PageText): { q: string; a: string }[] => {
  const w = wordsFor(lang);
  const withDesk = rooms.filter((r) => hasHighlight(r, "Dedicated workspace"));
  return [
    { q: w.parkingQ, a: w.parkingA(t(houseParking)) },
    { q: w.kitchenQ, a: w.kitchenA(t(houseKitchen)) },
    ...(withDesk.length > 0
      ? [{ q: w.workQ, a: withDesk.length === rooms.length ? w.workAll : w.workSome(listOf(lang, withDesk.map((r) => r.name))) }]
      : []),
    { q: w.checkInQ, a: w.checkInA(house.hostFirstName) },
  ];
};

// The page and its rooms in schema.org terms: a WebPage about the house, the
// house with the offers for the rooms the page lists, and each room by the
// same @id its own page uses, so a reader joins the two.
const guideJsonLd = (
  origin: string,
  key: GuideKey,
  lang: PageLang,
  { title, description, rooms }: Pick<Guide, "title" | "description" | "rooms">,
  house: PageHouse,
  allRooms: PageRoom[],
  faq: ReturnType<typeof faqOf>,
) => {
  const url = guideHref(origin, key, lang);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#page`,
        url,
        name: title,
        description,
        inLanguage: PAGE_LANG_TAGS[lang],
        about: { "@id": `${origin}/book#house` },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: rooms.map((r, i) => ({ "@type": "ListItem", position: i + 1, item: { "@id": `${roomPageUrl(origin, r.name)}#room` } })),
        },
      },
      {
        ...houseNode(origin, house, allRooms),
        containsPlace: rooms.map((r) => {
          const facts = getRoomFacts(r.airbnbUrl);
          return {
            "@type": "HotelRoom",
            "@id": `${roomPageUrl(origin, r.name)}#room`,
            name: r.name,
            url: roomPageUrl(origin, r.name),
            ...(facts
              ? {
                  description: plain(`${facts.privacy}. ${facts.bathroom}.`),
                  occupancy: { "@type": "QuantitativeValue", maxValue: facts.maxGuests },
                  bed: facts.beds.map((b) => b.label).join(", "),
                  amenityFeature: [
                    { "@type": "LocationFeatureSpecification", name: "Private bathroom", value: bathroomTypeOf(facts) === "private" },
                    { "@type": "LocationFeatureSpecification", name: "Dedicated workspace", value: facts.highlights.includes("Dedicated workspace") },
                    { "@type": "LocationFeatureSpecification", name: houseParking, value: true },
                    { "@type": "LocationFeatureSpecification", name: houseKitchen, value: true },
                  ],
                }
              : {}),
          };
        }),
        makesOffer: rooms.map((r) => offerOf(origin, r, house)).filter(Boolean),
        potentialAction: {
          "@type": "ReserveAction",
          description: "Ask to book. A room still free is booked straight away, and the confirmation is texted to the guest.",
          target: [
            { "@type": "EntryPoint", urlTemplate: `${origin}/book`, name: "TiBook" },
            { "@type": "EntryPoint", urlTemplate: connectorUrl(origin), httpMethod: "POST", contentType: "application/json", name: "TiBook connector for AI assistants (MCP)" },
          ],
        },
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        url,
        inLanguage: PAGE_LANG_TAGS[lang],
        mainEntity: faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
      },
    ],
  };
};

// ── The pages ────────────────────────────────────────────────────────────────

export interface GuidePageInput {
  origin: string;
  house: PageHouse;
  /** Every active room; each guide picks the ones that fit its guest. */
  rooms: PageRoom[];
  text: PageText;
  /** The house rules as TiBook shows them to a stranger (scrubbed), or null. */
  houseRules?: string | null;
}

/** The languages a guide is written in; any other asks for its first. */
export const guideLangOf = (key: GuideKey, asked: PageLang): PageLang => guideLang(key, asked) as PageLang;

/** What one guide says of its own; page() adds what every guide has. */
interface Guide {
  title: string;
  heading: string;
  description: string;
  /** The rooms that fit this guest. */
  rooms: PageRoom[];
  body: string[];
}

const bookButton = (origin: string, t: PageText["t"]) =>
  `<p><a class="btn" href="${esc(`${origin}/book`)}">${esc(t("Ask to book on TiBook"))}</a></p>`;

const page = (key: GuideKey, input: GuidePageInput, build: Guide) => {
  const origin = cleanOrigin(input.origin);
  const { text } = input;
  const faq = faqOf(build.rooms, input.house, text);
  return shell({
    origin,
    text,
    title: `${build.title} · TT House · TiBook`,
    description: build.description,
    canonicalPath: guidePage(key).path,
    dated: false,
    langs: [...guidePage(key).langs] as PageLang[],
    data: guideJsonLd(origin, key, text.lang, build, input.house, input.rooms, faq),
    body: [
      `<h1>${esc(build.heading)}</h1>`,
      trustSection(text),
      ...build.body,
      datesSection(origin, text),
      cancellationSection(input.house, text),
      bookButton(origin, text.t),
      `<h2>${esc(wordsFor(text.lang).faq)}</h2>`,
      ...faq.map(({ q, a }) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`),
      guidesSection(origin, text, key),
      agentsSection(origin, text),
    ]
      .filter(Boolean)
      .join("\n"),
  });
};

/**
 * /milpitas-private-room-private-bathroom, in English and Chinese: the guest
 * who wants a room of their own with a bathroom of their own, and to book it
 * with the host rather than through a platform.
 */
export const renderPrivateBathroomGuide = (input: GuidePageInput) => {
  const origin = cleanOrigin(input.origin);
  const { house, text } = input;
  const { t, lang } = text;
  const own = input.rooms.filter(ownBathroom);
  // A house redone with no room of its own bathroom still gets an honest page:
  // every room is private, and the bathrooms are shared.
  const rooms = own.length > 0 ? own : input.rooms;
  const names = listOf(lang, rooms.map((r) => r.name));
  const span = spanOf(rooms);
  const allDesk = rooms.length > 0 && rooms.every((r) => hasHighlight(r, "Dedicated workspace"));
  const allWifi = rooms.length > 0 && rooms.every((r) => hasHighlight(r, "Wifi"));

  const title = t("Private room with a private bathroom in Milpitas");
  const description = [
    t("Private rooms with their own bathroom and a smart toilet in Milpitas, Silicon Valley"),
    names,
    span ? `${priceRangeText(span)}${t("/night")}` : "",
    t("Book direct with {host} on TiBook", { host: house.hostFirstName }),
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `<p>${esc(t("TT House is a house in {city}, in Silicon Valley, where the host lives. Every room is a private room with a lock on the door.", { city: HOUSE_CITY }))} ${
      own.length > 0
        ? esc(t("{rooms} each have their own bathroom, attached to the room.", { rooms: names }))
        : esc(t("Right now the bathrooms are shared."))
    }</p>`,
    `<h2>${esc(t("The bathroom"))}</h2>`,
    // One line per kind of bathroom, not per room: King, Queen and Cute have
    // the same one, and the same sentence three times reads as filler.
    `<ul>${[...bathroomGroups(rooms)]
      .map(([bathroom, names]) => `<li>${esc(t("{room}: {text}", { room: listOf(lang, names), text: plain(t(bathroom)) }))}</li>`)
      .join("")}</ul>`,
    `<h2>${esc(t("In these rooms and the house"))}</h2>`,
    `<ul>${[allDesk ? "Dedicated workspace" : "", allWifi ? "Wifi" : "", houseParking, houseKitchen, houseBathrooms]
      .filter(Boolean)
      .map((h) => `<li>${esc(t(h))}</li>`)
      .join("")}</ul>`,
    `<h2>${esc(t("Book direct"))}</h2>`,
    `<p>${esc(
      t("TiBook is the house's own booking page. You see which nights are free and pick yours; if the room is free, it's booked for you straight away and {host} texts you the confirmation.", {
        host: house.hostFirstName,
      }),
    )}</p>`,
    span
      ? `<p>${esc(t("These rooms are {range} a night. Tell {name} your dates and you'll find a price that works for you both.", { range: priceRangeText(span), name: house.hostFirstName }))}</p>`
      : "",
    roomCards(origin, rooms, text),
  ];

  const heading = t("A private room with its own bathroom in Milpitas");
  return page("privateBathroom", input, { title, heading, description, rooms, body });
};

/**
 * /near-great-mall-milpitas-bart, in English: the guest planning around the
 * Great Mall, the BART and VTA station, Levi's Stadium or the airport.
 */
export const renderGreatMallGuide = (input: GuidePageInput) => {
  const origin = cleanOrigin(input.origin);
  const { house, text, rooms } = input;
  const { t } = text;
  const span = spanOf(rooms);
  const title = "Private room in Milpitas near the Great Mall and Milpitas BART";
  const description = [
    `Private rooms in ${HOUSE_CITY}, near the Great Mall and the Milpitas BART and VTA station`,
    "free street parking",
    span ? `${priceRangeText(span)}/night` : "",
    `book direct with ${house.hostFirstName} on TiBook`,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `<p>${esc(
      `TT House is a house in ${HOUSE_CITY}, in Silicon Valley, where the host lives. Every room is a private room with a lock on the door. The street address is sent once ${house.hostFirstName} confirms your stay.`,
    )}</p>`,
    "<h2>Getting around</h2>",
    placesList(NEAR_THE_HOUSE),
    anyTimed(NEAR_THE_HOUSE)
      ? `<p>${esc(`Drive times from the house, as ${house.hostFirstName} has measured them. Traffic at rush hour can add to them.`)}</p>`
      : `<p>${esc(`${house.hostFirstName} can tell you how to get anywhere on this list from the house; ask when you send your request.`)}</p>`,
    `<p>${esc(t(houseParking))}.</p>`,
    span
      ? `<p>${esc(`The rooms are ${priceRangeText(span)} a night. Tell ${house.hostFirstName} your dates and you'll find a price that works for you both.`)}</p>`
      : "",
    "<h2>The rooms</h2>",
    roomCards(origin, rooms, text),
  ];

  const heading = `A private room in ${HOUSE_CITY}, near the Great Mall and Milpitas BART`;
  return page("greatMall", input, { title, heading, description, rooms, body });
};

/**
 * /engineers-nurses-silicon-valley, in English: the guest working in Silicon
 * Valley for the week, or for months, who needs a desk, a kitchen and a quiet
 * house, and to know how far it is to work.
 */
export const renderWorkStaysGuide = (input: GuidePageInput) => {
  const origin = cleanOrigin(input.origin);
  const { house, text, rooms } = input;
  const host = house.hostFirstName;
  const span = spanOf(rooms);
  const withDesk = rooms.filter((r) => hasHighlight(r, "Dedicated workspace"));
  const deskNames = listOf("en", withDesk.map((r) => r.name));
  const rules = input.houseRules?.trim() || "";

  const title = "Private room for engineers and nurses working in Silicon Valley";
  const description = [
    `Weekday and long stays in a private room in ${HOUSE_CITY}`,
    withDesk.length > 0 ? "a desk in the room" : "",
    "shared kitchen",
    "free street parking",
    TECH_COMPANIES.typicalDriveMinutes ? `${listOf("en", TECH_COMPANIES.names)} ${techDrive()}` : "",
    span ? `${priceRangeText(span)}/night` : "",
    `book direct with ${host} on TiBook`,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `<p>${esc(
      `Weekday stays and longer stays at TT House in ${HOUSE_CITY}: your own room with a lock on the door, a shared kitchen, free street parking, and a host who lives in the house.`,
    )}</p>`,
    "<h2>Work from your room</h2>",
    withDesk.length > 0
      ? `<p>${esc(
          withDesk.length === rooms.length
            ? "Every room has a dedicated workspace and Wifi."
            : `${deskNames} ${withDesk.length === 1 ? "has" : "each have"} a dedicated workspace and Wifi.`,
        )}</p>`
      : "<p>Every room has Wifi.</p>",
    `<h2>${HOUSE_LAUNDRY ? "Kitchen and laundry" : "Kitchen"}</h2>`,
    `<ul><li>${esc(houseKitchen)}</li>${HOUSE_LAUNDRY ? `<li>${esc(HOUSE_LAUNDRY)}</li>` : ""}</ul>`,
    "<h2>Getting to work</h2>",
    placesList(WORK_PLACES).replace(
      "</ul>",
      TECH_COMPANIES.names.length > 0
        ? `<li>${esc(
            [listOf("en", TECH_COMPANIES.names), techDrive()].filter(Boolean).join(": "),
          )}</li></ul>`
        : "</ul>",
    ),
    `<p>${esc(
      [
        anyTimed(WORK_PLACES) || TECH_COMPANIES.typicalDriveMinutes
          ? `Drive times are the ones ${host} gives guests. Traffic at rush hour can add to them.`
          : "",
        WORK_PLACES.some((p) => !p.driveMinutes) || !TECH_COMPANIES.typicalDriveMinutes
          ? `Tell ${host} where you work and you'll hear how long the drive is.`
          : `Working somewhere else? Tell ${host} where, and you'll hear how long the drive is.`,
      ]
        .filter(Boolean)
        .join(" "),
    )}</p>`,
    `<p>${esc(houseParking)}.</p>`,
    "<h2>Longer stays</h2>",
    `<p>${esc(
      span
        ? `Stay the week, or a month and more. The rooms are ${priceRangeText(span)} a night; tell ${host} your dates and you'll find a price for the whole stay that works for you both.`
        : `Stay the week, or a month and more. Tell ${host} your dates and you'll find a price for the whole stay that works for you both.`,
    )}</p>`,
    rules ? `<h2>House rules</h2>\n<p style="white-space:pre-line">${esc(rules)}</p>` : "",
    "<h2>The rooms</h2>",
    roomCards(origin, rooms, text),
  ];

  const heading = "A private room for engineers and nurses working in Silicon Valley";
  return page("workStays", input, { title, heading, description, rooms, body });
};

/**
 * /near-samsung-cisco-nvidia-milpitas, in English: the guest working at one of
 * the three, who searches by the company's name (Anh-Tuan, 2026-12-29).
 */
const NAMED_COMPANIES = ["Samsung", "Cisco", "Nvidia"];

export const renderTechCompaniesGuide = (input: GuidePageInput) => {
  const origin = cleanOrigin(input.origin);
  const { house, text, rooms } = input;
  const { t } = text;
  const host = house.hostFirstName;
  const span = spanOf(rooms);
  // Only a company the host has given a drive for is given one: he named
  // Samsung and Nvidia (Dec 18) and has not said Cisco. Add a name to
  // TECH_COMPANIES once he has, and it moves up to the timed line by itself.
  const timed = NAMED_COMPANIES.filter((c) => techDrive() && TECH_COMPANIES.names.includes(c));
  const untimed = NAMED_COMPANIES.filter((c) => !timed.includes(c));

  const title = "Private room near Samsung, Cisco and Nvidia in Milpitas";
  const description = [
    `Private room in ${HOUSE_CITY} for work at Samsung, Cisco or Nvidia`,
    rooms.length > 0 && rooms.every((r) => hasHighlight(r, "Dedicated workspace")) ? "a desk in every room" : "",
    "free street parking",
    span ? `${priceRangeText(span)}/night` : "",
    `book direct with ${host} on TiBook`,
  ]
    .filter(Boolean)
    .join(" · ");

  const body = [
    `<p>${esc(
      `TT House is a house in ${HOUSE_CITY}, in Silicon Valley, where the host lives. Every room is a private room with a lock on the door.`,
    )}</p>`,
    "<h2>Getting to work</h2>",
    `<ul>${[
      timed.length > 0 ? `${listOf("en", timed)}: ${techDrive()}` : "",
      untimed.length > 0 ? `${listOf("en", untimed)}: tell ${host} which building, and you'll hear how long the drive is` : "",
    ]
      .filter(Boolean)
      .map((l) => `<li>${esc(l)}</li>`)
      .join("")}</ul>`,
    timed.length > 0 ? `<p>${esc(`Drive times are the ones ${host} gives guests. Traffic at rush hour can add to them.`)}</p>` : "",
    `<p>${esc(t(houseParking))}.</p>`,
    span
      ? `<p>${esc(`The rooms are ${priceRangeText(span)} a night. Tell ${host} your dates and you'll find a price that works for you both.`)}</p>`
      : "",
    "<h2>The rooms</h2>",
    roomCards(origin, rooms, text),
  ];

  return page("techCompanies", input, { title, heading: title, description, rooms, body });
};

// The Chinese names of the places the host timed (NEAR_THE_HOUSE). One with no
// Chinese name here shows under its English one, never dropped.
const ZH_PLACES: Record<string, string> = {
  "Milpitas BART and VTA light rail station": "Milpitas BART 和 VTA 轻轨站",
  "Levi's Stadium": "Levi's 体育场",
  "San José airport (SJC)": "圣何塞机场（SJC）",
};

/**
 * /zh/milpitas-minsu, in Chinese: the guest searching for a 民宿, a room in a
 * host's own house (Anh-Tuan, 2026-12-29). The private-bathroom page is also in
 * Chinese but says 私人房间 and 住宿, and a search for 民宿 or 独立卫浴 is
 * another search. Written in Chinese here, as the English guides are in
 * English, because it exists in no other language.
 */
export const renderMinsuGuide = (input: GuidePageInput) => {
  const origin = cleanOrigin(input.origin);
  const { house, text } = input;
  const { t, lang } = text;
  const host = house.hostFirstName;
  // The heading promises a bathroom of one's own, so the rooms, and the price
  // beside that promise, are the ones that have it. The others are named after.
  const own = input.rooms.filter(ownBathroom);
  const rooms = own.length > 0 ? own : input.rooms;
  const others = input.rooms.filter((r) => !rooms.includes(r));
  const names = listOf(lang, rooms.map((r) => r.name));
  const span = spanOf(rooms);
  const otherSpan = spanOf(others);

  const title = "Milpitas 民宿 · 独立卫浴 · 硅谷安静房间";
  const description = `硅谷 Milpitas 民宿，房东就住在这里。${own.length > 0 ? `${names} 带独立卫浴` : "独立房间"}${span ? `，每晚 ${priceRangeText(span)}` : ""}。在 TiBook 上直接向 ${host} 预订，不收平台费。`;

  const drives = [
    ...NEAR_THE_HOUSE.map((p) => `${ZH_PLACES[p.name] ?? p.name}${p.driveMinutes ? `：开车约${p.driveMinutes}分钟` : ""}`),
    ...(TECH_COMPANIES.typicalDriveMinutes
      ? [`${listOf(lang, TECH_COMPANIES.names)}：开车通常${TECH_COMPANIES.typicalDriveMinutes.join("到")}分钟`]
      : []),
  ];

  const body = [
    `<p>${esc(t("TT House is a house in {city}, in Silicon Valley, where the host lives. Every room is a private room with a lock on the door.", { city: HOUSE_CITY }))}${
      own.length > 0 ? esc(t("{rooms} each have their own bathroom, attached to the room.", { rooms: names })) : esc(t("Right now the bathrooms are shared."))
    }</p>`,
    span ? `<p>${esc(t("These rooms are {range} a night. Tell {name} your dates and you'll find a price that works for you both.", { range: priceRangeText(span), name: host }))}</p>` : "",
    `<h2>${own.length > 0 ? "带独立卫浴的房间" : "房间"}</h2>`,
    roomCards(origin, rooms, text),
    others.length > 0
      ? `<p>${esc(`${listOf(lang, others.map((r) => r.name))} 共用卫生间${otherSpan ? `，每晚 ${priceRangeText(otherSpan)}` : ""}。`)}<a href="${esc(withLang(roomsUrl(origin), lang))}">查看所有房间</a></p>`
      : "",
    "<h2>开车去附近</h2>",
    `<ul>${drives.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>`,
    `<p>${esc(`以上车程由 ${host} 提供，高峰时段可能更久。`)}</p>`,
  ];

  return page("minsu", input, { title, heading: title, description, rooms, body });
};

const GUIDES: Record<GuideKey, (input: GuidePageInput) => string> = {
  privateBathroom: renderPrivateBathroomGuide,
  greatMall: renderGreatMallGuide,
  workStays: renderWorkStaysGuide,
  techCompanies: renderTechCompaniesGuide,
  minsu: renderMinsuGuide,
};

export const renderGuide = (key: GuideKey, input: GuidePageInput) => GUIDES[key](input);
