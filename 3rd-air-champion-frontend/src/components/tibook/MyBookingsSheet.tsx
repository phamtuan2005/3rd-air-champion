import { dropUsCountryCode } from "../../util/formatPhone";
import { useEffect, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { roomType } from "../../util/types/roomType";
import { useTiBookTheme, useRoomChip } from "../../contexts/TiBookThemeContext";
import { fetchCalendarBookingsByGuest } from "../../util/bookingRequestOperations";
import { formatCancellationPolicy } from "../../util/cancellationPolicy";
import { fetchGuestByPhone } from "../../util/guestOperations";
import { toggleWishListDate } from "../../util/wishListOperations";
import { revokeConsent } from "../../util/guestConsent";
import { fetchHasStatsAccess } from "../../util/tibookVisitOperations";
import RoomBadge from "../shared/RoomBadge";
import GuestLoyaltyBanner from "./GuestLoyaltyBanner";
import AirbnbWelcome, { AirbnbWelcomeFound, fetchAirbnbWelcome } from "./AirbnbWelcome";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import StayChangePanel from "./StayChangePanel";
import HeldPayBar from "./HeldPayBar";
import YearBillModal from "./YearBillModal";
import { fetchGuestStayChanges, withdrawStayChange, StayChangeRequest } from "../../util/stayChangeOperations";

export interface GuestBooking {
  id: string;
  guestName: string;
  date: string;
  room: string;
  duration: number;
  numberOfGuests: number;
  status: string;
  createdAt: string;
  fees?: { label: string; amount: number }[];
  // yyyy-MM-dd the guest told the host they would pay, on a held stay.
  expectedPayDate?: string;
  // What the stay cost as booked: each night at its own price, fees once.
  // Absent from a backend that predates it — treat absent as unknown, never
  // as 0, which for a family stay is a real and different answer.
  total?: number;
  // The house's address, and from three days before check-in the door code,
  // the room's code and its check-in instructions. The server puts them on the
  // guest's own stays and nowhere else (backend util/stayCodes): TiBook used
  // to read them with the house, so every visitor's browser held every code.
  address?: string;
  doorCode?: string;
  roomCode?: string;
  checkInInstructions?: string;
  _source?: "calendar" | "tibook";
}

interface MyBookingsSheetProps {
  hostId: string;
  calendarId: string;
  initialPhone: string;
  initialName?: string;
  focusKey?: string; // `${checkInDate}${roomId}` of a booking to scroll to + highlight
  // Also open that booking's "Change or cancel" panel — the guest asked for it
  // from the stay's card on the calendar.
  openChangeForFocus?: boolean;
  rooms: roomType[];
  wishListDates?: Set<string>;
  onToggleWishDate?: (date: string) => void;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  houseRules?: string;
  // TiBook's availability rule for one room on one night, for "Change dates"
  // to say whether the new nights are free before the guest asks.
  roomFreeOn?: (night: string, roomId: string) => boolean;
  onClose: () => void;
  // The NAME travels with the number. Saving the phone alone leaves the guest
  // recognised but not greeted — the header pill is blank — which reads as the
  // "remember me" they just agreed to having done nothing.
  // `auto` marks the number the sheet re-submitted by itself on opening, rather
  // than one the guest typed. The parent treats those differently — see
  // rememberOrAsk in TiBook.tsx.
  onPhoneConfirmed: (phone: string, name?: string, opts?: { auto?: boolean }) => void;
  onClear?: () => void;
  // Opens TiBook's visitor numbers. The row for it shows only for a guest the
  // host gave access to.
  onOpenStats?: () => void;
  // Stays held and not paid yet, and the way to pay for them. They are not in
  // the list below, which is confirmed stays only, so a guest with nothing but
  // a hold read "No upcoming bookings" here.
  heldCount?: number;
  onReviewHeld?: () => void;
  onPay?: () => void;
}

const resolveInstructions = (
  template: string,
  vars: { guestName: string; roomName: string; roomCode: string; doorCode: string; checkInDate: string; checkOutDate: string; duration: string }
) =>
  template
    .replace(/\{\{guestName\}\}/g, vars.guestName)
    .replace(/\{\{roomName\}\}/g, vars.roomName)
    .replace(/\{\{roomCode\}\}/g, vars.roomCode)
    .replace(/\{\{doorCode\}\}/g, vars.doorCode)
    .replace(/\{\{checkInDate\}\}/g, vars.checkInDate)
    .replace(/\{\{checkOutDate\}\}/g, vars.checkOutDate)
    .replace(/\{\{duration\}\}/g, vars.duration);

const CheckInInstructionsPanel = ({ instructions, theme }: { instructions: string; theme: any }) => {
  const { t } = useTiBookLang();
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-xl border ${theme.tagBorder} overflow-hidden`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between px-3 py-2.5 ${theme.tagBg} text-left`}
      >
        <div className="flex items-center gap-2">
          <svg className={`w-4 h-4 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <span className={`text-[11px] font-bold uppercase tracking-wide ${theme.textPrimary}`}>{t("Check-in instructions")}</span>
        </div>
        <svg className={`w-3.5 h-3.5 ${theme.surfaceMuted2} transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className={`px-3 py-3 ${theme.surface}`}>
          <p className={`text-sm ${theme.surfaceText2} leading-relaxed whitespace-pre-wrap`}>{instructions}</p>
        </div>
      )}
    </div>
  );
};

