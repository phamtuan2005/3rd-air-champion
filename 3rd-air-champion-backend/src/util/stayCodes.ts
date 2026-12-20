import Calendar from "../model/calendarSchema";
import Guest from "../model/guestSchema";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import { houseToday } from "./houseNights";
import { phoneRegex } from "./usPhone";
import { samePhone, stayShows } from "./stayCodeRules";

// The door code, the room's code and the address go to the guest whose stay it
// is, with that stay (2026-12-20).
//
// TiBook used to get all three with the house: the host record carried the
// main door code and the address, and every room carried its code, so every
// visitor's browser held them whether or not they had ever booked
// (util/tibookScrub). TiBook only SHOWED them to a guest on their own stay —
// the stay popup from three days before check-in, Your Bookings on the next
// stay. Now the server hands them over on the same terms, attached to the
// guest's own stays, and to nobody else.
//
//   - The address: on every stay that has not ended yet.
//   - The codes and the check-in instructions (written around the codes): from
//     three days before check-in until the checkout day, the window the stay
//     popup already used. A stay further out than that shows them nearer the
//     day, not weeks ahead.
//
// Only for the exact number. phoneRegex is unanchored, so a near-miss number
// can still find a guest (util/usPhone); the codes go only when the guest it
// found has this number, digit for digit.

/**
 * The guest's stays, each with `address` while it has not ended and, near the
 * date, `doorCode`, `roomCode` and `checkInInstructions`.
 */
export const withStayCodes = async (
  calendarId: string,
  phone: string,
  stays: any[],
  today = houseToday(),
): Promise<any[]> => {
  if (!stays.length) return stays;
  try {
    const cal: any = await Calendar.findById(calendarId).select("host").lean();
    if (!cal) return stays;
    // The very lookup calendarBookingsByGuest made, so it is the same guest.
    const guest: any = await Guest.findOne({ host: cal.host, phone: { $regex: phoneRegex(phone) } })
      .select("phone")
      .lean();
    if (!guest || !samePhone(String(guest.phone ?? ""), phone)) return stays;

    const host: any = await Host.findById(cal.host).select("doorCode airbnbAddress").lean();
    const rooms: any[] = await Room.find({ _id: { $in: [...new Set(stays.map((s) => s.room))] } })
      .select("roomCode checkInInstructions")
      .lean();
    const roomOf = new Map(rooms.map((r) => [String(r._id), r]));

    return stays.map((s) => {
      const shows = stayShows(String(s.date).slice(0, 10), Number(s.duration) || 1, today);
      if (!shows.address) return s;
      const room = roomOf.get(String(s.room));
      return {
        ...s,
        address: host?.airbnbAddress ?? "",
        ...(shows.codes
          ? {
              doorCode: host?.doorCode ?? "",
              roomCode: room?.roomCode ?? "",
              checkInInstructions: room?.checkInInstructions ?? "",
            }
          : {}),
      };
    });
  } catch (error: any) {
    // The stays still go back; only the codes wait for the next look.
    console.error("[stayCodes]", error?.message);
    return stays;
  }
};
