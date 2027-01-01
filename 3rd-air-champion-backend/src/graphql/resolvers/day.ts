import Day from "../../model/daySchema";
import Room from "../../model/roomSchema";
import Calendar from "../../model/calendarSchema";
import Guest from "../../model/guestSchema";
import LastMinuteDeal from "../../model/lastMinuteDealSchema";
import { NIGHT_FEE_LABELS, nightFees } from "../../util/nightFees";
import { LOYALTY_FEE_LABEL } from "../../shared/generated/util/loyaltyDiscount";
import { phoneRegex } from "../../util/usPhone";
import { GraphQLDate } from "graphql-scalars";
import mongoose from "mongoose";
import {
  isBefore,
  isAfter,
  isEqual,
  addDays,
  startOfToday,
  format,
  differenceInCalendarDays,
} from "date-fns";
import { toZonedTime } from "date-fns-tz";

// A room here sleeps two. From the third guest on, the sofa bed is what they
// are sleeping on, so the request defaults to on at this count — the cleaner
// needs to know before the guest arrives, and nobody should have to remember
// to tick it.
const SOFA_BED_FROM_GUESTS = 3;
import { buildDateRange } from "../../util/dateRange";
import { splitStay } from "../../util/holdSplit";
import { reservationCode, reservationMatch, sameReservation } from "../../util/reservationCode";
import { keepStay, oneAirbnbStay } from "../../util/cancelledStays";
import BookingRequest from "../../model/bookingRequestSchema";

