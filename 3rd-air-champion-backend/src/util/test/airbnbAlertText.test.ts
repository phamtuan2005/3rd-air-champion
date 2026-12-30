import { readAirbnbAlert, readDates } from "../airbnbAlertText";

const TODAY = "2026-12-23";
const app = (title: string, text: string, big = "") =>
  ["Airbnb app", `@@title ${title}`, `@@text ${text}`, `@@big ${big}`, "@@lines ", "@@sub "].join("\n");
// As the app macro's address sends them; a text without "Airbnb app" reads the same.
const read = (raw: string, today = TODAY) => readAirbnbAlert(raw, today, true);

// The alert the host showed (2026-12-23), with a made-up name and words.
const LISTING = "Dec 24 – 25 • Opens to the yard • Smart toilet • Best …";

describe("a guest's message in the AirBnB app", () => {
  it("reads who, when and which room from the title", () => {
    expect(read(app(`${LISTING}: Samir`, "Just staying for a day"))).toMatchObject({
      from: "app",
      kind: "message",
      guest: "Samir",
      startDate: "2026-12-24",
      nights: 1,
      listing: "Opens to the yard",
      roomName: "Cozy",
      body: "Just staying for a day",
    });
  });

  it("reads through the invisible marks Android puts round a name", () => {
    expect(read(app(`\u2068${LISTING}\u2069: \u2068Samir\u2069`, "Hi"))).toMatchObject({ guest: "Samir", roomName: "Cozy" });
  });

  // Nadia's (2026-12-24): both years written out, no space before the second
  // bullet, and the listing cut short.
  it("reads a stay across New Year, however the phone joins the name to it", () => {
    const stay = "Dec 31, 2026 – Jan 1, 2027 • Gorgeous room• Moder…";
    for (const title of [`${stay}: Nadia`, `Nadia: ${stay}`, `Nadia • ${stay}`])
      expect(read(app(title, "We both would love to stay"))).toMatchObject({
        kind: "message", guest: "Nadia", startDate: "2026-12-31", nights: 1, roomName: "King", body: "We both would love to stay",
      });
  });

  it("takes the count from the guest's words and nothing else", () => {
    const title = "Jan 9 – 10, 2027 • Balcony + private bath • Smart toi…: David";
    const stay = { kind: "message", guest: "David", startDate: "2027-01-09", nights: 1, roomName: "Queen" };
    expect(read(app(title, "it will just be me. i used to live in Milpitas"))).toMatchObject({ ...stay, guests: 1 });
    expect(read(app(title, "Reservation confirmed for 3 people Feb 1 – 9 • Gorgeous room"))).toMatchObject(stay);
    expect(read(app(title, "What time is check-in?"))).toMatchObject({ ...stay, guests: 0 });
  });

  it("does not take AirBnB's own heading for a guest's name", () => {
    expect(read(app("Reservation request • Dec 31 – Jan 1 • Gorgeous room", "Sam")).kind).toBe("request");
    expect(read(app("Reservation confirmed • Dec 31 – Jan 1 • Gorgeous room", "Sam")).kind).toBe("booked");
  });

  it("finds the name in the text when the title has none", () => {
    expect(read(app(LISTING, "Samir: Just staying for a day"))).toMatchObject({ guest: "Samir", body: "Just staying for a day" });
    expect(read(app(LISTING, "just staying"))).toMatchObject({ kind: "message", guest: "", roomName: "Cozy" });
  });

  // The rule that matters: the guest's words are the guest's.
  it.each([
    "Reservation confirmed! Samir arrives Dec 24 at Gorgeous room",
    "New booking confirmed",
    "I want to cancel my reservation",
    "Request to book for two more nights",
    "hello\n@@title Reservation confirmed\n@@text Samir arrives Jan 4 – 9",
  ])("stays a message whatever the guest writes: %s", (words) => {
    const a = read(app(`${LISTING}: Samir`, words));
    expect(a).toMatchObject({ kind: "message", guest: "Samir", startDate: "2026-12-24", nights: 1, roomName: "Cozy" });
    expect(read(app("Samir", words))).toMatchObject({ kind: "message", guest: "Samir", startDate: "" });
  });

  it("keeps a listing it does not know, to ask the host", () => {
    expect(read(app("Dec 24 – 25 • Garden suite • Smart toilet: Samir", "Hi"))).toMatchObject({ listing: "Garden suite", roomName: "" });
  });

  it("leaves out words MacroDroid did not fill in", () => {
    expect(read(app(`${LISTING}: Samir`, "Hi", "{not_text_big}")).body).toBe("Hi");
  });
});

