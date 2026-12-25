import request from "supertest";
import { createApp } from "../../test/util/testServer";
import { createMockHost } from "../../model/test/util/mockHost";
import Calendar from "../../model/calendarSchema";
import Room from "../../model/roomSchema";
import Guest from "../../model/guestSchema";
import Day from "../../model/daySchema";

const BOOK_DAYS = `
  mutation BookDays(
    $calendar: String!
    $date: String!
    $guest: String!
    $room: String!
    $duration: Int!
    $numberOfGuests: Int!
    $isAirBnB: Boolean!
  ) {
    bookDays(
      calendar: $calendar
      date: $date
      guest: $guest
      room: $room
      duration: $duration
      numberOfGuests: $numberOfGuests
      isAirBnB: $isAirBnB
    ) {
      date
    }
  }
`;

describe("bookDays resolver", () => {
  let app: any;
  let calendarId: string;
  let roomId: string;
  let guestId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    const host = await createMockHost("booking-test@example.com");
    const calendar = await new Calendar({ host: host._id }).save();
    calendarId = calendar._id.toString();

    const room = await new Room({ host: host._id, name: "Suite", price: 200, roomCode: "S1" }).save();
    roomId = room._id.toString();

    const guest = await new Guest({ name: "Alice", email: "alice@example.com", phone: "4081234567", host: host._id }).save();
    guestId = guest._id.toString();
  });

  const book = (variables: object) =>
    request(app)
      .post("/graphql")
      .send({ query: BOOK_DAYS, variables });

  it("books a room successfully", async () => {
    const res = await book({
      calendar: calendarId,
      date: "2027-06-01",
      guest: guestId,
      room: roomId,
      duration: 2,
      numberOfGuests: 1,
      isAirBnB: false,
    });

    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.bookDays).toHaveLength(2);
  });

  it("rejects a double-booking on the same room and date", async () => {
    const vars = {
      calendar: calendarId,
      date: "2027-07-01",
      guest: guestId,
      room: roomId,
      duration: 3,
      numberOfGuests: 1,
      isAirBnB: false,
    };

    await book(vars); // first booking succeeds

    const res = await book(vars); // same room + dates — must conflict
    expect(res.body.errors).toBeDefined();
    expect(res.body.errors[0].message).toMatch(/unavailable/i);
  });

  it("rejects booking on a blocked day", async () => {
    // Block the day first via blockDay mutation
    const blockRes = await request(app)
      .post("/graphql")
      .send({
        query: `mutation { blockDay(calendar: "${calendarId}", date: "2027-08-01") { date } }`,
      });
    expect(blockRes.body.errors).toBeUndefined();

    const res = await book({
      calendar: calendarId,
      date: "2027-08-01",
      guest: guestId,
      room: roomId,
      duration: 1,
      numberOfGuests: 1,
      isAirBnB: false,
    });

    expect(res.body.errors).toBeDefined();
    expect(res.body.errors[0].message).toMatch(/unavailable/i);
  });

  it("allows booking a different room on the same date", async () => {
    const host = await createMockHost("booking-test2@example.com");
    const room2 = await new Room({ host: host._id, name: "Cozy", price: 100, roomCode: "C1" }).save();

    await book({
      calendar: calendarId,
      date: "2027-09-01",
      guest: guestId,
      room: roomId,
      duration: 1,
      numberOfGuests: 1,
      isAirBnB: false,
    });

    const res = await book({
      calendar: calendarId,
      date: "2027-09-01",
      guest: guestId,
      room: room2._id.toString(),
      duration: 1,
      numberOfGuests: 1,
      isAirBnB: false,
    });

    expect(res.body.errors).toBeUndefined();
  });

  // The host's words for how to make the room ready for THIS stay, read by the
  // cleaner in TiWork (2026-11-24). Per stay, on every night, and clearable.
  it("saves a special request on every night of the stay, and clears it", async () => {
    await book({
      calendar: calendarId,
      date: "2027-10-01",
      guest: guestId,
      room: roomId,
      duration: 3,
      numberOfGuests: 1,
      isAirBnB: false,
    });
    const day: any = await Day.findOne({ calendar: calendarId });
    const setRequest = (specialRequest: string) =>
      request(app)
        .post("/graphql")
        .send({
          query: `mutation U($_id: String!, $specialRequest: String) {
            updateBookingGuest(_id: $_id, specialRequest: $specialRequest) { date }
          }`,
          variables: { _id: day.bookings[0].id, specialRequest },
        });
    const requests = async () =>
      (await Day.find({ calendar: calendarId }).sort({ date: 1 })).map((d: any) => d.bookings[0].specialRequest);

    const res = await setRequest("  Comforter cover free of detergent odor ");
    expect(res.body.errors).toBeUndefined();
    expect(await requests()).toEqual(Array(3).fill("Comforter cover free of detergent odor"));

    await setRequest("");
    expect(await requests()).toEqual(["", "", ""]);
  });

  // How early an early check-in is (host, 2026-12-19: "12pm or 1pm or 1:30pm
  // we cannot put and let the system know"). The hour is the cleaner's
  // deadline, so it is kept only as "HH:mm", on every night, and goes when
  // early check-in is turned off.
  it("saves the early check-in hour on every night, refuses a garbled one, and clears it with the box", async () => {
    await book({
      calendar: calendarId,
      date: "2027-11-01",
      guest: guestId,
      room: roomId,
      duration: 2,
      numberOfGuests: 1,
      isAirBnB: false,
    });
    const stay = { calendar: calendarId, date: { $gte: new Date("2027-11-01T00:00:00Z"), $lt: new Date("2027-11-04T00:00:00Z") } };
    const day: any = await Day.findOne(stay);
    const set = (variables: object) =>
      request(app)
        .post("/graphql")
        .send({
          query: `mutation U($_id: String!, $earlyCheckin: Boolean, $earlyCheckinAt: String) {
            updateBookingGuest(_id: $_id, earlyCheckin: $earlyCheckin, earlyCheckinAt: $earlyCheckinAt) { date }
          }`,
          variables: { _id: day.bookings[0].id, ...variables },
        });
    const hours = async () =>
      (await Day.find(stay).sort({ date: 1 })).map((d: any) => [d.bookings[0].earlyCheckin, d.bookings[0].earlyCheckinAt]);

    const res = await set({ earlyCheckin: true, earlyCheckinAt: "13:30" });
    expect(res.body.errors).toBeUndefined();
    expect(await hours()).toEqual([[true, "13:30"], [true, "13:30"]]);

    await set({ earlyCheckin: true, earlyCheckinAt: "1:30pm" });
    expect(await hours()).toEqual([[true, ""], [true, ""]]);

    await set({ earlyCheckin: true, earlyCheckinAt: "12:00" });
    await set({ earlyCheckin: false });
    expect(await hours()).toEqual([[false, ""], [false, ""]]);
  });
});

