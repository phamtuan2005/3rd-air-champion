// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/roomFactsData.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { roomType } from "./types/roomType";

// What a guest wants to know before choosing a room: how many people fit, what
// the bathroom is, how private the space really is — and the rest of the
// pictures. All of it already exists on the room's AirBnB listing — the page
// behind the ↗ on the room card — but a guest who taps a photo in TiBook
// should not have to leave for it.
//
// Keyed by AirBnB LISTING ID, deliberately:
//   - `roomCode` is the door code ("1224#"), not an identifier. It is a secret
//     that must never reach the guest, and it is not even unique — Chill and
//     ChillChill both carry "0205#".
//   - `name` is renameable, and has been renamed.
//   - the listing id is stable, unique per room, and is the very page these
//     facts were read off, so the key names its own source.
//
// Transcribed by hand from each listing. If a listing changes, this does not
// notice — so keep the wording factual and re-check it when a room is redone.
//
// The rooms are NOT variations on one template, and the differences are the
// ones a guest cares about most: Chill and Cozy share a bathroom rather than
// having their own, and the air is not the same everywhere: King, Queen and
// Cute have a mini split each, Chill and Cozy are on central air (house,
// 2026-12-06). Copying one
// room's list onto another would promise things the house cannot deliver,
// which a guest finds out at 11pm.
//
// The kitchen is the one exception: it is the same on all five. This read
// "King is the only room with kitchen access" until the house said otherwise
// — see `houseKitchen` below.
//
// The facts themselves live in this file, apart from roomFacts.ts, because
// the backend copies them (scripts/sync-cleaning-rule.js) for the TiBook
// connector that AI assistants book through. roomFacts.ts pulls in TiBook's
// language context, which the backend cannot load; keeping this file free of
// it is what lets an assistant and the room card read ONE list of facts. A
// copy kept by hand would drift, and an assistant telling a Cozy guest to find
// a mini split remote is the 11pm surprise described above.

// What the bed actually is, kept apart from how it is written, so each bed can
// carry its own picture. A guest skimming five rooms on a phone reads the
// shapes before the words.
export type bedKind = "queen" | "double" | "sofa";

export interface bedEntry {
  kind: bedKind;
  label: string;
}

export interface roomFacts {
  // Airbnb's own ceiling for the listing ("3 guests maximum"), not a bed count.
  maxGuests: number;
  beds: bedEntry[];
  // Whether it is private or shared is stated first, because that is the
  // question, and a guest who assumes wrong has a bad night.
  //
  // The warm seat and the bidet sit behind an em dash because they are parts
  // of the smart toilet rather than two more fixtures standing beside it — and
  // the dash is tied to "toilet" with a \u00a0 because without it the
  // line wraps on a phone and strands the dash at the start of the second
  // line, where it reads as a typo nobody put there. Measured in the gallery
  // on an iPhone 13, which is where it wrapped.
  //
  // Written as an escape, not typed as a real non-breaking space, so it is
  // VISIBLE in the source. An invisible one gets deleted by the next person
  // tidying up and takes the reason with it.
  bathroom: string;
  // Said plainly, because "private" on a listing can mean either a private room
  // in a shared house or a whole place, and the difference is the thing a guest
  // is actually asking about.
  privacy: string;
  // The handful worth showing on a phone, and only what THIS listing offers.
  // The full list stays on the listing, one tap away on the same card.
  highlights: string[];
  // Exactly TWO, and in this order: where you'll sleep, then the bathroom.
  // The house decided a guest choosing a room needs those two answers and not
  // a tour — the galleries used to run to 28-31 pictures each, most of them
  // the same garden and hallway repeated per room. `housePhotos` below adds
  // the three shared shots, so a gallery is five pictures and 13 files cover
  // the whole house.
  //
  // Hot-linked from AirBnB's own CDN. Self-hosting was measured and rejected:
  // not for size (the whole set was 12.3 MB as AVIF) but because it turns a
  // photo swap into a code change. Uploaded through TiMag they stay the host's
  // to replace in a minute; committed to this repo they need an engineer, a
  // review and a deploy, and the binaries sit in git history for good.
  //
  // What that costs instead: TiBook leans on a0.muscache.com staying up, and a
  // URL here dies the moment that photo is removed from its listing — which
  // now matters MORE, not less, with only two per room. One deletion and a
  // room is down to a single picture, so re-check these when a room is redone.
  //
  // ?im_w=1200 asks the CDN for a phone-sized copy instead of the original.
  photos: string[];
}

