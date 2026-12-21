// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/joinStays.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { bookingType } from "./types/bookingType";
import { dayType } from "./types/dayType";

// One guest, one room, nights in a row: ONE stay, even when it was booked a
// night at a time. Changes the bookings in `map` in place, giving every night
// of the run the first night's startDate and the last night's endDate.
//
// TiMag has always done this as it loads the calendar. It lived inside that
// hook, so the server never did it: a guest booked into Cozy for Dec 21 and
// again for Dec 22 was one stay in TiMag and a checkout in TiWork, and Henry
// was sent to clean a room with its guest still in it (host, 2026-12-20: "TiMag
// is correct"). Shared now (backend/scripts/sync-cleaning-rule.js), so the
// cleaning rule is fed the same stays on both sides.
//
// AirBnB is left alone: all its stays share one placeholder guest, so two
// strangers back to back would be joined and a real turnover lost.
export const joinBackToBackStays = (map: Map<string, dayType>): void => {
  const propagateBooking = (
    booking: bookingType,
    currentKey: string,
    sortedKeys: string[],
    index: number,
    tracking: { startDate: string; endDate: string; duration: number },
    processedBookings: Set<string>,
  ): void => {
    const finalizeBooking = () => {
      booking.duration = tracking.duration;
      booking.endDate = tracking.endDate;
      booking.startDate = tracking.startDate;
      const bookingIdentifier = `${tracking.startDate}-${tracking.endDate}-${booking.guest.id}`;
      processedBookings.add(bookingIdentifier);
    };

    const nextIndex = index + 1;
    if (nextIndex >= sortedKeys.length) {
      finalizeBooking();
      return;
    }

    const nextKey = sortedKeys[nextIndex];
    const nextDay = map.get(nextKey);
    const nextBooking = nextDay?.bookings.find((b) => {
      // Consecutive-day check on the yyyy-MM-dd keys — timezone-stable. (toZonedTime +
      // isSameDay here truncated multi-night stays in timezones east of the host's.)
      const [y, m, d] = currentKey.split("-").map(Number);
      const nx = new Date(y, m - 1, d + 1);
      const nextOfCurrent = `${nx.getFullYear()}-${String(nx.getMonth() + 1).padStart(2, "0")}-${String(nx.getDate()).padStart(2, "0")}`;
      return (
        b.guest.id === booking.guest.id &&
        b.room.id === booking.room.id &&
        nextKey === nextOfCurrent
      );
    });

    if (nextBooking) {
      tracking.endDate = nextBooking.endDate;
      tracking.duration += 1;
      propagateBooking(nextBooking, nextKey, sortedKeys, nextIndex, tracking, processedBookings);
    }

    finalizeBooking();
  };

  const sortedKeys = [...map.keys()].sort();
  const processedBookings = new Set<string>();

  for (let i = 0; i < sortedKeys.length; i++) {
    const currentKey = sortedKeys[i];
    const currentDay = map.get(currentKey);
    if (!currentDay) continue;

    currentDay.bookings.forEach((booking) => {
      const bookingIdentifier = `${booking.startDate}-${booking.endDate}-${booking.guest.id}`;
      if (processedBookings.has(bookingIdentifier) || booking.guest.name === "AirBnB") return;

      const tracking = {
        startDate: booking.startDate,
        endDate: booking.endDate,
        duration: 1,
      };
      processedBookings.add(bookingIdentifier);
      propagateBooking(booking, currentKey, sortedKeys, i, tracking, processedBookings);
    });
  }
};