// Airbnb re-sync race condition can leave multiple Day entries for the same stay with different startDates.
// Absorb any entry whose start date falls within an already-accepted entry's range; when durations differ, keep the longer one.
const dedupeCalendar = (bookings: GuestBooking[]): GuestBooking[] => {
  const dk = (b: GuestBooking) => String(b.date).slice(0, 10);
  const sorted = [...bookings].sort((a, b) => dk(a).localeCompare(dk(b)));
  const result: GuestBooking[] = [];
  for (const b of sorted) {
    const bDate = dk(b);
    const idx = result.findIndex((kept) => {
      const kStart = dk(kept);
      const kEnd = format(addDays(parseISO(kStart), Number(kept.duration) || 1), "yyyy-MM-dd");
      return b.room === kept.room && bDate >= kStart && bDate <= kEnd;
    });
    if (idx === -1) {
      result.push(b);
    } else {
      // Extend the kept entry if this absorbed entry reaches further
      const bEnd = format(addDays(parseISO(bDate), Number(b.duration) || 1), "yyyy-MM-dd");
      const kEnd = format(addDays(parseISO(dk(result[idx])), Number(result[idx].duration) || 1), "yyyy-MM-dd");
      if (bEnd > kEnd) {
        const newDuration = differenceInCalendarDays(parseISO(bEnd), parseISO(dk(result[idx])));
        result[idx] = { ...result[idx], duration: newDuration };
      }
    }
  }
  return result;
};

// Show only the last 4 digits in the recognized bar — a small privacy nicety on a screen a guest might show someone.
const maskPhone = (p: string) => {
  const last4 = p.replace(/\D/g, "").slice(-4);
  return last4 ? `•••• ${last4}` : p;
};

const statusLabel: Record<string, { label: string; color: string }> = {
  pending:   { label: "Pending",   color: "text-amber-600 bg-amber-50 border-amber-200" },
  confirmed: { label: "Confirmed", color: "text-green-700 bg-green-50 border-green-200" },
  reserved:  { label: "Reserved",  color: "text-amber-700 bg-amber-100 border-amber-300" },
};