const listingId = (airbnbUrl?: string) => {
  if (!airbnbUrl) return undefined;
  return airbnbUrl.match(/\/rooms\/(\d+)/)?.[1];
};

// The house itself, shown at the end of EVERY room's gallery. These three are
// shared on purpose: the front, the garden and the hallway are the same
// whichever room a guest books, and five near-identical copies of them was the
// bulk of what made the galleries long. Two pictures of the room, then three of
// the house — five in total, and a guest can see all of it without paging.
//
// Which listing each came off is incidental; they are pictures of the house,
// not of that room.
// True of the house, not of any one room, so it is written once and shown on
// every room rather than copied into five entries that could drift apart.
//
// This USED TO CONTRADICT the AirBnB listings, which marked the kitchen
// "Unavailable" on every room but King while the house said otherwise. The
// house was the authority on its own kitchen and the listings were the stale
// side, exactly as they were about the smart toilets below.
//
// CORRECTED on the listings 2026-09-09, Anh-Tuan adding the kitchen to all
// five. Kept as a note rather than deleted because the reason it mattered is
// worth keeping: kitchen is a SEARCH FILTER on AirBnB, so the four rooms that
// said "Unavailable" were not ranked low for anyone filtering on a kitchen —
// they were excluded from those results entirely. An amenity left unticked is
// invisibility, not a lower position.
export const houseKitchen = "Shared kitchen, open to every guest in the house";

// Parking is the first practical question a guest arriving by car asks. Until
// this line it was answered only by a chip among each room's highlights, in
// the listing's own words, easy to miss in the row beside Wifi and Heating. This is the same on
// all five rooms, so written once like the kitchen above.
//
// The chips were LEFT in, and all five now say "Free street parking". Queen's
// and Cozy's said "Free parking on premises", transcribed off their AirBnB
// listings, and disagreed with this line until the house corrected them
// (2026-09-25): the parking is on the street for every room. The listings
// were the stale side, as they were about the kitchen and the smart toilets —
// if those two listings still say "on premises", it is the listings that need
// changing, not this.
//
// Shown with its own sign in the gallery rather than as another grey line: the
// house wanted it caught at a glance by a guest skimming the room, not found
// on a second read.
//
// STREET parking, said on purpose. TiMag has a "Parking" fee preset for stays
// that are charged for a space; this line is about the free kerbside parking
// outside, not a promise that every car parks for nothing.
//
// ONE line on a 360px phone, measured in the gallery with the car icon beside
// it. It first read "Free, easy street parking right outside, in a quiet and
// safe neighbourhood", which took three lines on a phone — the longest thing
// in the room's facts, and a paragraph where a glance was wanted.
//
// FREE and SAFE lead, on the house's instruction: those are the two things a
// guest arriving by car is weighing, so they are the first two words a glance
// lands on. "Safe" briefly went missing — cut down to "Free street parking
// right outside" for length — and the house asked for it back ahead of
// "right", which was the word given up to make room. Measured: "Free, safe
// street parking right outside" wraps at 360px and 390px; this does not.
// Re-measure if you add anything back.
export const houseParking = "Free, safe street parking outside";

// The bathroom fact the AirBnB titles sell the house on, said at house level
// on the host's instruction.
//
// SETTLED 2026-08-26: every bathroom in the house has a smart toilet, Anh-Tuan
// confirming. This line and the room entries disagreed when it was written —
// Chill's and Cozy's shared bathroom was transcribed with a bidet and no smart
// toilet — and the ROOM ENTRIES were the stale side. They now say so too, so
// the first screen and a room's own gallery no longer contradict each other.
//
// The warm seat went the same way and had the same lag. It was added to this
// house-level line first, so for a while the first screen named it and not one
// room entry did — a guest who tapped a photo to check saw it disappear. All
// five now name it, after "smart toilet" and behind an em dash, because the
// warm seat and the bidet are parts of the toilet rather than two more
// fixtures standing beside it in a list.
//
// Cute's entry already carried the fact as "a heated smart toilet", which is
// the same thing said so vaguely a guest could read it as heated water, or a
// heated room. It says warm seat like the other four now; nothing about that
// bathroom changed.
//
// The house is the authority on its own bathrooms, exactly as it is on its own
// kitchen ([[project-shared-kitchen]]). The transcriptions came off AirBnB
// listings, which is why they lag the house.
//
// The scope is still said out loud — "all bathrooms" rather than left to be
// implied — because this is the house-level line and a guest reads it before
// they have picked a room at all.
//
// "built-in" stood here until the warm seat was added, and its absence is NOT
// an oversight to be tidied back in. The seat is the thing guests ask about,
// and the line cannot hold both — see the budget below. The bidet still reads
// as part of the toilet from sitting directly after it. If you want
// "built-in" back, something else has to go.
//
// 45 characters, and the budget IS 45 — this line has NO slack left. The
// budget is the text width in this strip at 360px: the type is 14.4px
// (text-xs through the 1.2 tibook-type scale, NOT 12px), and the droplet, its
// gap and px-4 spend ~60px of the 360 before a letter is drawn. Measure it,
// do not estimate it, and measure again if the icon or the padding changes.
export const houseBathrooms = "Smart toilet, warm seat, bidet, all bathrooms";

