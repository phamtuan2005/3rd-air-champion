import mongoose from "mongoose";

// A guest asking to move or cancel a stay they already have. It is a REQUEST,
// as a booking request is: nothing on the calendar changes until the host does
// it in TiMag, because moving a stay can mean moving another guest, and
// cancelling one means a refund only the host can send.
//
// Not a BookingRequest with an extra field. Accepting a BookingRequest books
// nights onto the calendar; accepting one of these would have to unbook some
// first, and one "Accept" button doing either was a mistake waiting to happen.
//
// The stay is copied in (first night, room, nights) rather than pointing at a
// Day booking id: a stay is written onto every night it covers, so there is no
// single row to point at, and the copy is what the guest saw when they asked.
const stayChangeRequestSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    guestName: { type: String, required: true },
    guestPhone: { type: String, required: true },
    kind: { type: String, required: true, enum: ["reschedule", "cancel"] },
    // The stay as booked. yyyy-MM-dd strings, keyed by UTC day like every
    // other date the guest sees — never a Date, which a local timezone shifts.
    stayDate: { type: String, required: true },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", required: true },
    duration: { type: Number, required: true },
    // A reschedule's new first night and nights. Empty for a cancel.
    newDate: { type: String, default: "" },
    newDuration: { type: Number, default: 0 },
    note: { type: String, default: "" },
    // pending → the host's to answer. done / declined → the host answered.
    // withdrawn → the guest took it back, or sent a newer one for the same stay.
    status: {
      type: String,
      required: true,
      enum: ["pending", "done", "declined", "withdrawn"],
      default: "pending",
    },
  },
  { timestamps: true }
);

stayChangeRequestSchema.index({ host: 1, guestPhone: 1, status: 1 });

export default mongoose.model("StayChangeRequest", stayChangeRequestSchema);
