import {
  dueReminders,
  hashPhoneKey,
  houseClock,
  isSendingHour,
  looksLikePhoneKey,
  newPhoneKey,
  reminderMessage,
  textablePhone,
} from "../reminderPhone";

// What the host's phone texts, to whom, and when. The rules are TiMag's own
// (copied in from the frontend); these pin how the phone applies them.

const TOMORROW = "2026-12-12";

const booking = (over: Record<string, any> = {}) => ({
  id: "b1",
  alias: "",
  description: "",
  reserved: false,
  duration: 1,
  startDate: TOMORROW,
  endDate: TOMORROW,
  room: { id: "r-king", name: "King", roomCode: "K1" },
  guest: { id: "g-mai", name: "Mai Tran", alias: "", phone: "408-555-0101" },
  ...over,
});

const nights = (entries: [string, any[]][]) =>
  new Map(entries.map(([key, bookings]) => [key, { date: key, bookings, blockedRooms: [], isBlocked: false }]));

describe("the house clock", () => {
  // The phone may be anywhere; the house is in California.
  it("reads today, tomorrow and the hour at the house, not on the server", () => {
    // 15:30 UTC on Dec 11 is 7:30 AM in San Jose.
    expect(houseClock(new Date("2026-12-11T15:30:00Z"))).toEqual({ today: "2026-12-11", tomorrow: "2026-12-12", hour: 7 });
    // 03:00 UTC on Dec 12 is still 7 PM on Dec 11 at the house.
    expect(houseClock(new Date("2026-12-12T03:00:00Z"))).toEqual({ today: "2026-12-11", tomorrow: "2026-12-12", hour: 19 });
  });

  it("follows summer time", () => {
    // 14:00 UTC in July is 7 AM Pacific Daylight Time.
    expect(houseClock(new Date("2026-07-01T14:00:00Z")).hour).toBe(7);
  });

  it("sends from 7 AM and not in the night", () => {
    expect(isSendingHour(6)).toBe(false);
    expect(isSendingHour(7)).toBe(true);
    expect(isSendingHour(20)).toBe(true);
    expect(isSendingHour(21)).toBe(false);
  });
});

describe("who gets a reminder from the phone", () => {
  it("texts tomorrow's arrivals, once each", () => {
    const map = nights([[TOMORROW, [booking()]]]);
    const due = dueReminders(map, TOMORROW, new Set());
    expect(due.map((r) => r.id)).toEqual([`${TOMORROW}-${TOMORROW}-g-mai-r-king`]);
    expect(dueReminders(map, TOMORROW, new Set(due.map((r) => r.id)))).toEqual([]);
  });

  // The same id TiMag's To Do ticks, so the box shows "Sent by Phone" and
  // the Send Reminder button does not text the guest a second time.
  it("uses the To Do's own reminder id", () => {
    const map = nights([[TOMORROW, [booking({ endDate: "2026-12-14", duration: 3 })]]]);
    expect(dueReminders(map, TOMORROW, new Set())[0].id).toBe("2026-12-12-2026-12-14-g-mai-r-king");
  });

  it("does not remind a guest on the second night of a stay", () => {
    const map = nights([[TOMORROW, [booking({ startDate: "2026-12-11", endDate: TOMORROW })]]]);
    expect(dueReminders(map, TOMORROW, new Set())).toEqual([]);
  });

  // The reminder carries the door code; whether an unpaid guest gets in is
  // the host's call, so it stays on the To Do.
  it("leaves a held stay to the host", () => {
    expect(dueReminders(nights([[TOMORROW, [booking({ reserved: true })]]]), TOMORROW, new Set())).toEqual([]);
  });

  it("leaves AirBnB guests to AirBnB, as the To Do does", () => {
    const viaLink = booking({ description: "https://www.airbnb.com/hosting/reservations/details/HMABC" });
    const airbnbGuest = booking({ guest: { id: "g-a", name: "AirBnB", alias: "Lee", phone: "1" } });
    expect(dueReminders(nights([[TOMORROW, [viaLink, airbnbGuest]]]), TOMORROW, new Set())).toEqual([]);
  });

  // A room with two stays on one night usually holds a leftover — a cancelled
  // booking or a test one — and the reminder carries the door code. Neither
  // guest is texted; the host checks and sends by hand (2026-12-11).
  it("leaves both guests to the host when their room is booked twice that night", () => {
    const mos = booking({ id: "b-mos", guest: { id: "g-mos", name: "Mos", alias: "", phone: "1575 8193192" } });
    const mai = booking();
    const other = booking({ id: "b-q", room: { id: "r-queen", name: "Queen", roomCode: "Q1" }, guest: { id: "g-lee", name: "Lee", alias: "", phone: "408-555-0102" } });
    const due = dueReminders(nights([[TOMORROW, [mos, mai, other]]]), TOMORROW, new Set());
    expect(due.map((r) => r.booking.guest.name)).toEqual(["Lee"]);
  });

  it("skips a guest with no phone number", () => {
    const map = nights([[TOMORROW, [booking({ guest: { id: "g", name: "Sam", alias: "", phone: " " } })]]]);
    expect(dueReminders(map, TOMORROW, new Set())).toEqual([]);
  });
});

