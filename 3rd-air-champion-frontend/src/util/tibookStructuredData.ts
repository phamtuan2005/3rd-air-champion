import { roomType } from "./types/roomType";
import { hostType } from "./types/hostType";
import { bathroomTypeOf, getRoomFacts, getRoomPhotos, roomTypeOf } from "./roomFactsData";
import { priceRangeOf, priceRangeText } from "./priceRange";
import { bookingActions } from "./tibookForAgents";
import { roomPageUrl } from "./tibookSite";
import { HOUSE_AMENITIES, HOUSE_CITY, spanOf } from "./tibookRoomPage";

// TiBook described in schema.org terms, for software rather than people.
//
// AI assistants (Meta's Muse, ChatGPT and the like) now browse for their users,
// and TiBook is built for a person reading cards and tapping a calendar. An
// assistant reading it had to make out the rooms from the layout. This states
// them in the vocabulary search engines and assistants already read: the
// house, each room, who it fits, what it has, and the nightly price. Approved
// by Anh-Tuan 2026-11-24, with the TiBook connector (backend
// route/assistantRoute) as the way an assistant actually sends a request.
//
// The same rule as everywhere a stranger reads TiBook: what the room cards
// show, and nothing else. No door code (roomCode), no check-in instructions, no
// street address, and no guest's own rate — the room's own rate from
// util/priceRange is what every stranger sees.
//
// Built from the facts in English, the way the backend copy reads them, not
// through t(): this is for machines, and it should not change with whatever
// language the last guest on this device picked.

const HOUSE_NAME = "TT House";

const listOf = (names: string[]) =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

// The answer to "book the private room" at house level, before an assistant
// has looked at any one room: every room is private, and the bathroom is what
// differs (roomTypeOf says why). Named from the facts of the rooms on show,
// and said only when it is true of all of them, so a room added without facts
// or with a different kind of space cannot be swept into "every room".
const roomsInOneLine = (rooms: roomType[]) => {
  const known = rooms.flatMap((r) => {
    const facts = getRoomFacts(r.airbnbUrl);
    return facts ? [{ name: r.name, facts }] : [];
  });
  if (known.length === 0 || known.length !== rooms.length) return "";
  if (!known.every((r) => roomTypeOf(r.facts) === "Private room")) return "";
  const own = known.filter((r) => bathroomTypeOf(r.facts) === "private").map((r) => r.name);
  const shared = known.filter((r) => bathroomTypeOf(r.facts) === "shared").map((r) => r.name);
  const bath = [
    own.length ? `${listOf(own)} ${own.length === 1 ? "has its" : "have their"} own bathroom` : "",
    shared.length ? `${listOf(shared)} share${shared.length === 1 ? "s" : ""} a bathroom` : "",
  ].filter(Boolean).join("; ");
  return `Every room is a private room with a lock on the door${bath ? `: ${bath}` : ""}. `;
};

export const tibookStructuredData = (host: hostType | null, rooms: roomType[], pageUrl: string) => {
  const shown = rooms.filter((r) => r.active !== false);
  const span = spanOf(shown.map((r) => ({ name: r.name, price: r.price, airbnbUrl: r.airbnbUrl ?? "", photos: [] })));
  const feature = (name: string) => ({ "@type": "LocationFeatureSpecification", name, value: true });

  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: HOUSE_NAME,
    url: pageUrl,
    // The motto is a promise TO THE GUEST, so it is said as one (CLAUDE.md).
    description:
      `A five-room short-stay house in Silicon Valley, California, where the host lives. ` +
      `Its promise to guests: "Your comfort. Our mission." ` +
      roomsInOneLine(shown) +
      `Booking confirmed in about 4 minutes, by text; the street address is sent once a stay is confirmed.`,
    // The city and never the street — the address is the guest's once the stay
    // is confirmed. The city itself is on the room pages and the Airbnb listing.
    address: { "@type": "PostalAddress", addressLocality: HOUSE_CITY, addressRegion: "CA", addressCountry: "US" },
    areaServed: "Silicon Valley",
    amenityFeature: HOUSE_AMENITIES.map(feature),
    ...(span ? { priceRange: priceRangeText(span) } : {}),
    ...(host?.airbnbRating && host.airbnbReviewCount
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: host.airbnbRating,
            reviewCount: host.airbnbReviewCount,
            bestRating: 5,
          },
        }
      : {}),
    containsPlace: shown.map((room) => {
      const facts = getRoomFacts(room.airbnbUrl);
      const photos = getRoomPhotos(room);
      // The room's own public page (backend route/roomPagesRoute), under
      // the same @id the page uses, so a reader joins the two.
      const page = roomPageUrl(new URL(pageUrl).origin, room.name);
      return {
        "@type": "HotelRoom",
        "@id": `${page}#room`,
        name: room.name,
        url: page,
        ...(facts
          ? {
              // The room type leads, in the words a guest asks for ("the
              // private room"), and the bathroom is a feature that is true or
              // false — see roomTypeOf for the Muse booking that needed both.
              description: [roomTypeOf(facts), facts.privacy, facts.bathroom].filter(Boolean).join(". ") + ".",
              occupancy: { "@type": "QuantitativeValue", maxValue: facts.maxGuests },
              bed: facts.beds.map((b) => b.label).join(", "),
              amenityFeature: [
                { "@type": "LocationFeatureSpecification", name: "Private bathroom", value: bathroomTypeOf(facts) === "private" },
                ...facts.highlights.map(feature),
              ],
            }
          : {}),
        ...(photos.length > 0 ? { image: photos } : {}),
      };
    }),
    makesOffer: shown.flatMap((room) => {
      const range = priceRangeOf(room.price);
      if (!range) return [];
      return [
        {
          "@type": "Offer",
          itemOffered: { "@type": "HotelRoom", name: room.name },
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            priceCurrency: "USD",
            price: range.min,
            unitText: "night",
          },
          description: "The room's nightly rate; a free room is booked at it straight away. A returning guest's own rate, or a last-minute deal, can be lower.",
        },
      ];
    }),
    // On TiBook for a person, through the connector for an assistant. The
    // connector used to go unmentioned, and Muse reported that TiBook had no
    // way in for an AI agent (2026-12-13) — see tibookForAgents.
    potentialAction: bookingActions(new URL(pageUrl).origin),
  };
};

// The one <script> TiBook keeps in <head>, replaced when the rooms change.
export const STRUCTURED_DATA_ID = "tibook-structured-data";
