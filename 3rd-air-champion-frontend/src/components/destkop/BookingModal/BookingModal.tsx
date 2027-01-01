import { useEffect, useMemo, useRef, useState } from "react";
import { guestType } from "../../../util/types/guestType";
import { getLoyaltyTier } from "../../tibook/GuestLoyaltyBanner";
import { updateGuest } from "../../../util/guestOperations";
import { roomType } from "../../../util/types/roomType";
import RoomBadge from "../../shared/RoomBadge";
import GuestInput from "./GuestInput";
import RoomMultiSelect from "./RoomMultiSelect";
import DatePickerModal from "./DatePickerModal";
import { SubmitHandler, useForm, useFieldArray, Controller, useWatch } from "react-hook-form";
import { bookDaySchema, bookDaysZodObject } from "./zodBookDays";
import { zodResolver } from "@hookform/resolvers/zod";
import { updateBookingFees,
  getAvailableRooms,
  postBooking,
  updateBookingGuest,
  updateBookingAirbnbPrice,
} from "../../../util/bookingOperations";
import { dayType } from "../../../util/types/dayType";
import { format, addDays, parseISO } from "date-fns";
import { ANY_ROOM_SENTINEL } from "./zodBookDays";
import { AliasGuests, guestsFromAlias, tidyAlias } from "../../../util/airbnbAlias";
import { parseReservation, tidyConfirmationCode } from "../../../util/airbnbReservation";
import { parseDateText } from "../../../util/dateText";
import { groupConsecutiveDates } from "../../../util/cartGrouping";
import { ConfirmationBooking } from "../MainView/hooks/useMessaging";
import { changeGuestCredit, CreditEntry, fetchGuestCredits } from "../../../util/guestCredit";

interface BookingPrefill {
  guestId: string | null;
  roomId: string;
  date: Date;
  duration: number;
  numberOfGuests: number;
}

interface BookingModalProps {
  calendarId: string;
  guests: guestType[];
  rooms: roomType[];
  // Lets the room picker mute rooms already taken for the row's chosen nights.
  monthMap: Map<string, dayType>;
  // How often each guest has stayed, all time — the same counts the guest list
  // and the details modal show their badges from. Passed in rather than counted
  // here: monthMap holds one month, and a nurse of two years would read as a
  // first-timer next to the discount meant to reward her.
  guestBookingCount: { GuestId: string; DistinctStartDateCount: number; FirstStayDate: string }[];
  selectedDate: Date;
  selectedRoom: roomType | undefined;
  showAddPane: "guest" | "room" | null;
  prefill?: BookingPrefill | null;
  prefills?: BookingPrefill[];
  // Open with "AirBnB booking" already ticked and its paste box waiting —
  // what "add AirBnB booking" in the TT box means.
  startAirbnb?: boolean;
  // The start night a pasted reservation named (yyyy-MM-dd), so the calendar
  // behind the form can turn to it.
  onStayRead?: (dateKey: string) => void;
  onBooking: (bookedDays: dayType[]) => void;
  setIsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAddPane: React.Dispatch<React.SetStateAction<"guest" | "room" | null>>;
  // Same confirmation template as the GuestView "Confirm Booking" button, but billed only
  // for the rows booked here.
  buildConfirmationForBookings: (
    guestName: string,
    bookings: ConfirmationBooking[],
    totalPaidAmount?: number,
    creditUsed?: number,
  ) => string;
}

type FlatBooking = { room: string; date: Date; duration: number };

// The fees the server has on a stay, as the guest's text lists them.
const feesOn = (days: dayType[], bookingId: string) =>
  (days.flatMap((d) => d.bookings).find((b) => b.id === bookingId)?.fees ?? []).map((f) => ({ label: f.label, amount: f.amount }));

type BookingResult = {
  label: string;       // "Apr 17, 2026 · 1 day"
  roomName: string;
  roomColor?: string;
  status: "success" | "error";
  message?: string;
  booking?: FlatBooking;
  reserved?: boolean;
  lineItem?: ConfirmationBooking; // for the text confirmation (successes only)
  // The stay that was just created. A per-stay fee — the loyalty discount — can
  // only be written once the booking exists, which is why step 2 is where the
  // discount is applied rather than step 1.
  bookingId?: string;
};

type TabId = 1 | 2 | 3;

const extractErrorMessage = (err: unknown): string => {
  if (typeof err === "string") return err;
  if (Array.isArray(err)) {
    const first = err[0];
    if (typeof first === "string") return first;
    if (first && typeof first === "object" && "message" in first)
      return String((first as { message: string }).message);
  }
  if (err && typeof err === "object" && "message" in err)
    return String((err as { message: string }).message);
  return "An unexpected error occurred";
};

const humanizeError = (raw: string): string => {
  if (/the following dates are unavailable/i.test(raw)) return "Already booked";
  if (/no available room/i.test(raw)) return "No rooms available";
  if (/unexpected error/i.test(raw)) return "Something went wrong. Please try again.";
  return raw;
};

