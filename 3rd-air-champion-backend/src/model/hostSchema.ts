import mongoose from "mongoose";
import { updateShapes } from "../util/updateShapes";
import Room from "./roomSchema";
import Calendar from "./calendarSchema";
import Guest from "./guestSchema";
import Cohost from "./cohostSchema";
import bcrypt from "bcrypt";

const SALT_ROUNDS = 10;

const hostSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      match: /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
      required: true,
      unique: true,
    },
    password: { type: String, required: true },
    name: { type: String, required: true },
    rooms: [{ type: mongoose.Schema.ObjectId, ref: "Room" }],
    calendar: { type: mongoose.Schema.ObjectId, ref: "Calendar" },
    guests: [{ type: mongoose.Schema.ObjectId, ref: "Guest" }],
    cohosts: [{ type: mongoose.Schema.ObjectId, ref: "Cohost" }],
    airbnbsync: [
      {
        room: { type: mongoose.Schema.ObjectId, ref: "Room" },
        link: { type: String, default: "" },
      },
    ],
    // What the last scheduled sync did, so the app can say so.
    //
    // The job used to leave no trace but a log line on the EC2 box, which
    // survives neither a restart nor a pm2 flush. That made "is auto-sync
    // working?" unanswerable from the phone, and the honest answer for months
    // was "nobody knows" — the app syncs on every open, so a tick almost always
    // finds nothing left to do and looks idle even when it is healthy.
    lastAutoSync: {
      at: { type: Date },
      added: { type: Number, default: 0 },
      removed: { type: Number, default: 0 },
      addedKeys: [{ type: String }],
      // Empty on success. A failing feed is the case worth surfacing loudest.
      error: { type: String, default: "" },
    },
    airbnbGuestId: { type: mongoose.Schema.ObjectId, ref: "Guest" },
    // Which room a listing's name means, learned when the host puts a stay in
    // from an alert (util/airbnbAlerts). Listings get renamed on AirBnB, and
    // the names TiMag was built with (LISTING_ROOMS) go stale. Lower case, up
    // to the first bullet.
    airbnbListingRooms: [
      {
        _id: false,
        listing: { type: String, default: "" },
        room: { type: mongoose.Schema.ObjectId, ref: "Room" },
      },
    ],
    doorCode: { type: String, default: "" },
    airbnbName: { type: String, default: "" },
    airbnbAddress: { type: String, default: "" },
    airbnbRating: { type: Number },
    airbnbReviewCount: { type: Number },
    airbnbReviewsUrl: { type: String, default: "" },
    airbnbProfileUrl: { type: String, default: "" },
    cohostProfileUrls: [{ type: String }],
    airbnbSuperhost: { type: Boolean, default: false },
    highlights: [{ type: String }],
    houseRules: { type: String, default: "" },
    cleaningRules: { type: String, default: "" },
    // Mornings past today the cleaning Plan tab shows, shared by everyone who
    // runs the house. It lived in each phone's localStorage first, and a
    // stretch Anh-Tuan planned to 13 days on his phone was invisible on
    // Cindy's, which still showed 9 — the assignments were saved, the window
    // to see them was not. Default matches CLEANING_FORECAST_DAYS in the app.
    cleaningPlanDays: { type: Number, default: 8 },
    // The guest reminder template, kept on the account so the phone that texts
    // reminders by itself (route/reminderPhoneRoute) sends the host's wording.
    // TiMag still keeps a copy in each browser's localStorage; saving the
    // template there saves it here too. "" = the default template.
    reminderTemplate: { type: String, default: "" },
    // Whether that template was saved by someone who could see {{houseRules}}
    // — see resolveTemplate in util/reminderMessage for what it decides.
    reminderTemplateKnowsRules: { type: Boolean, default: false },
    // The phone's key, as a SHA-256 hash only. The key itself hands out guests'
    // phone numbers and the door code, so it is shown once when made and never
    // stored. "" = no phone is set up, and the phone routes answer nothing.
    reminderPhoneKeyHash: { type: String, default: "" },
    // The secret in the calendar addresses AirBnB imports to block the nights
    // booked outside it (util/airbnbBlockFeed). "" until TiMag first shows them.
    calendarExportToken: { type: String, default: "" },
    // Per room, the nights of tonight and tomorrow that were taken when the
    // host last ticked "Refreshed on AirBnB" (util/airbnbBlockFeed). Different
    // nights now: AirBnB may not have read them yet, so the box is empty again.
    airbnbRefreshed: [
      {
        _id: false,
        room: { type: mongoose.Schema.ObjectId, ref: "Room" },
        nights: { type: [String], default: [] },
        at: { type: Date },
      },
    ],
    reminderPhoneKeyCreatedAt: { type: Date },
    phone: { type: String, default: "" },
    contactEmail: { type: String, default: "" },
    licenseNumber: { type: String, default: "" },
    cancellationFullRefundDays: { type: Number },
    cancellationHalfRefundDays: { type: Number },
    // How guests pay by Venmo, shown on TiBook's Pay screen and in the booking
    // confirmation (util/howToPay). The name without its "@", and the address
    // of the host's own QR picture, uploaded in TiMag. Zelle needs neither: it
    // goes to `phone`.
    venmoUsername: { type: String, default: "" },
    venmoQr: { type: String, default: "" },
  },
  { timestamps: true }
);

