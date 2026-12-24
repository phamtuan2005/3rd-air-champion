import mongoose from "mongoose";
import { isBefore, startOfToday } from "date-fns";
import { toZonedTime } from "date-fns-tz";

const daySchema = new mongoose.Schema(
  {
    calendar: {
      type: mongoose.Schema.ObjectId,
      ref: "Calendar",
      required: true,
    },
    date: { type: Date, required: true },
    isAirBnB: { type: Boolean, default: false },
    isBlocked: { type: Boolean, default: false },
    bookings: [
      {
        alias: { type: String, default: "" },
        notes: { type: String, default: "" },
        earlyCheckin: { type: Boolean, default: false },
        // The hour the early guest arrives, "HH:mm" in 24-hour time ("13:30"),
        // or "" when the host has not said. The yes/no alone told the cleaner
        // to go first but not by when (host, 2026-12-19: "12pm or 1pm or
        // 1:30pm we cannot put and let the system know"). Per stay, like
        // earlyCheckin, and cleared with it.
        earlyCheckinAt: { type: String, default: "" },
        lateCheckout: { type: Boolean, default: false },
        // A third special request beside the two check-in ones. Stored per
        // booking rather than per guest: the same guest may want it one stay
        // and not the next.
        sofaBed: { type: Boolean, default: false },
        // Anything else the room must be made ready with, in the host's words
        // ("comforter cover free of detergent odor"). Per STAY, on every night
        // like sofaBed — not `notes`, which is copied onto every booking the
        // guest has in that room and so cannot say "this stay". It goes to
        // the cleaner in TiWork: a request only the host knows about is one
        // nobody prepares (host, 2026-11-24).
        specialRequest: { type: String, default: "" },
        room: { type: mongoose.Schema.ObjectId, ref: "Room" },
        guest: { type: mongoose.Schema.ObjectId, ref: "Guest" },
        price: { type: Number, default: "0" },
        // "yyyy-MM-dd" the booking was created. Set on bookings made from now on;
        // bookings that predate this field simply have "".
        bookedOn: { type: String, default: "" },
        airbnbPrice: { type: Number, default: 0 },
        // Per-stay extra charges (parking, cleaning, cancellation, etc.) for
        // direct guests — copied onto every night of the stay like airbnbPrice,
        // counted ONCE in totals. amount may be negative for a discount.
        fees: [
          {
            label: { type: String, default: "" },
            amount: { type: Number, default: 0 },
          },
        ],
        description: { type: String, default: "" },
        // The AirBnB code of a stay entered by hand. It cannot go in `description`:
        // a reservation link there marks a stay as the feed's, and the sync would
        // delete it for being absent from the feed. Upper case. Per STAY, on every
        // night. A feed stay has its code in `description` and leaves this "".
        confirmationCode: { type: String, default: "" },
        // An AirBnB stay entered from an alert (util/airbnbAlerts), before
        // AirBnB's calendar listed it, usually with no code. When the calendar
        // does list a stay in the same room from the same day, it is this one
        // and not a second (bookAirBnB). Per STAY, on every night.
        fromAlert: { type: Boolean, default: false },
        duration: { type: Number, default: 1 },
        numberOfGuests: { type: Number, default: 0 },
        startDate: { type: Date },
        endDate: { type: Date },
        airbnbBlocked: { type: Boolean, default: false },
        reserved: { type: Boolean, default: false },
        // yyyy-MM-dd the GUEST said they would send payment, for a held
        // (reserved) stay. Their answer to "when will you pay?", kept so a hold
        // is a promise with a date on it rather than an open-ended hope — and so
        // a lapsed one can be seen. "" until asked. Per STAY: copied onto every
        // night like airbnbPrice and fees, read from the start night.
        expectedPayDate: { type: String, default: "" },
      },
    ],
    blockedRooms: [{ type: mongoose.Schema.ObjectId, ref: "Room" }],
  },
  { timestamps: true }
);

daySchema.index({ calendarId: 1, date: 1 }, { unique: true });
daySchema.index({ isAirBnB: 1 });
daySchema.index({ isBlocked: 1 });

daySchema.pre(
  ["updateOne", "updateMany", "findOneAndUpdate"],
  async function (next) {
    const dayId = this.getQuery()._id;
    const dayUpdate = this.getUpdate();
    const day = await mongoose.model("Day").findById(dayId);

    if (
      dayUpdate &&
      typeof dayUpdate === "object" &&
      !Array.isArray(dayUpdate)
    ) {
      if ("bookings" in dayUpdate) {
        if (day.isBlocked)
          return next(
            new Error("A blocked day cannot have a guest or a room assigned.")
          );
      }
    }
  }
);

daySchema.pre("save", function (next) {
  if (this.date) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    this.date = toZonedTime(this.date, timeZone);
  }

  if (this.isBlocked && this.bookings.length > 0) {
    return next(
      new Error("A blocked day cannot have a guest or a room assigned.")
    );
  }
  next();
});

export default mongoose.model("Day", daySchema);
