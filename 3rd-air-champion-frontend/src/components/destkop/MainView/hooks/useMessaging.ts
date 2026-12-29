import { useState } from "react";
import { addDays, compareAsc, format, isSameDay, isSameMonth, startOfMonth } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { dayType } from "../../../../util/types/dayType";
import { bookingType } from "../../../../util/types/bookingType";
import { guestBillForMonth } from "../../../../util/guestBill";
import {
  ConfirmationBooking,
  ConfirmationLineItem,
  composeConfirmationText as composeConfirmationTextPure,
  confirmationForBookings,
  monthHeader as monthHeaderPure,
} from "../../../../util/confirmationText";
import { guestSignoff } from "../../../../util/cleanerMessage";
import { PayWays, payPageUrl } from "../../../../util/payWays";
import { TIBOOK_ORIGIN } from "../../../../util/tibookSite";

// Re-exported: callers import these from here.
export type { ConfirmationBooking } from "../../../../util/confirmationText";

export interface IcsModalState {
  icsContent: string;
  phone: string;
  email?: string;
  guestName: string;
  guestDisplayName: string;
  checkinDate: string;
  checkoutDate: string;
  fileName: string;
}

interface UseMessagingParams {
  monthMap: Map<string, dayType>;
  currentMonth: Date;
  currentGuest: string | null;
  paidDates: Date[];
  airbnbName: string;
  airbnbAddress: string;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  // Who is sending (the host, or a logged-in cohost) — signs guest texts.
  senderName?: string;
  // Zelle and Venmo, as saved in My AirBnB, told to a guest who still owes.
  payWays?: PayWays;
}