// How to get warm air, the house's instruction for the cold season (2026-12-06).
// The house rules carry the same line under "Cold season (November–March)";
// it is here as well so TT answers it when a guest asks about heat or the
// cold, instead of a bare "every room has heating" that leaves them guessing
// at the remote.
//
// The rooms are named because the air differs (house, 2026-12-06): King,
// Queen and Cute have a mini split on one shared outdoor unit, Chill and Cozy
// are on central air. This first read "if your room has a mini split", because
// the listings said Cozy had no air conditioning and Cute had central — both
// listings were wrong, as they have been about the kitchen and the parking.
export const houseWarmAir = "King, Queen and Cute: set the mini split to Heat mode at 79–80°F for warm air. Chill and Cozy have central air.";

const housePhotos = [
  // The front of the house, from the street, in daylight — the Cute listing's
  // "Exterior image 9". The shot that stood here (98a07cfc…, King listing) was
  // taken off AirBnB and its URL went 404, so every room's gallery showed a
  // blank third picture (found 2026-10-12). The same view at night (King's
  // "Exterior image 1") was tried first; a daytime one was asked for instead.
  // A photo removed on AirBnB breaks here too: if one goes blank, check its
  // URL before anything else.
  "https://a0.muscache.com/im/pictures/hosting/Hosting-1144526275550691711/original/9383c8f5-27cf-4def-bf67-12685dbf6038.jpeg?im_w=1200",
  // The back garden and its covered patio.
  "https://a0.muscache.com/im/pictures/hosting/Hosting-1144526275550691711/original/fc9ba443-bae5-4060-8556-4845ad5268b6.jpeg?im_w=1200",
  // The hallway a guest walks in through.
  "https://a0.muscache.com/im/pictures/hosting/Hosting-1586635483950294231/original/a3082240-c07c-483d-a8d9-407df1b9fced.jpeg?im_w=1200",
];

