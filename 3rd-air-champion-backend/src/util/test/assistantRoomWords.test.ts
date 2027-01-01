import { applyPreference, readRoomWords, RoomForWords } from "../assistantRoomWords";
import { bathroomTypeOf, getRoomFacts } from "../../shared/generated/util/roomFactsData";

// The guest's words for a room, as an AI assistant passes them on. Written
// after Meta's Muse could not get from "book the private room" to a room
// (2026-12). The promise: words only ever NARROW the rooms, a contradiction
// leaves none rather than the named room, and nothing is read as a room that
// does not have what was asked for.

// The five real rooms, from their real listings, so these read the facts
// TiBook shows rather than a made-up copy. Prices only order "cheapest".
const LISTINGS: [string, string, number][] = [
  ["King", "1586635483950294231", 75],
  ["Queen", "1591510685354579225", 70],
  ["Cute", "1144526275550691711", 65],
  ["Chill", "1400962263132112124", 60],
  ["Cozy", "1177648203505001777", 55],
];
const rooms: RoomForWords[] = LISTINGS.map(([name, id, price]) => {
  const facts = getRoomFacts(`https://www.airbnb.com/rooms/${id}`)!;
  return {
    name,
    maxGuests: facts.maxGuests,
    bathroom: bathroomTypeOf(facts),
    facts: [facts.privacy, facts.bathroom, ...facts.beds.map((b) => b.label), ...facts.highlights].join(" · "),
    price,
  };
});
const names = (said: string) => readRoomWords(rooms, said).rooms.map((r) => r.name);

describe("a room named the way a guest says it", () => {
  it("finds the name inside the guest's words", () => {
    expect(names("king room")).toEqual(["King"]);
    expect(names("The Queen")).toEqual(["Queen"]);
    expect(names("king's room please")).toEqual(["King"]);
    expect(names("Room: Cozy")).toEqual(["Cozy"]);
  });

  it("keeps every room named, for the guest to choose between", () => {
    expect(names("king or queen").sort()).toEqual(["King", "Queen"]);
  });

  it("reads a king or queen BED as a bed, not as the room of that name", () => {
    // King has a queen bed; no room has a king bed.
    expect(names("a king bed")).toEqual([]);
    expect(names("king-size bed")).toEqual([]);
    // Every room has one: Cozy's was written down as a double until the house
    // corrected it (2027-01-01).
    expect(names("queen bed").sort()).toEqual(["Chill", "Cozy", "Cute", "King", "Queen"]);
    expect(names("double bed")).toEqual([]);
  });

  it("leaves no room when the name and the words disagree, rather than booking the name", () => {
    const w = readRoomWords(rooms, "Chill with a private bath");
    expect(w.rooms).toEqual([]);
    expect(w.understood).toEqual(["the room Chill", "its own bathroom"]);
  });
});

describe("a room name that is also an everyday word", () => {
  it("reads cozy, cute and chill as words unless the guest means the name", () => {
    // Read as names, "cozy and quiet" picked Cozy (shared bathroom) as the
    // only room, and "a cute room with a private bath" was refused.
    expect(names("something cozy and quiet").sort()).toEqual(["Chill", "Cozy", "Cute", "King", "Queen"]);
    expect(names("a cute room with private bath").sort()).toEqual(["Cute", "King", "Queen"]);
    expect(names("a chill place to stay, shared bathroom is fine").sort()).toEqual(["Chill", "Cozy"]);
  });

  it("still reads the name when the guest means it", () => {
    expect(names("Cozy")).toEqual(["Cozy"]);
    expect(names("cozy")).toEqual(["Cozy"]);
    expect(names("the cute room")).toEqual(["Cute"]);
    expect(names("I'd like Chill please")).toEqual(["Chill"]);
  });
});

describe("a room described rather than named", () => {
  it("reads 'not shared' about the room as the room, not the bathroom", () => {
    expect(names("a private room, not shared with anyone").sort()).toEqual(["Chill", "Cozy", "Cute", "King", "Queen"]);
    expect(names("bathroom not shared").sort()).toEqual(["Cute", "King", "Queen"]);
  });

  it("reads every way of asking for its own bathroom", () => {
    for (const said of ["private bath", "private bathroom", "own bathroom", "ensuite", "en-suite", "attached bathroom", "bathroom inside the room", "not shared"]) {
      expect([said, names(said).sort()]).toEqual([said, ["Cute", "King", "Queen"]]);
    }
  });

  it("reads a shared bathroom too", () => {
    expect(names("shared bathroom is fine").sort()).toEqual(["Chill", "Cozy"]);
    expect(names("share a bath").sort()).toEqual(["Chill", "Cozy"]);
  });

  it("takes 'a private room' as any room, because every room is one", () => {
    const w = readRoomWords(rooms, "the private room");
    expect(w.read).toBe(true);
    expect(w.rooms).toHaveLength(5);
    expect(w.understood[0]).toContain("every room is a private room");
  });

  it("finds a feature only in the rooms whose facts have it", () => {
    expect(names("one with a balcony")).toEqual(["Queen"]);
    expect(names("bathtub").sort()).toEqual(["Chill", "Cozy"]);
    expect(names("sofa bed").sort()).toEqual(["King", "Queen"]);
    expect(names("backyard")).toEqual(["Cute"]);
    expect(names("big tv").sort()).toEqual(["King", "Queen"]);
    // Chill and Cozy are on central air: air conditioning, but no mini split.
    expect(names("mini split").sort()).toEqual(["Cute", "King", "Queen"]);
  });

  it("combines what was asked: own bathroom AND a sofa bed", () => {
    expect(names("private bath with a sofa bed").sort()).toEqual(["King", "Queen"]);
  });

  it("orders by price or space only when asked, and keeps ties", () => {
    const cheap = readRoomWords(rooms, "cheapest private bath");
    expect(cheap.prefer).toBe("cheapest");
    expect(applyPreference(cheap.rooms, cheap.prefer).map((r) => r.name)).toEqual(["Cute"]);
    const big = readRoomWords(rooms, "biggest room");
    expect(applyPreference(big.rooms, big.prefer).map((r) => r.name).sort()).toEqual(["King", "Queen"]);
    // "big TV" is the television, not a wish for space.
    expect(readRoomWords(rooms, "big tv").prefer).toBeNull();
  });

  it("says plainly when it did not understand", () => {
    expect(readRoomWords(rooms, "penthouse").read).toBe(false);
    expect(readRoomWords(rooms, "").read).toBe(false);
    expect(readRoomWords(rooms, 7).read).toBe(false);
  });
});