describe("what the phone texts", () => {
  const house = { doorCode: "4321", airbnbName: "TT House", airbnbAddress: "", houseRules: "" };

  it("uses the default template when the host has not saved one", () => {
    const map = nights([[TOMORROW, [booking()]]]);
    const text = reminderMessage(house, booking(), map, TOMORROW);
    expect(text).toContain("Hello Mai Tran");
    expect(text).toContain("tomorrow night (December 12th)");
    expect(text).toContain("Your room is King (K1).");
    expect(text).toContain("door code is 4321");
  });

  it("uses the host's own template", () => {
    const text = reminderMessage(
      { ...house, reminderTemplate: "Hi {{name}}, code {{doorCode}}", reminderTemplateKnowsRules: true },
      booking(),
      nights([[TOMORROW, [booking()]]]),
      TOMORROW,
    );
    expect(text).toBe("Hi Mai Tran, code 4321");
  });

  it("follows a stay into the next room, as the button does", () => {
    const first = booking();
    const second = booking({ id: "b2", startDate: "2026-12-13", endDate: "2026-12-13", room: { id: "r-q", name: "Queen", roomCode: "" } });
    const text = reminderMessage(house, first, nights([[TOMORROW, [first]], ["2026-12-13", [second]]]), TOMORROW);
    expect(text).toContain("2 nights, starting tomorrow");
    expect(text).toContain("Queen");
  });
});

describe("the phone's key", () => {
  it("is long and random, and only its hash is kept", () => {
    const a = newPhoneKey();
    const b = newPhoneKey();
    expect(a).not.toBe(b);
    expect(looksLikePhoneKey(a)).toBe(true);
    expect(hashPhoneKey(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashPhoneKey(a)).not.toContain(a);
  });

  it("turns away anything else before the database is asked", () => {
    expect(looksLikePhoneKey("")).toBe(false);
    expect(looksLikePhoneKey("ttr_short")).toBe(false);
    expect(looksLikePhoneKey(`${newPhoneKey()} `)).toBe(false);
  });
});

describe("the number the phone texts", () => {
  it("turns TiMag's US look into the form every texting app takes", () => {
    expect(textablePhone("(408) 555-0101")).toBe("+14085550101");
    expect(textablePhone("408-555-0101")).toBe("+14085550101");
  });

  it("keeps a foreign number's own country", () => {
    expect(textablePhone("+49 151 12345678")).toBe("+4915112345678");
  });

  it("passes an unreadable number through rather than drop the reminder", () => {
    expect(textablePhone("ask at desk")).toBe("ask at desk");
  });
});