/** `count` night keys from `first`, yyyy-MM-dd. */
const nightKeys = (first: string, count: number): string[] =>
  Array.from({ length: count }, (_, i) => new Date(Date.parse(`${first}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10));

/** The prices the host set on this room on those nights (model/lastMinuteDealSchema). */
const setPricesOn = async (room: any, nights: string[]): Promise<Map<string, number>> =>
  new Map((await LastMinuteDeal.find({ room, night: { $in: nights } }).lean()).map((x) => [x.night, Number(x.price)] as const));

export const dayResolvers = {
  Date: GraphQLDate,
  Query: {
    days: async () => {
      return await Day.find()
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    day: async (_: unknown, { _id }: any) => {
      return await Day.findById(_id)
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    hostDays: async (_: unknown, { calendarId }: any) => {
      return await Day.find({ calendar: calendarId })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    airBnBDays: async (_: unknown, { calendar, guest }: any) => {
      return await Day.find({ calendar, "bookings.guest": guest })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    airBnBBookingCount: async (_: unknown, { guest }: any) => {
      return await Day.aggregate([
        { $unwind: "$bookings" },
        {
          $match: {
            "bookings.guest": mongoose.Types.ObjectId.createFromHexString(guest),
            "bookings.alias": { $nin: ["", null] },
          },
        },
        {
          $group: {
            _id: {
              alias: "$bookings.alias",
              room: "$bookings.room",
              startDate: "$bookings.startDate",
            },
          },
        },
        {
          $group: {
            _id: { alias: "$_id.alias", room: "$_id.room" },
            DistinctStartDateCount: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            Alias: "$_id.alias",
            RoomObjectId: "$_id.room",
            DistinctStartDateCount: 1,
          },
        },
        { $sort: { Alias: 1 } },
      ]);
    },
    guestBookingCount: async (_: unknown, { calendarId }: any) => {
      return await Day.aggregate([
        {
          $match: {
            calendar: mongoose.Types.ObjectId.createFromHexString(calendarId),
          },
        },
        { $unwind: "$bookings" },
        { $match: { "bookings.description": { $not: { $regex: "airbnb" } } } },
        {
          $group: {
            _id: { guest: "$bookings.guest", startDate: "$bookings.startDate" },
          },
        },
        {
          $group: {
            _id: "$_id.guest",
            DistinctStartDateCount: { $sum: 1 },
            FirstStayDate: { $min: "$_id.startDate" },
          },
        },
        {
          $project: {
            _id: 0,
            GuestId: { $toString: "$_id" },
            DistinctStartDateCount: 1,
            FirstStayDate: { $dateToString: { format: "%Y-%m-%d", date: "$FirstStayDate" } },
          },
        },
      ]);
    },
    calendarBookingsByGuest: async (_: unknown, { calendarId, phone }: any) => {
      const cal = await Calendar.findById(calendarId);
      if (!cal) return [];

      const guest = await Guest.findOne({ host: cal.host, phone: { $regex: phoneRegex(phone) } });
      if (!guest) return [];

      const days = await Day.find({ calendar: calendarId, "bookings.guest": guest._id })
        .sort({ date: 1 });

      // Collect this guest's nights per room, keeping each night's OWN reserved
      // flag + meta. Reserved (R) nights ARE included now — but status is resolved
      // PER STAY below (not once per room), so an unpaid hold is correctly labeled
      // "reserved" and can never be mislabeled "confirmed" by a same-room stay.
      type Night = { date: Date; reserved: boolean; price: number; meta: any };
      const roomNights = new Map<string, Night[]>();
      for (const day of days) {
        for (const booking of day.bookings as any[]) {
          if (booking.guest?.toString() !== guest._id.toString()) continue;
          const roomId = booking.room?._id?.toString() ?? booking.room?.toString();
          if (!roomNights.has(roomId)) roomNights.set(roomId, []);
          roomNights.get(roomId)!.push({
            date: day.date,
            reserved: !!booking.reserved,
            // The rate this night was booked at — its OWN, so a stay whose rate
            // changed partway through is still added up night by night.
            price: Number(booking.price) || 0,
            meta: {
              id: booking._id.toString(),
              numberOfGuests: booking.numberOfGuests ?? 1,
              createdAt: (day as any).createdAt?.toISOString() ?? day.date.toISOString(),
              fees: (booking.fees ?? []).map((f: any) => ({ label: f.label, amount: f.amount })),
              // What the guest told the host they would pay by. Shown back to
              // them in TiBook, so a hold is their own promise rather than an
              // unexplained "pending payment".
              expectedPayDate: booking.expectedPayDate ?? "",
            },
          });
        }
      }

      // Split each room's nights into stays — a new stay starts on a date gap OR a
      // change in reserved status, so every stay is homogeneous (all reserved or
      // all confirmed) and carries its own start-night meta.
      const result: any[] = [];
      for (const [roomId, nights] of roomNights) {
        nights.sort((a, b) => a.date.getTime() - b.date.getTime());
        let i = 0;
        while (i < nights.length) {
          const start = nights[i];
          let j = i;
          while (
            j + 1 < nights.length &&
            differenceInCalendarDays(nights[j + 1].date, nights[j].date) === 1 &&
            nights[j + 1].reserved === start.reserved
          )
            j++;
          // What the stay cost: every night at the price it was booked at, and
          // the fees ONCE. Fees are per stay but stored on every night, so they
          // come from the start night's meta alone — adding them per night
          // would charge a 4-night stay's cleaning fee four times.
          //
          // TiBook shows this to the guest as what they paid. It used to have
          // only the guest's CURRENT agreed rate to go on, which is not what an
          // older stay cost if the rate has changed since.
          let nightsTotal = 0;
          for (let k = i; k <= j; k++) nightsTotal += nights[k].price;
          const feesTotal = (start.meta.fees as { amount: number }[]).reduce(
            (sum, f) => sum + (Number(f.amount) || 0),
            0,
          );
          result.push({
            ...start.meta,
            guestName: guest.name,
            date: start.date.toISOString(),
            room: roomId,
            duration: j - i + 1,
            status: start.reserved ? "reserved" : "confirmed",
            total: nightsTotal + feesTotal,
          });
          i = j + 1;
        }
      }

      return result;
    },
    availableRooms: async (_: unknown, { calendar, date, duration }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date.split("T")[0], timeZone);
      const dates = buildDateRange(localDate, duration);

      const occupiedDays = await Day.find({ calendar, date: { $in: dates } });

      const unavailableRoomIds = new Set<string>();
      for (const day of occupiedDays) {
        if (day.isBlocked) {
          const cal = await Calendar.findById(calendar);
          if (!cal) throw new Error("Calendar not found");
          const allRooms = await Room.find({ host: cal.host, active: true });
          allRooms.forEach((r) => unavailableRoomIds.add(r._id.toString()));
          break;
        }
        for (const booking of day.bookings as any[]) {
          unavailableRoomIds.add(booking.room.toString());
        }
        for (const blockedRoom of day.blockedRooms as any[]) {
          unavailableRoomIds.add(blockedRoom.toString());
        }
      }

      const cal = await Calendar.findById(calendar);
      if (!cal) throw new Error("Calendar not found");

      // Also block rooms that are reserved by another guest for overlapping dates
      const reservedReqs = await BookingRequest.find({ host: cal.host, status: "reserved" });
      for (const req of reservedReqs) {
        const reqEnd = addDays(req.date, req.duration - 1);
        if (req.date <= dates[dates.length - 1] && reqEnd >= dates[0]) {
          unavailableRoomIds.add(req.room.toString());
        }
      }

      return await Room.find({
        host: cal.host,
        active: true,
        _id: { $nin: [...unavailableRoomIds] },
      });
    },
  },
  Mutation: {
    blockDay: async (_: unknown, { calendar, date }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date, timeZone);

      const day = await Day.findOne({ date: localDate });

      if (day) {
        return await Day.findByIdAndUpdate(
          { _id: day._id },
          { isBlocked: true },
          { runValidators: true, new: true }
        );
      } else {
        return await new Day({ calendar, date: localDate, isBlocked: true }).save();
      }
    },
    blockManyDays: async (_: unknown, { calendar, dates }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const currentDate = startOfToday();

      const validDates = dates.filter((date: Date) => {
        const localDate = toZonedTime(date, timeZone);
        return isAfter(localDate, currentDate);
      });

      const bulkOps = validDates.map((date: Date) => {
        const localDate = toZonedTime(date, timeZone);
        return {
          updateOne: {
            filter: {
              calendar,
              date: localDate,
              $or: [
                { guest: { $exists: false } },
                { guest: null },
                { room: { $exists: false } },
                { room: null },
              ],
            },
            update: { $set: { isBlocked: true } },
            upsert: true,
          },
        };
      });

      await Day.bulkWrite(bulkOps, { ordered: false });
      return await Day.find();
    },
    blockRange: async (_: unknown, { calendar, date, duration }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date, timeZone);

      if (isBefore(localDate, startOfToday())) {
        throw new Error("Cannot block past days");
      }

      const dates = buildDateRange(localDate, duration);

      const bulkOps = dates.map((date: Date) => ({
        updateOne: {
          filter: { calendar, date },
          update: { $set: { isBlocked: true } },
          upsert: true,
        },
      }));

      await Day.bulkWrite(bulkOps);
      return await Day.find({ date: { $in: dates } });
    },
    unblockDay: async (_: unknown, { calendar, date }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date, timeZone);

      return await Day.findOneAndUpdate(
        { calendar, date: localDate },
        { isBlocked: false },
        { runValidators: true, new: true }
      );
    },
    unblockManyDays: async (_: unknown, { calendar, dates }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      let localDates: Date[] = [];

      const bulkOperation = dates.map((date: Date) => {
        const localDate = toZonedTime(date, timeZone);
        localDates.push(localDate);
        return {
          updateOne: {
            filter: { calendar, date: localDate },
            update: { $set: { isBlocked: false } },
          },
        };
      });

      await Day.bulkWrite(bulkOperation, { ordered: false });
      return await Day.find({ calendar, date: { $in: localDates } });
    },
    unblockRange: async (_: unknown, { calendar, startDate, endDate }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localStartDate = toZonedTime(startDate, timeZone);
      const localEndDate = toZonedTime(endDate, timeZone);

      const today = startOfToday();
      let currentDate = localStartDate;
      if (isBefore(currentDate, today) || isEqual(currentDate, today)) {
        currentDate = addDays(today, 1);
      }

      const datesInRange: Date[] = [];
      while (isBefore(currentDate, addDays(localEndDate, 1))) {
        datesInRange.push(currentDate);
        currentDate = addDays(currentDate, 1);
      }

      const bulkOps = datesInRange.map((date: Date) => ({
        updateOne: {
          filter: { calendar, date },
          update: { $set: { isBlocked: false } },
        },
      }));

      await Day.bulkWrite(bulkOps, { ordered: false });
      return await Day.find({ calendar, date: { $in: datesInRange } });
    },
    blockRoom: async (_: unknown, { calendar, room, date, duration }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date.split("T")[0], timeZone);

      if (isBefore(localDate, startOfToday())) {
        throw new Error("Cannot block past days");
      }

      const dates = buildDateRange(localDate, duration);

      const conflictingDays = await Day.find({
        calendar,
        date: { $in: dates },
        $or: [{ bookings: { $elemMatch: { room } } }],
      });

      if (conflictingDays.length > 0) {
        const conflictingDates = conflictingDays.map((day) =>
          format(toZonedTime(day.date, timeZone), "yyyy-MM-dd")
        );
        throw new Error(`The following dates are unavailable: ${conflictingDates.join(", ")}`);
      }

      const bulkOperation = dates.map((bookingDate) => ({
        updateOne: {
          filter: { calendar, date: bookingDate },
          update: { $addToSet: { blockedRooms: room } },
          upsert: true,
        },
      }));

      await Day.bulkWrite(bulkOperation);

      return await Day.find({ calendar, date: { $in: dates } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    unblockRoom: async (_: unknown, { calendar, room, date, duration }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date.split("T")[0], timeZone);
      const dates = buildDateRange(localDate, duration);

      const bulkOperation = dates.map((bookingDate) => ({
        updateOne: {
          filter: { calendar, date: bookingDate },
          update: { $pull: { blockedRooms: new mongoose.Types.ObjectId(room) } },
        },
      }));

      await Day.bulkWrite(bulkOperation);

      return await Day.find({ calendar, date: { $in: dates } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    bookDays: async (
      _: unknown,
      { calendar, date, guest, isAirBnB, numberOfGuests, room, duration, reserved, byNight }: any
    ) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date.split("T")[0], timeZone);
      const dates = buildDateRange(localDate, duration);

      const conflictingDays = await Day.find({
        calendar,
        date: { $in: dates },
        $or: [
          { isBlocked: true },
          { bookings: { $elemMatch: { room, "guest.name": { $ne: "AirBnB" } } } },
          { blockedRooms: room },
        ],
      });

      if (conflictingDays.length > 0) {
        const conflictingDates = conflictingDays.map((day) =>
          format(toZonedTime(day.date, timeZone), "yyyy-MM-dd")
        );
        throw new Error(`The following dates are unavailable: ${conflictingDates.join(", ")}`);
      }

      const currentRoom = await Room.findById(room);
      const roomPrice = currentRoom?.price;

      const currentGuest = await Guest.findById(guest);
      const notes = currentGuest?.name !== "AirBnB" ? currentGuest?.notes : "";
      const alias = currentGuest?.name !== "AirBnB" ? currentGuest?.alias : "";

      // What this booking earns, frozen at creation. Use the guest's own rate for
      // this room and fall back to the room base only when they have no entry.
      // `??` not `||`, so a deliberate $0 (comped family stay) survives.
      // Because every booking stores its own earning, changing a guest's rate
      // later affects new bookings only — past ones keep what they earned.
      const guestRate = currentGuest?.pricing?.find(
        (p: any) => String(p.room) === String(room)
      )?.price;
      const stampedPrice = guestRate ?? roomPrice ?? 0;

      // A stay the host adds by hand costs what the same nights booked on TiBook
      // do (util/nightFees): Mon–Thu nights at the room's Mon–Thu rate, and a
      // night the host set a price on at that price. It was stamped at the
      // Fri–Sun rate on every night, so a Monday in Queen came to $68 where
      // TiMag's own calendar said $85 (host, 2026-12-31: "Yes, fix that too",
      // then "Yes, use my price").
      //
      // Only when asked (`byNight`): TiBook's own booking adds its fees itself
      // (util/autoBookRequest), an AirBnB stay is paid through AirBnB, and a
      // stay modified on the same nights keeps what it was booked at. The
      // loyalty discount is not put on here: TiMag's Apply does, below.
      let priceFees: { label: string; amount: number }[] = [];
      if (byNight && !isAirBnB && currentRoom && currentGuest && currentGuest.name !== "AirBnB") {
        const nights = nightKeys(String(date).split("T")[0], duration);
        priceFees = nightFees({
          room: currentRoom,
          nights,
          setOn: await setPricesOn(room, nights),
          ownRate: guestRate ?? null,
          price: stampedPrice,
          loyaltyPerNight: Number(currentGuest.loyaltyDiscountPerNight) || 0,
        }).fees;
      }

      const bulkOperation = dates.map((bookingDate) => ({
        updateOne: {
          filter: { calendar, date: bookingDate },
          update: {
            $set: { isAirBnB },
            $addToSet: {
              bookings: {
                guest,
                room,
                notes,
                alias,
                price: stampedPrice,
                bookedOn: format(new Date(), "yyyy-MM-dd"),
                duration,
                numberOfGuests,
                // Three or more people in a room built for two means the sofa
                // bed is needed, so the request starts ON rather than waiting
                // for somebody to remember. A DEFAULT, not a rule: the host can
                // untick it on the booking, and nothing re-ticks it.
                sofaBed: (numberOfGuests ?? 1) >= SOFA_BED_FROM_GUESTS,
                startDate: dates[0],
                endDate: dates[dates.length - 1],
                reserved: reserved ?? false,
                ...(priceFees.length > 0 ? { fees: priceFees } : {}),
              },
            },
          },
          upsert: true,
        },
      }));

      await Day.bulkWrite(bulkOperation);

      return await Day.find({ calendar, date: { $in: dates } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    bookAirBnB: async (
      _: unknown,
      { calendar, date, guest, description, room, duration }: any
    ) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const localDate = toZonedTime(date.split("T")[0], timeZone);

      // Canonical span for the whole reservation — every night shares these values.
      // Reconcile ALL nights in the span (not just missing ones): when a reservation is
      // extended/shifted, the overlapping nights must be corrected in place, otherwise they
      // keep stale startDate/endDate/duration and the stay renders as a split bar.
      const spanStart = localDate;
      const spanEnd = addDays(localDate, duration - 1);
      const allDates: Date[] = [];
      for (let i = 0; i < duration; i++) allDates.push(addDays(localDate, i));

      // A span is in the past only when its LAST night is. It used to be
      // refused on its FIRST night, which made a running stay impossible to
      // extend: Kyle (King, Oct 2–6) added a night from inside the house, the
      // feed said Oct 2–7 within the hour, and the sync could not write it —
      // "Cannot book past days" — for as long as he was staying. Nights that
      // have already passed are still never invented (see below); they are
      // only brought onto the one span.
      if (isBefore(spanEnd, startOfToday())) {
        throw new Error("Cannot book past days");
      }

      const currentRoom = await Room.findById(room);
      const roomPrice = currentRoom?.price;

      // Nights in this span that already hold THIS reservation (matched by its unique
      // AirBnB code in `description`). Used to decide update-in-place vs. add.
      // By the CODE, not the whole text: the description also carries the
      // guest's phone digits, and when those changed the night stopped matching
      // and the stay was written onto it a second time (Dejah, King, Oct 2026).
      const sameStay = reservationMatch(description);
      const roomObjectId = new mongoose.Types.ObjectId(room);
      const nightsOfThisStay = () =>
        Day.find({
          calendar,
          date: { $gte: spanStart, $lte: spanEnd },
          bookings: { $elemMatch: { description: sameStay, room } },
        });
      let existing = await nightsOfThisStay();

      // A stay typed in by hand, now reaching the feed. Last-minute stays often
      // are not in the feed at first, and when one arrived later it was written
      // beside the hand-entered copy, so the room counted twice. The code the
      // host saved says they are one stay: it becomes the feed's from here, in
      // place, and keeps its payout, name and guest count.
      const code = reservationCode(description);
      if (existing.length === 0 && code !== description) {
        const adopted = await Day.updateMany(
          {
            calendar,
            bookings: { $elemMatch: { room, confirmationCode: code, description: { $in: ["", null] } } },
          },
          { $set: { "bookings.$[b].description": description } },
          { arrayFilters: [{ "b.confirmationCode": code, "b.room": roomObjectId }] },
        );
        if (adopted.modifiedCount > 0) existing = await nightsOfThisStay();
      }

      // A stay entered without the code: from AirBnB's alert (util/airbnbAlerts),
      // which rarely carries it, or by the host, who may not type it. AirBnB
      // sells a room once a night, so its stay in this room from this day is
      // this one; a different code says it is not. The host's own only when the
      // nights agree too (2026-12-25: a stay added by hand because its alert's
      // did not show would have been there twice once the feed listed it).
      for (const whose of [{ fromAlert: true }, { duration }]) {
        if (existing.length > 0 || code === description) break;
        const mine: Record<string, any> = {
          // Never a direct guest's stay: those have no description or code either.
          guest: new mongoose.Types.ObjectId(String(guest)),
          room: roomObjectId,
          ...whose,
          startDate: spanStart,
          description: { $in: ["", null] },
          confirmationCode: { $in: ["", null, code] },
        };
        const adopted = await Day.updateMany(
          { calendar, bookings: { $elemMatch: mine } },
          { $set: { "bookings.$[b].description": description } },
          { arrayFilters: [Object.fromEntries(Object.entries(mine).map(([k, v]) => [`b.${k}`, v]))] },
        );
        if (adopted.modifiedCount > 0) existing = await nightsOfThisStay();
      }
      const existingDateSet = new Set(existing.map((d) => d.date.toISOString()));

      // Preserve a host-set alias if one already exists on any night of this reservation,
      // so updating the span (or filling a new night) never wipes the guest's name.
      let preservedAlias = "";
      for (const d of existing) {
        const b = d.bookings.find(
          (bk: any) => sameReservation(bk.description, description) && String(bk.room) === String(room)
        );
        if (b?.alias) { preservedAlias = b.alias; break; }
      }

      // A night added to a stay that already exists is a night of THAT stay:
      // the payout, the guest count, the notes and the fees are per stay and
      // written on every night, so a new night without them would read as a
      // night that earned nothing, and the stay's total would shrink by a
      // fifth for having grown. Cloned from a night the stay already has.
      const template: any = existing
        .flatMap((d) => d.bookings as any[])
        .find((bk) => sameReservation(bk.description, description) && String(bk.room) === String(room));
      const carried = template
        ? {
            price: template.price,
            bookedOn: template.bookedOn ?? "",
            confirmationCode: template.confirmationCode ?? "",
            numberOfGuests: template.numberOfGuests ?? 1,
            alias: template.alias ?? "",
            notes: template.notes ?? "",
            airbnbPrice: template.airbnbPrice ?? 0,
            fees: (template.fees ?? []).map((f: any) => ({ label: f.label, amount: f.amount })),
            earlyCheckin: !!template.earlyCheckin,
            earlyCheckinAt: template.earlyCheckinAt ?? "",
            lateCheckout: !!template.lateCheckout,
            sofaBed: !!template.sofaBed,
            specialRequest: template.specialRequest ?? "",
          }
        : {
            price: roomPrice,
            bookedOn: format(new Date(), "yyyy-MM-dd"),
            numberOfGuests: 1,
            alias: preservedAlias,
          };

      const bulkOperation = allDates
        // A night that has passed and was never booked is not written now:
        // the span's history is what happened, not what the feed says today.
        .filter(
          (bookingDate) =>
            existingDateSet.has(bookingDate.toISOString()) || !isBefore(bookingDate, startOfToday()),
        )
        .map((bookingDate) =>
        existingDateSet.has(bookingDate.toISOString())
          ? {
              // Existing night: fix the span in place, keeping alias/notes/flags intact.
              updateOne: {
                filter: { calendar, date: bookingDate },
                update: {
                  $set: {
                    isAirBnB: true,
                    "bookings.$[b].startDate": spanStart,
                    "bookings.$[b].endDate": spanEnd,
                    "bookings.$[b].duration": duration,
                    // The feed's latest text, so the phone digits shown are current.
                    "bookings.$[b].description": description,
                  },
                },
                arrayFilters: [{ "b.description": sameStay, "b.room": roomObjectId }],
              },
            }
          : {
              // Missing night: add it, carrying the preserved alias.
              updateOne: {
                filter: { calendar, date: bookingDate },
                update: {
                  $set: { isAirBnB: true },
                  $addToSet: {
                    bookings: {
                      guest,
                      room,
                      description,
                      duration,
                      startDate: spanStart,
                      endDate: spanEnd,
                      ...carried,
                    },
                  },
                },
                upsert: true,
              },
            }
      );

      await Day.bulkWrite(bulkOperation);

      return await Day.find({ calendar, date: { $in: allDates } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    unbookAirBnB: async (_: unknown, { calendar, guest, bookings }: any) => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      for await (const { room, date } of bookings) {
        const localDate = toZonedTime(date.split("T")[0], timeZone);
        await Day.updateOne(
          { calendar, date: localDate, "bookings.room": room, "bookings.guest": guest },
          { $pull: { bookings: { guest, room } } }
        );
      }

      return true;
    },
    updateBookingGuest: async (
      _: unknown,
      { _id, alias, notes, earlyCheckin, earlyCheckinAt, lateCheckout, sofaBed, specialRequest, numberOfGuests, confirmationCode }: any
    ) => {
      const updateBody: {
        "bookings.$[matchingBooking].alias"?: string;
        "bookings.$[matchingBooking].notes"?: string;
        "bookings.$[matchingBooking].earlyCheckin"?: boolean;
        "bookings.$[matchingBooking].earlyCheckinAt"?: string;
        "bookings.$[matchingBooking].lateCheckout"?: boolean;
        "bookings.$[matchingBooking].sofaBed"?: boolean;
        "bookings.$[matchingBooking].specialRequest"?: string;
        "bookings.$[matchingBooking].numberOfGuests"?: number;
      } = {};

      if (alias) updateBody["bookings.$[matchingBooking].alias"] = alias;
      if (notes) updateBody["bookings.$[matchingBooking].notes"] = notes;
      if (earlyCheckin !== undefined) updateBody["bookings.$[matchingBooking].earlyCheckin"] = earlyCheckin;
      // The hour only as "HH:mm", so every list can sort and say it; anything
      // else is dropped rather than stored as a time nobody can read. Turning
      // early check-in off clears the hour with it, so a stale "1pm" never
      // comes back if the box is ticked again for another reason.
      if (earlyCheckinAt !== undefined)
        updateBody["bookings.$[matchingBooking].earlyCheckinAt"] = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(earlyCheckinAt)) ? String(earlyCheckinAt) : "";
      if (earlyCheckin === false) updateBody["bookings.$[matchingBooking].earlyCheckinAt"] = "";
      if (lateCheckout !== undefined) updateBody["bookings.$[matchingBooking].lateCheckout"] = lateCheckout;
      if (sofaBed !== undefined) updateBody["bookings.$[matchingBooking].sofaBed"] = sofaBed;
      // Not truthiness: "" is the host clearing a request that no longer holds.
      if (specialRequest !== undefined)
        updateBody["bookings.$[matchingBooking].specialRequest"] = String(specialRequest).trim();
      if (numberOfGuests) updateBody["bookings.$[matchingBooking].numberOfGuests"] = numberOfGuests;

      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      const calendar = dayOfBooking?.calendar;
      const currentBooking = dayOfBooking?.bookings.find((booking) => booking.id === _id);

      let startDate = currentBooking?.startDate;
      let endDate = currentBooking?.endDate;
      if (!startDate || !endDate) {
        startDate = dayOfBooking!.date;
        endDate = addDays(dayOfBooking!.date, (currentBooking?.duration ?? 1) - 1);
      }

      // The sofa bed comes ON as the guest count crosses to three — on the
      // server, so every way a count arrives does it. It used to happen only
      // when the booking was made (bookDays) or edited in the booking window:
      // an AirBnB stay arrives from the feed as 1 guest and gets its real count
      // from the pasted reservation, and that path never ticked it. Vincent's
      // three in Queen showed no sofa bed in TiWork on the morning (host,
      // 2026-10-08). Only on crossing, and only when the caller did not say:
      // unticked by the host, it stays unticked.
      if (
        sofaBed === undefined &&
        numberOfGuests &&
        numberOfGuests >= SOFA_BED_FROM_GUESTS &&
        (currentBooking?.numberOfGuests ?? 1) < SOFA_BED_FROM_GUESTS
      ) {
        updateBody["bookings.$[matchingBooking].sofaBed"] = true;
      }

      const currentGuest = await Guest.findById(currentBooking?.guest);

      if (currentGuest?.name !== "AirBnB" && notes) {
        await Guest.findByIdAndUpdate(currentBooking?.guest, { notes }, { runValidators: true });
        await Day.updateMany(
          { calendar, "bookings.guest": currentBooking?.guest, "bookings.room": currentBooking?.room },
          { $set: { "bookings.$[matchingBooking].notes": notes } },
          {
            arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
            runValidators: true,
          }
        );
      }

      if (currentGuest?.name !== "AirBnB" && alias) {
        await Guest.findByIdAndUpdate(currentBooking?.guest, { alias }, { runValidators: true });
        await Day.updateMany(
          { calendar, "bookings.guest": currentBooking?.guest, "bookings.room": currentBooking?.room },
          { $set: { "bookings.$[matchingBooking].alias": alias } },
          {
            arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
            runValidators: true,
          }
        );
      }

      // Hand-entered AirBnB stays only, and only this one. All AirBnB stays share
      // a guest, so guest + room would stamp the code on another reservation on
      // the same night, and the sync would then treat the two as one stay.
      if (
        confirmationCode !== undefined &&
        currentGuest?.name === "AirBnB" &&
        !currentBooking?.description
      ) {
        await Day.updateMany(
          {
            calendar,
            date: { $gte: startDate, $lte: endDate },
            "bookings.room": currentBooking?.room,
          },
          {
            $set: {
              "bookings.$[b].confirmationCode": String(confirmationCode)
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, ""),
            },
          },
          {
            arrayFilters: [
              {
                "b.guest": currentBooking?.guest,
                "b.room": currentBooking?.room,
                "b.startDate": startDate,
                "b.endDate": endDate,
                "b.description": { $in: ["", null] },
              },
            ],
          },
        );
      }

      // Nothing else to write when only the code was sent, and an array filter
      // that no update uses is an error in Mongo.
      if (Object.keys(updateBody).length > 0) {
        await Day.updateMany(
          {
            calendar,
            date: { $gte: startDate, $lte: endDate },
            "bookings.guest": currentBooking?.guest,
            "bookings.room": currentBooking?.room,
          },
          { $set: updateBody },
          {
            arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
            runValidators: true,
          }
        );
      }

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    updateBookingAirbnbPrice: async (_: unknown, { _id, airbnbPrice }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");

      const calendar = dayOfBooking.calendar;
      const currentBooking = dayOfBooking.bookings.find((booking: any) => booking.id === _id);

      let startDate = currentBooking?.startDate;
      let endDate = currentBooking?.endDate;
      if (!startDate || !endDate) {
        startDate = dayOfBooking.date;
        endDate = addDays(dayOfBooking.date, (currentBooking?.duration ?? 1) - 1);
      }

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $set: { "bookings.$[matchingBooking].airbnbPrice": airbnbPrice } },
        {
          arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
          runValidators: true,
        }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    // Per-stay extra fees (parking, cleaning, cancellation, …). Written onto
    // every night of the stay via arrayFilters, exactly like the AirBnB payout,
    // so any night the frontend reads carries the same fee list.
    updateBookingFees: async (_: unknown, { _id, fees, loyaltyPerNight }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");

      const calendar = dayOfBooking.calendar;
      const currentBooking = dayOfBooking.bookings.find((booking: any) => booking.id === _id);

      let startDate = currentBooking?.startDate;
      let endDate = currentBooking?.endDate;
      if (!startDate || !endDate) {
        startDate = dayOfBooking.date;
        endDate = addDays(dayOfBooking.date, (currentBooking?.duration ?? 1) - 1);
      }

      // Normalize: keep labeled lines, coerce amounts to numbers.
      let cleanFees: { label: string; amount: number }[] = (Array.isArray(fees) ? fees : [])
        .map((f: any) => ({ label: String(f?.label ?? "").trim(), amount: Number(f?.amount) || 0 }))
        .filter((f: any) => f.label !== "" || f.amount !== 0);

      // With a loyalty discount per night given (0 for none), the stay's nights
      // are priced again at it: its night fees and its discount are worked out
      // here and `fees` holds only the rest, parking and the like. They belong
      // together, because whether a price the host set is a deal depends on
      // what the guest pays otherwise, and a deal night takes no discount
      // (util/nightPrice). Without it the list is written as sent.
      const guest: any = typeof loyaltyPerNight === "number" ? await Guest.findById(currentBooking?.guest).lean() : null;
      const room: any = guest && guest.name !== "AirBnB" ? await Room.findById(currentBooking?.room).lean() : null;
      if (room) {
        const nights = nightKeys(new Date(startDate).toISOString().slice(0, 10), differenceInCalendarDays(endDate, startDate) + 1);
        const own = guest.pricing?.find((p: any) => String(p.room) === String(room._id))?.price;
        const worked = nightFees({
          room,
          nights,
          setOn: await setPricesOn(room._id, nights),
          ownRate: own == null ? null : Number(currentBooking?.price) || 0,
          price: Number(currentBooking?.price) || 0,
          loyaltyPerNight,
        });
        cleanFees = [
          ...worked.fees,
          ...cleanFees.filter((f) => f.label !== LOYALTY_FEE_LABEL && !NIGHT_FEE_LABELS.includes(f.label)),
          ...(worked.loyalty ? [worked.loyalty] : []),
        ];
      }

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $set: { "bookings.$[matchingBooking].fees": cleanFees } },
        {
          arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
          runValidators: true,
        }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    markAirBnBBlocked: async (_: unknown, { _id, blocked }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");

      const calendar = dayOfBooking.calendar;
      const currentBooking = dayOfBooking.bookings.find((booking: any) => booking.id === _id);
      const startDate = currentBooking?.startDate;
      const endDate = currentBooking?.endDate;

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $set: { "bookings.$[matchingBooking].airbnbBlocked": blocked } },
        {
          arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
          runValidators: true,
        }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    // Flips reserved (soft hold) on/off for the WHOLE stay the booking _id belongs to —
    // same guest+room across startDate..endDate — mirroring markAirBnBBlocked.
    setBookingReserved: async (_: unknown, { _id, reserved }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");

      const calendar = dayOfBooking.calendar;
      const currentBooking = dayOfBooking.bookings.find((booking: any) => booking.id === _id);
      const startDate = currentBooking?.startDate;
      const endDate = currentBooking?.endDate;

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $set: { "bookings.$[matchingBooking].reserved": reserved } },
        {
          arrayFilters: [{ "matchingBooking.guest": currentBooking?.guest, "matchingBooking.room": currentBooking?.room }],
          runValidators: true,
        }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    // Soft-holds SOME nights of a stay by splitting it (util/holdSplit): each run
    // of picked nights becomes a held stay of its own, the rest stays as it was,
    // and the stay's fees stay on one part only. All nights picked is the whole
    // stay held, as setBookingReserved does (host, 2026-10-10).
    holdNights: async (_: unknown, { _id, nights }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");
      const calendar = dayOfBooking.calendar;
      const cb: any = dayOfBooking.bookings.find((booking: any) => booking.id === _id);
      if (!cb?.startDate || !cb?.endDate) throw new Error("This stay has no dates to split.");

      // An AirBnB payout is recorded once per stay; split, every part would
      // count it. AirBnB stays are paid through AirBnB, never held here.
      const guest: any = await Guest.findById(cb.guest).select("name").lean();
      if (guest?.name === "AirBnB" || (cb.airbnbPrice ?? 0) > 0) {
        throw new Error("An AirBnB stay can't be partly held.");
      }

      const stayFilter = {
        "matchingBooking.guest": cb.guest,
        "matchingBooking.room": cb.room,
        "matchingBooking.startDate": cb.startDate,
      };
      const stayDays: any[] = await Day.find({
        calendar,
        date: { $gte: cb.startDate, $lte: cb.endDate },
        "bookings.guest": cb.guest,
        "bookings.room": cb.room,
      })
        .select("date")
        .sort({ date: 1 })
        .lean();
      const keyOf = (d: Date) => new Date(d).toISOString().slice(0, 10);
      const dateOf = new Map(stayDays.map((d) => [keyOf(d.date), d.date]));
      const picked = new Set((nights as string[]).filter((n) => dateOf.has(n)));
      if (picked.size === 0) throw new Error("None of those nights are in this stay.");

      const parts = splitStay([...dateOf.keys()], picked);
      for (const part of parts) {
        const first = dateOf.get(part.nights[0])!;
        const last = dateOf.get(part.nights[part.nights.length - 1])!;
        await Day.updateMany(
          { calendar, date: { $gte: first, $lte: last }, "bookings.guest": cb.guest, "bookings.room": cb.room },
          {
            $set: {
              "bookings.$[matchingBooking].startDate": first,
              "bookings.$[matchingBooking].endDate": last,
              "bookings.$[matchingBooking].duration": part.nights.length,
              "bookings.$[matchingBooking].reserved": part.held ? true : !!cb.reserved,
              "bookings.$[matchingBooking].fees": part.keepsFees ? cb.fees ?? [] : [],
            },
          },
          { arrayFilters: [stayFilter], runValidators: true },
        );
      }

      return await Day.find({ calendar, date: { $gte: cb.startDate, $lte: cb.endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    // The guest's answer to "when will you send payment?". Written across every
    // night of the stay, the same way reserved and fees are — a stay is one
    // promise, not one promise per night.
    updateBookingExpectedPayDate: async (_: unknown, { _id, expectedPayDate }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      if (!dayOfBooking) throw new Error("Booking not found");

      const calendar = dayOfBooking.calendar;
      const currentBooking = dayOfBooking.bookings.find((booking: any) => booking.id === _id);

      // Older stays predate startDate/endDate; fall back to the night this
      // booking row sits on plus its duration, as updateBookingFees does.
      let startDate = currentBooking?.startDate;
      let endDate = currentBooking?.endDate;
      if (!startDate || !endDate) {
        startDate = dayOfBooking.date;
        endDate = addDays(dayOfBooking.date, (currentBooking?.duration ?? 1) - 1);
      }

      // "" clears the promise back to unasked. Anything else must be a plain
      // yyyy-MM-dd — dates are string-keyed everywhere in this app, and a Date
      // through a local timezone lands a day out for anyone east or west.
      const value = String(expectedPayDate ?? "").trim();
      if (value !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(value))
        throw new Error("expectedPayDate must be yyyy-MM-dd");

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $set: { "bookings.$[matchingBooking].expectedPayDate": value } },
        {
          arrayFilters: [
            {
              "matchingBooking.guest": currentBooking?.guest,
              "matchingBooking.room": currentBooking?.room,
            },
          ],
          runValidators: true,
        }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    unbookGuest: async (_: unknown, { _id }: any) => {
      const dayOfBooking = await Day.findOne({ "bookings._id": _id });
      const calendar = dayOfBooking?.calendar;
      const currentBooking = dayOfBooking?.bookings.find((booking) => booking.id === _id);
      const startDate = currentBooking?.startDate;
      const endDate = currentBooking?.endDate;

      // One AirBnB stay, never every AirBnB stay in the room. They all share one
      // guest record, so "this guest in this room" also took any other
      // reservation on those nights: removing a booking that failed AirBnB's ID
      // check would have deleted the real one that replaced it. A feed stay is
      // found by its code, on whichever nights carry it; a hand-entered one has
      // no code and is known by its span.
      const owner = currentBooking && (await Guest.findById(currentBooking.guest));
      if (owner?.name === "AirBnB") {
        const stay = oneAirbnbStay(currentBooking);
        // Kept first: AirBnB's alert may come after the host has already taken
        // the stay off, and asks what it paid. Never a reason not to remove it.
        await keepStay(calendar, _id, "host").catch((error: any) =>
          console.error("unbookGuest: could not keep the stay:", error?.message ?? error),
        );
        await Day.updateMany(
          { calendar, bookings: { $elemMatch: stay } },
          { $pull: { bookings: stay } } as any,
        );
        return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
          .populate("bookings.guest")
          .populate("bookings.room")
          .populate("blockedRooms");
      }

      await Day.updateMany(
        {
          calendar,
          date: { $gte: startDate, $lte: endDate },
          "bookings.guest": currentBooking?.guest,
          "bookings.room": currentBooking?.room,
        },
        { $pull: { bookings: { guest: currentBooking?.guest, room: currentBooking?.room } } },
        { runValidators: true }
      );

      return await Day.find({ calendar, date: { $gte: startDate, $lte: endDate } })
        .populate("bookings.guest")
        .populate("bookings.room")
        .populate("blockedRooms");
    },
    updateDay: async (
      _: unknown,
      { _id, isAirBnB, isBlocked, rooms, guests }: any
    ) => {
      const updatedData: {
        isAirBnB?: boolean;
        isBlocked?: boolean;
        rooms?: string;
        guests?: string;
      } = {};
      if (typeof isAirBnB !== "undefined" || isAirBnB !== null) updatedData.isAirBnB = isAirBnB;
      if (typeof isBlocked !== "undefined" || isBlocked !== null) updatedData.isBlocked = isBlocked;
      if (rooms) updatedData.rooms = rooms;
      if (guests) updatedData.guests = guests;

      return await Day.findByIdAndUpdate(_id, updatedData, {
        runValidators: true,
        new: true,
      });
    },
  },
};