const BookingModal = ({
  calendarId,
  guests,
  rooms,
  monthMap,
  guestBookingCount,
  selectedDate,
  selectedRoom,
  showAddPane,
  prefill,
  prefills,
  startAirbnb,
  onStayRead,
  onBooking,
  setIsModalOpen,
  setShowAddPane,
  buildConfirmationForBookings,
}: BookingModalProps) => {
  const token = localStorage.getItem("token");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookingResults, setBookingResults] = useState<BookingResult[]>([]);
  const [activeTab, setActiveTab] = useState<TabId>(1);
  const initialRowCount = prefills && prefills.length > 0 ? prefills.length : 1;
  const [reservedRows, setReservedRows] = useState<Set<number>>(
    new Set(Array.from({ length: initialRowCount }, (_, i) => i)),
  );
  // Amount the guest has ALREADY paid (e.g. a firm/prepaid booking). Feeds the
  // confirmation text's "Total paid" line so the "To pay" balance is what's left.
  const [prepaidAmount, setPrepaidAmount] = useState("");
  // Dollars off each night for this guest. Prefilled from what the house has
  // already agreed with them, and editable for this stay.
  const [loyaltyDiscount, setLoyaltyDiscount] = useState("");
  // What has actually been WRITTEN to the stays. The confirmation text is built
  // from this, never from the input: a number typed and not applied must not
  // reach the guest as a discount nobody recorded.
  const [appliedDiscount, setAppliedDiscount] = useState(0);
  const [applyingDiscount, setApplyingDiscount] = useState(false);
  const [discountError, setDiscountError] = useState("");

  // ── AirBnB booking entered by hand ────────────────────────────────────────
  // AirBnB never puts a last-minute reservation in the iCal export, so it has to
  // be typed in. Until now that meant inventing a fake "returning guest" carrying
  // the host's own phone number, which made real AirBnB revenue count as Direct
  // everywhere and left the booking invisible to the sync.
  //
  // Instead, file it where every other AirBnB booking lives: under the one AirBnB
  // guest, with the person's name in the booking alias and the payout in
  // airbnbPrice. No new guest record, and it is automatically consistent with the
  // rest of the app.
  const airbnbGuest = useMemo(() => guests.find((g) => g.name === "AirBnB") ?? null, [guests]);
  const [airbnbMode, setAirbnbMode] = useState(!!startAirbnb && !!airbnbGuest);
  // What the pasted AirBnB line turned out to say, kept so the note can still
  // explain it after the name has been tidied down and the evidence is gone
  // from the box.
  const [aliasRead, setAliasRead] = useState<AliasGuests | null>(null);
  // What the pasted reservation page turned out to say, so the form can report
  // back what it took rather than silently rewriting four fields.
  const [pasteNote, setPasteNote] = useState<string | null>(null);
  // What the paste box could NOT do, said in the same place: a paste that was
  // not a reservation at all, or a listing whose name names no room.
  const [pasteProblem, setPasteProblem] = useState<string | null>(null);
  const [airbnbAlias, setAirbnbAlias] = useState("");
  const [airbnbPayout, setAirbnbPayout] = useState("");
  const [airbnbCode, setAirbnbCode] = useState("");

  const toggleReservedRow = (index: number) =>
    setReservedRows((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index); else next.add(index);
      return next;
    });

  const activePrefill = prefills && prefills.length > 0 ? prefills[0] : prefill;
  const defaultGuestId = activePrefill?.guestId ?? "";
  const defaultGuest = activePrefill?.guestId
    ? guests.find((g) => g.id === activePrefill.guestId) ?? null
    : null;

  const {
    handleSubmit,
    setValue,
    control,
    getValues,
    register,
    formState: { errors },
  } = useForm<bookDaySchema>({
    resolver: zodResolver(bookDaysZodObject),
    defaultValues: {
      guest: defaultGuestId,
      numberOfGuests: activePrefill?.numberOfGuests ?? 1,
      bookings: prefills && prefills.length > 0
        ? prefills.map((p) => ({ rooms: [p.roomId], date: p.date, duration: p.duration }))
        : [
            {
              rooms: [prefill?.roomId ?? selectedRoom?.id ?? ANY_ROOM_SENTINEL],
              date: prefill?.date ?? selectedDate,
              duration: prefill?.duration ?? 1,
            },
          ],
    },
  });

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: "bookings",
  });

  const watchedBookings = useWatch({ control, name: "bookings" });
  const watchedGuestId = useWatch({ control, name: "guest" });

  // Per row: rooms already taken for the chosen nights (bookings, per-room blocks, or a
  // fully blocked day). Recomputed live as the check-in date / duration changes so the
  // picker can proactively mute rooms that aren't actually available.
  const unavailableRoomIdsPerRow = useMemo(
    () =>
      (watchedBookings ?? []).map((wb) => {
        const taken = new Set<string>();
        const date = wb?.date instanceof Date && !isNaN(wb.date.getTime()) ? wb.date : null;
        if (!date) return taken;
        const duration = typeof wb?.duration === "number" && wb.duration >= 1 ? wb.duration : 1;
        for (let i = 0; i < duration; i++) {
          const day = monthMap.get(format(addDays(date, i), "yyyy-MM-dd"));
          if (!day) continue;
          if (day.isBlocked) rooms.forEach((r) => taken.add(r.id));
          day.bookings.forEach((b) => b.room && taken.add(b.room.id));
          (day.blockedRooms ?? []).forEach((r) => taken.add(r.id));
        }
        return taken;
      }),
    [watchedBookings, monthMap, rooms],
  );
  // ── Typing the dates instead of picking them ───────────────────────────
  //
  // The same reading TiBook does of a guest's "Write your dates" box, brought to
  // the host's side. Anh-Tuan is told dates in a message — "Aug 23, 24, 25, 27
  // and Sept 2,3,4" — and was re-entering them a row at a time, setting a
  // check-in and counting nights by hand for each run. The shapes are already
  // enumerated and tested in util/dateText; nothing here needs to guess.
  //
  // Deterministic, like the TiBook side: no model, no network, no cost.
  const [dateText, setDateText] = useState("");
  const typed = useMemo(() => parseDateText(dateText), [dateText]);

  // Which rooms are genuinely free on one night — bookings, per-room blocks and
  // a wholly blocked day all take a room out. Reserved (R) stays occupy a room
  // too, so `bookings` covers them without a special case.
  const freeRoomsOn = useMemo(
    () => (dateKey: string): Set<string> => {
      const day = monthMap.get(dateKey);
      const free = new Set(rooms.filter((r) => r.active !== false).map((r) => r.id));
      if (!day) return free;
      if (day.isBlocked) return new Set();
      day.bookings.forEach((b) => b.room && free.delete(b.room.id));
      (day.blockedRooms ?? []).forEach((r) => free.delete(r.id));
      return free;
    },
    [monthMap, rooms],
  );

  const typedFree = useMemo(
    () => typed.dates.filter((d) => freeRoomsOn(d).size > 0),
    [typed.dates, freeRoomsOn],
  );
  const typedFull = useMemo(
    () => typed.dates.filter((d) => freeRoomsOn(d).size === 0),
    [typed.dates, freeRoomsOn],
  );
  // Runs that no ONE room can cover are split: two consecutive nights free in
  // different rooms are two stays, not one impossible stay.
  const typedRanges = useMemo(
    () => groupConsecutiveDates(new Set(typedFree), freeRoomsOn),
    [typedFree, freeRoomsOn],
  );

  // Which of the stays read out of the text are actually wanted. The chips ARE
  // the choice: pressing one picks that stay, pressing it again drops it. There
  // is no separate "fill" step, because a preview you then have to confirm is
  // the same decision asked twice.
  const rangeKey = (r: { start: string; nights: number }) => `${r.start}|${r.nights}`;

  // Which chips are pressed is READ OFF THE FORM, not remembered separately.
  //
  // It was its own Set, cleared whenever the text changed — so editing or
  // clearing the box dropped every pick while the rows it had made stayed on
  // the form. The chips then disagreed with the form, and the next toggle
  // rebuilt the rows from the emptied Set and threw the earlier picks away.
  // A picked stay IS a row; asking the form is the only answer that cannot
  // drift from it.
  const rowIndexOfRange = (r: { start: string; nights: number }) =>
    (watchedBookings ?? []).findIndex(
      (wb) =>
        wb?.date instanceof Date &&
        !isNaN(wb.date.getTime()) &&
        format(wb.date, "yyyy-MM-dd") === r.start &&
        wb?.duration === r.nights,
    );
  const pickedCount = typedRanges.filter((r) => rowIndexOfRange(r) >= 0).length;

  // The row the form opens with, so the FIRST pick can take its place instead of
  // landing beside it. Without this the host is left deleting a default they
  // never chose. Captured once: it is what to compare against, not live state.
  const openingRowRef = useRef({
    date: format(prefill?.date ?? selectedDate, "yyyy-MM-dd"),
    duration: prefill?.duration ?? 1,
  });
  const formIsUntouchedDefault = () =>
    (watchedBookings?.length ?? 0) === 1 &&
    watchedBookings?.[0]?.date instanceof Date &&
    format(watchedBookings[0].date as Date, "yyyy-MM-dd") === openingRowRef.current.date &&
    watchedBookings?.[0]?.duration === openingRowRef.current.duration;

  const rowForRange = (r: { start: string; nights: number }) => {
    const nights = Array.from({ length: r.nights }, (_, i) =>
      format(addDays(new Date(r.start + "T00:00:00"), i), "yyyy-MM-dd"),
    );
    const common = [...freeRoomsOn(r.start)].filter((id) =>
      nights.every((k) => freeRoomsOn(k).has(id)),
    );
    // A room the host already chose for this exact stay is kept — rebuilding the
    // rows must not quietly undo a decision they made on one of them.
    const existing = (watchedBookings ?? []).find(
      (wb) =>
        wb?.date instanceof Date &&
        format(wb.date, "yyyy-MM-dd") === r.start &&
        wb?.duration === r.nights,
    );
    return {
      // One free room for the whole run picks itself; more than one is the
      // host's call and stays on "Any room".
      rooms: existing?.rooms?.length
        ? existing.rooms
        : [common.length === 1 ? common[0] : ANY_ROOM_SENTINEL],
      date: new Date(r.start + "T00:00:00"),
      duration: r.nights,
    };
  };

  const toggleRange = (r: { start: string; nights: number }) => {
    const at = rowIndexOfRange(r);
    // Pressed again: drop just that row. Everything else on the form — other
    // picks, rows added by hand, rooms already chosen — is left alone.
    if (at >= 0) {
      if ((watchedBookings?.length ?? 0) <= 1) {
        // The form must always have a row to submit; emptying it reads as a
        // broken screen. Reset to the row it opened with instead.
        replace([{ rooms: [ANY_ROOM_SENTINEL], date: selectedDate, duration: 1 }]);
        setReservedRows(new Set([0]));
      } else {
        remove(at);
      }
      return;
    }
    // First pick takes the place of the untouched opening row; later ones join it.
    if (formIsUntouchedDefault()) {
      replace([rowForRange(r)]);
      setReservedRows(new Set([0]));
      return;
    }
    append(rowForRange(r));
    setReservedRows((prev) => new Set(prev).add(watchedBookings?.length ?? 0));
  };

  // Opened already in AirBnB mode ("add AirBnB booking" in the TT box): the
  // guest field is fixed to the AirBnB guest, exactly as ticking the box does.
  // Once, on open — the tick is the host's to change after that.
  useEffect(() => {
    if (startAirbnb && airbnbGuest) setValue("guest", airbnbGuest.id, { shouldValidate: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A whole reservation page, pasted into the name box.
  //
  // The detail page cannot be fetched — host login, no CORS, DataDome — so the
  // host copies it instead, which is one gesture on a page they already have
  // open. Anything the page does not say is left alone rather than guessed at.
  const takeReservation = (text: string): boolean => {
    const r = parseReservation(text);
    if (!r || !r.alias) return false;

    setAirbnbAlias(r.alias);
    setAliasRead(null);
    setPasteProblem(null);
    const took: string[] = [r.alias];
    if (r.guests) {
      setValue("numberOfGuests", Math.min(r.guests, 4));
      took.push(`${r.guests} guest${r.guests === 1 ? "" : "s"}`);
    }
    if (r.payout != null) {
      // Kept to the cent — the cents ARE the payout.
      setAirbnbPayout(String(r.payout));
      took.push(`$${r.payout.toFixed(2)}`);
    }
    if (r.confirmationCode) {
      setAirbnbCode(r.confirmationCode);
      took.push(r.confirmationCode);
    }
    if (r.startDate && r.nights) {
      const room = rooms.find(
        (x) => x.active && x.name.toLowerCase() === (r.roomName ?? "").toLowerCase(),
      );
      replace([
        {
          rooms: [room?.id ?? ANY_ROOM_SENTINEL],
          date: new Date(r.startDate + "T00:00:00"),
          duration: r.nights,
        },
      ]);
      setReservedRows(new Set([0]));
      // Turn the calendar to the stay. It stayed on whatever month it was
      // showing, so a Dec 30 booking pasted in November landed out of sight
      // (host, 2026-11-18: "bring the main calendar to that day").
      onStayRead?.(r.startDate);
      took.push(
        `${format(new Date(r.startDate + "T00:00:00"), "MMM d")} · ${r.nights} night${r.nights === 1 ? "" : "s"}`,
      );
      if (room) took.push(room.name);
      // Said, not left as a quiet "Any room": the stay would otherwise be
      // booked into whichever room is free, which is not the one AirBnB sold.
      else {
        setPasteProblem(
          r.listingTitle
            ? `The room was not read from "${r.listingTitle}" — choose it below.`
            : "The room was not read — choose it below.",
        );
      }
    } else {
      setPasteProblem("The dates were not read — set them below.");
    }
    setPasteNote(took.length ? `Read ${took.join(" · ")}` : null);
    return true;
  };

  // The paste box under the AirBnB tick. A box of its own because the page
  // could already be pasted into the name field and nothing on screen said so
  // (host, 2026-11-18: "bring the AirBnB booking modal up... copy and paste the
  // booking details in the text box"). It is a chute, not a field: what it
  // reads goes to the form below and the box empties.
  const pasteAirbnbPage = (text: string): boolean => {
    if (!text.trim()) return false;
    if (takeReservation(text)) return true;
    setPasteNote(null);
    setPasteProblem(
      "That did not read as a reservation. Open the reservation on AirBnB, select all, copy, and paste it here.",
    );
    return false;
  };

  // The pasted line, read and then tidied — on BLUR, never while typing.
  //
  // Trimming as the host types would eat the apostrophe-s the moment it
  // appeared and fight them for the rest of the name. Blur covers the real
  // path anyway: paste, then move to the payout.
  const readAlias = () => {
    const raw = airbnbAlias;
    const read = guestsFromAlias(raw);
    setAliasRead(read);
    if (read) {
      // An exact "group of 2" is AirBnB's own count and overrides whatever is
      // in the box. A bare possessive is only a FLOOR, so it may raise an
      // untouched 1 and must never overrule a host who has already said 3.
      if (read.exact || getValues("numberOfGuests") === 1) {
        setValue("numberOfGuests", read.count);
      }
    }
    const tidy = tidyAlias(raw);
    if (tidy !== raw) setAirbnbAlias(tidy);
  };

  const selectedGuest = guests.find((g) => g.id === watchedGuestId) ?? null;
  const watchedGuestName = selectedGuest?.name ?? "";
  const guestPhone = selectedGuest?.phone ?? "";

  // ── Guest credit ─────────────────────────────────────────────────────────
  // Money the house owes this guest (util/guestCredit). A guest with $20
  // credit asked to book and was quoted the full price — nothing here knew
  // about it (host, 2026-12-16). The host chose: it comes off when the booking
  // is made, by a tick that is ON by default, and ticking it MARKS the credit
  // used, so the same $20 can never come off two bookings.
  //
  // It stays on the guest, never written onto the stay as a fee: that was
  // tried on 2026-12-05 and put Alaa's credit on the wrong stay.
  const [openCredits, setOpenCredits] = useState<CreditEntry[]>([]);
  const [useCredit, setUseCredit] = useState(true);
  // The credits THIS window has marked used. The text is built from these,
  // never from the tick: a credit the guest is told about must be recorded.
  const [appliedCredits, setAppliedCredits] = useState<CreditEntry[]>([]);
  const [creditError, setCreditError] = useState("");
  const creditWriting = useRef(false);
  const creditUsed = Math.round(appliedCredits.reduce((sum, c) => sum + c.amount, 0) * 100) / 100;

  useEffect(() => {
    setOpenCredits([]);
    // Once credit has been applied the guest cannot change under it.
    if (!selectedGuest || selectedGuest.name === "AirBnB" || !token || appliedCredits.length > 0) return;
    let live = true;
    fetchGuestCredits(selectedGuest.id, token)
      .then((r) => live && setOpenCredits(r.credits.filter((c) => !c.used && c.amount > 0)))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch per guest only
  }, [selectedGuest?.id]);

  const markCredits = async (credits: CreditEntry[], used: boolean) => {
    if (!selectedGuest || !token || creditWriting.current) return false;
    creditWriting.current = true;
    setCreditError("");
    try {
      for (const c of credits) await changeGuestCredit(selectedGuest.id, c.id, { used }, token);
      return true;
    } catch {
      setCreditError(used ? "The credit couldn't be marked used. Try again." : "The credit couldn't be put back. Try again.");
      return false;
    } finally {
      creditWriting.current = false;
    }
  };

  // What the host is deciding the discount against: how many separate stays
  // this guest has had, and the tier that earns. Same helper and the same
  // thresholds as the guest list, so a guest called "Valued" there is never
  // called something else here.
  const guestStays =
    guestBookingCount.find((g) => g.GuestId === selectedGuest?.id)?.DistinctStartDateCount ?? 0;
  const guestSince = guestBookingCount.find((g) => g.GuestId === selectedGuest?.id)?.FirstStayDate;
  const guestTier = getLoyaltyTier(guestStays);

  // The discount the house has already agreed with this guest, offered as the
  // starting point. Only prefills while nothing has been applied yet, so it
  // cannot overwrite a figure the host has just written to the stays.
  useEffect(() => {
    if (appliedDiscount > 0) return;
    const agreed = selectedGuest?.loyaltyDiscountPerNight ?? 0;
    setLoyaltyDiscount(agreed > 0 ? String(agreed) : "");
  }, [selectedGuest, appliedDiscount]);

  // Write the discount onto every stay just booked, and remember it for this
  // guest. Both, or neither: a discount the guest is told about but which is
  // not on the stay is money the month never sees.
  const handleApplyDiscount = async () => {
    const rate = Number(loyaltyDiscount);
    if (!Number.isFinite(rate) || rate < 0) {
      setDiscountError("Enter an amount per night, or 0 for none.");
      return;
    }
    setApplyingDiscount(true);
    setDiscountError("");
    try {
      // Counted, not assumed. This used to `continue` past a stay with no id and
      // then report success anyway — the exact opposite of the "both, or
      // neither" this comment claimed. A discount the host is told was applied,
      // and which is on no stay, is money the month never sees and nobody
      // thinks to look for.
      let written = 0;
      for (const r of successfulResults) {
        if (!r.bookingId) continue;
        // The server prices the nights again at this discount and hands back
        // the fees it wrote, 0 taking the discount off. A night sold as a deal
        // takes none of it (util/nightPrice), which only the server can tell.
        const days: dayType[] = await updateBookingFees({ id: r.bookingId, fees: [], loyaltyPerNight: rate }, token as string);
        const fees = feesOn(days, r.bookingId);
        setBookingResults((all) =>
          all.map((x) => (x.bookingId === r.bookingId && x.lineItem ? { ...x, lineItem: { ...x.lineItem, fees } } : x)),
        );
        written += 1;
      }
      if (written < successfulResults.length) {
        setDiscountError(
          `Only ${written} of ${successfulResults.length} stays took the discount. Set it on the others from the booking itself.`,
        );
        return;
      }
      const guestId = getValues("guest");
      const g = guests.find((x) => x.id === guestId);
      if (g) {
        await updateGuest(
          { id: g.id, name: g.name, phone: g.phone, loyaltyDiscountPerNight: rate },
          token as string,
        );
      }
      setAppliedDiscount(rate);
      // The fee is on the stay now, but the calendar still holds the booking as
      // it was created. Without this the booking's own details panel says "No
      // extra fees" until TiMag is reloaded — which reads as the discount
      // having failed.
      onBooking([]);
    } catch {
      setDiscountError("That did not save. The stays are unchanged.");
    } finally {
      setApplyingDiscount(false);
    }
  };

  const successfulResults = bookingResults.filter((r) => r.status === "success");
  const hasResults = bookingResults.length > 0;
  const hasSuccess = successfulResults.length > 0;

  // The booking exists: apply the credit if the tick is on and it is not
  // applied yet. Unticking puts it back to unused (toggleCredit).
  useEffect(() => {
    // Only where the box is on screen (a guest with a phone): a credit marked
    // used that the host never saw would be the silent change they turned down.
    if (!hasSuccess || !guestPhone || !useCredit || openCredits.length === 0 || appliedCredits.length > 0) return;
    const credits = openCredits;
    markCredits(credits, true).then((ok) => ok && setAppliedCredits(credits));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- markCredits is guarded by its ref
  }, [hasSuccess, guestPhone, useCredit, openCredits, appliedCredits.length]);

  const toggleCredit = async (on: boolean) => {
    if (creditWriting.current) return;
    if (!on && appliedCredits.length > 0) {
      if (await markCredits(appliedCredits, false)) {
        setAppliedCredits([]);
        setUseCredit(false);
      }
      return;
    }
    setUseCredit(on);
  };

  // Same confirmation template as "Confirm Booking", but billed only for the rows just
  // booked here (not the guest's whole month).
  const bookedLineItems = successfulResults
    .map((r) => r.lineItem)
    // Each with the fees that are ON the stay: as it was booked, then as Apply
    // wrote them. So the text a guest reads and the money stored are the same.
    .filter((li): li is ConfirmationBooking => Boolean(li));
  const prepaid = Math.max(0, parseFloat(prepaidAmount) || 0);
  const confirmationText =
    guestPhone && bookedLineItems.length > 0
      ? buildConfirmationForBookings(watchedGuestName, bookedLineItems, prepaid, creditUsed)
      : "";

  const handleSendText = () => {
    if (!guestPhone || !confirmationText) return;
    window.location.href = `sms:${guestPhone}?&body=${encodeURIComponent(confirmationText)}`;
  };

  // Resolve the per-night price the same way the confirmation text does: guest's room
  // pricing first, falling back to the price stamped on the created booking.
  const buildLineItem = (
    days: dayType[],
    roomId: string,
    roomName: string,
    flat: FlatBooking,
    guestId: string,
  ): ConfirmationBooking => {
    const guest = guests.find((g) => g.id === guestId);
    const created = days.flatMap((d) => d.bookings).find((b) => b.room?.id === roomId && b.guest?.id === guestId);
    const pricePerNight = guest?.pricing.find((p) => p.room === roomId)?.price || created?.price || 0;
    // The fees it was booked with, so the text's total is the stay's: what its
    // nights cost beyond the one price a night (resolver bookDays).
    const fees = created ? feesOn(days, created.id) : [];
    return {
      startDate: format(flat.date, "yyyy-MM-dd"),
      duration: flat.duration,
      roomName,
      pricePerNight,
      ...(fees.length > 0 ? { fees } : {}),
    };
  };

  const processBooking = async (
    flat: FlatBooking,
    guestId: string,
    numberOfGuests: number
  ): Promise<{ result: BookingResult; bookedDays: dayType[] }> => {
    const dateLabel = format(flat.date, "MMM d, yyyy");
    const durationLabel = `${flat.duration} day${flat.duration > 1 ? "s" : ""}`;

    let roomId = flat.room;
    const flatRoom = rooms.find((r) => r.id === flat.room);
    let roomLabel = flatRoom?.name ?? "---";
    let roomColor = flatRoom?.color;

    try {

      if (roomId === ANY_ROOM_SENTINEL) {
        const available = await getAvailableRooms(
          {
            calendar: calendarId,
            date: format(flat.date, "yyyy-MM-dd'T'HH:mm:ss"),
            duration: flat.duration,
          },
          token as string
        );
        if (available.length === 0) {
          return {
            result: {
              label: `${dateLabel} · ${durationLabel}`,
              roomName: roomLabel,
              status: "error",
              message: "No rooms available for these dates",
              booking: flat,
            },
            bookedDays: [],
          };
        }
        roomId = available[0].id;
        roomLabel = available[0].name;
        roomColor = available[0].color;
      }

      const days = await postBooking(
        {
          calendar: calendarId,
          date: format(flat.date, "yyyy-MM-dd'T'HH:mm:ss"),
          guest: guestId,
          isAirBnB: airbnbMode,
          numberOfGuests,
          room: roomId,
          duration: flat.duration,
          byNight: true,
        },
        token as string
      );

      // The feed carries neither the guest's name nor the payout, so a
      // hand-entered AirBnB booking sets them straight after it is created —
      // the same two fields the sync preserves across a re-book.
      if (airbnbMode) {
        const created = days
          .flatMap((d: dayType) => d.bookings)
          .find((b: { id: string; room?: { id: string }; guest?: { id: string } }) => b.room?.id === roomId && b.guest?.id === guestId);
        if (created) {
          const alias = airbnbAlias.trim();
          const payout = Number(airbnbPayout);
          const confirmationCode = tidyConfirmationCode(airbnbCode);
          if (alias || confirmationCode) {
            await updateBookingGuest(
              {
                id: created.id,
                ...(alias ? { alias } : {}),
                ...(confirmationCode ? { confirmationCode } : {}),
              },
              token as string,
            );
          }
          if (payout > 0)
            await updateBookingAirbnbPrice({ id: created.id, airbnbPrice: payout }, token as string);
        }
      }
      return {
        result: {
          label: `${dateLabel} · ${durationLabel}`,
          roomName: roomLabel,
          roomColor,
          status: "success",
          lineItem: buildLineItem(days, roomId, roomLabel, flat, guestId),
          // Same lookup buildLineItem does, kept for the fee patch in step 2.
          bookingId: days
            .flatMap((d: dayType) => d.bookings)
            .find(
              (b: { id: string; room?: { id: string }; guest?: { id: string } }) =>
                b.room?.id === roomId && b.guest?.id === guestId,
            )?.id,
        },
        bookedDays: days,
      };
    } catch (err) {
      return {
        result: {
          label: `${dateLabel} · ${durationLabel}`,
          roomName: roomLabel,
          roomColor,
          status: "error",
          message: humanizeError(extractErrorMessage(err)),
          booking: flat,
        },
        bookedDays: [],
      };
    }
  };

  const processReserved = async (
    flat: FlatBooking,
    guestId: string,
    numberOfGuests: number,
  ): Promise<{ result: BookingResult; bookedDays: dayType[] }> => {
    const dateLabel = format(flat.date, "MMM d, yyyy");
    const durationLabel = `${flat.duration} day${flat.duration > 1 ? "s" : ""}`;
    let roomId = flat.room;
    const flatRoom = rooms.find((r) => r.id === flat.room);
    let roomLabel = flatRoom?.name ?? "---";
    let roomColor = flatRoom?.color;
    try {
      if (roomId === ANY_ROOM_SENTINEL) {
        const available = await getAvailableRooms(
          { calendar: calendarId, date: format(flat.date, "yyyy-MM-dd'T'HH:mm:ss"), duration: flat.duration },
          token as string,
        );
        if (available.length === 0) {
          return { result: { label: `${dateLabel} · ${durationLabel}`, roomName: roomLabel, status: "error", message: "No rooms available", reserved: true }, bookedDays: [] };
        }
        roomId = available[0].id; roomLabel = available[0].name; roomColor = available[0].color;
      }
      const days = await postBooking(
        { calendar: calendarId, date: format(flat.date, "yyyy-MM-dd'T'HH:mm:ss"), guest: guestId, isAirBnB: false, numberOfGuests, room: roomId, duration: flat.duration, reserved: true, byNight: true },
        token as string,
      );
      return {
        result: {
          label: `${dateLabel} · ${durationLabel}`,
          roomName: roomLabel,
          roomColor,
          status: "success",
          reserved: true,
          lineItem: buildLineItem(days, roomId, roomLabel, flat, guestId),
          // A HELD stay needs its id as much as a paid one. Without it the
          // loyalty discount skipped every reserved row — and rows in this
          // modal default to reserved, so in practice it skipped nearly
          // everything: Stephanie's guest record kept the $5 while her stay
          // kept none of it, under a green "applied" line.
          bookingId: days
            .flatMap((d: dayType) => d.bookings)
            .find(
              (b: { id: string; room?: { id: string }; guest?: { id: string } }) =>
                b.room?.id === roomId && b.guest?.id === guestId,
            )?.id,
        },
        bookedDays: days,
      };
    } catch (err) {
      return { result: { label: `${dateLabel} · ${durationLabel}`, roomName: roomLabel, roomColor, status: "error", message: humanizeError(extractErrorMessage(err)), reserved: true }, bookedDays: [] };
    }
  };

  const onSubmit: SubmitHandler<bookDaySchema> = async (data) => {
    setIsSubmitting(true);
    const results: BookingResult[] = [];
    const allBookedDays: dayType[] = [];
    const guest = guests.find((g) => g.id === data.guest);

    // Rows flattened to one unit per ROOM, carrying the reserve flag its row
    // had — beyond this point a row is no longer the unit of work.
    type Unit = { room: string; date: Date; duration: number; reserved: boolean };
    const units: Unit[] = [];
    data.bookings.forEach((booking, rowIndex) => {
      // An AirBnB booking is confirmed, never a pending hold — and the reserved
      // path books through a different call that would skip the AirBnB handling
      // entirely. Rows default to reserved, so without this the toggle would
      // silently do nothing.
      const isReserved = !airbnbMode && reservedRows.has(rowIndex);
      booking.rooms.forEach((room) =>
        units.push({ room, date: booking.date, duration: booking.duration, reserved: isReserved }),
      );
    });

    // Touching nights in the SAME room become ONE stay.
    //
    // Nov 2 in Chill and Nov 3 in Chill is a guest staying two nights, and
    // booking it as two one-night stays is wrong in the data, not just untidy:
    // a stay is written onto every night it covers and counted by the night it
    // STARTS, so two records mean two arrivals, two check-ins to clean for, and
    // whole-stay fees charged twice.
    //
    // Only rooms actually chosen are merged. "Any room" is resolved per booking
    // further down and may land somewhere different each night, so merging those
    // would promise one room across nights nothing has picked a room for yet.
    const chosen = units
      .filter((u) => u.room !== ANY_ROOM_SENTINEL)
      .sort((a, b) =>
        a.room === b.room ? a.date.getTime() - b.date.getTime() : a.room.localeCompare(b.room),
      );
    const mergedUnits: Unit[] = [];
    for (const u of chosen) {
      const prev = mergedUnits[mergedUnits.length - 1];
      const joins =
        prev &&
        prev.room === u.room &&
        // A held night and a paid one are different kinds of stay and must not
        // be folded together, however adjacent they are.
        prev.reserved === u.reserved &&
        format(addDays(prev.date, prev.duration), "yyyy-MM-dd") === format(u.date, "yyyy-MM-dd");
      if (joins) prev.duration += u.duration;
      else mergedUnits.push({ ...u });
    }
    const toBook = [...mergedUnits, ...units.filter((u) => u.room === ANY_ROOM_SENTINEL)];

    for (const unit of toBook) {
      if (unit.reserved && guest) {
        const { result, bookedDays } = await processReserved(
          { room: unit.room, date: unit.date, duration: unit.duration },
          data.guest, data.numberOfGuests,
        );
        results.push(result);
        allBookedDays.push(...bookedDays);
      } else {
        const { result, bookedDays } = await processBooking(
          { room: unit.room, date: unit.date, duration: unit.duration },
          data.guest,
          data.numberOfGuests,
        );
        results.push(result);
        allBookedDays.push(...bookedDays);
      }
    }

    setIsSubmitting(false);
    setBookingResults(results);
    setActiveTab(2);
    if (allBookedDays.length > 0) onBooking(allBookedDays);
  };

  const handleRetry = async () => {
    setIsSubmitting(true);
    const guestId = getValues("guest");
    const numberOfGuests = getValues("numberOfGuests");
    const newResults = [...bookingResults];
    const allBookedDays: dayType[] = [];

    for (let i = 0; i < newResults.length; i++) {
      if (newResults[i].status === "error" && newResults[i].booking) {
        const { result, bookedDays } = await processBooking(
          newResults[i].booking!,
          guestId,
          numberOfGuests
        );
        newResults[i] = result;
        allBookedDays.push(...bookedDays);
      }
    }

    setIsSubmitting(false);
    setBookingResults([...newResults]);
    if (allBookedDays.length > 0) onBooking(allBookedDays);
  };

  return (
    <div
      className="modal-type fixed inset-0 bg-gray-800 bg-opacity-50 flex items-center justify-center z-50"
      onClick={() => setIsModalOpen(false)}
    >
      <div
        className="bg-white rounded-lg shadow-lg w-full sm:max-w-2xl max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-3 pb-2 flex-shrink-0">
          <h2 className="text-lg font-bold">Book Rooms</h2>
          <button
            type="button"
            className="text-gray-400 hover:text-gray-600 text-xl leading-none px-2"
            onClick={() => setIsModalOpen(false)}
          >
            &times;
          </button>
        </div>

        {/* Tabs */}
        <div className="flex px-4 border-b border-gray-100 flex-shrink-0">
          {([
            { id: 1 as TabId, label: "1 · Booking", disabled: false },
            { id: 2 as TabId, label: "2 · Confirmation", disabled: !hasResults },
            { id: 3 as TabId, label: "3 · Send Text", disabled: !hasSuccess },
          ]).map((tab) => (
            <button
              key={tab.id}
              type="button"
              disabled={tab.disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? "border-green-500 text-green-600"
                  : tab.disabled
                    ? "border-transparent text-gray-300 cursor-not-allowed"
                    : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          className="flex flex-col flex-1 min-h-0"
          onSubmit={handleSubmit(onSubmit)}
        >
          {/* Scrollable body */}
          <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-4">
            {/* ── Tab 1: Booking ─────────────────────────────────────────── */}
            <div className={activeTab === 1 ? "flex flex-col gap-4" : "hidden"}>
            {/* AirBnB last-minute booking. Files under the one AirBnB guest
                rather than inventing a stand-in guest, so the payout counts as
                AirBnB everywhere and the sync recognises it. */}
            {airbnbGuest && (
              <label className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-rose-600"
                  checked={airbnbMode}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setAirbnbMode(on);
                    // The guest field still drives validation and the mutation;
                    // in AirBnB mode it is fixed to the AirBnB guest.
                    setValue("guest", on ? airbnbGuest.id : "", { shouldValidate: true });
                    if (!on) {
                      setAirbnbAlias("");
                      setAirbnbPayout("");
                      setPasteNote(null);
                      setPasteProblem(null);
                    }
                  }}
                />
                <span className="font-semibold text-rose-700">AirBnB booking</span>
                <span className="text-xs text-rose-500">last-minute, not in the feed</span>
              </label>
            )}

            {/* The page, pasted whole. ABOVE the fields it fills, because
                reading it after they are typed is reading it too late. */}
            {airbnbMode && (
              <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-3 py-2">
                <label htmlFor="airbnb-page" className="text-sm font-semibold text-rose-900">
                  Paste from AirBnB
                </label>
                <textarea
                  id="airbnb-page"
                  rows={2}
                  autoFocus
                  placeholder="Open the reservation, select all, copy, paste here"
                  // Some phone keyboards paste without a paste event; the
                  // change is read the same way.
                  onChange={(e) => {
                    const text = e.target.value;
                    // A few typed letters are not a page; do not answer each
                    // keystroke with "that did not read".
                    if (text.length < 30 && !text.includes("\n")) return;
                    if (pasteAirbnbPage(text)) e.target.value = "";
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    pasteAirbnbPage(e.clipboardData.getData("text"));
                    (e.target as HTMLTextAreaElement).value = "";
                  }}
                  className="mt-1 w-full resize-none rounded-md border border-rose-200 px-2.5 py-1.5 text-sm focus:border-rose-400 focus:outline-none"
                />
                <p className="mt-1 text-xs text-rose-800/80">
                  Fills the name, guests, payout, confirmation code, dates and room.
                </p>
                {pasteNote && (
                  <p className="mt-1 text-sm font-semibold text-emerald-700">{pasteNote}</p>
                )}
                {pasteProblem && (
                  <p className="mt-1 text-sm font-semibold text-amber-700">{pasteProblem}</p>
                )}
              </div>
            )}

            {airbnbMode ? (
              <div className="flex gap-4 items-start">
                <div className="flex-1">
                  <label htmlFor="airbnbAlias" className="block text-sm font-medium mb-1">
                    Guest name
                  </label>
                  <input
                    id="airbnbAlias"
                    type="text"
                    value={airbnbAlias}
                    onChange={(e) => {
                      setAirbnbAlias(e.target.value);
                      // The notes describe the LAST reading; editing the name
                      // makes them stale, so they go until the next paste or blur.
                      setAliasRead(null);
                      setPasteNote(null);
                      setPasteProblem(null);
                    }}
                    // A whole page pasted in is intercepted BEFORE it reaches the
                    // box: it would otherwise land as a wall of text in a field
                    // meant for a name, and the host would have to clear it.
                    // Anything that does not parse as a reservation falls
                    // through to the normal paste.
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      // Multi-line only: a name pasted on its own is just a
                      // name and must not be run through a page parser.
                      if (/\n/.test(text) && takeReservation(text)) e.preventDefault();
                    }}
                    onBlur={readAlias}
                    placeholder="Paste the AirBnB name, or the whole page"
                    className="border border-gray-300 rounded px-2 py-1 w-full"
                  />
                </div>
                <div className="w-36">
                  <label htmlFor="airbnbPayout" className="block text-sm font-medium mb-1">
                    Payout ($)
                    <span className="block text-[11px] font-normal text-gray-500">
                      whole stay, not per night
                    </span>
                  </label>
                  {/* The real payout, cents included — never rounded. */}
                  <input
                    id="airbnbPayout"
                    type="number"
                    step="0.01"
                    min="0"
                    value={airbnbPayout}
                    onChange={(e) => setAirbnbPayout(e.target.value)}
                    placeholder="0.00"
                    className="border border-gray-300 rounded px-2 py-1 w-full"
                  />
                </div>
              </div>
            ) : null}

            {/* Optional, because a last-minute stay is often entered from a
                text before the page is at hand. Without it the card has no link
                to the reservation, and the sync cannot tell it is the same stay
                if AirBnB lists it later. */}
            {airbnbMode && (
              <div>
                <label htmlFor="airbnbCode" className="block text-sm font-medium mb-1">
                  Confirmation code
                </label>
                <input
                  id="airbnbCode"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={airbnbCode}
                  onChange={(e) => setAirbnbCode(tidyConfirmationCode(e.target.value))}
                  placeholder="HM…"
                  className="border border-gray-300 rounded px-2 py-1 w-full"
                />
              </div>
            )}

            {/* Guest + Number of Guests row */}
            <div className="flex gap-4 items-start">
              {/* Fixed to the AirBnB guest in AirBnB mode, so the picker is hidden. */}
              {!airbnbMode && (
              <div className="flex-1">
                <GuestInput
                  guests={guests}
                  showAddPane={showAddPane}
                  setShowAddPane={setShowAddPane}
                  setValue={setValue}
                  defaultGuest={defaultGuest}
                />
                {errors.guest && (
                  <span className="text-red-500 text-sm">
                    {errors.guest.message}
                  </span>
                )}
                {openCredits.length > 0 && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    💵 ${openCredits.reduce((s, c) => s + c.amount, 0)} credit not used yet — it comes off this booking.
                  </p>
                )}
              </div>
              )}
              <div className="w-36">
                <label
                  htmlFor="numberOfGuests"
                  className="block text-sm font-medium mb-1"
                >
                  # of Guests
                </label>
                <select
                  id="numberOfGuests"
                  className="border border-gray-300 rounded px-2 py-1 w-full"
                  {...register("numberOfGuests", { valueAsNumber: true })}
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                  <option value={3}>3</option>
                  <option value={4}>4</option>
                </select>
                {errors.numberOfGuests && (
                  <span className="text-red-500 text-sm">
                    {errors.numberOfGuests.message}
                  </span>
                )}
                {/* Says WHY the number moved. Without the reason on screen it
                    is just a field that changed on its own — and the line it
                    was read from has been tidied away by then. */}
                {/* A pasted page reports under the paste box, where it went in. */}
                {!pasteNote && aliasRead && (
                  <span className="mt-1 block text-[11px] font-medium leading-tight text-amber-700">
                    {aliasRead.exact
                      ? `Read ${aliasRead.count} from the AirBnB name.`
                      : `The name says more than one — set to 2, raise it if there are 3.`}
                  </span>
                )}
              </div>
            </div>

            {/* Type the dates, instead of building each row by hand. Sits above
                the cards because it FILLS them — reading it after the rows are
                already made would be reading it too late. */}
            <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2">
              <label htmlFor="book-date-text" className="text-sm font-semibold text-blue-900">
                Paste the dates
              </label>
              <textarea
                id="book-date-text"
                value={dateText}
                onChange={(e) => setDateText(e.target.value)}
                rows={2}
                placeholder={'e.g. "Aug 23, 24, 25, 27 and Sept 2,3,4"'}
                className="mt-1 w-full resize-none rounded-md border border-blue-200 px-2.5 py-1.5 text-sm focus:border-blue-400 focus:outline-none"
              />
              {dateText.trim() !== "" && (
                <div className="mt-1.5 flex flex-col gap-1 text-xs">
                  {/* Each stay is its own button, and pressing it IS picking it.
                      A row of chips beside "4 stays" said what was found and
                      then made the host press a separate Fill — the same
                      decision asked twice, and all-or-nothing besides. Pressed
                      chips are the rows on the form. */}
                  {typedRanges.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-blue-900">
                        {typedRanges.length} stay{typedRanges.length === 1 ? "" : "s"} ·
                      </span>
                      {typedRanges.map((r) => {
                        const on = rowIndexOfRange(r) >= 0;
                        return (
                          <button
                            key={rangeKey(r)}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleRange(r)}
                            title={`${format(new Date(r.start + "T00:00:00"), "EEE MMM d")} · ${r.nights} night${r.nights === 1 ? "" : "s"}`}
                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                              on
                                ? "border-blue-600 bg-blue-600 text-white"
                                : "border-blue-300 bg-white text-blue-700 hover:bg-blue-100"
                            }`}
                          >
                            {on ? "✓ " : ""}
                            {format(new Date(r.start + "T00:00:00"), "MMM d")}
                            {r.nights > 1 ? ` +${r.nights - 1}` : ""}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {/* Said rather than silently dropped. A night nobody can give
                      is the one thing the host most needs back from this box. */}
                  {typedFull.length > 0 && (
                    <p className="font-semibold text-red-600">
                      Full, nothing free:{" "}
                      {typedFull
                        .map((d) => format(new Date(d + "T00:00:00"), "MMM d"))
                        .join(", ")}
                    </p>
                  )}
                  {typed.past.length > 0 && (
                    <p className="text-gray-500">
                      Already gone:{" "}
                      {typed.past
                        .map((d) => format(new Date(d + "T00:00:00"), "MMM d"))
                        .join(", ")}
                    </p>
                  )}
                  {typed.dates.length === 0 && typed.past.length === 0 && (
                    <p className="text-gray-500">No dates read from that yet.</p>
                  )}
                  {typedRanges.length > 0 && (
                    <p className="text-gray-500">
                      {pickedCount === 0
                        ? "Tap the stays you want."
                        : `${pickedCount} of ${typedRanges.length} on the form below.`}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Booking cards */}
            <div className="flex flex-col gap-2">
              {fields.map((field, index) => {
                const wb = watchedBookings?.[index];
                const wbDate =
                  wb?.date instanceof Date && !isNaN(wb.date.getTime())
                    ? wb.date
                    : null;
                const wbDur =
                  typeof wb?.duration === "number" && wb.duration >= 1
                    ? wb.duration
                    : null;
                return (
                  <div
                    key={field.id}
                    className="border border-gray-200 rounded-lg p-3 flex flex-col gap-2"
                  >
                    {/* Room selector — full width, unobstructed */}
                    <div>
                      <label className="block text-xs font-medium text-gray-500 mb-1">
                        Room
                      </label>
                      <Controller
                        control={control}
                        name={`bookings.${index}.rooms`}
                        render={({ field: f }) => (
                          <RoomMultiSelect
                            rooms={rooms}
                            value={f.value}
                            onChange={f.onChange}
                            unavailableRoomIds={unavailableRoomIdsPerRow[index]}
                          />
                        )}
                      />
                      {errors.bookings?.[index]?.rooms && (
                        <span className="text-red-500 text-xs mt-0.5 block">
                          {errors.bookings[index].rooms?.message}
                        </span>
                      )}
                    </div>

                    {/* Reserve checkbox */}
                    <label className="flex items-center gap-2 cursor-pointer select-none w-fit">
                      <input
                        type="checkbox"
                        checked={reservedRows.has(index)}
                        onChange={() => toggleReservedRow(index)}
                        className="w-3.5 h-3.5 accent-amber-500 cursor-pointer"
                      />
                      <span className="text-xs font-medium text-amber-600">Reserve (soft hold)</span>
                    </label>

                    {/* Date + Duration + delete */}
                    <div className="flex gap-3 items-start">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-500 mb-1">
                          Check-in date
                        </label>
                        <Controller
                          control={control}
                          name={`bookings.${index}.date`}
                          render={({ field: f }) => (
                            <DatePickerModal
                              value={
                                f.value instanceof Date &&
                                !isNaN(f.value.getTime())
                                  ? f.value
                                  : null
                              }
                              onChange={(date) => f.onChange(date)}
                              calendarId={calendarId}
                              token={token ?? ""}
                              selectedRoomIds={watchedBookings?.[index]?.rooms ?? []}
                              activeRooms={rooms.filter((r) => r.active)}
                              guestName={watchedGuestName}
                            />
                          )}
                        />
                        {errors.bookings?.[index]?.date && (
                          <span className="text-red-500 text-xs mt-0.5 block">
                            {errors.bookings[index].date?.message}
                          </span>
                        )}
                      </div>

                      <div className="w-28">
                        <label className="block text-xs font-medium text-gray-500 mb-1">
                          Duration (days)
                        </label>
                        <input
                          type="number"
                          step={1}
                          min={1}
                          className="border border-gray-300 rounded px-2 py-1 w-full text-sm"
                          {...register(`bookings.${index}.duration`, {
                            valueAsNumber: true,
                          })}
                        />
                        {wbDate && wbDur && (
                          <span className="text-gray-400 text-xs block mt-0.5">
                            checkout {format(addDays(wbDate, wbDur), "MMM d")}
                          </span>
                        )}
                        {errors.bookings?.[index]?.duration && (
                          <span className="text-red-500 text-xs mt-0.5 block">
                            {errors.bookings[index].duration?.message}
                          </span>
                        )}
                      </div>

                      {fields.length > 1 && (
                        <button
                          type="button"
                          className="mt-5 text-gray-400 hover:text-red-500 font-bold text-lg leading-none"
                          onClick={() => remove(index)}
                        >
                          &times;
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {errors.bookings && !Array.isArray(errors.bookings) && (
              <span className="text-red-500 text-sm">
                {errors.bookings.message}
              </span>
            )}
            </div>

            {/* ── Tab 2: Confirmation ──────────────────────────────────────── */}
            <div className={activeTab === 2 ? "flex flex-col gap-4" : "hidden"}>
              <div>
                <p className="text-sm font-medium mb-2">Booking Summary</p>
                <ul className="flex flex-col gap-1">
                  {Object.entries(
                    bookingResults.reduce<Record<string, BookingResult[]>>(
                      (acc, r) => { (acc[r.label] ??= []).push(r); return acc; },
                      {}
                    )
                  ).map(([label, group]) => {
                    const failed = group.filter((r) => r.status === "error");
                    const succeeded = group.filter((r) => r.status === "success");
                    const rows = [];

                    if (succeeded.length > 0) {
                      const isRes = succeeded[0].reserved;
                      rows.push(
                        <li key={`${label}-ok`} className="flex items-start gap-2 text-sm">
                          <span className={`font-bold mt-0.5 ${isRes ? "text-amber-500" : "text-green-500"}`}>&#10003;</span>
                          <span className="flex items-center gap-1 flex-wrap">
                            {label} — {isRes ? "Reserved:" : "Booked:"}
                            {succeeded.map((r) => (
                              <RoomBadge key={r.roomName} room={{ name: r.roomName, color: r.roomColor }} />
                            ))}
                          </span>
                        </li>
                      );
                    }

                    if (failed.length > 0) {
                      const msg = failed[0].message;
                      rows.push(
                        <li key={`${label}-err`} className="flex items-start gap-2 text-sm">
                          <span className="text-red-500 font-bold mt-0.5">&#10007;</span>
                          <span className="flex items-center gap-1 flex-wrap">
                            {label} — Not available for:
                            {failed.map((r) => (
                              <RoomBadge key={r.roomName} room={{ name: r.roomName, color: r.roomColor }} />
                            ))}
                            {msg && <span className="text-red-500 ml-1">({msg})</span>}
                          </span>
                        </li>
                      );
                    }

                    return rows;
                  })}
                </ul>
              </div>
            </div>

            {/* ── Tab 3: Send Text ─────────────────────────────────────────── */}
            <div className={activeTab === 3 ? "flex flex-col gap-3" : "hidden"}>
              <p className="text-sm font-medium">Text booking confirmation</p>
              {!hasSuccess ? (
                <p className="text-sm text-gray-500">
                  Book at least one room first, then you can text the guest a confirmation.
                </p>
              ) : !guestPhone ? (
                <p className="text-sm text-amber-600">
                  {watchedGuestName || "This guest"} has no phone number on file. Add one to the
                  guest to send a text confirmation.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500">
                    Sends to {watchedGuestName} at {guestPhone}
                  </p>
                  {(openCredits.length > 0 || appliedCredits.length > 0) && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                      <label className="flex cursor-pointer items-start gap-2 text-sm text-emerald-900">
                        <input
                          type="checkbox"
                          checked={useCredit && appliedCredits.length > 0}
                          onChange={(e) => toggleCredit(e.target.checked)}
                          className="mt-0.5 h-4 w-4 accent-emerald-600"
                        />
                        <span className="min-w-0">
                          <span className="font-semibold">
                            Use ${(appliedCredits.length > 0 ? appliedCredits : openCredits).reduce((s, c) => s + c.amount, 0)} credit
                          </span>
                          {(appliedCredits.length > 0 ? appliedCredits : openCredits).some((c) => c.note) && (
                            <span className="block text-xs text-emerald-700">
                              {(appliedCredits.length > 0 ? appliedCredits : openCredits).map((c) => c.note).filter(Boolean).join(" · ")}
                            </span>
                          )}
                          <span className="block text-[11px] text-emerald-700">
                            {appliedCredits.length > 0
                              ? "Marked used, and off the text below. Untick to keep it for later."
                              : "Off by your choice — it stays unused for a later stay."}
                          </span>
                        </span>
                      </label>
                      {creditError && <p className="mt-1 text-xs font-semibold text-red-600">{creditError}</p>}
                    </div>
                  )}
                  {/* Already-prepaid amount (e.g. she paid before you unchecked soft
                      hold). Shows as "Total paid"; the remainder becomes "To pay". */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
                    <label htmlFor="prepaid" className="text-xs text-gray-600">
                      Amount already prepaid
                      <span className="block text-[10px] text-gray-400">leave 0 if nothing paid yet</span>
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-semibold text-gray-500">$</span>
                      <input
                        id="prepaid"
                        type="number"
                        min={0}
                        inputMode="decimal"
                        value={prepaidAmount}
                        onChange={(e) => setPrepaidAmount(e.target.value)}
                        placeholder="0"
                        className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-right text-sm"
                      />
                    </div>
                  </div>

                  {/* The discount a long-staying guest has earned.
                      Applied here rather than at step 1 because a per-stay fee
                      needs a stay: the booking exists by the time this tab
                      opens. Pressing Apply writes it to every stay just booked
                      AND remembers it for this guest, so the next booking
                      starts with it filled in. */}
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
                    <label htmlFor="loyaltyDiscount" className="text-xs text-gray-600">
                      Loyalty discount
                      <span className="block text-[10px] text-gray-400">
                        per night · 0 for none · saved for this guest
                      </span>
                    </label>
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-semibold text-gray-500">$</span>
                      <input
                        id="loyaltyDiscount"
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        value={loyaltyDiscount}
                        onChange={(e) => setLoyaltyDiscount(e.target.value)}
                        placeholder="0"
                        className="w-20 rounded-lg border border-gray-300 px-2 py-1 text-right text-sm"
                      />
                      <button
                        type="button"
                        onClick={handleApplyDiscount}
                        disabled={applyingDiscount}
                        className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-bold text-white disabled:bg-gray-300"
                      >
                        {applyingDiscount ? "Saving…" : "Apply"}
                      </button>
                    </div>
                  </div>
                  {/* Who you are deciding about. The badge answers "how loyal
                      is this guest" at the moment the discount is being set,
                      instead of sending the host off to the guest list to look
                      it up. Same pill, same thresholds as that list. */}
                  {selectedGuest && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-600">
                        &#8617; {guestStays} {guestStays === 1 ? "stay" : "stays"}
                        {guestSince ? ` since ${format(parseISO(guestSince), "MMM yyyy")}` : ""}
                      </span>
                      {guestTier ? (
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${guestTier.color}`}
                        >
                          {guestTier.label}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-400">
                          First stay
                        </span>
                      )}
                    </div>
                  )}
                  {discountError ? (
                    <p className="text-xs font-semibold text-red-600">{discountError}</p>
                  ) : appliedDiscount > 0 ? (
                    /* Stated only once it is really on the stays — the text
                       below is built from the same figure. */
                    <p className="text-xs text-emerald-700">
                      ${appliedDiscount} a night is off these stays and saved for{" "}
                      {watchedGuestName || "this guest"}.
                    </p>
                  ) : null}
                  <pre className="text-xs bg-gray-50 border border-gray-200 rounded-lg p-3 whitespace-pre-wrap font-sans text-gray-700">
                    {confirmationText}
                  </pre>
                </>
              )}
            </div>
          </div>

          {/* Sticky footer */}
          <div className="flex-shrink-0 border-t border-gray-100 px-4 py-3">
            {activeTab === 1 ? (
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  className="border border-dashed border-blue-400 text-blue-500 rounded px-3 py-1 text-sm hover:bg-blue-50"
                  onClick={() => {
                    const newIndex = fields.length;
                    append({ rooms: [ANY_ROOM_SENTINEL], date: new Date(), duration: 1 });
                    setReservedRows((prev) => new Set(prev).add(newIndex));
                  }}
                >
                  + Add Row
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 disabled:opacity-50"
                >
                  {isSubmitting ? "Booking..." : "Book All"}
                </button>
              </div>
            ) : activeTab === 2 ? (
              <div className="flex justify-end gap-2">
                {bookingResults.some(
                  (r) => r.status === "error" && r.booking
                ) && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    className="bg-yellow-500 text-white px-4 py-2 rounded hover:bg-yellow-600 disabled:opacity-50"
                    onClick={handleRetry}
                  >
                    {isSubmitting ? "Retrying..." : "Retry Failed"}
                  </button>
                )}
                {hasSuccess && (
                  <button
                    type="button"
                    className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600"
                    onClick={() => setActiveTab(3)}
                  >
                    Send Text →
                  </button>
                )}
                <button
                  type="button"
                  className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                  onClick={() => setIsModalOpen(false)}
                >
                  Close
                </button>
              </div>
            ) : (
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  className="text-sm text-gray-500 hover:text-gray-700"
                  onClick={() => setActiveTab(2)}
                >
                  ← Back
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="bg-gray-500 text-white px-4 py-2 rounded hover:bg-gray-600"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={!hasSuccess || !guestPhone}
                    className="bg-green-500 text-white px-4 py-2 rounded hover:bg-green-600 disabled:opacity-50"
                    onClick={handleSendText}
                  >
                    Send Text
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default BookingModal;