import mongoose from "mongoose";

// A lower price the host puts on a room for one night that is still empty,
// close to it: tonight or one of the next two nights (host, 2026-12-11: "How to
// sell it with last minute").
//
// Its own record rather than a field on the Day: a Day only exists once
// something is written to it, and an empty night is exactly the night that
// often has no Day yet. One per room per night; setting it again changes the
// price.
//
// `night` is yyyy-MM-dd, the house's date (util/houseNights), like every other
// night key here.
const lastMinuteDealSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", required: true },
    night: { type: String, required: true },
    price: { type: Number, required: true },
  },
  { timestamps: true },
);

lastMinuteDealSchema.index({ host: 1, room: 1, night: 1 }, { unique: true });

export default mongoose.model("LastMinuteDeal", lastMinuteDealSchema);