const factsByListing: Record<string, roomFacts> = {
  // King — https://www.airbnb.com/rooms/1586635483950294231
  "1586635483950294231": {
    maxGuests: 3,
    beds: [
      { kind: "queen", label: "1 queen bed" },
      { kind: "sofa", label: "1 sofa bed" },
    ],
    bathroom: "Private attached bathroom, with a smart toilet\u00a0— warm seat and built-in bidet",
    privacy: "Your own room, with a lock on the door",
    highlights: [
      "Wifi",
      "Air conditioning",
      "Heating",
      // A wall heater in every room but Cozy (house, 2026-12-20). On top of the
      // mini split or central air, so "Heating" stays: Cozy has that too.
      "Modern Wall Heater",
      "Dedicated workspace",
      // Every room has a TV now (house, 2026-10-16); King and Queen have the
      // big ones. Sized, because the size is what tells them apart.
      "65-inch QLED AI smart TV",
      // No "Kitchen" chip: the shared kitchen is now a line of its own on every
      // room, and saying it twice on this one is the repetition just taken out
      // of Chill's and Cozy's bathrooms.
      "Mini fridge",
      // Every room but Cozy has a microwave (house, 2026-12-06). King and Cute
      // were transcribed without one, so TiBook's "is there a microwave?"
      // answer named only Queen and Chill.
      "Microwave",
      "Free street parking",
      "Self check-in",
    ],
    photos: [
      // Where you'll sleep.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1586635483950294231/original/a2700f0b-667a-4ef2-bc93-5bb2123dd5f1.jpeg?im_w=1200",
      // The bathroom, so nobody has to guess what they are getting.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1586635483950294231/original/0639beb3-8e36-4bc1-a6a4-ed91857a20b9.jpeg?im_w=1200",
    ],
  },

  // Queen — https://www.airbnb.com/rooms/1591510685354579225
  "1591510685354579225": {
    maxGuests: 3,
    beds: [
      { kind: "queen", label: "1 queen bed" },
      { kind: "sofa", label: "1 sofa bed" },
    ],
    bathroom: "Private attached bathroom, with a smart toilet\u00a0— warm seat and built-in bidet",
    // The balcony is this room's own — it is the reason a guest picks Queen
    // over King, so it belongs next to the privacy, not buried in a chip.
    privacy: "Your own room and private balcony, with a lock on the door",
    highlights: [
      "Wifi",
      "Air conditioning",
      "Heating",
      "Modern Wall Heater",
      "Dedicated workspace",
      "65-inch QLED AI smart TV",
      "Mini fridge",
      "Microwave",
      // Street parking, like every other room — see `houseParking`. This read
      // "Free parking on premises", off the listing, until the house
      // corrected it.
      "Free street parking",
      "Self check-in",
    ],
    photos: [
      // Where you'll sleep.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1591510685354579225/original/4bac8d30-2e80-4a79-9472-410e6bc84690.jpeg?im_w=1200",
      // The bathroom, so nobody has to guess what they are getting.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1591510685354579225/original/d98a0e78-4438-4528-81f8-848984629fb5.jpeg?im_w=1200",
    ],
  },

  // Cute — https://www.airbnb.com/rooms/1144526275550691711
  "1144526275550691711": {
    maxGuests: 2,
    beds: [{ kind: "queen", label: "1 queen bed" }],
    // NO bathtub, Anh-Tuan confirming 2026-09-09. It was transcribed as having
    // one, off the listing itself -- so the listing was advertising a bath this
    // room does not have, which a guest books for and discovers at bedtime.
    // Chill and Cozy DO have one, in the bathroom they share. Do not "restore"
    // this by copying theirs across.
    bathroom: "Private attached bathroom, with a smart toilet\u00a0— warm seat and built-in bidet",
    privacy: "Your own room, with a lock on the door",
    highlights: [
      "Wifi",
      // A mini split on the shared outdoor unit, like King and Queen — not
      // central, whatever the listing says (house, 2026-12-06).
      "Air conditioning",
      "Heating",
      "Modern Wall Heater",
      "Dedicated workspace",
      "43-inch smart TV",
      "Mini fridge",
      // Every room but Cozy — see King's entry.
      "Microwave",
      "Coffee maker",
      "Backyard",
      "Free street parking",
      "Self check-in",
    ],
    photos: [
      // Where you'll sleep.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1144526275550691711/original/abce9db1-df7e-4a52-8ecf-87ed350f35b2.jpeg?im_w=1200",
      // The bathroom, so nobody has to guess what they are getting.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1144526275550691711/original/93ad7680-b6aa-4513-b17e-6ffd5795a34e.jpeg?im_w=1200",
    ],
  },

  // Chill — https://www.airbnb.com/rooms/1400962263132112124
  "1400962263132112124": {
    maxGuests: 2,
    beds: [{ kind: "queen", label: "1 queen bed" }],
    // Shared, and said so. Guessing wrong about this is the single worst
    // surprise a guest can arrive to.
    bathroom: "Shared bathroom, with a bathtub, hot water and a smart toilet\u00a0— warm seat and built-in bidet",
    privacy: "Your own room, with a lock on the door",
    highlights: [
      "Wifi",
      // Central air, not a mini split (house, 2026-12-06).
      "Central air conditioning",
      "Heating",
      "Modern Wall Heater",
      "Dedicated workspace",
      "43-inch smart TV",
      "Mini fridge",
      "Microwave",
      "Free street parking",
      "Self check-in",
    ],
    photos: [
      // Where you'll sleep.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1400962263132112124/original/97a1121e-ffc6-4994-bd8c-8af3b80a0aa9.jpeg?im_w=1200",
      // The bathroom, so nobody has to guess what they are getting.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1400962263132112124/original/02e4e973-5262-4a8d-8cd4-85586c110b92.jpeg?im_w=1200",
    ],
  },

  // Cozy — https://www.airbnb.com/rooms/1177648203505001777
  "1177648203505001777": {
    maxGuests: 1,
    // A queen, the house confirming 2027-01-01. This read "1 double bed" while
    // the AirBnB listing said queen, so a guest comparing the two was told a
    // smaller bed here. The SIZE of the bed, nothing to do with the room Queen.
    beds: [{ kind: "queen", label: "1 queen bed" }],
    bathroom: "Shared bathroom, with a bathtub, hot water and a smart toilet\u00a0— warm seat and built-in bidet",
    privacy: "Your own room, with a lock on the door",
    // Central air, like Chill (house, 2026-12-06). The listing says air
    // conditioning is unavailable; it is the listing that is wrong.
    //
    // The TV used to be in the same warning: the listing said none. Cozy has
    // a 43-inch now, the house confirming 2026-10-16. If the AirBnB listing
    // still says "TV unavailable", it is the listing that is stale, as it was
    // about the kitchen and the parking.
    //
    // No microwave either — the one room without one (house, 2026-12-06). Do
    // not copy it in from the other four.
    highlights: [
      "Wifi",
      "Central air conditioning",
      "Heating",
      "Portable fans",
      "Dedicated workspace",
      "43-inch smart TV",
      "Towels and bed linen",
      // Street parking, like every other room — see `houseParking`. This read
      // "Free parking on premises", off the listing, until the house
      // corrected it.
      "Free street parking",
      "Self check-in",
    ],
    photos: [
      // Where you'll sleep.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1177648203505001777/original/6b87e765-a704-4438-9304-a069e994535b.jpeg?im_w=1200",
      // The bathroom, so nobody has to guess what they are getting.
      "https://a0.muscache.com/im/pictures/hosting/Hosting-1177648203505001777/original/d8ece2ab-e965-4a74-a1db-35c16dc2d869.jpeg?im_w=1200",
    ],
  },
};

