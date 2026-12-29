import Host from "../../model/hostSchema";
import { reviewSummaryFor } from "../../util/reviewSummary";
import Cohost from "../../model/cohostSchema";
import Guest from "../../model/guestSchema";
import Room from "../../model/roomSchema";
import { cleanVenmoUsername } from "../../shared/generated/util/payWays";
import { AIRBNB_SYNC_HOST_ID, MAIN_HOST_ID } from "../../util/hostRedirect";

const summaries = new WeakMap<object, ReturnType<typeof reviewSummaryFor>>();
const summaryOf = (parent: any) => {
  if (!parent || typeof parent !== "object") return Promise.resolve(null);
  let p = summaries.get(parent);
  if (!p) {
    p = reviewSummaryFor(parent._id ?? parent.id);
    summaries.set(parent, p);
  }
  return p;
};

export const hostResolvers = {
  // A GraphQL "String" has to mean a defined format, not whatever the runtime
  // prints. Left to the default resolver a Date serialises as
  // "Mon Aug 10 2026 23:31:00 GMT+0000 (Coordinated Universal Time)", which
  // Chrome parses and Safari does not — and both hosts here are on iPhones. The
  // client then read NaN minutes and reported a healthy job as silent.
  // The review count and rating come from the reviews ON RECORD when there are
  // any, and from what was typed into My AirBnB only when there are none — so
  // TiBook's banner, TT and TiMag all show the same two numbers, and they match
  // the reviews behind them (util/reviewSummary). Counted once per host object
  // per request, however many of the three fields are asked for.
  Host: {
    airbnbReviewCount: async (parent: any) => (await summaryOf(parent))?.count ?? parent?.airbnbReviewCount ?? null,
    airbnbRating: async (parent: any) => {
      const s = await summaryOf(parent);
      return s ? (s.average ?? parent?.airbnbRating ?? null) : (parent?.airbnbRating ?? null);
    },
    reviewsFromRecord: async (parent: any) => !!(await summaryOf(parent)),
  },
  AutoSyncRun: {
    at: (parent: any) => (parent?.at ? new Date(parent.at).toISOString() : null),
  },
  Query: {
    hosts: async () => {
      return await Host.find({ email: { $not: /tibook@mock.com/ } }).sort({ name: 1 });
    },
    host: async (_: unknown, { _id }: any) => {
      const hostData = await Host.findById(_id);
      if (!hostData) throw new Error("Host not found");

      if (_id === AIRBNB_SYNC_HOST_ID) {
        const mainHost = await Host.findById(MAIN_HOST_ID);
        if (mainHost) {
          hostData.airbnbsync = mainHost.airbnbsync;
          (hostData as any).lastAutoSync = (mainHost as any).lastAutoSync;
        }
      }

      return hostData;
    },
  },
  Mutation: {
    createHost: async (_: unknown, { email, name, password }: any) => {
      const host = new Host({ email, name, password });
      return await host.save();
    },
    updateHost: async (
      _: unknown,
      { _id, email, name, password, airbnbsync, doorCode, airbnbName, airbnbAddress, airbnbRating, airbnbReviewCount, airbnbReviewsUrl, airbnbProfileUrl, cohostProfileUrls, airbnbSuperhost, highlights, houseRules, cleaningRules, cleaningPlanDays, phone, contactEmail, licenseNumber, cancellationFullRefundDays, cancellationHalfRefundDays, venmoUsername, venmoQr }: any
    ) => {
      const updateData: {
        email?: string;
        name?: string;
        password?: string;
        airbnbsync?: any;
        doorCode?: string;
        airbnbName?: string;
        airbnbAddress?: string;
        airbnbRating?: number;
        airbnbReviewCount?: number;
        airbnbReviewsUrl?: string;
        airbnbProfileUrl?: string;
        cohostProfileUrls?: string[];
        airbnbSuperhost?: boolean;
        highlights?: string[];
        houseRules?: string;
        cleaningRules?: string;
        cleaningPlanDays?: number;
        phone?: string;
        contactEmail?: string;
        licenseNumber?: string;
        cancellationFullRefundDays?: number;
        cancellationHalfRefundDays?: number;
        venmoUsername?: string;
        venmoQr?: string;
      } = {};
      if (email) updateData.email = email;
      if (name) updateData.name = name;
      if (password) updateData.password = password;
      // One entry per room, enforced here rather than trusted from the client.
      //
      // The list is posted wholesale from a browser's localStorage, so any
      // device still holding a stale copy re-uploads it — King accumulated
      // three identical entries that way, and cleaning the collection by hand
      // only lasted until the next Room Link modal opened. Later entries win,
      // matching how autoSync reads the list.
      if (airbnbsync) {
        const parsed = JSON.parse(airbnbsync);
        const byRoom = new Map<string, any>();
        for (const entry of Array.isArray(parsed) ? parsed : []) {
          if (entry?.room && entry?.link) byRoom.set(entry.room.toString(), entry);
        }
        updateData.airbnbsync = [...byRoom.values()];
      }
      if (doorCode !== undefined) updateData.doorCode = doorCode;
      if (airbnbName !== undefined) updateData.airbnbName = airbnbName;
      if (airbnbAddress !== undefined) updateData.airbnbAddress = airbnbAddress;
      if (airbnbRating !== undefined) updateData.airbnbRating = airbnbRating;
      if (airbnbReviewCount !== undefined) updateData.airbnbReviewCount = airbnbReviewCount;
      if (airbnbReviewsUrl !== undefined) updateData.airbnbReviewsUrl = airbnbReviewsUrl;
      if (airbnbProfileUrl !== undefined) updateData.airbnbProfileUrl = airbnbProfileUrl;
      if (cohostProfileUrls !== undefined) updateData.cohostProfileUrls = cohostProfileUrls;
      if (airbnbSuperhost !== undefined) updateData.airbnbSuperhost = airbnbSuperhost;
      if (highlights !== undefined) updateData.highlights = highlights;
      if (houseRules !== undefined) updateData.houseRules = houseRules;
      if (cleaningRules !== undefined) updateData.cleaningRules = cleaningRules;
      if (cleaningPlanDays !== undefined) updateData.cleaningPlanDays = cleaningPlanDays;
      if (phone !== undefined) updateData.phone = phone;
      if (contactEmail !== undefined) updateData.contactEmail = contactEmail;
      if (licenseNumber !== undefined) updateData.licenseNumber = licenseNumber;
      if (cancellationFullRefundDays !== undefined) updateData.cancellationFullRefundDays = cancellationFullRefundDays;
      if (cancellationHalfRefundDays !== undefined) updateData.cancellationHalfRefundDays = cancellationHalfRefundDays;
      // Guests send money by these two, so neither is saved unless it is what
      // it says: a Venmo name, and a picture uploaded to this server.
      if (venmoUsername !== undefined) {
        const name = cleanVenmoUsername(venmoUsername ?? "");
        if (!name && (venmoUsername ?? "").trim()) throw new Error("That is not a Venmo name");
        updateData.venmoUsername = name;
      }
      if (venmoQr !== undefined) {
        if (venmoQr && !/^\/uploads\/(?:[\w-]+\/)*[\w-]+(?:\.\w+)?$/.test(venmoQr)) throw new Error("Upload the Venmo QR code as a picture");
        updateData.venmoQr = venmoQr ?? "";
      }

      return await Host.findByIdAndUpdate(_id, { $set: updateData }, {
        new: true,
        runValidators: true,
      });
    },
    deleteCohosts: async (_: unknown, { _id, cohostIds }: any) => {
      await Cohost.deleteMany({ _id: { $in: cohostIds } });
      return await Host.findByIdAndUpdate(
        _id,
        { $pull: { cohosts: { $in: cohostIds } } },
        { runValidators: true, new: true }
      );
    },
    deleteGuests: async (_: unknown, { _id, guestIds }: any) => {
      await Guest.deleteMany({ _id: { $in: guestIds } });
      return await Host.findByIdAndUpdate(
        _id,
        { $pull: { guests: { $in: guestIds } } },
        { runValidators: true, new: true }
      );
    },
    deleteRooms: async (_: unknown, { _id, roomIds }: any) => {
      await Room.deleteMany({ _id: { $in: roomIds } });
      return await Host.findByIdAndUpdate(
        _id,
        { $pull: { rooms: { $in: roomIds } } },
        { runValidators: true, new: true }
      );
    },
  },
};