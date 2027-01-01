import { dayResolvers } from "../resolvers/day";
import { createMockHost } from "../../model/test/util/mockHost";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";
import LastMinuteDeal from "../../model/lastMinuteDealSchema";

// A stay the host adds by hand in TiMag, for a guest with no rate of their own.
// It was stamped at the Fri-Sun rate on every night, so a Monday in Queen came
// to $68 where TiMag's own calendar said $85 (host, 2026-12-31: "Yes, fix that
// too"). 2099-01-05 is a Monday, 2099-01-08 a Thursday.
// The test database keeps one day per date across houses, so two stays in one
// test go on different nights.

let seq = 0;
const setup = async (pricing: number | null = null, guestName = "New Guest") => {
  seq += 1;
  const host: any = await createMockHost(`by-night-${seq}-${Date.now()}@example.com`);
  const calendar: any = await new Calendar({ host: host._id }).save();
  const room: any = await new Room({ host: host._id, name: "Queen", price: 68, peakPrice: 85, roomCode: "Q" }).save();
  const guest: any = await new Guest({
    name: guestName,
    phone: `408-555-${String(2000 + seq)}`,
    host: host._id,
    numberOfGuests: 1,
    pricing: pricing === null ? [] : [{ room: room._id, price: pricing }],
  }).save();
  return { host, calendar, room, guest };
};

const book = async (s: Awaited<ReturnType<typeof setup>>, first: string, nights: number, extra: Record<string, unknown> = {}) => {
  await (dayResolvers.Mutation as any).bookDays(null, {
    calendar: String(s.calendar._id),
    date: `${first}T00:00:00`,
    guest: String(s.guest._id),
    isAirBnB: false,
    numberOfGuests: 1,
    room: String(s.room._id),
    duration: nights,
    byNight: true,
    ...extra,
  });
  const days: any[] = await Day.find({ calendar: s.calendar._id }).sort({ date: 1 }).lean();
  return days.map((d) => d.bookings[0]);
};
const feesOf = (b: any) => (b.fees ?? []).map((f: any) => [f.label, f.amount]);

describe("a stay added by hand, priced by the night", () => {
  it("charges the Mon-Thu rate on Mon-Thu nights only, once for the stay", async () => {
    // Thursday, Friday, Saturday: 85 + 68 + 68.
    const nights = await book(await setup(), "2099-01-08", 3);
    expect(nights).toHaveLength(3);
    for (const n of nights) {
      expect(n.price).toBe(68);
      expect(feesOf(n)).toEqual([["Mon–Thu nights", 17]]);
    }
  });

  it("adds nothing on Friday to Sunday", async () => {
    const [n] = await book(await setup(), "2099-01-09", 1);
    expect([n.price, feesOf(n)]).toEqual([68, []]);
  });

  it("leaves a guest's own rate alone, family's $0 too", async () => {
    const [own] = await book(await setup(60), "2099-01-05", 1);
    expect([own.price, feesOf(own)]).toEqual([60, []]);
    const [family] = await book(await setup(0), "2099-01-06", 1);
    expect([family.price, feesOf(family)]).toEqual([0, []]);
  });

  it("leaves a night the host set a price on as it was", async () => {
    const s = await setup();
    await LastMinuteDeal.create({ host: s.host._id, room: s.room._id, night: "2099-01-05", price: 62 });
    // Monday has a set price, Tuesday does not.
    const [n] = await book(s, "2099-01-05", 2);
    expect([n.price, feesOf(n)]).toEqual([68, [["Mon–Thu nights", 17]]]);
  });

  it("adds nothing unless asked, nor to an AirBnB stay", async () => {
    // A TiMag still open from before, and a stay modified on the same nights.
    const [old] = await book(await setup(), "2099-01-05", 1, { byNight: undefined });
    expect([old.price, feesOf(old)]).toEqual([68, []]);
    const [airbnb] = await book(await setup(), "2099-01-06", 1, { isAirBnB: true });
    expect(feesOf(airbnb)).toEqual([]);
  });
});
