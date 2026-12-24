import mongoose from "mongoose";

const bookingRequestSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    guestName: { type: String, required: true },
    guestPhone: { type: String, required: true },
    date: { type: Date, required: true },
    room: { type: mongoose.Schema.ObjectId, ref: "Room", required: true },
    duration: { type: Number, required: true },
    numberOfGuests: { type: Number, required: true },
    status: { type: String, required: true, enum: ["pending", "confirmed", "cancelled", "expired", "reserved"] },
    notes: { type: String, default: "" },
    // Which door the request came in by: "" for TiBook (its form and TT), or
    // "assistant" for an AI assistant booking through the TiBook connector
    // (route/assistantRoute). Set by the server, so the host can trust it when
    // counting how many guests now book through assistants.
    source: { type: String, default: "" },
    // A chat app the guest is also on, chosen on TiBook's form (host,
    // 2026-12-19): a text to a number abroad often never arrives, so the
    // host's phone still texts, and TiMag offers the same welcome and
    // confirmation in that app with one tap (route/guestAppMessageRoute).
    // WhatsApp and Zalo find the guest by their phone; WeChat and Messenger
    // cannot, so for those `messagingId` is the ID or username they typed.
    messagingApp: { type: String, default: "", enum: ["", "whatsapp", "zalo", "wechat", "messenger"] },
    messagingId: { type: String, default: "" },
    // When the host's own phone was handed this request to text the host about
    // it (route/reminderPhoneRoute, /request-alert). Claimed as it is handed
    // out, so two runs of the phone's macro never text the same request twice.
    hostTextedAt: { type: Date, default: null },
    // Set when the server booked this request by itself (util/autoBookRequest,
    // host 2026-12-17: "auto accept and book the guests in. Then auto send them
    // the confirmation via phone"). What was booked is kept here, as it was
    // at that moment, because the confirmation text is written from it later,
    // when the host's phone asks (route/reminderPhoneRoute, /next), and a rate
    // edited in between must not change what the guest is told they agreed.
    // The two texted-at times are claimed as the phone is handed each text,
    // as hostTextedAt is, so no guest is welcomed or confirmed twice.
    // When the host last tapped "Text reminder" on this request's card in the
    // To Do (util/openRequests), so the card can say so.
    remindedAt: { type: Date, default: null },
    autoBook: {
      type: {
        at: { type: Date, required: true },
        guest: { type: mongoose.Schema.ObjectId, ref: "Guest", required: true },
        newGuest: { type: Boolean, default: false },
        price: { type: Number, required: true },
        fees: { type: [{ label: String, amount: Number, _id: false }], default: [] },
        creditUsed: { type: Number, default: 0 },
        welcomeTextedAt: { type: Date, default: null },
        confirmTextedAt: { type: Date, default: null },
      },
      default: null,
      _id: false,
    },
  },
  { timestamps: true }
);

// The host's phone asks for new requests every 30 seconds
// (route/reminderPhoneRoute, /request-alert); this keeps each ask a short read
// of the last couple of hours rather than a scan of every request ever sent.
bookingRequestSchema.index({ host: 1, createdAt: -1 });

export default mongoose.model("BookingRequest", bookingRequestSchema);