hostSchema.pre("validate", function (next) {
  // Name validation
  const specialCharRegex = /[`!@#$%^&*()_+=\[\]{};:"\\|,<>\/?~]/;

  if (specialCharRegex.test(this.name))
    return next(new Error("Name cannot contain special characters"));

  return next();
});

// CREATE - Middleware START

hostSchema.pre("save", function (next) {
  // Email sanitization
  this.email = this.email?.toLocaleLowerCase();

  return next();
});

hostSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();

  const salt = await bcrypt.genSalt(SALT_ROUNDS);
  this.password = await bcrypt.hash(this.password, salt);

  return next();
});

// CREATE - Middleware END

// UPDATE - Middleware START

hostSchema.pre(
  ["updateMany", "updateOne", "findOneAndUpdate"],
  async function (next) {
    const update = this.getUpdate();

    if (update && typeof update === "object" && !Array.isArray(update)) {
      // Both shapes — see util/updateShapes for why one is never enough.
      for (const fields of updateShapes(update)) {
        if ("name" in fields) {
          // Name validation
          const specialCharRegex = /[`!@#$%^&*()_+=\[\]{};:"\\|,<>\/?~]/;

          if (specialCharRegex.test(fields.name))
            return next(new Error("Name cannot contain special characters"));
        }

        if ("email" in fields) {
          fields.email = fields.email.toLowerCase();
        }

        if ("password" in fields) {
          const salt = await bcrypt.genSalt(SALT_ROUNDS);
          fields.password = await bcrypt.hash(fields.password, salt);
        }
      }
    }

    return next();
  }
);
// UPDATE - Middleware END

// Cascading delete
hostSchema.pre("deleteOne", async function (next) {
  const hostId = this.getQuery()._id;

  if (!hostId) {
    return next(new Error("Host ID is undefined or invalid"));
  }

  // Check for and conditionally delete associated documents
  const calendarExists = await Calendar.exists({ host: hostId });
  if (calendarExists) {
    await Calendar.findOneAndDelete({ host: hostId });
  }

  const roomsExist = await Room.exists({ host: hostId });
  if (roomsExist) {
    await Room.deleteMany({ host: hostId });
  }

  const guestsExist = await Guest.exists({ host: hostId });
  if (guestsExist) {
    await Guest.deleteMany({ host: hostId });
  }

  const cohostsExist = await Cohost.exists({ host: hostId });
  if (cohostsExist) {
    await Cohost.deleteMany({ host: hostId });
  }

  next();
});

hostSchema.pre("deleteMany", async function (next) {
  const query = this.getQuery();

  const hosts = await mongoose.model("Host").find(query);

  if (!hosts || hosts.length === 0) {
    return next(); // No hosts to delete, exit early
  }

  const hostIds = hosts.map((host) => host._id);

  // Check for and conditionally delete associated documents
  const calendarsExist = await Calendar.exists({ host: { $in: hostIds } });
  if (calendarsExist) {
    await Calendar.deleteMany({ host: { $in: hostIds } });
  }

  const roomsExist = await Room.exists({ host: { $in: hostIds } });
  if (roomsExist) {
    await Room.deleteMany({ host: { $in: hostIds } });
  }

  const guestsExist = await Guest.exists({ host: { $in: hostIds } });
  if (guestsExist) {
    await Guest.deleteMany({ host: { $in: hostIds } });
  }

  const cohostsExist = await Cohost.exists({ host: { $in: hostIds } });
  if (cohostsExist) {
    await Cohost.deleteMany({ host: { $in: hostIds } });
  }

  next();
});

hostSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.model("Host", hostSchema);