const BOOK_AIRBNB = `
  mutation BookAirBnB(
    $calendar: String!
    $date: String!
    $guest: String!
    $description: String!
    $room: String!
    $duration: Int!
  ) {
    bookAirBnB(
      calendar: $calendar
      date: $date
      guest: $guest
      description: $description
      room: $room
      duration: $duration
    ) {
      date
    }
  }
`;

// Reservation code lives in the description; it's the unique key for a stay.
const DESC =
  "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMTEST123";

describe("bookAirBnB reconciliation", () => {
  let app: any;
  let calendarId: string;
  let roomId: string;
  let airbnbGuestId: string;

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    const host = await createMockHost("airbnb-recon@example.com");
    const calendar = await new Calendar({ host: host._id }).save();
    calendarId = calendar._id.toString();

    const room = await new Room({ host: host._id, name: "Cute", price: 150, roomCode: "CU1" }).save();
    roomId = room._id.toString();

    const guest = await new Guest({ name: "AirBnB", email: "airbnb@example.com", phone: "4080000000", host: host._id }).save();
    airbnbGuestId = guest._id.toString();
  });

  const bookAirBnB = (duration: number) =>
    request(app)
      .post("/graphql")
      .send({
        query: BOOK_AIRBNB,
        variables: { calendar: calendarId, date: "2027-06-03", guest: airbnbGuestId, description: DESC, room: roomId, duration },
      });

  // All night-docs of this reservation, sorted by date.
  const reservationNights = async () => {
    const days = await Day.find({ calendar: calendarId, "bookings.room": roomId }).sort({ date: 1 });
    const rows: { date: Date; b: any }[] = [];
    for (const d of days) for (const b of d.bookings as any[]) {
      if (b.description === DESC) rows.push({ date: d.date, b });
    }
    return rows;
  };

  it("extending a stay reconciles every night to one consistent span (no split)", async () => {
    await bookAirBnB(2); // Jun 3 -> Jun 5 (2 nights)
    expect(await reservationNights()).toHaveLength(2);

    await bookAirBnB(3); // extend to Jun 3 -> Jun 6 (3 nights)
    const nights = await reservationNights();

    expect(nights).toHaveLength(3);
    // Every night must share ONE check-in, ONE last-night, and the same duration.
    expect(new Set(nights.map((n) => n.b.startDate.toISOString())).size).toBe(1);
    expect(new Set(nights.map((n) => n.b.endDate.toISOString())).size).toBe(1);
    expect(new Set(nights.map((n) => n.b.duration))).toEqual(new Set([3]));
    // The stored span must equal the actual night dates (no stale/short end).
    const nightTimes = nights.map((n) => n.date.getTime());
    expect(nights[0].b.startDate.getTime()).toBe(Math.min(...nightTimes));
    expect(nights[0].b.endDate.getTime()).toBe(Math.max(...nightTimes));
  });

  it("preserves a host-set alias when the stay is extended", async () => {
    await bookAirBnB(2);
    // Host names the AirBnB guest on the existing nights.
    await Day.updateMany(
      { calendar: calendarId, "bookings.description": DESC },
      { $set: { "bookings.$[b].alias": "Conrad" } },
      { arrayFilters: [{ "b.description": DESC }] }
    );

    await bookAirBnB(3);
    const nights = await reservationNights();
    expect(nights).toHaveLength(3);
    expect(nights.every((n) => n.b.alias === "Conrad")).toBe(true);
  });

  // Dejah, King, Oct 9 2026: her phone number changed on the reservation, the
  // feed's description changed with it, and the sync wrote the same stay onto
  // the night a second time — two cards, counted twice.
  it("a changed phone line on the same reservation updates the stay, never adds a second", async () => {
    const withPhone = (last4: string) => `${DESC}\nPhone Number (Last 4 Digits): ${last4}`;
    const book = (description: string) =>
      request(app)
        .post("/graphql")
        .send({
          query: BOOK_AIRBNB,
          variables: { calendar: calendarId, date: "2027-06-03", guest: airbnbGuestId, description, room: roomId, duration: 2 },
        });

    await book(withPhone("2275"));
    await Day.updateMany(
      { calendar: calendarId },
      { $set: { "bookings.$[].notes": "Need to prepare BDay gift", "bookings.$[].airbnbPrice": 82.81 } },
    );
    await book(withPhone("3444"));

    const days = await Day.find({ calendar: calendarId }).sort({ date: 1 });
    expect(days).toHaveLength(2);
    for (const d of days) {
      expect(d.bookings).toHaveLength(1);
      const b: any = d.bookings[0];
      expect(b.description).toBe(withPhone("3444"));
      expect(b.notes).toBe("Need to prepare BDay gift");
      expect(b.airbnbPrice).toBe(82.81);
    }
  });

  it("a different reservation code on the same night is still a second booking", async () => {
    await bookAirBnB(2);
    await request(app)
      .post("/graphql")
      .send({
        query: BOOK_AIRBNB,
        variables: {
          calendar: calendarId, date: "2027-06-03", guest: airbnbGuestId, room: roomId, duration: 2,
          description: "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMTEST1234",
        },
      });
    const days = await Day.find({ calendar: calendarId });
    expect(days.every((d) => d.bookings.length === 2)).toBe(true);
  });

  // ── A stay that has already begun ──────────────────────────────────────────
  //
  // Kyle, King, Oct 2–6 2026, added a night from inside the house. The feed
  // said Oct 2–7 within the hour; the sync could not write it for as long as
  // he was staying, because a span was refused on its FIRST night being past.
  const { addDays, format, startOfToday } = require("date-fns");
  const { toZonedTime } = require("date-fns-tz");
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const key = (offset: number) => format(addDays(startOfToday(), offset), "yyyy-MM-dd");
  const bookFrom = (date: string, duration: number) =>
    request(app)
      .post("/graphql")
      .send({
        query: BOOK_AIRBNB,
        variables: { calendar: calendarId, date, guest: airbnbGuestId, description: DESC, room: roomId, duration },
      });
  // Nights the stay already has, written the way the sync's earlier runs
  // wrote them — with everything the host typed in since.
  const seedNights = async (offsets: number[], span: { start: number; nights: number }) => {
    for (const n of offsets)
      await Day.create({
        calendar: calendarId,
        date: toZonedTime(key(n), tz),
        isAirBnB: true,
        bookings: [
          {
            guest: airbnbGuestId,
            room: roomId,
            description: DESC,
            alias: "Kyle",
            numberOfGuests: 2,
            airbnbPrice: 460.02,
            notes: "door code 1348",
            price: 75,
            bookedOn: "2026-09-28",
            duration: span.nights,
            startDate: toZonedTime(key(span.start), tz),
            endDate: toZonedTime(key(span.start + span.nights - 1), tz),
          },
        ],
      });
  };

  it("extends a stay that began before today, and the new night is a night of that stay", async () => {
    await seedNights([-2, -1, 0], { start: -2, nights: 3 }); // last night tonight
    const res = await bookFrom(key(-2), 4); // the feed now says one more night
    expect(res.body.errors).toBeUndefined();

    const nights = await reservationNights();
    expect(nights.map((n) => format(n.date, "yyyy-MM-dd"))).toEqual([key(-2), key(-1), key(0), key(1)]);
    expect(new Set(nights.map((n) => n.b.duration))).toEqual(new Set([4]));
    expect(new Set(nights.map((n) => n.b.endDate.toISOString())).size).toBe(1);
    // The added night carries the stay's payout, headcount, name and notes.
    // Without them it read as a night that earned nothing, and the stay's
    // total shrank for having grown.
    const added = nights[3].b;
    expect(added.airbnbPrice).toBe(460.02);
    expect(added.numberOfGuests).toBe(2);
    expect(added.alias).toBe("Kyle");
    expect(added.notes).toBe("door code 1348");
    expect(added.price).toBe(75);
  });

  it("never invents a night that has already passed", async () => {
    await seedNights([0], { start: 0, nights: 1 });
    // The feed claims the stay began two days ago — nights the calendar
    // never held. They are history now, not something to write.
    const res = await bookFrom(key(-2), 4);
    expect(res.body.errors).toBeUndefined();
    const nights = await reservationNights();
    expect(nights.map((n) => format(n.date, "yyyy-MM-dd"))).toEqual([key(0), key(1)]);
    // But the nights it does hold are brought onto the one span.
    expect(nights.every((n) => n.b.duration === 4)).toBe(true);
  });

  it("still refuses a span that is wholly in the past", async () => {
    const res = await bookFrom(key(-5), 2);
    expect(res.body.errors?.[0]?.message).toMatch(/past/);
    expect(await reservationNights()).toHaveLength(0);
  });
});

