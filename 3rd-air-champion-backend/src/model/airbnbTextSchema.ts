import mongoose from "mongoose";

// AirBnB's alerts to the host's phone, passed on by the phone: its texts
// (2026-12-23) and its app's notifications (2026-12-24, when a text had not
// arrived). Read by util/airbnbAlertText, checked by util/airbnbAlerts.
// Kept 60 days: long enough to learn how AirBnB words a booking, then gone,
// since they name guests.
//
// state:
//   checking  waiting for the next look at AirBnB's calendar
//   open      the host has something to do or decide
//   adding    claimed by the host's tap that is putting the stay in
//   done      nothing left to do
const airbnbTextSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    text: { type: String, default: "" },
    from: { type: String, enum: ["app", "text"], default: "text" },
    kind: { type: String, enum: ["booked", "request", "cancelled", "change", "message", "other"], default: "other" },
    title: { type: String, default: "" },
    body: { type: String, default: "" },
    guest: { type: String, default: "" },
    guests: { type: Number, default: 0 },
    startDate: { type: String, default: "" }, // yyyy-MM-dd
    nights: { type: Number, default: 0 },
    listing: { type: String, default: "" },
    code: { type: String, default: "" },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", default: null },
    // "done" by default: rows from before 2026-12-24 were never checked and
    // should not all come up at once.
    state: { type: String, enum: ["checking", "open", "adding", "done"], default: "done" },
    // What TiMag found, in the host's words, and what it can offer.
    headline: { type: String, default: "" },
    detail: { type: String, default: "" },
    canAdd: { type: Boolean, default: false },
    // Acted on when it arrived (util/airbnbAlerts, arrived).
    seen: { type: Boolean, default: false },
    // TiMag put the stay on the calendar for this alert, and the host can still
    // free the night.
    entered: { type: Boolean, default: false },
    // A cancellation. The stay it took off, or found gone (cancelledStaySchema):
    // set once, and from then on this alert touches no other stay.
    stay: { type: mongoose.Schema.ObjectId, ref: "CancelledStay", default: null },
    // The stay is still on the calendar, and only the host can say it is theirs.
    canRemove: { type: Boolean, default: false },
    // The cancellation's fee is kept from this alert, and the host can change it
    // on its note. The guest charge has this alert's own id, so there is never
    // a second one.
    hasFee: { type: Boolean, default: false },
    // The host said there is nothing to do: the same guest writing again about
    // the same dates does not bring it back.
    dismissed: { type: Boolean, default: false },
  },
  { timestamps: true },
);
airbnbTextSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });
airbnbTextSchema.index({ host: 1, state: 1, createdAt: -1 });

export default mongoose.model("AirbnbText", airbnbTextSchema);
