import Room from "../../model/roomSchema";
import { redirectHost } from "../../util/hostRedirect";
import { airbnbPriceProblem, tibookPriceFrom } from "../../shared/generated/util/airbnbPrice";

export const roomResolvers = {
  Room: {
    // A Date would go out as milliseconds; TiMag reads an ISO time.
    airbnbPriceAt: (room: any) => (room.airbnbPriceAt ? new Date(room.airbnbPriceAt).toISOString() : null),
  },
  Query: {
    rooms: async () => {
      return await Room.find().sort({ name: 1 });
    },
    roomsHost: async (_: unknown, { host }: any) => {
      return await Room.find({ host: redirectHost(host) }).sort({ name: 1 });
    },
    room: async (_: unknown, { _id }: any) => {
      return await Room.findById(_id);
    },
  },
  Mutation: {
    createRoom: async (_: unknown, { host, name, price, roomCode, color }: any) => {
      const roomData: { host: string; name: string; price: number; roomCode?: string; color?: string } = {
        host: redirectHost(host),
        name,
        price,
      };
      if (roomCode !== undefined) roomData.roomCode = roomCode;
      if (color !== undefined) roomData.color = color;
      return await new Room(roomData).save();
    },
    updateRoom: async (_: unknown, { _id, name, price, roomCode, color, active, photos, airbnbUrl, checkInInstructions, airbnbPrice, airbnbPeakPrice }: any) => {
      const updatedData: {
        name?: string;
        price?: number;
        roomCode?: string;
        color?: string;
        active?: boolean;
        photos?: string[];
        airbnbUrl?: string;
        checkInInstructions?: string;
        airbnbPrice?: number | null;
        airbnbPriceAt?: Date | null;
        airbnbPeakPrice?: number | null;
        peakPrice?: number | null;
      } = {};
      if (name !== undefined) updatedData.name = name;
      // A rate set by hand is every night's: a busy-night rate left from an
      // earlier AirBnB price would otherwise go on charging Mon–Thu without it.
      if (price !== undefined) {
        updatedData.price = price;
        updatedData.peakPrice = null;
        updatedData.airbnbPeakPrice = null;
      }
      if (roomCode !== undefined) updatedData.roomCode = roomCode;
      if (color !== undefined) updatedData.color = color;
      if (active !== undefined) updatedData.active = active;
      if (photos !== undefined) updatedData.photos = photos;
      if (airbnbUrl !== undefined) updatedData.airbnbUrl = airbnbUrl;
      if (checkInInstructions !== undefined) updatedData.checkInInstructions = checkInInstructions;
      // The price AirBnB shows sets the room's own rate, less AirBnB's 15%, so
      // everything that reads the rate follows it (util/airbnbPrice). Cleared,
      // the rate stays where it was: the host chose it last, not AirBnB.
      //
      // A pasted range is two prices (util/airbnbPrice, "Mon–Thu peak"):
      // `airbnbPrice` the low end, the room's own rate on Fri–Sun nights, and
      // `airbnbPeakPrice` the high end, its rate on Mon–Thu nights.
      if (airbnbPrice === null) {
        updatedData.airbnbPrice = null;
        updatedData.airbnbPriceAt = null;
        updatedData.airbnbPeakPrice = null;
        updatedData.peakPrice = null;
      } else if (airbnbPrice !== undefined) {
        const problem = airbnbPriceProblem(airbnbPrice);
        if (problem) throw new Error(problem);
        const high = airbnbPeakPrice ?? null;
        if (high !== null) {
          const peakProblem = airbnbPriceProblem(high);
          if (peakProblem) throw new Error(peakProblem);
        }
        const low = high !== null ? Math.min(airbnbPrice, high) : airbnbPrice;
        const peak = high !== null && Math.max(airbnbPrice, high) > low ? Math.max(airbnbPrice, high) : null;
        updatedData.airbnbPrice = low;
        updatedData.airbnbPriceAt = new Date();
        updatedData.price = tibookPriceFrom(low);
        updatedData.airbnbPeakPrice = peak;
        updatedData.peakPrice = peak === null ? null : tibookPriceFrom(peak);
      }

      return await Room.findByIdAndUpdate(_id, { $set: updatedData }, {
        runValidators: true,
        new: true,
      });
    },
  },
};