const UNBOOK_GUEST = `
  mutation UnbookGuest($id: String!) {
    unbookGuest(_id: $id) { date }
  }
`;

// Nov 2026: two last-minute reservations for one room. The first failed AirBnB's
// ID check and stayed on tonight, where the sync will not touch a running stay.
describe("unbookGuest on an AirBnB stay", () => {
  let app: any;
  let calendarId: string;
  let roomId: string;
  let airbnbGuestId: string;

  const FAILED = "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMFAILED1";
  const REAL = "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMREAL222";
  const nights = (...isoDays: string[]) => isoDays.map((d) => new Date(`${d}T00:00:00.000Z`));

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    const host = await createMockHost("airbnb-remove@example.com");
    calendarId = (await new Calendar({ host: host._id }).save())._id.toString();
    roomId = (await new Room({ host: host._id, name: "King", price: 150, roomCode: "KI1" }).save())._id.toString();
    airbnbGuestId = (
      await new Guest({ name: "AirBnB", email: "airbnb@example.com", phone: "4080000000", host: host._id }).save()
    )._id.toString();
  });

  // A stay written onto every night it covers, the way the feed writes it.
  const writeStay = async (dates: Date[], fields: Record<string, unknown>, guest = airbnbGuestId) => {
    for (const date of dates) {
      await Day.updateOne(
        { calendar: calendarId, date },
        {
          $push: {
            bookings: {
              guest,
              room: roomId,
              duration: dates.length,
              startDate: dates[0],
              endDate: dates[dates.length - 1],
              ...fields,
            },
          },
        },
        { upsert: true },
      );
    }
  };

  const unbook = async (description: string) => {
    const day: any = await Day.findOne({ calendar: calendarId, "bookings.description": description });
    const id = day.bookings.find((b: any) => (b.description ?? "") === description).id;
    return request(app).post("/graphql").send({ query: UNBOOK_GUEST, variables: { id } });
  };

  const left = async () =>
    (await Day.find({ calendar: calendarId }).sort({ date: 1 })).map((d: any) =>
      d.bookings.map((b: any) => b.description ?? ""),
    );

  it("removes the failed reservation and leaves the real one on the same night", async () => {
    const both = nights("2027-06-03", "2027-06-04");
    await writeStay(both, { description: FAILED });
    await writeStay(both, { description: REAL, airbnbPrice: 182.5 });

    const res = await unbook(FAILED);

    expect(res.body.errors).toBeUndefined();
    expect(await left()).toEqual([[REAL], [REAL]]);
    const kept: any = await Day.findOne({ calendar: calendarId, date: both[0] });
    expect(kept.bookings[0].airbnbPrice).toBe(182.5);
  });

  it("takes every night of the reservation, whatever its phone line says", async () => {
    await writeStay(nights("2027-06-03"), { description: `${FAILED}\nPhone Number (Last 4 Digits): 2275` });
    await writeStay(nights("2027-06-04"), { description: `${FAILED}\nPhone Number (Last 4 Digits): 3444` });

    await unbook(`${FAILED}\nPhone Number (Last 4 Digits): 2275`);

    expect(await left()).toEqual([[], []]);
  });

  it("does not take a reservation whose code merely begins the same", async () => {
    const night = nights("2027-06-03");
    await writeStay(night, { description: FAILED });
    await writeStay(night, { description: `${FAILED}9` });

    await unbook(FAILED);

    expect(await left()).toEqual([[`${FAILED}9`]]);
  });

  it("removing a hand-entered stay leaves a feed stay on the same night", async () => {
    const night = nights("2027-06-03");
    await writeStay(night, { description: REAL });
    await writeStay(night, { description: "", alias: "Typed in" });

    await unbook("");

    expect(await left()).toEqual([[REAL]]);
  });

  it("removing a feed stay leaves a hand-entered stay on the same night", async () => {
    const night = nights("2027-06-03");
    await writeStay(night, { description: FAILED });
    await writeStay(night, { description: "", alias: "Typed in" });

    await unbook(FAILED);

    expect(await left()).toEqual([[""]]);
  });

  it("still removes a direct guest's whole stay, as it always has", async () => {
    const calendar = await Calendar.findById(calendarId);
    const direct = (
      await new Guest({ name: "Mai", email: "mai@example.com", phone: "4080000001", host: calendar!.host }).save()
    )._id.toString();
    await writeStay(nights("2027-06-03", "2027-06-04"), { description: "" }, direct);

    await unbook("");

    expect(await left()).toEqual([[], []]);
  });
});