// Undefined for a room with no listing behind it — every caller must be happy
// to show nothing rather than a gap where facts should be.
export const getRoomFacts = (airbnbUrl?: string): roomFacts | undefined => {
  const id = listingId(airbnbUrl);
  return id ? factsByListing[id] : undefined;
};

// The ONE list of a room's pictures. The card's photo-count badge and the
// gallery both ask this, so they cannot drift apart and show a guest "12" over
// a gallery that then pages through 3.
//
// Where a room has listing photos, they REPLACE the stored one rather than
// following it. The stored photo turned out to be the listing's own first shot
// saved smaller (480x360 against 1200x900), so keeping both opened the gallery
// on a duplicate and then changed size as the guest paged on.
// What kind of room it is and whose bathroom, as short labels for software:
// the TiBook connector (backend route/assistantRoute) and the page's schema.org
// data (tibookStructuredData). People read `privacy` and `bathroom` above;
// these are for an assistant that matches the guest's words to the data.
//
// Added after Anh-Tuan, acting as a guest, asked Meta's Muse to "book the
// private room" on TiBook (2026-12) and it could not. Every room here is a
// private room, but nothing said so in those words: "private" appeared only on
// three rooms' bathroom lines and one room's balcony, and "Your own room" is
// not what a guest or an assistant searches for. It worked only once he asked
// for a room with a private bathroom. So both are said in the words a guest
// uses, and an assistant can tell the guest that every room is private and
// what really differs is the bathroom.
//
// Read off the facts rather than written per room, so a room redone with a
// different bathroom needs one edit, not two that can disagree. Unknown
// wording gives null rather than a guess: telling a guest a room is private
// when it is not is the bad night `privacy` exists to prevent.
export const roomTypeOf = (facts: roomFacts): "Private room" | null =>
  facts.privacy.startsWith("Your own room") ? "Private room" : null;

// "Shared" first, the same test TT uses (askTT, "private bathroom" /
// "shared bathroom"), so the two never sort a room differently.
//
// "private" only on a positive match, like roomTypeOf: the first version
// called anything not starting "Shared" private, so a room redone as
// "Bathroom down the hall, shared with ..." would have been sold to guests
// and assistants as having its own bathroom.
export const bathroomTypeOf = (facts: roomFacts): "private" | "shared" | null =>
  facts.bathroom.startsWith("Shared") ? "shared" : facts.bathroom.startsWith("Private") ? "private" : null;

export const getRoomPhotos = (room: roomType): string[] => {
  const listing = getRoomFacts(room.airbnbUrl)?.photos ?? [];
  const own = listing.length > 0 ? listing : (room.photos?.filter(Boolean) ?? []);
  // The room's own pictures first — the card's thumbnail is the first of these,
  // so a room must never be represented by a shot of the hallway. A room with
  // no pictures of its own gets none of the house's either: the card falls back
  // to its coloured initial rather than pretending to show the room.
  return own.length > 0 ? [...own, ...housePhotos] : [];
};
