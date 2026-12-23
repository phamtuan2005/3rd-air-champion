import mongoose from "mongoose";

// AirBnB's texts to the host's phone, passed on by the phone (util/airbnbTextSync).
// Kept 60 days: long enough to learn how AirBnB words a booking, then gone,
// since they name guests.
const airbnbTextSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    text: { type: String, default: "" },
  },
  { timestamps: true },
);
airbnbTextSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export default mongoose.model("AirbnbText", airbnbTextSchema);