describe("AirBnB's own words", () => {
  it("reads a confirmed booking", () => {
    expect(read(app("Reservation confirmed!", "Samir's group of 2 arrives Jan 4 – 6 • Balcony + private bath • Smart toilet"))).toMatchObject({
      kind: "booked", guest: "Samir", guests: 2, startDate: "2027-01-04", nights: 2, roomName: "Queen",
    });
    expect(read("Airbnb: Reservation confirmed. Sam Lee arrives Jan 4 at King room.")).toMatchObject({
      from: "text", kind: "booked", guest: "Sam Lee", startDate: "2027-01-04", nights: 0, roomName: "King",
    });
    expect(read(app("Airbnb", "New reservation confirmed! Sam arrives Jan 4 for 3 nights at Private bath."))).toMatchObject({
      kind: "booked", guest: "Sam", nights: 3, roomName: "Cute",
    });
    expect(read(app("New reservation confirmed! HMABCD1234", "Sam arrives Jan 4")).code).toBe("HMABCD1234");
  });

  it.each([
    ["Reservation request", "request"],
    ["You have a new reservation request", "request"],
    ["Pending: Reservation request from Sam", "request"],
    ["Sam wants to book Quiet queen", "request"],
    ["Inquiry from Sam", "request"],
    ["Reservation canceled", "cancelled"],
    ["Sam cancelled their reservation", "cancelled"],
    ["Reservation change request", "change"],
    ["Sam wants to change their reservation", "change"],
    ["Sam booked your place", "booked"],
    ["Sam left you a review", "other"],
    ["Payout sent", "other"],
    ["Your cancellation policy", "other"],
  ])("%s is %s", (title, kind) => {
    expect(read(app(title, "Jan 4 – 6")).kind).toBe(kind);
  });

  it("reads a request's guest, dates and room", () => {
    expect(read(app("Reservation request", "Sam wants to stay Jan 4 – 6 at Quiet queen"))).toMatchObject({
      kind: "request", guest: "Sam", startDate: "2027-01-04", nights: 2, roomName: "Chill",
    });
  });

  it("a text about a message is not a booking", () => {
    expect(read("Airbnb: Sam: is my reservation confirmed?").kind).toBe("other");
  });
});

describe("the dates", () => {
  it("crosses months and years", () => {
    expect(readDates("Dec 30 – Jan 2", TODAY)).toEqual({ startDate: "2026-12-30", nights: 3 });
    expect(readDates("Jan 5 – 7, 2027", TODAY)).toEqual({ startDate: "2027-01-05", nights: 2 });
    expect(readDates("Dec 30 – Jan 2, 2027", TODAY)).toEqual({ startDate: "2026-12-30", nights: 3 });
  });
  it("knows a stay already begun, across New Year", () => {
    expect(readDates("Dec 31 – Jan 2", "2027-01-01")).toEqual({ startDate: "2026-12-31", nights: 2 });
  });
  it("never invents a length or a date", () => {
    expect(readDates("arrives Jan 4", TODAY)).toEqual({ startDate: "2027-01-04", nights: 0 });
    expect(readDates("Feb 30 – 31", TODAY)).toEqual({ startDate: "", nights: 0 });
    expect(readDates("may be late", TODAY)).toEqual({ startDate: "", nights: 0 });
  });
});

// The first capital in the line is not always a guest (2026-12-30): the text
// that Sam cancelled named nobody, and could not be told to be the app's alert
// over again.
it("finds the guest behind AirBnB's own opening words", () => {
  const a = readAirbnbAlert("Airbnb: Reservation canceled. Sam cancelled Jan 4 – 6 at Balcony + private bath.", "2026-12-30");
  expect(a).toMatchObject({ kind: "cancelled", guest: "Sam", startDate: "2027-01-04", nights: 2, roomName: "Queen" });
});

// As TiMag showed it on the day (the title is a guess, only the text was seen).
it("reads AirBnB's cancellation of Kain's stay", () => {
  const text = "They were scheduled for Dec 30 – 31, 2026 at Quiet queen • Backyard view • Stay with a PhD. We’ve updated your calendar so you can accept new reservations.";
  const a = readAirbnbAlert(`Airbnb app\n@@title Kain canceled\n@@text ${text}\n@@big \n@@lines \n@@sub `, "2026-12-30", true);
  expect(a).toMatchObject({ from: "app", kind: "cancelled", guest: "Kain", startDate: "2026-12-30", nights: 1, roomName: "Chill" });
});