const MyBookingsSheet = ({ hostId, calendarId, initialPhone, initialName, focusKey, openChangeForFocus, rooms, wishListDates, onToggleWishDate, cancellationFullRefundDays, cancellationHalfRefundDays, houseRules, roomFreeOn, onClose, onPhoneConfirmed, onClear, onOpenStats, heldCount = 0, onReviewHeld, onPay }: MyBookingsSheetProps) => {
  const { theme } = useTiBookTheme();
  const { t, fmtDate } = useTiBookLang();
  const roomChip = useRoomChip();
  const activeRooms = rooms.filter((r) => r.active);
  const roomMap = new Map(rooms.map((r) => [r.id, r]));

  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [bookings, setBookings] = useState<GuestBooking[] | null>(null);
  // The yearly bill pops up in its own window (YearBillModal) rather than
  // folding in under the stays: this sheet "is already overcrowded" (host,
  // 2026-12-16).
  const [billOpen, setBillOpen] = useState(false);
  const [guestPricing, setGuestPricing] = useState<Map<string, number>>(new Map());
  const [guestDiscount, setGuestDiscount] = useState(0);
  const [guestCredit, setGuestCredit] = useState({ left: 0, note: "" });
  const [error, setError] = useState("");
  const [wishListOpen, setWishListOpen] = useState(false);
  // House rules start collapsed so they never crowd out the bookings list.
  const [rulesOpen, setRulesOpen] = useState(false);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  const [resolvedName, setResolvedName] = useState(initialName ?? "");
  // A guest the host let read TiBook's visitor numbers — see StatsViewerGate.
  const [hasStatsAccess, setHasStatsAccess] = useState(false);
  const sortedWishDates = wishListDates ? [...wishListDates].sort() : [];
  // The guest's change and cancel requests, open or lately declined, so each
  // stay can say what was asked and the guest is not left wondering whether
  // it went through.
  const [stayChanges, setStayChanges] = useState<StayChangeRequest[]>([]);
  const [changeOpenFor, setChangeOpenFor] = useState<string | null>(null);
  const [withdrawAsk, setWithdrawAsk] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");

  useEffect(() => {
    if (resolvedName || !phone || !hostId) return;
    fetchGuestByPhone(phone.trim(), hostId).then((guest) => {
      if (guest?.name) setResolvedName(guest.name);
      setGuestDiscount(Number(guest?.loyaltyDiscountPerNight) || 0);
      setGuestCredit({ left: Number(guest?.creditLeft) || 0, note: guest?.creditNote ?? "" });
    }).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const guestNameForToggle =
    (bookings && bookings.length > 0 ? bookings[0].guestName : null) ?? resolvedName;

  const [sheetHeight, setSheetHeight] = useState(() => Math.round(window.innerHeight * 0.8));
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ startY: number; startH: number } | null>(null);
  const heightRef = useRef(sheetHeight);

  const onDragStart = (e: React.PointerEvent) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startH: heightRef.current };
    setIsDragging(true);
    const maxH = Math.round(window.innerHeight * 0.88);
    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const next = Math.max(40, Math.min(dragRef.current.startH - (ev.clientY - dragRef.current.startY), maxH));
      heightRef.current = next;
      setSheetHeight(next);
    };
    const onUp = () => {
      setIsDragging(false);
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (heightRef.current < 120) onClose();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleClear = () => {
    setPhone("");
    setBookings(null);
    setGuestPricing(new Map());
    setGuestDiscount(0);
    setError("");
    setHasStatsAccess(false);
    setStayChanges([]);
    setChangeOpenFor(null);
    // Clears the number, the name AND the stored answer — what the disclaimer
    // says this button does. They are asked again next time they identify
    // themselves, so the choice is genuinely theirs to remake.
    revokeConsent();
    onClear?.();
  };

  // Options object, not a positional flag: `onClick={handleSearch}` would hand
  // a click event straight into a boolean parameter and read as true.
  const handleSearch = async ({ auto = false }: { auto?: boolean } = {}) => {
    const p = phone.trim();
    if (!p) return;
    setLoading(true);
    setError("");
    // Beside the bookings, not inside their Promise.all: a slow answer here
    // must not hold up the guest's own stays.
    setHasStatsAccess(false);
    if (onOpenStats) fetchHasStatsAccess(hostId, p).then(setHasStatsAccess);
    // Beside the bookings too: without it the stays still show, just without
    // their request marked.
    setStayChanges([]);
    fetchGuestStayChanges(hostId, p).then(setStayChanges).catch(() => {});
    try {
      const [calendarBookings, guest] = await Promise.all([
        fetchCalendarBookingsByGuest(calendarId, p),
        fetchGuestByPhone(p, hostId),
      ]);
      setBookings(dedupeCalendar((calendarBookings ?? []) as GuestBooking[]));
      setGuestPricing(new Map((guest?.pricing ?? []).map((pr: { room: string; price: number }) => [pr.room, pr.price])));
      setGuestDiscount(Number(guest?.loyaltyDiscountPerNight) || 0);
      setGuestCredit({ left: Number(guest?.creditLeft) || 0, note: guest?.creditNote ?? "" });
      // Saving is the parent's call, through the consent gate: a guest who has
      // not been asked yet gets the disclaimer here, and nothing is written
      // until they answer it.
      // Their own record first, then whatever the bookings carry — a guest with
      // no Guest row yet still has their name on the stays.
      const knownName =
        (guest?.name as string | undefined) ||
        ((calendarBookings ?? []) as GuestBooking[])[0]?.guestName ||
        "";
      onPhoneConfirmed(p, knownName, { auto });
    } catch {
      setError(t("Could not load bookings. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  // Recognized guest (phone already known) → pull their bookings the moment the
  // sheet opens. Making them re-type nothing and press Search for data we already
  // have felt dumb; just show their stays.
  const didAutoSearchRef = useRef(false);
  useEffect(() => {
    if (didAutoSearchRef.current || !initialPhone.trim()) return;
    didAutoSearchRef.current = true;
    handleSearch({ auto: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // When opened for a specific stay (from the calendar's "View full details"),
  // scroll straight to that booking and pulse it — no hunting through the list.
  const focusRowRef = useRef<HTMLDivElement>(null);
  const [focusPulse, setFocusPulse] = useState(false);
  useEffect(() => {
    if (!focusKey || !bookings) return;
    const timer = setTimeout(() => {
      focusRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFocusPulse(true);
      setTimeout(() => setFocusPulse(false), 2200);
    }, 200);
    return () => clearTimeout(timer);
  }, [bookings, focusKey]);

  // Arrived from the calendar's "Change or cancel this stay": open the panel on
  // that stay once the bookings are in. A stay with a request already open shows
  // the request instead, as it would here, so a second one is not started.
  useEffect(() => {
    if (openChangeForFocus && focusKey && bookings) setChangeOpenFor(focusKey);
  }, [openChangeForFocus, focusKey, bookings]);

  const _now = new Date();
  const today = `${_now.getFullYear()}-${String(_now.getMonth() + 1).padStart(2, "0")}-${String(_now.getDate()).padStart(2, "0")}`;
  const dateKey = (b: GuestBooking) => String(b.date).slice(0, 10);
  const upcoming = (bookings ?? []).filter((b) => {
    const checkOut = addDays(parseISO(dateKey(b)), Number(b.duration) || 1);
    const checkOutKey = `${checkOut.getFullYear()}-${String(checkOut.getMonth() + 1).padStart(2, "0")}-${String(checkOut.getDate()).padStart(2, "0")}`;
    return checkOutKey > today && b.status === "confirmed";
  }).sort((a, b) => dateKey(a).localeCompare(dateKey(b)));

  // Add all upcoming stays to the phone calendar — opens the .ics directly so the
  // Calendar app shows its "Add Event" screen (no share sheet). Same event format as TiMag.
  const handleAddToCalendar = () => {
    if (upcoming.length === 0) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const fmt = (date: Date, hour: number) => format(date, `yyyyMMdd'T'${String(hour).padStart(2, "0")}0000`);
    const events = upcoming.map((b) => {
      const checkIn = parseISO(dateKey(b));
      const checkOut = addDays(checkIn, Number(b.duration) || 1);
      const roomName = roomMap.get(b.room)?.name ?? t("Room");
      // The event text lands in the guest's OWN calendar, so it is in their
      // language. The DTSTART/DTEND stamps stay date-fns `format`: a calendar
      // app reads them, and they must not change with the language.
      return [
        "BEGIN:VEVENT",
        `DTSTART;TZID=${tz}:${fmt(checkIn, 14)}`,
        `DTEND;TZID=${tz}:${fmt(checkOut, 11)}`,
        `SUMMARY:${t("Stay at {room}", { room: roomName })}`,
        `DESCRIPTION:${t(b.duration !== 1 ? "{n} nights at {room}" : "{n} night at {room}", { n: b.duration, room: roomName })}`,
        ...(b.address ? [`LOCATION:${b.address.split("\n").join(", ")}`] : []),
        "END:VEVENT",
      ].join("\r\n");
    });
    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//3rd Air Champion//Bookings//EN",
      "CALSCALE:GREGORIAN",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    // Navigate to the .ics so the OS hands it to the Calendar app: on a phone this opens
    // the "Add Event" screen directly; on desktop the browser saves/opens it via the same handler.
    window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const guestFirstName = bookings && bookings.length > 0
    ? bookings[0].guestName.split(" ")[0]
    : null;

  const allNonAirbnbBookings = (bookings ?? []);
  // Her stays through AirBnB count toward the welcome as well. Irina had
  // stayed through AirBnB before her first TiBook booking, and this card
  // greeted her with "1 stay · with us since December 2026" (host, 2026-11-22)
  // — the house's welcome forgetting the stays that made her a returning guest.
  const [airbnb, setAirbnb] = useState<AirbnbWelcomeFound | null>(null);
  const welcomeName = (bookings && bookings.length > 0 ? bookings[0].guestName : resolvedName) ?? "";
  useEffect(() => {
    if (!hostId || !welcomeName.trim() || !phone.trim()) return;
    let live = true;
    fetchAirbnbWelcome(hostId, welcomeName, phone.trim()).then((f) => live && setAirbnb(f));
    return () => {
      live = false;
    };
  }, [hostId, welcomeName, phone]);
  const airbnbStays = airbnb?.stays ?? 0;
  const totalStays = allNonAirbnbBookings.length + airbnbStays;
  const totalNights = allNonAirbnbBookings.reduce((sum, b) => sum + (Number(b.duration) || 1), 0) + (airbnb?.nights ?? 0);
  const firstKey = [
    ...allNonAirbnbBookings.map((b) => dateKey(b)),
    ...(airbnbStays && airbnb?.since ? [`${airbnb.since}-01`] : []),
  ].sort()[0];
  const memberSince = firstKey ? fmtDate(parseISO(firstKey), "MMMM yyyy") : null;


  // Change or cancel, for a stay not yet begun. A stay under way is a
  // conversation (leaving early, staying on), and the chat is the place for it.
  const renderStayChange = (b: GuestBooking, checkIn: Date, isStayingNow: boolean) => {
    const key = dateKey(b) + b.room;
    const asked = stayChanges.find((c) => c.stayDate === dateKey(b) && c.room === b.room);
    const roomName = roomMap.get(b.room)?.name ?? t("Room");

    if (asked?.status === "pending") {
      const what =
        asked.kind === "cancel"
          ? t("Cancellation requested")
          : t("Change requested: {dates}", {
              dates: `${fmtDate(parseISO(asked.newDate), "MMM d")} – ${fmtDate(addDays(parseISO(asked.newDate), asked.newDuration), "MMM d")}`,
            });
      return (
        <div className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 ${theme.cardWarm} ${theme.warmBorder}`}>
          <span className={`text-sm font-semibold ${theme.warmText}`}>{what}</span>
          <span className={`text-xs ${theme.surfaceMuted}`}>
            {t("We'll reply in your chat. Until then, your stay is unchanged.")}
          </span>
          {withdrawAsk === asked.id ? (
            <div className="flex items-center gap-3 pt-0.5">
              <button
                type="button"
                disabled={withdrawing}
                onClick={async () => {
                  setWithdrawing(true);
                  setWithdrawError("");
                  try {
                    await withdrawStayChange(hostId, phone.trim(), asked.id);
                    setStayChanges((prev) => prev.filter((c) => c.id !== asked.id));
                    setWithdrawAsk(null);
                  } catch {
                    setWithdrawError(t("Something went wrong. Please try again."));
                  } finally {
                    setWithdrawing(false);
                  }
                }}
                className={`text-xs font-semibold ${theme.alertText} ${theme.alertHover} disabled:opacity-50`}
              >
                {withdrawing ? "…" : t("Yes, withdraw it")}
              </button>
              <button type="button" onClick={() => { setWithdrawAsk(null); setWithdrawError(""); }} className={`text-xs ${theme.surfaceMuted2} ${theme.mutedHover}`}>
                {t("Back")}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setWithdrawAsk(asked.id)}
              className={`self-start text-xs font-semibold ${theme.textPrimary} hover:underline`}
            >
              {t("Withdraw request")}
            </button>
          )}
          {withdrawError && withdrawAsk === asked.id && <p className={`text-xs ${theme.alertText2}`}>{withdrawError}</p>}
        </div>
      );
    }

    if (isStayingNow || b.status !== "confirmed") return null;

    if (changeOpenFor === key) {
      return (
        <StayChangePanel
          hostId={hostId}
          phone={phone.trim()}
          stay={{
            date: dateKey(b),
            room: b.room,
            roomName,
            duration: Number(b.duration) || 1,
            // What the stay cost as booked, from the calendar. The guest's
            // current rate times the nights is the fallback, as on the stay's
            // own card — and nothing, never $0, when neither is known.
            total:
              b.total ??
              (guestPricing.get(b.room) !== undefined
                ? guestPricing.get(b.room)! * (Number(b.duration) || 1) +
                  (b.fees ?? []).reduce((s, f) => s + (Number(f.amount) || 0), 0)
                : undefined),
          }}
          nightRate={guestPricing.get(b.room)}
          today={today}
          roomFreeOn={roomFreeOn}
          cancellationFullRefundDays={cancellationFullRefundDays}
          cancellationHalfRefundDays={cancellationHalfRefundDays}
          onSent={(r) => {
            setStayChanges((prev) => [r, ...prev.filter((c) => !(c.stayDate === r.stayDate && c.room === r.room))]);
            setChangeOpenFor(null);
          }}
          onClose={() => setChangeOpenFor(null)}
        />
      );
    }

    return (
      <div className="flex flex-col gap-1">
        {asked?.status === "declined" && (
          <span className={`text-xs ${theme.surfaceMuted}`}>
            {t("We couldn't make your last change to this stay — the reason is in your chat.")}
          </span>
        )}
        <button
          type="button"
          onClick={() => setChangeOpenFor(key)}
          aria-label={t("Change or cancel your stay from {date}", { date: fmtDate(checkIn, "MMMM d") })}
          className={`self-start rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.tagBorder} ${theme.tagBg} ${theme.textPrimary}`}
        >
          {t("Change or cancel")}
        </button>
      </div>
    );
  };

  const renderRow = (b: GuestBooking, isNext = false) => {
    const checkIn  = parseISO(dateKey(b));
    const checkOut = addDays(checkIn, Number(b.duration) || 1);
    const room     = roomMap.get(b.room);
    const airbnbAddress = b.address;
    const st        = statusLabel[b.status] ?? { label: b.status, color: `${theme.surfaceMuted} ${theme.surfaceSubtle} ${theme.line}` };
    const nightRate = guestPricing.get(b.room);
    const feeSum    = (b.fees ?? []).reduce((s, f) => s + (Number(f.amount) || 0), 0);
    // A discount is not a fee, and a guest should never meet one under that
    // word or as "+ $-5". Split by SIGN: what she is charged extra for on one
    // side, what has come off on the other. The total still uses the signed
    // sum, so the money is unchanged and only the reading of it differs.
    const extras    = (b.fees ?? []).filter((f) => (Number(f.amount) || 0) > 0);
    const savings   = (b.fees ?? []).filter((f) => (Number(f.amount) || 0) < 0);
    const extrasSum = extras.reduce((s, f) => s + (Number(f.amount) || 0), 0);
    const savedSum  = -savings.reduce((s, f) => s + (Number(f.amount) || 0), 0);
    const total     = nightRate !== undefined ? nightRate * (Number(b.duration) || 1) + feeSum : undefined;
    const daysLeft     = differenceInCalendarDays(checkIn, parseISO(today));
    const isStayingNow = daysLeft < 0;
    const isToday      = daysLeft === 0;
    const isFocus      = !!focusKey && dateKey(b) + b.room === focusKey;
    return (
      <div
        key={dateKey(b) + b.room}
        ref={isFocus ? focusRowRef : undefined}
        className={`flex flex-col gap-2 py-3 border-b ${theme.surfaceBorder} last:border-0 transition-shadow ${isNext ? "pb-4" : ""} ${(isToday || isStayingNow) ? `-mx-4 px-4 rounded-2xl ${theme.warmFill} border ${theme.warmBorder} shadow-sm` : ""} ${isFocus && focusPulse ? "-mx-4 rounded-2xl px-4 ring-2 ring-offset-2 ring-sky-400" : ""}`}
      >
        {isStayingNow && (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className={`text-xs font-bold ${theme.warmText} uppercase tracking-wide`}>{t("Staying now")}</span>
          </div>
        )}
        {isToday && (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className={`text-xs font-bold ${theme.warmText} uppercase tracking-wide`}>{t("Check-in today")}</span>
          </div>
        )}
        {/* The room and the status head the card on their own line. Everything
            below qualifies those two, so nothing has to compete with them for
            width — which is what forced the whole stack down to 11px before. */}
        <div className="flex items-start justify-between gap-3">
          <RoomBadge room={room ?? { name: t("Room") }} rooms={activeRooms} override={roomChip(room ?? { name: t("Room"), color: "bg-gray-400" })} />
          <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${st.color} shrink-0`}>
            {t(st.label)}
          </span>
        </div>

        {/* The nights, at a size that reads at arm's length. This is the fact a
            guest opens the sheet to check; it was the same grey 12px as the
            fee breakdown underneath it. */}
        <div className="flex flex-col gap-1">
          <span className={`text-base font-semibold leading-snug ${theme.surfaceText}`}>
            {fmtDate(checkIn, "MMMM d")} – {fmtDate(checkOut, "MMMM d, yyyy")}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`text-sm ${theme.surfaceMuted}`}>
              {t(b.duration !== 1 ? "{n} nights" : "{n} night", { n: b.duration })}
            </span>
            {!isToday && !isStayingNow && (
              <span className="rounded-full border border-indigo-100 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-500">
                {daysLeft === 1 ? t("Tomorrow!") : t("in {n} days", { n: daysLeft })}
              </span>
            )}
          </div>
        </div>

        {/* Money on its own line, the largest thing on the card — the rule
            TiMag's guest cards already follow. The rate and fees stay small
            beside it: they explain the total, they are not the total. */}
        {total !== undefined && (
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className={`text-2xl font-bold leading-none ${theme.textPrimary}`}>${total}</span>
            <span className={`text-xs ${theme.surfaceMuted2}`}>
              {t("${rate}/night", { rate: String(nightRate) })}{extrasSum ? t(" + ${sum} fees", { sum: extrasSum }) : ""}
            </span>
          </div>
        )}
        {extras.length > 0 && (
          // The fee's own label is the host's words, as he typed them in TiMag;
          // only the stand-in for a blank one is TiBook's to translate.
          <span className={`text-xs ${theme.surfaceMuted2}`}>
            {extras.map((f) => `${f.label || t("Fee")} $${f.amount}`).join(" · ")}
          </span>
        )}
        {savedSum > 0 && (
          <div className={`flex items-center gap-1.5 rounded-xl border ${theme.tagBorder} ${theme.tagBg} px-2.5 py-1.5`}>
            <span aria-hidden className={`text-xs ${theme.textPrimary}`}>&hearts;</span>
            <span className={`text-xs font-semibold ${theme.textPrimary}`}>
              {savings.map((f) => f.label || t("Discount")).join(" · ")} &mdash; {t("${sum} off this stay", { sum: savedSum })}
            </span>
          </div>
        )}
        {isNext && airbnbAddress && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(airbnbAddress)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${theme.tagBg} ${theme.tagBorder} hover:brightness-95 active:brightness-90 transition`}
          >
            <svg className={`w-4 h-4 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <div className="flex flex-col min-w-0 flex-1">
              <span className={`text-[10px] ${theme.surfaceMuted2} font-medium uppercase tracking-wide leading-none mb-0.5`}>{t("Address · tap for directions")}</span>
              <span className={`text-sm font-semibold ${theme.textPrimaryDark} leading-snug`}>{airbnbAddress}</span>
            </div>
            <svg className={`w-4 h-4 shrink-0 ${theme.surfaceMuted2}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
            </svg>
          </a>
        )}
        {isNext && room && b.checkInInstructions && (
          // Kept English: the instructions are the host's own English text, and
          // a German date dropped into his English sentence would read as a
          // mistake. The guest reads them as he wrote them.
          <CheckInInstructionsPanel
            instructions={resolveInstructions(b.checkInInstructions, {
              guestName:    b.guestName.split(" ")[0],
              roomName:     room.name,
              roomCode:     b.roomCode ?? "",
              doorCode:     b.doorCode ?? "",
              checkInDate:  format(checkIn, "MMMM d, yyyy"),
              checkOutDate: format(checkOut, "MMMM d, yyyy"),
              duration:     String(b.duration),
            })}
            theme={theme}
          />
        )}
        {isNext && b.roomCode && (
          <div className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border ${theme.tagBg} ${theme.tagBorder}`}>
            <svg className={`w-4 h-4 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
            </svg>
            <div className="flex flex-col">
              <span className={`text-[10px] ${theme.surfaceMuted2} font-medium uppercase tracking-wide leading-none mb-0.5`}>{t("Room code")}</span>
              <span className={`text-lg font-bold tracking-widest ${theme.textPrimaryDark} leading-none`}>{b.roomCode}</span>
            </div>
          </div>
        )}
        {renderStayChange(b, checkIn, isStayingNow)}
      </div>
    );
  };

  return (
    <div className={`tibook-type fixed inset-0 z-50 ${isDragging ? "select-none" : ""}`}>
      <div className={`absolute inset-0 ${theme.scrim}`} onPointerDown={onClose} />
      <div
        className={`absolute inset-x-0 bottom-0 ${theme.surface} rounded-t-2xl shadow-xl overflow-hidden`}
        style={{
          height: sheetHeight,
          transition: isDragging ? "none" : "height 0.2s ease",
          display: "grid",
          gridTemplateRows: "auto auto auto auto 1fr",
        }}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div
          className="flex justify-center pt-2.5 pb-1 cursor-row-resize touch-none"
          onPointerDown={onDragStart}
        >
          <div className={`w-10 h-1 rounded-full ${theme.handle}`} />
        </div>

        {/* Header */}
        <div className={`flex items-center justify-between px-4 py-3 border-b ${theme.surfaceBorder}`}>
          <span className={`text-sm font-bold ${theme.textPrimary}`}>{t("Your Bookings")}</span>
          <div className="flex items-center gap-3">
            {/* Only once the guest is known: the bill is looked up by the same
                phone number their stays were. */}
            {bookings !== null && bookings.length > 0 && phone.trim() && (
              <button
                type="button"
                onClick={() => setBillOpen(true)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${theme.tagBorder} ${theme.tagBg} ${theme.textPrimary}`}
              >
                <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 14h6m-6-4h6M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3z" />
                </svg>
                {t("Bill")}
              </button>
            )}
            <button type="button" onClick={onClose} className={`${theme.surfaceMuted2} ${theme.mutedHover} text-xl leading-none`}>×</button>
          </div>
        </div>

        {/* Phone search (before recognition) / slim recognized bar (after) — one grid row either way */}
        {bookings === null && loading ? (
          <div className={`flex items-center justify-center gap-2 px-4 pt-4 pb-3 text-sm ${theme.surfaceMuted2}`}>
            <span className={`inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 ${theme.spinner}`} />
            {t("Loading your bookings…")}
          </div>
        ) : bookings === null ? (
          <div>
            <div className="flex gap-2 px-4 pt-3 pb-2">
              <input
                type="tel"
                placeholder={t("Your phone number")}
                value={phone}
                onChange={(e) => { setPhone(dropUsCountryCode(e.target.value)); setGuestPricing(new Map()); }}
                onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                className={`flex-1 border ${theme.line} ${theme.field} rounded-xl px-3 py-2.5 text-sm focus:outline-none ${theme.fieldFocus}`}
              />
              <button
                type="button"
                disabled={loading || !phone.trim()}
                onClick={() => handleSearch()}
                className={`px-4 py-2.5 rounded-xl text-white text-sm font-semibold ${theme.btn} disabled:opacity-50 whitespace-nowrap`}
              >
                {loading ? "…" : t("Search")}
              </button>
            </div>
            {error && <p className={`px-4 pb-2 text-xs ${theme.alertText2}`}>{error}</p>}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-4 pt-3 pb-2">
            <span className={`flex items-center gap-1.5 text-xs ${theme.surfaceMuted2} min-w-0`}>
              <svg className={`w-3.5 h-3.5 shrink-0 ${theme.surfaceMuted2}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <span className="truncate">
                {t("Showing bookings for")} <span className={`font-semibold ${theme.surfaceMuted}`}>{maskPhone(phone)}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={handleClear}
              className={`shrink-0 text-xs font-semibold ${theme.textPrimary} hover:underline`}
            >
              {t("Not you?")}
            </button>
          </div>
        )}

        {/* Welcome banner — pinned in its own grid row so it stays put while the list scrolls */}
        {guestFirstName ? (
          <div className="px-4 pt-3 pb-2">
            <GuestLoyaltyBanner
            loyaltyDiscountPerNight={guestDiscount}
              creditLeft={guestCredit.left}
              creditNote={guestCredit.note}
              firstName={guestFirstName}
              totalStays={totalStays}
              totalNights={totalNights}
              memberSince={memberSince}
              airbnbStays={airbnbStays}
            />
          </div>
        ) : (
          <div />
        )}

        {/* Results — grid row "1fr" fills remaining height */}
        <div className="overflow-y-auto px-4 pb-4">

          {bookings !== null && heldCount > 0 && onReviewHeld && (
            <div className="-mx-4 mb-1">
              <HeldPayBar count={heldCount} onReview={onReviewHeld} onPay={onPay} />
            </div>
          )}

          {/* No TiBook stay yet, but perhaps stays through AirBnB: greeted
              as the returning guest they are. */}
          {bookings !== null && bookings.length === 0 && resolvedName && phone && (
            <AirbnbWelcome hostId={hostId} name={resolvedName} phone={phone.trim()} className="mt-3" />
          )}
          {bookings === null ? null : bookings.length === 0 ? (
            <p className={`text-sm ${theme.surfaceMuted2} text-center py-6`}>
              {t("We couldn't find any bookings for this number. Please double-check the number you used when booking.")}
            </p>
          ) : (
            <>
              {upcoming.length === 0 && heldCount > 0 ? null : upcoming.length === 0 ? (
                <p className={`text-sm ${theme.surfaceMuted2} text-center py-6`}>
                  {t("No upcoming bookings. We look forward to having you again!")}
                </p>
              ) : (() => {
                const stayingNow     = upcoming.filter((b) => dateKey(b) < today);
                const checkInToday   = upcoming.filter((b) => dateKey(b) === today);
                const futureBookings = upcoming.filter((b) => dateKey(b) > today);
                const next = upcoming[0];
                return (
                  <>
                    {stayingNow.map((b) => <div key={dateKey(b) + b.room} className="pt-2">{renderRow(b, b === next)}</div>)}
                    {checkInToday.map((b) => <div key={dateKey(b) + b.room} className="pt-2">{renderRow(b, b === next)}</div>)}
                    {futureBookings.length > 0 && (
                      <>
                        <p className={`text-[11px] font-semibold ${theme.surfaceMuted2} uppercase tracking-wide pt-3 pb-1`}>{t("Upcoming")}</p>
                        {futureBookings.map((b: GuestBooking) => renderRow(b, b === next))}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={handleAddToCalendar}
                      className={`w-full mt-4 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-white text-sm font-semibold ${theme.btn}`}
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      {t("Add my stays to calendar")}
                    </button>
                  </>
                );
              })()}
            </>
          )}

          {billOpen && bookings !== null && (
            <YearBillModal hostId={hostId} phone={phone} stayDates={bookings.map(dateKey)} onClose={() => setBillOpen(false)} />
          )}

          {bookings !== null && houseRules?.trim() && (
            <div className={`rounded-xl border mt-3 ${theme.tagBg} ${theme.tagBorder}`}>
              {/* Collapsed by default — a single tappable row that never crowds the sheet */}
              <button
                type="button"
                onClick={() => setRulesOpen((o) => !o)}
                className="w-full flex items-center justify-between px-3 py-2"
              >
                <span className="flex items-center gap-2">
                  <svg className={`w-3.5 h-3.5 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9-9 9 9M5 10v10a1 1 0 001 1h3m10-11v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                  </svg>
                  <span className={`text-[11px] font-semibold ${theme.textPrimary}`}>{t("House rules")}</span>
                </span>
                <svg
                  className={`w-3.5 h-3.5 ${theme.surfaceMuted2} transition-transform ${rulesOpen ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {rulesOpen && (
                <p className={`px-3 pb-2.5 text-[11px] ${theme.surfaceMuted} leading-relaxed whitespace-pre-line max-h-36 overflow-y-auto`}>
                  {houseRules.trim()}
                </p>
              )}
            </div>
          )}

          {bookings !== null && cancellationFullRefundDays != null && cancellationHalfRefundDays != null && (
            <div className={`flex items-start gap-2 px-3 py-2.5 rounded-xl border mt-3 ${theme.tagBg} ${theme.tagBorder}`}>
              <svg className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20A10 10 0 0012 2z" />
              </svg>
              <p className={`text-[11px] ${theme.surfaceMuted} leading-relaxed`}>
                {formatCancellationPolicy(cancellationFullRefundDays, cancellationHalfRefundDays)}
              </p>
            </div>
          )}

          {bookings !== null && sortedWishDates.length > 0 && (
            <div className={`mt-3 border-t ${theme.surfaceBorder} pt-2`}>
              <button
                type="button"
                onClick={() => setWishListOpen((o) => !o)}
                className="w-full flex items-center justify-between py-1 text-left"
              >
                <span className={`text-[11px] font-semibold ${theme.surfaceMuted2} uppercase tracking-wide`}>
                  {t("Wish list dates")}
                  <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${theme.tagBg} ${theme.textPrimary}`}>
                    {sortedWishDates.length}
                  </span>
                </span>
                <svg
                  className={`w-3.5 h-3.5 ${theme.surfaceMuted2} transition-transform ${wishListOpen ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {wishListOpen && (
                <div className="flex flex-col gap-1.5 pb-2 pt-1">
                  {sortedWishDates.map((d) => {
                    const isPending = pendingRemove === d;
                    return isPending ? (
                      <div key={d} className={`flex flex-col gap-1 px-3 py-2 rounded-xl border ${theme.alertFill} ${theme.alertBorder}`}>
                        <div className="flex items-center justify-between">
                          <span className={`text-xs ${theme.alertText} font-medium`}>
                            {t("Remove {date}?", { date: fmtDate(parseISO(d), "MMMM d") })}
                          </span>
                          <div className="flex items-center gap-2 ml-2">
                            <button
                              type="button"
                              disabled={removing}
                              onClick={async () => {
                                if (!guestNameForToggle) {
                                  setRemoveError(t("Please search your bookings first so we can verify your identity."));
                                  return;
                                }
                                setRemoveError("");
                                setRemoving(true);
                                try {
                                  await toggleWishListDate({ host: hostId, guestPhone: phone.trim(), guestName: guestNameForToggle, date: d });
                                  onToggleWishDate?.(d);
                                  setPendingRemove(null);
                                } catch {
                                  setRemoveError(t("Something went wrong. Please try again."));
                                } finally {
                                  setRemoving(false);
                                }
                              }}
                              className={`text-xs font-semibold ${theme.alertText} ${theme.alertHover} disabled:opacity-50`}
                            >
                              {removing ? "…" : t("Yes, remove")}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setPendingRemove(null); setRemoveError(""); }}
                              className={`text-xs ${theme.surfaceMuted2} ${theme.mutedHover}`}
                            >
                              {t("Keep")}
                            </button>
                          </div>
                        </div>
                        {removeError && <p className={`text-[11px] ${theme.alertText2}`}>{removeError}</p>}
                      </div>
                    ) : (
                      <div key={d} className={`flex items-center justify-between px-3 py-2 rounded-xl border ${theme.tagBg} ${theme.tagBorder}`}>
                        <span className={`text-sm font-semibold ${theme.textPrimaryDark}`}>
                          {fmtDate(parseISO(d), "EEE, MMMM d yyyy")}
                        </span>
                        {onToggleWishDate && (
                          <button
                            type="button"
                            onClick={() => setPendingRemove(d)}
                            className={`text-xs ${theme.surfaceMuted2} ${theme.alertHover} transition-colors ml-2`}
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Last on purpose: it is for the one or two guests helping develop
              TiBook, so it sits below everything about their stay. */}
          {bookings !== null && hasStatsAccess && onOpenStats && (
            <button
              type="button"
              onClick={onOpenStats}
              className={`w-full mt-3 flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left ${theme.tagBg} ${theme.tagBorder}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span aria-hidden>📈</span>
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${theme.textPrimary}`}>{t("TiBook visitor numbers")}</span>
                  <span className={`block text-[11px] ${theme.surfaceMuted}`}>{t("How many people are looking, and from where")}</span>
                </span>
              </span>
              <svg className={`w-3.5 h-3.5 shrink-0 ${theme.surfaceMuted2}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MyBookingsSheet;