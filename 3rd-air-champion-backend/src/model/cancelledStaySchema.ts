import mongoose from "mongoose";

// An AirBnB stay that has come off the calendar, kept as it was (host,
// 2026-12-30: "by default we need to proactive remove the booking from TiMag
// and the cancelation fee matching to the profit"). See util/cancelledStays.
//
// Taking a stay off deletes every night of it, and with them the two things a
// cancellation still needs: what AirBnB was going to pay, and the reservation's
// code, without which the next sync would put the stay straight back for as long
// as AirBnB's calendar lags behind its own alert.
const cancelledStaySchema = new mongoose.Schema(
  {
    calendar: { type: mongoose.Schema.ObjectId, ref: "Calendar", required: true },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", required: true },
    startDate: { type: String, required: true }, // yyyy-MM-dd
    nights: { type: Number, default: 1 },
    alias: { type: String, default: "" },
    // The reservation's code, "" for a stay entered without one.
    code: { type: String, default: "" },
    // The whole stay's payout, 0 when the host had not typed it in.
    payout: { type: Number, default: 0 },
    // Every night as it was stored, so the stay can be put back whole.
    days: [{ _id: false, date: { type: Date }, booking: { type: mongoose.Schema.Types.Mixed } }],
    // Who took it off:
    //   alert  AirBnB's alert said it was cancelled
    //   feed   AirBnB's calendar stopped listing it
    //   host   the host removed it by hand
    by: { type: String, enum: ["alert", "feed", "host"], default: "host" },
    // The sync leaves this reservation out, whatever AirBnB's calendar says.
    stopped: { type: Boolean, default: false },
    stoppedAt: { type: Date },
    // The last sync that saw AirBnB's calendar still listing it.
    listedAt: { type: Date },
    // The host was told it is still listed long after the alert. Once.
    warned: { type: Boolean, default: false },
    // The host put the stay back.
    restored: { type: Boolean, default: false },
    // The cancellation alert it belongs to, and the fee written down for it.
    alert: { type: mongoose.Schema.ObjectId, ref: "AirbnbText", default: null },
    charge: { type: mongoose.Schema.ObjectId, ref: "Charge", default: null },
  },
  { timestamps: true },
);
cancelledStaySchema.index({ calendar: 1, room: 1, startDate: 1 });
// They name guests, and AirBnB's calendar has long dropped the stay by then.
cancelledStaySchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 60 * 60 });

export default mongoose.model("CancelledStay", cancelledStaySchema);