export const useMessaging = ({
  monthMap,
  currentMonth,
  currentGuest,
  paidDates,
  airbnbName,
  airbnbAddress,
  cancellationFullRefundDays,
  cancellationHalfRefundDays,
  senderName,
  payWays,
}: UseMessagingParams) => {
  // The name at the end of every guest text built here. Added to the FINISHED
  // message, not inside composeConfirmationText: the hold text adds its own
  // payment line after the composed part, and a signature above that line
  // would end the letter before it ended.
  const signed = (text: string) => `${text}\n\n${guestSignoff(senderName)}`;
  const [icsModal, setIcsModal] = useState<IcsModalState | null>(null);
  const [calEventsHint, setCalEventsHint] = useState<string | null>(null);

  const showCalEventsHint = (message: string) => {
    setCalEventsHint(message);
    setTimeout(() => setCalEventsHint(null), 4000);
  };

  // Every night of theirs in the shown month, fees once per stay — see
  // util/guestBill for why it is by the night and not by the stay's start.
  const getCurrentGuestBill = (guest: string) =>
    guestBillForMonth(monthMap, guest, format(currentMonth, "yyyy-MM"));

  // The text itself lives in util/confirmationText, where the server's
  // automatic booking reads the same words; these keep the hook's old shape
  // and fill in the host's cancellation terms and the month on screen.
  const terms = {
    cancellationFullRefundDays,
    cancellationHalfRefundDays,
    pay: payWays && { ...payWays, url: payPageUrl(TIBOOK_ORIGIN) },
  };
  const composeConfirmationText = (
    guestName: string,
    header: string,
    lineItems: ConfirmationLineItem[],
    totalPaidAmount: number,
    creditUsed = 0,
  ): string => composeConfirmationTextPure(guestName, header, lineItems, totalPaidAmount, creditUsed, terms);

  const monthHeader = (months: Date[], lead = "Your bookings"): string => monthHeaderPure(months, lead, currentMonth);

  // Whole-month statement for a guest phone (the GuestView "Confirm Booking" button).
  const buildBookingConfirmation = (phone: string): string => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    const uniqueMonths = new Set<string>(
      paidDates
        .filter((paidDate) => {
          const dateStr = paidDate.toISOString().split("T")[0];
          const dayEntry = monthMap.get(dateStr);
          return dayEntry?.bookings.some((b) => b.guest.phone === phone && !b.reserved) ?? false;
        })
        .map((paidDate) => startOfMonth(paidDate).toISOString().split("T")[0]),
    );
    const months = Array.from(uniqueMonths, (uniqueMonth) => toZonedTime(uniqueMonth, timeZone));

    const sortedEntries = Array.from(monthMap.entries()).sort(([dateStrA], [dateStrB]) =>
      compareAsc(toZonedTime(dateStrA, timeZone), toZonedTime(dateStrB, timeZone)),
    );

    let guestName = "";
    const lineItems: ConfirmationLineItem[] = [];

    sortedEntries.forEach(([dateStr, dayEntry]) => {
      const date = toZonedTime(dateStr, timeZone);
      if (
        !((months.length > 0 && months.some((month) => isSameMonth(date, month))) ||
          isSameMonth(date, currentMonth))
      )
        return;

      dayEntry.bookings
        .filter(
          (booking) => booking.guest.phone === phone && booking.startDate.split("T")[0] === dateStr && !booking.reserved,
        )
        .forEach((booking: bookingType) => {
          guestName = booking.guest.name;
          const startDate = toZonedTime(booking.startDate.split("T")[0], timeZone);
          const pricePerNight =
            booking.price ?? 0;
          const paidNights = Array.from({ length: booking.duration }, (_, i) => addDays(startDate, i))
            .filter((night) => paidDates.some((pd) => isSameDay(pd, night))).length;
          lineItems.push({
            startDate: booking.startDate,
            duration: booking.duration,
            roomName: booking.room.name,
            pricePerNight,
            paidNights,
            fees: booking.fees,
          });
        });
    });

    let totalPaidAmount = 0;
    paidDates.forEach((paidDate) => {
      const day = monthMap.get(paidDate.toISOString().split("T")[0]);
      if (!day) return;
      const booking = day.bookings.find((b) => b.guest.id === currentGuest && !b.reserved);
      if (!booking) return;
      const pricePerNight =
        booking.price ?? 0;
      totalPaidAmount += pricePerNight;
    });

    return signed(composeConfirmationText(guestName, monthHeader(months), lineItems, totalPaidAmount));
  };

  // Same template, but scoped to an explicit set of just-booked rows (Book Rooms modal).
  // Nothing is paid yet, so the whole amount lands in the "To pay" line.
  const buildConfirmationForBookings = (
    guestName: string,
    bookings: ConfirmationBooking[],
    totalPaidAmount = 0, // e.g. a firm/prepaid booking — shows "Total paid" + remaining "To pay"
    creditUsed = 0, // guest credit marked used on this booking — "Your credit = -$20"
  ): string => confirmationForBookings(guestName, bookings, { ...terms, totalPaidAmount, creditUsed, sender: senderName });

  // The same statement, for the rooms being HELD rather than the ones paid for.
  //
  // buildBookingConfirmation deliberately skips reserved stays — you do not tell
  // a guest a room is confirmed when nothing has arrived for it. But that left
  // no way at all to write to somebody about a hold: the host had agreed rooms
  // and dates with them and could send none of it back. This is that message.
  //
  // Not scoped to the calendar filter, unlike the paid confirmation. That one is
  // assembled from dates tapped on the calendar; a hold already knows its own
  // rooms and nights, so requiring a filter first would be a step with nothing
  // behind it.
  // Composes the message from an explicit set of held stays. Taken as a
  // parameter rather than gathered inside, so the SAME wording serves both "all
  // this guest's holds" and "the ones picked on the calendar" — two entry points
  // that must not drift into two different letters.
  const buildHoldText = (stays: bookingType[]): { text: string; count: number } => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let guestName = "";
    let promised = "";
    const held: ConfirmationBooking[] = [];
    for (const b of [...stays].sort((x, y) =>
      compareAsc(
        toZonedTime(x.startDate.split("T")[0], timeZone),
        toZonedTime(y.startDate.split("T")[0], timeZone),
      ),
    )) {
      if (!b.room) continue;
      guestName = b.guest.name;
      if (b.expectedPayDate && (!promised || b.expectedPayDate < promised))
        promised = b.expectedPayDate;
      held.push({
        startDate: b.startDate,
        duration: b.duration,
        roomName: b.room.name,
        pricePerNight: b.price ?? 0,
        fees: b.fees,
      });
    }
    if (held.length === 0) return { text: "", count: 0 };

    // Composed directly rather than through buildConfirmationForBookings, which
    // heads the list "Your additional bookings" — and, more to the point, opens
    // with its own "Hi <name>," so wrapping it in a greeting of ours said hello
    // to the guest twice.
    const months = Array.from(
      new Set(
        held.map((b) =>
          startOfMonth(toZonedTime(b.startDate.split("T")[0], timeZone))
            .toISOString()
            .split("T")[0],
        ),
      ),
      (k) => toZonedTime(k, timeZone),
    );
    const body = composeConfirmationText(
      guestName,
      monthHeader(months, "The rooms I'm holding for you"),
      held.map((b) => ({ ...b, paidNights: 0 })),
      0,
    );
    // Their own promised date, said back to them — a date the guest chose is a
    // firmer thing than "please pay soon". Only the soonest: several holds
    // usually share one promise.
    const promiseLine = promised
      ? `

You mentioned you'd send payment by ${format(
          toZonedTime(promised, timeZone),
          "EEE, MMM d",
        )} — thank you!`
      : `

Just let me know when you'd like to send the payment.`;
    return {
      text: signed(body + promiseLine),
      count: held.length,
    };
  };

  // Every held stay this guest has, for the card action on the main calendar.
  const buildHoldConfirmation = (phone: string) => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const sortedEntries = Array.from(monthMap.entries()).sort(([a], [b]) =>
      compareAsc(toZonedTime(a, timeZone), toZonedTime(b, timeZone)),
    );
    const stays: bookingType[] = [];
    for (const [dateStr, dayEntry] of sortedEntries) {
      for (const b of dayEntry.bookings) {
        // START night only — a stay is written onto every night it covers, and
        // listing each night would quote the guest their room several times.
        if (b.guest?.phone !== phone || !b.reserved || !b.room) continue;
        if (b.startDate.split("T")[0] !== dateStr) continue;
        stays.push(b);
      }
    }
    return buildHoldText(stays);
  };

  // Just the stays picked on the calendar in guest-filter mode. The host has
  // already said which rooms this message is about; sending all of them instead
  // would quote the guest rooms they did not choose to raise.
  const handleHoldConfirmationForStays = (stays: bookingType[]) => {
    const { text, count } = buildHoldText(stays);
    if (count === 0) {
      showCalEventsHint("Pick at least one held (R) stay first.");
      return;
    }
    window.location.href = `sms:${stays[0].guest.phone}?&body=${encodeURIComponent(text)}`;
  };

  const handleHoldConfirmation = (phone: string) => {
    const { text, count } = buildHoldConfirmation(phone);
    if (count === 0) {
      showCalEventsHint("No held rooms for this guest to confirm.");
      return;
    }
    window.location.href = `sms:${phone}?&body=${encodeURIComponent(text)}`;
  };

  const handleBookingConfirmation = (phone: string) => {
    const fullBody = buildBookingConfirmation(phone);
    window.location.href = `sms:${phone}?&body=${encodeURIComponent(fullBody)}`;
  };

  const handleSendCalEvents = (phone: string, email?: string) => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

    const sortedEntries = Array.from(monthMap.entries()).sort(([a], [b]) =>
      compareAsc(toZonedTime(a, timeZone), toZonedTime(b, timeZone)),
    );

    const guestBookings: bookingType[] = [];
    for (const [dateStr, dayEntry] of sortedEntries) {
      const matching = dayEntry.bookings.filter(
        (b) =>
          b.guest.phone === phone &&
          b.startDate === dateStr &&
          paidDates.some((paidDate) =>
            isSameDay(toZonedTime(paidDate, timeZone), toZonedTime(dateStr, timeZone)),
          ),
      );
      guestBookings.push(...matching);
    }

    if (guestBookings.length === 0) {
      showCalEventsHint("Tap the guest's paid date(s) on the calendar first, then send Cal Events.");
      return;
    }

    const formatICSDateTime = (date: Date, hour: number) =>
      format(date, `yyyyMMdd'T'${String(hour).padStart(2, "0")}0000`);

    const icsEvents = guestBookings.map((booking) => {
      const checkinDate = toZonedTime(booking.startDate.split("T")[0], timeZone);
      const checkoutDate = addDays(checkinDate, booking.duration);
      return [
        "BEGIN:VEVENT",
        `DTSTART;TZID=${timeZone}:${formatICSDateTime(checkinDate, 14)}`,
        `DTEND;TZID=${timeZone}:${formatICSDateTime(checkoutDate, 11)}`,
        `SUMMARY:Stay at ${booking.room.name}${airbnbName ? ` @ ${airbnbName}` : ""}`,
        `DESCRIPTION:${booking.duration} night${booking.duration > 1 ? "s" : ""} at ${booking.room.name}`,
        ...(airbnbAddress ? [`LOCATION:${airbnbAddress.split("\n").join(", ")}`] : []),
        "END:VEVENT",
      ].join("\r\n");
    });

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//3rd Air Champion//Bookings//EN",
      "CALSCALE:GREGORIAN",
      ...icsEvents,
      "END:VCALENDAR",
    ].join("\r\n");

    const firstBooking = guestBookings[0];
    const lastBooking = guestBookings[guestBookings.length - 1];
    const guestDisplayName = firstBooking.guest.name.trim();
    const guestName = guestDisplayName.replace(/\s+/g, "_");
    const checkinDate = format(
      toZonedTime(firstBooking.startDate.split("T")[0], timeZone),
      "yyyy-MM-dd",
    );
    const lastCheckin = toZonedTime(lastBooking.startDate.split("T")[0], timeZone);
    const checkoutDate = format(addDays(lastCheckin, lastBooking.duration), "yyyy-MM-dd");

    setIcsModal({
      icsContent,
      phone,
      email,
      guestName,
      guestDisplayName,
      checkinDate,
      checkoutDate,
      fileName: `booking_${guestName}_${checkinDate}.ics`,
    });
  };

  return {
    icsModal,
    setIcsModal,
    getCurrentGuestBill,
    handleBookingConfirmation,
    handleHoldConfirmation,
    handleHoldConfirmationForStays,
    buildConfirmationForBookings,
    handleSendCalEvents,
    calEventsHint,
  };
};