const UPDATE_BOOKING_GUEST = `
  mutation UpdateBookingGuest($_id: String!, $alias: String, $confirmationCode: String) {
    updateBookingGuest(_id: $_id, alias: $alias, confirmationCode: $confirmationCode) { date }
  }
`;

// A last-minute stay is typed in by hand. If AirBnB later lists it in the feed,
// it must become that stay, not a second booking on the same nights.
describe("the confirmation code of a hand-entered AirBnB stay", () => {
  let app: any;
  let calendarId: string;
  let roomId: string;
  let airbnbGuestId: string;
  let hostId: string;

  const FEED = "Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMLATE123\nPhone Number (Last 4 Digits): 2275";

  beforeAll(async () => {
    app = await createApp();
  });

  beforeEach(async () => {
    const host = await createMockHost("airbnb-code@example.com");
    hostId = String(host._id);
    calendarId = (await new Calendar({ host: host._id }).save())._id.toString();
    roomId = (await new Room({ host: host._id, name: "King", price: 150, roomCode: "KI1" }).save())._id.toString();
    airbnbGuestId = (
      await new Guest({ name: "AirBnB", email: "airbnb@example.com", phone: "4080000000", host: host._id }).save()
    )._id.toString();
  });

  const fromFeed = (description: string, duration: number) =>
    request(app)
      .post("/graphql")
      .send({
        query: BOOK_AIRBNB,
        variables: { calendar: calendarId, date: "2027-06-03", guest: airbnbGuestId, room: roomId, description, duration },
      });

  // Written through the same path so its dates are real, then made hand-entered.
  const handEntered = async (duration: number, code: string, tag = "TEMP") => {
    await fromFeed(`Reservation URL: https://www.airbnb.com/hosting/reservations/details/${tag}`, duration);
    await Day.updateMany(
      { calendar: calendarId },
      {
        $set: {
          "bookings.$[b].description": "",
          "bookings.$[b].confirmationCode": code,
          "bookings.$[b].alias": "Emily",
          "bookings.$[b].airbnbPrice": 76.05,
          "bookings.$[b].numberOfGuests": 2,
        },
      },
      { arrayFilters: [{ "b.description": { $regex: tag } }] },
    );
  };

  const rows = async () =>
    (await Day.find({ calendar: calendarId }).sort({ date: 1 })).map((d: any) => d.bookings);

  const setCode = async (confirmationCode: string, match: (b: any) => boolean = () => true) => {
    const day: any = await Day.findOne({ calendar: calendarId });
    const id = day.bookings.find(match).id;
    return request(app).post("/graphql").send({ query: UPDATE_BOOKING_GUEST, variables: { _id: id, confirmationCode } });
  };

  it("becomes the feed's stay in place, keeping what the host typed", async () => {
    await handEntered(2, "HMLATE123");

    await fromFeed(FEED, 2);

    const nights = await rows();
    expect(nights).toHaveLength(2);
    for (const bookings of nights) {
      expect(bookings).toHaveLength(1);
      expect(bookings[0].description).toBe(FEED);
      expect(bookings[0].alias).toBe("Emily");
      expect(bookings[0].airbnbPrice).toBe(76.05);
      expect(bookings[0].numberOfGuests).toBe(2);
    }
  });

  it("takes the feed's dates when the feed has one more night", async () => {
    await handEntered(1, "HMLATE123");

    await fromFeed(FEED, 2);

    const nights = await rows();
    expect(nights).toHaveLength(2);
    for (const bookings of nights) {
      expect(bookings).toHaveLength(1);
      expect(bookings[0].airbnbPrice).toBe(76.05);
      expect(bookings[0].duration).toBe(2);
    }
  });

  it("a different code on the same night stays a separate stay", async () => {
    await handEntered(1, "HMOTHER99");

    await fromFeed(FEED, 1);

    const [bookings] = await rows();
    expect(bookings).toHaveLength(2);
    expect(bookings.find((b: any) => b.description === "").alias).toBe("Emily");
  });

  // It used to stay separate. AirBnB sells a room once a night, so a second
  // copy only ever counted the room twice (Kunal, King, 2026-12-25).
  it("a hand-entered stay with no code becomes the feed's too, when its nights are the same", async () => {
    await handEntered(2, "");

    await fromFeed(FEED, 2);

    for (const bookings of await rows()) {
      expect(bookings).toHaveLength(1);
      expect(bookings[0].description).toBe(FEED);
      expect(bookings[0].alias).toBe("Emily");
      expect(bookings[0].airbnbPrice).toBe(76.05);
    }
  });

  it("with no code and other nights, it stays separate for the host to look at", async () => {
    await handEntered(1, "");

    await fromFeed(FEED, 2);

    expect((await rows())[0]).toHaveLength(2);
  });

  it("never takes a direct guest's stay for AirBnB's", async () => {
    const jane: any = await new Guest({ name: "Jane Roe", phone: "4080000009", host: hostId }).save();
    await handEntered(1, "");
    await Day.updateMany({ calendar: calendarId }, { $set: { "bookings.$[].guest": jane._id } });

    await fromFeed(FEED, 1);

    const [bookings] = await rows();
    expect(bookings).toHaveLength(2);
    expect(bookings.find((b: any) => String(b.guest) === String(jane._id)).description).toBe("");
  });

  it("does not mistake a code that merely begins the same", async () => {
    await handEntered(1, "HMLATE1234");

    await fromFeed(FEED, 1);

    expect((await rows())[0]).toHaveLength(2);
  });

  it("saves on every night, in upper case, when it is the only thing sent", async () => {
    await handEntered(2, "");

    const res = await setCode(" hmlate-123 ");

    expect(res.body.errors).toBeUndefined();
    for (const bookings of await rows()) expect(bookings[0].confirmationCode).toBe("HMLATE123");
  });

  it("can be cleared", async () => {
    await handEntered(1, "HMLATE123");

    await setCode("");

    expect((await rows())[0][0].confirmationCode).toBe("");
  });

  it("is never stamped on another reservation on the same night", async () => {
    await handEntered(1, "HMOLD5555");
    await fromFeed(FEED, 1);

    await setCode("HMNEW7777", (b) => b.description === "");

    const [bookings] = await rows();
    expect(bookings.find((b: any) => b.description === "").confirmationCode).toBe("HMNEW7777");
    expect(bookings.find((b: any) => b.description === FEED).confirmationCode).toBe("");
  });

  it("is ignored on a feed stay, whose code is already in its link", async () => {
    await fromFeed(FEED, 1);

    await setCode("HMWRONG11");

    expect((await rows())[0][0].confirmationCode).toBe("");
  });
});
