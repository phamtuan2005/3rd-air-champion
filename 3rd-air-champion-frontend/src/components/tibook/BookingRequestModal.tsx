import { useEffect, useMemo, useRef, useState } from "react";
import { Deal, stayPriceWithDeals } from "../../util/lastMinuteDeal";
import { usualNightly } from "../../util/loyaltyDiscount";
import { nightlyRate } from "../../util/airbnbPrice";
import { PriceRange, priceRangeOf, priceRangeText } from "../../util/priceRange";
import { useForm, SubmitHandler } from "react-hook-form";
import AirbnbWelcome from "./AirbnbWelcome";
import { withUsCodeDropped } from "../../util/formatPhone";
import { MESSAGING_APPS, MessagingApp, appNeedsId } from "../../util/messagingApps";
import { roomType } from "../../util/types/roomType";
import { dayType } from "../../util/types/dayType";
import { createBookingRequest, fetchBookingRequestsByGuest, fetchCalendarBookingsByGuest } from "../../util/bookingRequestOperations";
import { cancellationDeadlineLines, cancellationDeadlines, cancellationHeadline, formatCancellationPolicy } from "../../util/cancellationPolicy";
import { setGuestWishList } from "../../util/wishListOperations";
import { getAvailableRooms } from "../../util/bookingOperations";
import { fetchGuestByPhone } from "../../util/guestOperations";
import { format, parseISO } from "date-fns";
import { parseDateText } from "../../util/dateText";
import { holidayLabelForGuest, usHolidayOn } from "../../util/usHolidays";
import { groupConsecutiveDates } from "../../util/cartGrouping";
import { useTiBookTheme, useRoomChip } from "../../contexts/TiBookThemeContext";
import { useTiBookLang, t, localeTag } from "../../contexts/TiBookLanguageContext";
import RoomBadge from "../shared/RoomBadge";
import GuestLoyaltyBanner from "./GuestLoyaltyBanner";


interface BookingRequestModalProps {
  hostId: string;
  // The house's last-minute deals: a deal night is priced at the deal.
  deals?: Deal[];
  calendarId: string;
  token: string;
  rooms: roomType[];
  monthMap: Map<string, dayType>;
  selectedDate: Date | null;
  selectedRoomIds: Set<string> | null;
  cartDates: Map<string, string | null>;
  wishListDates?: Set<string>;
  allWishListDates?: Set<string>;
  savedPhone?: string;
  savedName?: string;
  // Whether the app already recognises this guest — the SAME value that greets
  // them in the nav and shrinks the room banner, passed down rather than
  // re-derived, so the three can never disagree about who is a stranger.
  isReturningGuest?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onWishListSent?: (phone: string, name: string, newDates: string[]) => void;
  // Fired on every successful submit, wish list or not. Remembering the guest
  // used to hang off onWishListSent, so the commonest path of all — pick rooms,
  // send the request — never saved their number and never asked them about it.
  // They came back a stranger, retyping a number the house already had.
  onGuestIdentified?: (phone: string, name: string) => void;
  onRemoveWishDate?: (date: string) => void;
  onRemoveCartRange?: (dateKeys: string[]) => void;
  // Dates read out of what the guest TYPED, added to the same cart a tap on
  // the calendar fills — so everything downstream (grouping, rooms, submission)
  // is the code that already works, not a second path beside it.
  onAddCartDates?: (dateKeys: string[]) => void;
  // Which rooms are free on a date, asked of TiBook rather than recomputed
  // here: availability has to subtract per-room blocks as well as bookings, and
  // two implementations of that rule would eventually disagree.
  roomsFreeOn?: (dateKey: string) => number;
  // Nights this guest has ALREADY booked. Without it, a night they own reads
  // as "full" — identical to a night somebody else has — and the guest is told
  // they cannot have the very date they are standing on.
  myBookedDates?: Set<string>;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  houseRules?: string;
}

interface FormData {
  guestName: string;
  guestPhone: string;
  date: string;
  room: string;
  duration: number;
  numberOfGuests: number;
}

type GuestPricing = { id?: string; room: string; price: number }[];

type CartGroup = {
  key: string;
  roomId: string | null;
  room: roomType | undefined;
  ranges: { start: string; end: string; nights: number }[];
  totalNights: number;
};

const buildCartGroups = (
  cartDates: Map<string, string | null>,
  rooms: roomType[],
  freeRoomsOn?: (dateKey: string) => Set<string>,
): CartGroup[] => {
  const byKey = new Map<string, Set<string>>();
  cartDates.forEach((roomId, dateKey) => {
    const key = roomId ?? "any";
    if (!byKey.has(key)) byKey.set(key, new Set());
    byKey.get(key)!.add(dateKey);
  });
  return Array.from(byKey.entries()).map(([key, dates]) => {
    const roomId = key === "any" ? null : key;
    const room = rooms.find((r) => r.id === roomId);
    // Only the "any room" pile needs splitting by what is free — dates already
    // committed to a room were checked against that room when they were picked.
    const ranges = groupConsecutiveDates(dates, roomId === null ? freeRoomsOn : undefined);
    return { key, roomId, room, ranges, totalNights: ranges.reduce((sum, r) => sum + r.nights, 0) };
  });
};

const parseLocalDate = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };

// Kept English and apart from the guest's label below: this one goes into the
// request's note, and the host reads it in TiMag.
const rangeLabelForHost = (r: { start: string; end: string; nights: number }) => {
  const s = parseLocalDate(r.start);
  const e = parseLocalDate(r.end);
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return r.start === r.end
    ? `${fmt(s)} · 1 night`
    : `${fmt(s)} – ${fmt(e)} · ${r.nights} nights`;
};

const formatRangeLabel = (r: { start: string; end: string; nights: number }) => {
  const s = parseLocalDate(r.start);
  const e = parseLocalDate(r.end);
  const fmt = (d: Date) => d.toLocaleDateString(localeTag(), { month: "short", day: "numeric" });
  return r.start === r.end
    ? t("{date} · 1 night", { date: fmt(s) })
    : t("{start} – {end} · {n} nights", { start: fmt(s), end: fmt(e), n: r.nights });
};

const BookingRequestModal = ({
  hostId,
  calendarId,
  token,
  rooms,
  monthMap,
  selectedDate,
  selectedRoomIds,
  cartDates,
  wishListDates,
  allWishListDates,
  savedPhone = "",
  savedName = "",
  isReturningGuest = false,
  onClose,
  onSuccess,
  onWishListSent,
  onGuestIdentified,
  onRemoveWishDate,
  onRemoveCartRange,
  onAddCartDates,
  roomsFreeOn,
  myBookedDates,
  cancellationFullRefundDays,
  cancellationHalfRefundDays,
  houseRules,
  deals = [],
}: BookingRequestModalProps) => {
  const { theme } = useTiBookTheme();
  const roomChip = useRoomChip();
  const { fmtDate, lang } = useTiBookLang();
  const [step, setStep] = useState<1 | 2>(1);
  // Open by default: a refund term the guest is agreeing to should be readable
  // without a tap. The collapse is there to get it out of the way once read, not
  // to keep it out of sight.
  const [policyOpen, setPolicyOpen] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  // Every stay sent came back booked: the server books a request for a free
  // room as it arrives (since 2026-12-17), so the screen says "You're booked!"
  // rather than "We'll be in touch to confirm".
  const [allBooked, setAllBooked] = useState(false);
  const [submitError, setSubmitError] = useState(false);

  const [availableRooms, setAvailableRooms] = useState<
    { id: string; name: string; price: number; roomCode: string }[]
  >([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [hasFetchedRooms, setHasFetchedRooms] = useState(false);

  const [guestPricing, setGuestPricing] = useState<GuestPricing | null>(null);
  const [guestLoyalty, setGuestLoyalty] = useState(0);
  const [foundGuestName, setFoundGuestName] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [guestTotalStays, setGuestTotalStays] = useState(0);
  // Credit waiting for her, told as she books: the stay she is asking for is
  // the one it will come off (host, 2026-12-05).
  const [guestCredit, setGuestCredit] = useState({ left: 0, note: "" });
  // The guest's unused credit, taken off the estimate as the holds popup takes
  // it off what is owed. A guest with $20 credit was shown the full price here
  // (host, 2026-12-16); the host applies it, and marks it used, on accepting.
  const creditLines = (total: number) =>
    guestCredit.left > 0 && total > 0 ? (
      <>
        <div className="flex justify-between items-center px-3 pt-1.5">
          <span className={`text-sm font-semibold ${theme.textPrimary}`}>✓ {t("Your credit")}</span>
          <span className={`text-sm font-semibold ${theme.textPrimary}`}>−${Math.min(guestCredit.left, total)}</span>
        </div>
        <div className="flex justify-between items-center px-3 pb-1">
          <span className={`text-sm font-semibold ${theme.surfaceText2}`}>{t("Total to pay")}</span>
          <span className={`text-sm font-bold ${theme.textPrimary}`}>~${Math.max(0, total - guestCredit.left)}</span>
        </div>
      </>
    ) : null;
  const [guestTotalNights, setGuestTotalNights] = useState(0);
  const [guestMemberSince, setGuestMemberSince] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  // The chat app the guest is also on, optional (util/messagingApps). "" = text only.
  const [messagingApp, setMessagingApp] = useState<MessagingApp | "">("");
  const [messagingId, setMessagingId] = useState("");
  const [datesError, setDatesError] = useState("");
  // US holiday nights the guest has said, on the card below, they mean to stay.
  // Held by night, so a holiday added later is asked about in its own right.
  const [keptHolidays, setKeptHolidays] = useState<Set<string>>(new Set());
  // Set when Next was pressed with a holiday still unanswered: the card says
  // that is what is in the way, rather than the button quietly doing nothing.
  const [holidayNudge, setHolidayNudge] = useState(false);
  const holidayCardRef = useRef<HTMLDivElement>(null);
  // Which stay's room list is open, by range key — there is one dropdown per
  // stay now, and only one should be open at a time. `null` = all shut.
  const [roomDropdownOpen, setRoomDropdownOpen] = useState<string | null>(null);
  // Writing dates gets its own screen — see the note by the trigger button.
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [localWishList, setLocalWishList] = useState<Set<string>>(wishListDates ?? new Set());
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [pendingRemoveCart, setPendingRemoveCart] = useState<string | null>(null);

  const getRangeKeys = (start: string, end: string): string[] => {
    const keys: string[] = [];
    const cur = new Date(start + "T12:00:00");
    const last = new Date(end + "T12:00:00");
    while (cur <= last) {
      keys.push(cur.toISOString().split("T")[0]);
      cur.setDate(cur.getDate() + 1);
    }
    return keys;
  };

  // Which rooms are free on a single night — the input the grouping needs to
  // avoid building a stay no room can cover.
  const freeRoomsOn = useMemo(() => {
    const activeIds = rooms.filter((r) => r.active).map((r) => r.id);
    return (dateKey: string) => {
      const day = monthMap.get(dateKey);
      const taken = new Set<string>([
        ...(day?.bookings.map((b) => b.room?.id).filter(Boolean) as string[] ?? []),
        ...((day?.blockedRooms?.map((r) => r?.id).filter(Boolean) as string[]) ?? []),
      ]);
      return new Set(activeIds.filter((id) => !taken.has(id)));
    };
  }, [rooms, monthMap]);

  const cartGroups = useMemo(
    () => buildCartGroups(cartDates, rooms, freeRoomsOn),
    [cartDates, rooms, freeRoomsOn],
  );
  const hasAnyRoomGroup = cartGroups.some((g) => g.roomId === null);

  const activeRooms = rooms
    .filter((r) => r.active)
    .sort((a, b) => {
      const aSelected = selectedRoomIds?.has(a.id) ?? false;
      const bSelected = selectedRoomIds?.has(b.id) ?? false;
      if (aSelected !== bSelected) return aSelected ? -1 : 1;
      return b.price - a.price;
    });

  // A room PER STAY. One dropdown covering three unrelated trips forces the
  // same room on all of them, and offers only rooms free across every one — so
  // a room free in September but taken in October disappears from a September
  // stay it was perfectly available for.
  const [rangeRooms, setRangeRooms] = useState<Record<string, string>>({});
  const rangeKey = (r: { start: string; end: string }) => `${r.start}|${r.end}`;

  // A date in another year SAYS the year.
  //
  // "May 3" typed in August means next May — the parser rolls it forward,
  // because nobody asking in August means the May that has gone. But the chip
  // read "Mon 3 May", which looks like this year to anyone who does not know
  // the rule, and the guest has no reason to know it. The year is only added
  // where it differs, so the common case stays short.
  const thisYear = String(new Date().getFullYear());
  // The year is added after the day rather than as one "EEE d MMM yyyy"
  // pattern: that pattern has no German order of its own, and this reads the
  // same in English either way.
  const dayLabel = (key: string) =>
    key.slice(0, 4) === thisYear
      ? fmtDate(parseISO(key), "EEE d MMM")
      : `${fmtDate(parseISO(key), "EEE d MMM")} ${key.slice(0, 4)}`;

  const datesOfRange = (range: { start: string; end: string }) => {
    const dates: string[] = [];
    const cur = new Date(range.start);
    const last = new Date(range.end);
    while (cur <= last) {
      dates.push(cur.toISOString().split("T")[0]);
      cur.setDate(cur.getDate() + 1);
    }
    return dates;
  };

  // Free for THIS stay: excludes rooms booked or host-blocked on any of its
  // nights, so a room can never be offered for dates it cannot take.
  const roomsForRange = (range: { start: string; end: string }) => {
    const taken = new Set(
      datesOfRange(range).flatMap((d) => {
        const day = monthMap.get(d);
        return [
          ...(day?.bookings.map((b) => b.room?.id).filter(Boolean) ?? []),
          ...(day?.blockedRooms?.map((r) => r?.id).filter(Boolean) ?? []),
        ];
      }),
    );
    return activeRooms.filter((r) => !taken.has(r.id));
  };

  // Each stay opens on the first room free for it, rather than on "Select a
  // room". Most guests take whatever is available; asking them to choose three
  // times to reach the obvious answer is three taps for nothing. Choosing is
  // still one tap away, and an untouched default is a real choice here because
  // the list only ever contains rooms that stay can actually have.
  //
  // Only ever fills a BLANK — a room the guest picked is never overwritten by a
  // later re-run of this.
  useEffect(() => {
    const anyGroup = cartGroups.find((g) => g.roomId === null);
    if (!anyGroup) return;
    setRangeRooms((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const range of anyGroup.ranges) {
        const key = rangeKey(range);
        if (next[key]) continue;
        const first = roomsForRange(range)[0];
        if (first) {
          next[key] = first.id;
          changed = true;
        }
      }
      if (changed) {
        // The form's single `room` field is what validation watches.
        const seeded = Object.values(next).find(Boolean);
        if (seeded) setValue("room", seeded, { shouldValidate: true });
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartGroups, monthMap, activeRooms]);

  const availableRoomsForAnyGroup = useMemo(() => {
    const anyGroup = cartGroups.find((g) => g.roomId === null);
    if (!anyGroup) return activeRooms;
    const allDates = anyGroup.ranges.flatMap(({ start, end }) => {
      const dates: string[] = [];
      const cur = new Date(start);
      const last = new Date(end);
      while (cur <= last) { dates.push(cur.toISOString().split("T")[0]); cur.setDate(cur.getDate() + 1); }
      return dates;
    });
    // Exclude both booked and host-blocked rooms across the requested dates, otherwise a blocked
    // room stays selectable here and the guest could submit a double-booking.
    const bookedIds = new Set(
      allDates.flatMap((d) => {
        const day = monthMap.get(d);
        return [
          ...(day?.bookings.map((b) => b.room?.id).filter(Boolean) ?? []),
          ...(day?.blockedRooms?.map((r) => r?.id).filter(Boolean) ?? []),
        ];
      })
    );
    return activeRooms.filter((r) => !bookedIds.has(r.id));
  }, [cartGroups, monthMap, activeRooms]);

  const defaultDate = selectedDate
    ? format(selectedDate, "yyyy-MM-dd")
    : format(new Date(), "yyyy-MM-dd");

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: {
      guestName: savedName,
      guestPhone: savedPhone,
      date: defaultDate,
      room: activeRooms.find((r) => selectedRoomIds?.has(r.id))?.id ?? activeRooms[0]?.id ?? "",
      duration: 0,
      numberOfGuests: 1,
    },
  });

  const watchedDate = watch("date");
  const watchedDuration = watch("duration");
  const watchedRoom = watch("room");
  const watchedPhone = watch("guestPhone");

  // Phone lookup with debounce
  useEffect(() => {
    const phone = watchedPhone?.trim();
    if (!phone || phone.length < 7) {
      setGuestPricing(null);
      setGuestLoyalty(0);
      setFoundGuestName(null);
      setGuestTotalStays(0);
      setGuestCredit({ left: 0, note: "" });
      setGuestTotalNights(0);
      setGuestMemberSince(null);
      return;
    }
    setIsLookingUp(true);
    const timer = setTimeout(() => {
      Promise.all([
        fetchGuestByPhone(phone, hostId),
        fetchBookingRequestsByGuest(hostId, phone),
        fetchCalendarBookingsByGuest(calendarId, phone),
      ])
        .then(([guest, requests, calBookings]) => {
          setGuestPricing(guest ? guest.pricing : null);
          setGuestLoyalty(Number(guest?.loyaltyDiscountPerNight) || 0);
          setGuestCredit({ left: Number(guest?.creditLeft) || 0, note: guest?.creditNote ?? "" });
          if (guest?.name) { setValue("guestName", guest.name); setFoundGuestName(guest.name); }
          else setFoundGuestName(null);

          const all = [...(calBookings ?? []), ...(requests ?? [])];
          setGuestTotalStays(all.length);
          setGuestTotalNights(all.reduce((sum, b) => sum + (b.duration ?? 1), 0));
          if (all.length > 0) {
            const earliest = all
              .map((b) => parseISO(String(b.date).slice(0, 10)))
              .sort((a, z) => a.getTime() - z.getTime())[0];
            setGuestMemberSince(fmtDate(earliest, "MMMM yyyy"));
          } else {
            setGuestMemberSince(null);
          }
        })
        .finally(() => setIsLookingUp(false));
    }, 600);
    return () => clearTimeout(timer);
  }, [watchedPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Correct default room for Way 1 (cart dates with unassigned room group)
  useEffect(() => {
    if (!hasAnyRoomGroup || availableRoomsForAnyGroup.length === 0) return;
    const isAvailable = availableRoomsForAnyGroup.some((r) => r.id === watchedRoom);
    if (!isAvailable) setValue("room", availableRoomsForAnyGroup[0].id);
  }, [availableRoomsForAnyGroup]); // eslint-disable-line react-hooks/exhaustive-deps

  // Available rooms — only for Way 2 (no cart dates)
  useEffect(() => {
    if (cartDates.size > 0) return;
    if (!watchedDate || !watchedDuration) return;
    const dateStr = String(watchedDate).slice(0, 10);
    setIsLoadingRooms(true);
    getAvailableRooms({ calendar: calendarId, date: dateStr, duration: watchedDuration }, token)
      .then((result) => {
        setAvailableRooms(result);
        setHasFetchedRooms(true);
        if (result.length > 0) {
          const currentStillAvailable = result.find((r) => r.id === watchedRoom);
          if (!currentStillAvailable) setValue("room", result[0].id);
        } else {
          setValue("room", "");
        }
      })
      .catch(() => { setAvailableRooms([]); setHasFetchedRooms(true); })
      .finally(() => setIsLoadingRooms(false));
  }, [watchedDate, watchedDuration]); // eslint-disable-line react-hooks/exhaustive-deps

  // The first night asked for, which the cancellation deadline counts back from.
  const firstNight = useMemo(() => (cartDates.size > 0 ? [...cartDates.keys()].sort()[0] : null), [cartDates]);

  const displayRooms = cartDates.size > 0
    ? activeRooms
    : (hasFetchedRooms ? availableRooms : activeRooms);

  // What this guest normally pays, their loyalty discount taken off, as the
  // deals strip and the room cards say it and the server books it. This form
  // left the discount out, so a guest on $60 less $5 was estimated $60, or $57
  // on a $57 deal, for a night that costs them $55 (AnhTuan, 2026-12-29).
  const getRoomPrice = (roomId: string): number | null => {
    const rate = guestPricing?.find((p) => p.room === roomId)?.price;
    return rate == null ? null : usualNightly(rate, guestLoyalty);
  };

  // A stay's estimate night by night, deal nights at the deal (util/
  // lastMinuteDeal). Every night was priced at the guest's own rate, so a $55
  // deal changed nothing here (host, 2026-12-16). null when there is no price.
  const stayCost = (roomId: string, start: string, nights: number) =>
    stayPriceWithDeals(deals, roomId, start, nights, getRoomPrice(roomId));
  const groupCost = (roomId: string, ranges: { start: string; nights: number }[]) => {
    let total = 0;
    for (const r of ranges) {
      const c = stayCost(roomId, r.start, r.nights);
      if (!c) return null;
      total += c.total;
    }
    return total;
  };

  // A guest with no rate of their own for a room sees the stay at that room's
  // own rate (util/priceRange), deal nights at the deal (host, 2026-12-19: "we
  // can already provide the range of the payment"; a range until 2026-12-31,
  // one figure since booking became instant at the room's rate). Before this
  // the summary showed a new guest no money at all. null where the guest has
  // their own rate — that rate wins — or the room has none.
  const stayRange = (roomId: string, start: string, nights: number): PriceRange | null => {
    if (getRoomPrice(roomId) !== null) return null;
    const room = activeRooms.find((x) => x.id === roomId);
    if (!room || !priceRangeOf(room)) return null;
    // Night by night: Mon–Thu at the room's busy-night rate (util/airbnbPrice).
    // A price the host set on a night is that night's price, higher or lower.
    const c = stayPriceWithDeals(deals, roomId, start, nights, (night) => nightlyRate(room, night), true);
    return c ? { min: c.total, max: c.total } : null;
  };
  const groupRange = (roomId: string, ranges: { start: string; nights: number }[]): PriceRange | null => {
    let min = 0;
    let max = 0;
    for (const r of ranges) {
      const c = stayRange(roomId, r.start, r.nights);
      if (!c) return null;
      min += c.min;
      max += c.max;
    }
    return { min, max };
  };
  // Step 1's line under a stay, before any room is chosen for it: across the
  // rooms it could go in, the cheapest stay to the dearest. One room (or one
  // agreed price) reads as one figure.
  const stayEstimate = (roomIds: string[], ranges: { start: string; nights: number }[]): PriceRange | null => {
    let out: PriceRange | null = null;
    for (const id of roomIds) {
      const own = groupCost(id, ranges);
      const r = own !== null ? { min: own, max: own } : groupRange(id, ranges);
      if (!r) continue;
      out = out ? { min: Math.min(out.min, r.min), max: Math.max(out.max, r.max) } : r;
    }
    return out;
  };

  // What the guest typed, read as dates. The box has always invited a list of
  // dates and never looked at one — the text rode along as a note on a single
  // request built from the form's default day, and the host re-entered the real
  // dates by hand. Reading it costs nothing and happens as they type.
  // On the Vietnamese page a slash is day first: "10/12" is the 10th of
  // December to the guest typing it.
  const typed = useMemo(() => parseDateText(notes, new Date(), { lang }), [notes, lang]);
  // Already theirs — not free, but the opposite of a problem.
  const typedMine = useMemo(
    () => typed.dates.filter((d) => myBookedDates?.has(d)),
    [typed.dates, myBookedDates],
  );
  const typedNew = useMemo(
    () => typed.dates.filter((d) => !cartDates.has(d) && !myBookedDates?.has(d)),
    [typed.dates, cartDates, myBookedDates],
  );
  const typedFree = useMemo(
    () => (roomsFreeOn ? typedNew.filter((d) => roomsFreeOn(d) > 0) : typedNew),
    [typedNew, roomsFreeOn],
  );
  // Nights they asked for that nobody can give them tonight. The guest has
  // already said they want these by typing them; making them go and tap each
  // one on a calendar to be TOLD IF IT OPENS is work the app can simply do.
  const typedFull = useMemo(
    () => (roomsFreeOn ? typedNew.filter((d) => roomsFreeOn(d) === 0) : []),
    [typedNew, roomsFreeOn],
  );
  const typedFullNew = useMemo(
    () => typedFull.filter((d) => !localWishList.has(d)),
    [typedFull, localWishList],
  );

  // One action covers both halves of what they wrote: the free nights become
  // the request, the full ones become a watch. Disclosed on the button and in
  // the line under it, so nothing happens that was not asked for on screen.
  const takeTypedDates = () => {
    if (typedFree.length > 0) onAddCartDates?.(typedFree);
    if (typedFullNew.length > 0) {
      setLocalWishList((prev) => new Set([...prev, ...typedFullNew]));
    }
    setDateSheetOpen(false);
  };

  const sortedWishListDates = [...localWishList].sort();
  const hasWishList = sortedWishListDates.length > 0;
  const isWishListOnly = cartDates.size === 0 && !notes.trim() && hasWishList;

  // The US holidays among the nights in this request, and which of them the
  // guest has not yet said they mean.
  //
  // A returning guest books by pattern — every Monday and Tuesday, "Nov
  // Mon-Tue" typed in a line — and a holiday rides along in the run without
  // their noticing. Cancelling one later is the tedious part, for them and for
  // the host (2026-10-05). So it is asked about here, once, before anything
  // is sent: keep it, or take it out. Never removed without asking — some
  // guests come FOR the holiday.
  const holidayNights = [...cartDates.keys()].filter((k) => usHolidayOn(k)).sort();
  const unansweredHolidays = holidayNights.filter((k) => !keptHolidays.has(k));
  const holidayDay = (k: string) =>
    parseLocalDate(k).toLocaleDateString(localeTag(), { weekday: "short", month: "short", day: "numeric" });

  const handleNextStep = () => {
    if (cartDates.size === 0 && !notes.trim() && !hasWishList) {
      setDatesError(t("Please pick dates on the calendar or write your dates below."));
      return;
    }
    if (unansweredHolidays.length > 0) {
      setHolidayNudge(true);
      holidayCardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    setDatesError("");
    setStep(2);
  };

  // Every stay needs its own room before anything is sent. Falling back to
  // "whatever was picked last" would quietly book one stay into a room the
  // guest chose for a different one.
  const anyGroupForCheck = cartGroups.find((g) => g.roomId === null);
  const stayMissingRoom = (anyGroupForCheck?.ranges ?? []).find(
    (r) => !rangeRooms[rangeKey(r)],
  );

  const onSubmit: SubmitHandler<FormData> = async (data) => {
    if (submittingRef.current) return;
    if (stayMissingRoom) {
      setDatesError(t("Please pick a room for {stay}.", { stay: formatRangeLabel(stayMissingRoom) }));
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(false);

    try {
      const requests: Promise<unknown>[] = [];
      const created: { status?: string }[] = [];
      // Every stay carries the guest's chat app, so TiMag shows it on whichever
      // stay the host opens.
      const sendOne = (req: Parameters<typeof createBookingRequest>[0]) =>
        createBookingRequest({ ...req, messagingApp, messagingId: appNeedsId(messagingApp) ? messagingId.trim() : "" }).then((saved) => {
          created.push(saved);
        });

      if (cartDates.size > 0) {
        cartGroups.forEach((group) => {
          group.ranges.forEach((range) => {
            // Each stay carries its OWN room. group.roomId covers dates picked
            // for a specific room on the calendar; rangeRooms covers the ones
            // chosen per stay above. data.room is the last resort so a request
            // is never sent roomless.
            const roomId = group.roomId ?? rangeRooms[rangeKey(range)] ?? data.room;
            const notesText = [
              // Kept English: the host reads this note in TiMag.
              "Dates from calendar: " + rangeLabelForHost(range),
              notes.trim(),
            ].filter(Boolean).join("\n");
            requests.push(sendOne({
              host: hostId,
              guestName: data.guestName,
              guestPhone: data.guestPhone,
              date: range.start,
              room: roomId,
              duration: range.nights,
              numberOfGuests: data.numberOfGuests,
              notes: notesText,
            }));
          });
        });
      } else if (notes.trim()) {
        requests.push(sendOne({
          host: hostId,
          guestName: data.guestName,
          guestPhone: data.guestPhone,
          date: data.date.split("T")[0],
          room: data.room,
          duration: data.duration,
          numberOfGuests: data.numberOfGuests,
          notes: notes.trim(),
        }));
      }

      if (hasWishList) {
        // Merge persisted wish list dates with the new ones from this session so
        // submitting new dates never erases previously saved dates.
        const submissionDates = [...new Set([...(allWishListDates ?? []), ...localWishList])].sort();
        requests.push(
          setGuestWishList({
            host: hostId,
            guestPhone: data.guestPhone,
            guestName: data.guestName,
            dates: submissionDates,
          }).then((result) => {
            onWishListSent?.(data.guestPhone, data.guestName, result.dates);
          })
        );
      }

      await Promise.all(requests);
      // Only once the house actually has the request. Asking to remember a
      // number attached to a submission that then failed would be storing a
      // guest who, as far as the house is concerned, never got in touch.
      onGuestIdentified?.(data.guestPhone, data.guestName);
      setAllBooked(created.length > 0 && created.every((c) => c?.status === "confirmed"));
      setSubmitted(true);
    } catch {
      setSubmitError(true);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // A guest whose name and number we already hold is not introducing themselves
  // — step 2 is where they check the booking and send it. "About You" and "tell
  // us about you" describe a form they have already filled in, on a screen that
  // arrives pre-filled, which reads as though we have forgotten them.
  // Requiring BOTH a saved name and a saved phone was too strict: the nav greets
  // a guest whose name came from their fetched bookings, with no phone in local
  // storage — so the header said "Eddie" while this button still asked him to
  // tell us about himself. The parent's own recognition flag decides, with the
  // local pair only as a fallback for a caller that does not pass it.
  const isKnownGuest = isReturningGuest || !!savedName.trim() || !!savedPhone.trim();

  const stepLabel = step === 1 ? t("Your Dates") : isKnownGuest ? t("Your Booking") : t("About You");
  const stepHint = step === 1
    ? t("Pick your dates — just one more step after this")
    : isKnownGuest
    ? t("Check it over and send — we have the rest")
    : t("Last step — fill in your info and you're done");

  return (
    <div
      className={`tibook-type tibook-type-lg fixed inset-0 ${theme.scrim} flex items-end sm:items-center justify-center z-50`}
      onClick={onClose}
    >
      <div
        className={`${theme.surface} w-full rounded-t-2xl sm:rounded-lg shadow-lg sm:max-w-md max-h-[92vh] sm:max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={`flex items-center justify-between px-4 pt-3 pb-2 border-b ${theme.surfaceBorder}`}>
          <div>
            <div className="flex items-center gap-2">
              {step === 2 && !submitted && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className={`${theme.surfaceMuted2} ${theme.mutedHover} text-sm leading-none`}
                >
                  ←
                </button>
              )}
              <h2 className="text-lg font-bold leading-tight">{submitted ? t("All done!") : stepLabel}</h2>
            </div>
            {!submitted && <p className={`text-xs ${theme.surfaceMuted2}`}>{stepHint}</p>}
          </div>
          <div className="flex items-center gap-3">
            {/* whitespace-nowrap + shrink-0: the pill is four short words and must
                stay one line. Once the type scale grew it, the flex parent was
                free to squeeze it and it broke after "Step 2". */}
            {!submitted && (
              <span className={`shrink-0 whitespace-nowrap text-xs font-semibold px-2.5 py-1 rounded-full ${theme.tagBg} ${theme.tagText}`}>
                {t("Step {step} of 2", { step })}
              </span>
            )}
            <button
              type="button"
              className={`${theme.surfaceMuted2} ${theme.mutedHover} text-xl leading-none px-1`}
              onClick={() => { if (submitted) onSuccess(); onClose(); }}
            >
              &times;
            </button>
          </div>
        </div>
        {/* Progress bar */}
        {!submitted && (
          <div className={`h-1 w-full ${theme.surfaceInset} flex-shrink-0`}>
            <div
              className={`h-full ${theme.btn} transition-all duration-300`}
              style={{ width: step === 1 ? "50%" : "100%" }}
            />
          </div>
        )}

        {/* Success screen */}
        {submitted ? (
          <div className="flex flex-col items-center gap-3 p-8">
            <div className={`w-14 h-14 rounded-full ${theme.successBg} flex items-center justify-center`}>
              <svg className={`w-7 h-7 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className={`text-center font-semibold ${theme.surfaceText} text-lg`}>{allBooked ? t("You're booked!") : t("Booking sent!")}</p>
            {/* A first TiBook request from a guest who stayed through AirBnB:
                the moment to say we remember them. */}
            {!foundGuestName && (
              <AirbnbWelcome hostId={hostId} name={getValues("guestName") ?? ""} phone={getValues("guestPhone") ?? ""} />
            )}
            <p className={`text-center text-sm ${theme.surfaceMuted} leading-relaxed`}>
              {cartDates.size > 0
                ? allBooked
                  ? t("Booking confirmed in about 4 minutes, by text. Can't wait to host you!")
                  : t("We'll be in touch shortly to confirm your stay. Can't wait to host you!")
                : t("We'll let you know as soon as those dates open up!")}
              {hasWishList && cartDates.size > 0 && ` ${t("We'll also notify you if your wish list dates become available.")}`}
            </p>
            {/* House rules — shown here, after sending, when the guest has time to read them */}
            {houseRules?.trim() && (
              <div className={`w-full px-3 py-2.5 rounded-xl border text-left ${theme.tagBg} ${theme.tagBorder}`}>
                <div className="flex items-center gap-2 mb-1">
                  <svg className={`w-3.5 h-3.5 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9-9 9 9M5 10v10a1 1 0 001 1h3m10-11v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                  </svg>
                  <span className={`text-[11px] font-semibold ${theme.textPrimary}`}>{t("While you wait — our house rules")}</span>
                </div>
                <p className={`text-[11px] ${theme.surfaceMuted} leading-relaxed whitespace-pre-line max-h-48 overflow-y-auto`}>
                  {houseRules.trim()}
                </p>
              </div>
            )}
            <button
              type="button"
              className={`mt-2 text-sm ${theme.surfaceMuted2} underline`}
              onClick={() => { onSuccess(); onClose(); }}
            >
              {t("Close")}
            </button>
          </div>
        ) : step === 1 ? (
          /* ── Step 1: Your Dates ── */
          <div className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">

              {/* Order follows what the guest came to do.
                  Arriving with nothing picked from the calendar means they
                  came to write their dates — so that goes on top, and the
                  calendar section moves below it. Arriving WITH dates picked,
                  the calendar list leads, because it is the thing they have
                  already built and want to check.

                  Done with flex `order` rather than two copies of the markup:
                  one of them would eventually be edited and the other forgotten. */}

              {/* Holiday check — first on the page whichever way it is ordered,
                  because Next waits on it. See unansweredHolidays. */}
              {holidayNights.length > 0 && (
                <div ref={holidayCardRef} className="order-first">
                  {unansweredHolidays.length > 0 ? (
                    <div className={`rounded-xl border-2 px-3 py-2.5 ${theme.cardAlert}`}>
                      <p className={`text-sm font-bold ${theme.alertText}`}>
                        {unansweredHolidays.length === 1
                          ? t("Your dates include a US holiday")
                          : t("Your dates include {n} US holidays", { n: unansweredHolidays.length })}
                      </p>
                      <ul className={`mt-1 text-sm ${theme.surfaceText}`}>
                        {unansweredHolidays.map((k) => (
                          <li key={k}>
                            <span className="font-semibold">{holidayDay(k)}</span> · {holidayLabelForGuest(usHolidayOn(k)!)}
                          </li>
                        ))}
                      </ul>
                      <p className={`mt-1 text-xs ${theme.surfaceText3}`}>
                        {unansweredHolidays.length === 1
                          ? t("Holidays are easy to pick by mistake with a run of nights. Do you mean to stay that night?")
                          : t("Holidays are easy to pick by mistake with a run of nights. Do you mean to stay those nights?")}
                      </p>
                      {holidayNudge && (
                        <p className={`mt-1 text-xs font-bold ${theme.alertText}`}>{t("Choose one to continue.")}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveCartRange?.(unansweredHolidays);
                            setHolidayNudge(false);
                          }}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold text-white ${theme.btn} ${theme.btnHover}`}
                        >
                          {unansweredHolidays.length === 1 ? t("Take it out") : t("Take them out")}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setKeptHolidays((prev) => new Set([...prev, ...unansweredHolidays]));
                            setHolidayNudge(false);
                          }}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${theme.line} ${theme.surfaceText} ${theme.surfaceHover2}`}
                        >
                          {t("Keep — I'll be staying")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    // Answered: a quiet line, so the guest can still see what
                    // they agreed to without it asking again.
                    <p className={`text-xs ${theme.surfaceMuted}`}>
                      {holidayNights.length === 1 ? t("Holiday night kept:") : t("Holiday nights kept:")}{" "}
                      {holidayNights.map((k) => `${holidayDay(k)} (${t(usHolidayOn(k)!.name)})`).join(", ")}
                    </p>
                  )}
                </div>
              )}

              <div className={cartGroups.length === 0 ? "order-3" : ""}>
                <p className="text-sm font-medium mb-2">{t("Dates picked from calendar")}</p>
                {cartGroups.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    {cartGroups.map((group) => (
                      <div key={group.key}>
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          {group.room ? (
                            <RoomBadge room={group.room} rooms={activeRooms} override={roomChip(group.room)} />
                          ) : (
                            availableRoomsForAnyGroup.map((r) => (
                              <RoomBadge key={r.id} room={r} rooms={activeRooms} override={roomChip(r)} />
                            ))
                          )}
                          <span className={`text-xs ${theme.surfaceMuted2}`}>
                            {t(group.totalNights > 1 ? "{n} nights" : "{n} night", { n: group.totalNights })}
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 pl-1">
                          {group.ranges.map((r) => {
                            const rangeId = `${group.key}:${r.start}`;
                            return pendingRemoveCart === rangeId ? (
                              <div key={r.start} className={`flex items-center gap-2 px-3 py-2 rounded-xl ${theme.alertFill} border ${theme.alertBorder}`}>
                                <span className={`flex-1 text-sm ${theme.alertText} font-medium`}>{t("Remove {what}?", { what: formatRangeLabel(r).split(" ·")[0] })}</span>
                                <button
                                  type="button"
                                  onClick={() => { onRemoveCartRange?.(getRangeKeys(r.start, r.end)); setPendingRemoveCart(null); }}
                                  className={`text-xs font-semibold ${theme.alertText2} ${theme.alertHover} px-2 py-0.5 rounded-lg border ${theme.alertBorder} ${theme.alertBorderHover} transition-colors`}
                                >
                                  {t("Yes, remove")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPendingRemoveCart(null)}
                                  className={`text-xs font-semibold ${theme.surfaceMuted2} ${theme.mutedHover} px-2 py-0.5 rounded-lg border ${theme.line} transition-colors`}
                                >
                                  {t("Keep")}
                                </button>
                              </div>
                            ) : (
                              <div key={r.start} className="flex items-center gap-1">
                                <p className={`flex-1 text-sm ${theme.surfaceText3}`}>{formatRangeLabel(r)}</p>
                                <button
                                  type="button"
                                  onClick={() => setPendingRemoveCart(rangeId)}
                                  className={`${theme.surfaceMuted2} ${theme.alertHover} transition-colors text-base leading-none px-1`}
                                  aria-label={t("Remove")}
                                >
                                  ×
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        {/* What it will cost, from the first step (host,
                            2026-12-19): the guest's own rate as one figure, a
                            new guest's as the room's range (stayRange). A
                            stay with no room picked yet spans the rooms free
                            for it. */}
                        {(() => {
                          const ids = group.room ? [group.room.id] : availableRoomsForAnyGroup.map((r) => r.id);
                          const est = stayEstimate(ids, group.ranges);
                          if (!est) return null;
                          return (
                            <p className={`pl-1 mt-1 text-xs font-semibold ${theme.textPrimary}`}>
                              {est.min === est.max
                                ? t("~${amount} estimated", { amount: est.min })
                                : t("~{range} estimated", { range: priceRangeText(est) })}
                            </p>
                          );
                        })()}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={onClose}
                      className={`mt-1 flex items-center gap-1.5 text-xs ${theme.textPrimary} font-medium`}
                    >
                      <span className={`w-5 h-5 rounded-full border-2 ${theme.selectedBorder} flex items-center justify-center text-[10px]`}>+</span>
                      {t("Calendar — tap to pick more dates")}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className={`w-full border border-dashed ${theme.line} rounded-xl px-4 py-5 text-center ${theme.surfaceSubtle} ${theme.surfaceActive} transition-colors`}
                  >
                    <p className={`text-sm font-medium ${theme.textPrimary}`}>
                      {t("Tap here to browse the calendar")}
                    </p>
                    <p className={`text-xs ${theme.surfaceMuted2} mt-1`}>
                      {t("Pick your dates and come back to complete your booking")}
                    </p>
                  </button>
                )}
              </div>

              {/* Wish list dates */}
              {hasWishList && (
                <div className={cartGroups.length === 0 ? "order-4" : ""}>
                  <p className="text-sm font-medium mb-2">{t("Sold-out dates (wish list)")}</p>
                  <div className="flex flex-col gap-1.5">
                    {sortedWishListDates.map((d) => (
                      <div key={d} className={`flex items-center gap-2 px-3 py-2 rounded-xl border transition-colors ${pendingRemove === d ? `${theme.alertFill} ${theme.alertBorder}` : `${theme.warmFill} ${theme.warmBorder}`}`}>
                        {pendingRemove === d ? (
                          <>
                            <span className={`flex-1 text-sm ${theme.alertText} font-medium`}>{t("Remove {what}?", { what: fmtDate(new Date(d + "T12:00:00"), "MMMM d") })}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setLocalWishList((prev) => { const next = new Set(prev); next.delete(d); return next; });
                                onRemoveWishDate?.(d);
                                setPendingRemove(null);
                              }}
                              className={`text-xs font-semibold ${theme.alertText2} ${theme.alertHover} px-2 py-0.5 rounded-lg border ${theme.alertBorder} ${theme.alertBorderHover} transition-colors`}
                            >
                              {t("Yes, remove")}
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingRemove(null)}
                              className={`text-xs font-semibold ${theme.surfaceMuted2} ${theme.mutedHover} px-2 py-0.5 rounded-lg border ${theme.line} transition-colors`}
                            >
                              {t("Keep")}
                            </button>
                          </>
                        ) : (
                          <>
                            <span className={`${theme.warmDim} text-sm`}>★</span>
                            <span className={`flex-1 text-sm ${theme.surfaceText2} font-medium`}>
                              {fmtDate(new Date(d + "T12:00:00"), "EEE, MMM d yyyy")}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPendingRemove(d)}
                              className={`${theme.surfaceMuted2} ${theme.alertHover} transition-colors text-base leading-none px-1`}
                              aria-label={t("Remove")}
                            >
                              ×
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className={`text-xs ${theme.surfaceMuted2} mt-1.5`}>{t("We'll notify you if these open up.")}</p>
                </div>
              )}

              {/* Divider */}
              <div className={`flex items-center gap-2 ${cartGroups.length === 0 ? "order-2" : ""}`}>
                <div className={`flex-1 h-px ${theme.surfaceInset}`} />
                <span className={`text-xs ${theme.surfaceMuted2}`}>{t("and / or")}</span>
                <div className={`flex-1 h-px ${theme.surfaceInset}`} />
              </div>

              {/* Free text — opened as its own sheet.
                  Typed inline, a phone keyboard rose under the read-back panel
                  and shoved "Next — Finalize your booking" up against "Add 2
                  dates to my request": two buttons a thumb apart, one of which
                  leaves the step. The wrong tap sends a request the guest was
                  still writing. Writing gets its own screen now, and hands them
                  back here when they are done. */}
              <div className={cartGroups.length === 0 ? "order-1" : ""}>
                <p className="text-sm font-medium mb-2">{t("Write your dates")}</p>
                <button
                  type="button"
                  onClick={() => setDateSheetOpen(true)}
                  className={`w-full rounded-xl border ${theme.lineStrong} px-3 py-2.5 text-left text-sm ${
                    notes.trim() ? `${theme.surfaceText}` : `${theme.surfaceMuted2}`
                  }`}
                >
                  {notes.trim() ? (
                    <span className="line-clamp-2 whitespace-pre-line">{notes.trim()}</span>
                  ) : (
                    // The German keeps "May 1" as the example: parseDateText
                    // reads English month names only, so that is the form to
                    // show a guest who wants their dates picked up.
                    t("e.g. May 1, 3–5, 20–21 — or anything else you'd like us to know")
                  )}
                </button>
                {datesError && <p className={`${theme.alertText2} text-xs mt-1`}>{datesError}</p>}
                {typed.dates.length > 0 && (
                  <p className={`mt-1.5 text-xs font-semibold ${theme.surfaceMuted}`}>
                    {typed.dates.length === 1
                      ? t("1 date read from what you wrote")
                      : t("{n} dates read from what you wrote", { n: typed.dates.length })}
                    {typedFree.length > 0 ? t(" — tap to add them") : ""}
                  </p>
                )}
                {/* Said here too, next to the box they are typing in, because
                    the read-back panel lives further down and a guest fixing a
                    year should not have to go looking for the reason. */}
                {typed.past.length > 0 && (
                  <p className={`mt-1 text-xs font-medium ${theme.warmText2}`}>
                    {typed.past.length === 1
                      ? t("{day} has already gone by", { day: dayLabel(typed.past[0]) })
                      : t("{n} of those nights have already gone by", { n: typed.past.length })}
                    {typed.dates.length > 0 ? t(" — we've kept the rest.") : "."}
                  </p>
                )}
              </div>

            </div>
            <div className={`flex-shrink-0 border-t ${theme.surfaceBorder} px-4 py-3`}>
              <button
                type="button"
                className={`w-full ${theme.btn} ${theme.btnHover} ${theme.btnActive} text-white py-3 rounded-xl font-semibold transition-colors`}
                onClick={handleNextStep}
              >
                {isKnownGuest ? t("Next — Finalize your booking →") : t("Next — Tell us about you →")}
              </button>
            </div>
          </div>
        ) : (
          /* ── Step 2: About You (new guest) / Your Booking (known guest) ── */
          <form className="flex flex-col flex-1 min-h-0" onSubmit={handleSubmit(onSubmit)}>
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-4">

              {/* Phone */}
              <div>
                <label className="block text-sm font-medium mb-1">{t("Your phone number")}</label>
                <div className="relative">
                  <input
                    type="tel"
                    className={`border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 ${theme.focusRing}`}
                    placeholder={t("We'll text your price and confirmation here")}
                    {...register("guestPhone", { required: t("Please enter your phone number") })}
                    onChange={withUsCodeDropped(register("guestPhone", { required: t("Please enter your phone number") }).onChange)}
                  />
                  {isLookingUp && (
                    <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs ${theme.surfaceMuted2}`}>
                      {t("looking up...")}
                    </span>
                  )}
                </div>
                {errors.guestPhone && <span className={`${theme.alertText2} text-xs`}>{errors.guestPhone.message}</span>}
                {!isLookingUp && watchedPhone?.trim().length >= 7 && (
                  // A guest with no rate on file used to read "We'll sort out
                  // pricing together after your request", which sounded like
                  // haggling and a wait. Since 2026-12-17 the server books a
                  // free room as the request lands, and the host's phone texts
                  // the price (welcome with rates, then the confirmation) —
                  // util/autoBookTexts in the backend. Host, 2026-12-19: tell
                  // guests that sending with their phone gets them both at once.
                  guestPricing === null && (
                    <p className={`text-xs ${theme.surfaceMuted2} mt-0.5`}>{t("Book now and we'll text you the price and your booking confirmation right away.")}</p>
                  )
                )}
              </div>

              {/* Chat app, optional — host, 2026-12-19: a text to a number
                  abroad often never arrives, so a guest can name the app
                  they read. Offered to every guest: a US number can be a
                  visitor's too. Tapping the chosen app again clears it. */}
              <div>
                <label className="block text-sm font-medium mb-1">{t("Also on a chat app? (optional)")}</label>
                <div className="flex flex-wrap gap-2">
                  {MESSAGING_APPS.map(({ app, label }) => (
                    <button
                      key={app}
                      type="button"
                      aria-pressed={messagingApp === app}
                      onClick={() => setMessagingApp((cur) => (cur === app ? "" : app))}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        messagingApp === app ? theme.chipOn : `${theme.surface} ${theme.surfaceText} ring-1 ${theme.ringLine2}`
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {messagingApp && appNeedsId(messagingApp) && (
                  <input
                    type="text"
                    autoCapitalize="off"
                    autoCorrect="off"
                    maxLength={64}
                    value={messagingId}
                    onChange={(e) => setMessagingId(e.target.value)}
                    placeholder={messagingApp === "wechat" ? t("Your WeChat ID") : t("Your Messenger username")}
                    className={`mt-2 border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 ${theme.focusRing}`}
                  />
                )}
                {messagingApp && (
                  <p className={`text-xs ${theme.surfaceMuted2} mt-1`}>
                    {t("We'll also send your confirmation on {app}.", { app: MESSAGING_APPS.find((a) => a.app === messagingApp)?.label ?? "" })}
                  </p>
                )}
              </div>

              {/* Returning guest banner */}
              {!isLookingUp && foundGuestName && (
                <GuestLoyaltyBanner
                  firstName={foundGuestName.split(" ")[0]}
                  totalStays={guestTotalStays}
                  totalNights={guestTotalNights}
                  memberSince={guestMemberSince}
                  creditLeft={guestCredit.left}
                  creditNote={guestCredit.note}
                />
              )}

              {/* Name */}
              <div>
                <label className="block text-sm font-medium mb-1">{t("Your name")}</label>
                <input
                  type="text"
                  className={`border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 ${theme.focusRing}`}
                  placeholder={t("e.g. John Smith")}
                  {...register("guestName", { required: t("Please enter your name") })}
                />
                {errors.guestName && <span className={`${theme.alertText2} text-xs`}>{errors.guestName.message}</span>}
              </div>

              {/* Room section — hidden when guest only has wish list dates, no cart or notes */}
              {!isWishListOnly && (cartDates.size > 0 ? (
                <div>
                  <label className="block text-sm font-medium mb-2">{t("Room summary")}</label>
                  <div className="flex flex-col gap-2">
                    {cartGroups.filter((g) => g.roomId !== null).map((group) => (
                      <div key={group.key} className={`${theme.tagBg} border ${theme.tagBorder} rounded-xl px-3 py-2.5`}>
                        <div className="flex items-center justify-between mb-0.5">
                          <p className={`text-sm font-semibold ${theme.tagText}`}>
                            {group.room?.name ?? "—"}
                          </p>
                          <p className={`text-xs ${theme.surfaceMuted2}`}>
                            {t("{n}n", { n: group.totalNights })}
                          </p>
                        </div>
                        <p className={`text-xs ${theme.surfaceMuted}`}>
                          {group.ranges.map(formatRangeLabel).join(" · ")}
                        </p>
                        {group.room && groupCost(group.room.id, group.ranges) !== null && (
                          <p className={`text-xs font-semibold ${theme.textPrimary} mt-1`}>
                            {t("~${amount} estimated", { amount: groupCost(group.room.id, group.ranges)! })}
                          </p>
                        )}
                        {group.room && groupRange(group.room.id, group.ranges) && (
                          <p className={`text-xs font-semibold ${theme.textPrimary} mt-1`}>
                            {t("~{range} estimated", { range: priceRangeText(groupRange(group.room.id, group.ranges)!) })}
                          </p>
                        )}
                      </div>
                    ))}
                    {hasAnyRoomGroup && (() => {
                      const anyGroup = cartGroups.find((g) => g.roomId === null)!;
                      const many = anyGroup.ranges.length > 1;
                      return (
                        <div className="flex flex-col gap-2">
                          {/* One dropdown PER STAY. These are separate trips —
                              a separate request is sent for each — and the room
                              free in September is not always the room free in
                              October. A single dropdown forced one room on all
                              of them AND offered only rooms free across every
                              one, hiding rooms that were perfectly available
                              for the stay actually being chosen. */}
                          {many && (
                            <p className={`text-xs ${theme.surfaceMuted}`}>
                              {t("{n} separate stays — pick a room for each.", { n: anyGroup.ranges.length })}
                            </p>
                          )}
                          <input type="hidden" {...register("room", { required: hasAnyRoomGroup })} />
                          {anyGroup.ranges.map((range) => {
                            const key = rangeKey(range);
                            const free = roomsForRange(range);
                            const chosenId = rangeRooms[key];
                            const chosen = activeRooms.find((r) => r.id === chosenId);
                            const price = chosen ? getRoomPrice(chosen.id) : null;
                            const open = roomDropdownOpen === key;
                            return (
                              <div key={key} className={many ? `rounded-xl ${theme.surfaceSubtle} p-2` : ""}>
                                <div className="mb-1 flex items-baseline justify-between gap-2">
                                  <span className={`text-xs font-semibold ${theme.surfaceText2}`}>
                                    {formatRangeLabel(range)}
                                  </span>
                                  <span className={`shrink-0 text-xs ${theme.surfaceMuted2}`}>
                                    {t("{n}n", { n: range.nights })}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setRoomDropdownOpen(open ? null : key)}
                                  className={`border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm flex items-center justify-between gap-2 ${theme.surface}`}
                                >
                                  {chosen ? (
                                    <RoomBadge room={chosen} rooms={activeRooms} override={roomChip(chosen)} />
                                  ) : (
                                    <span className={`${theme.surfaceMuted2}`}>
                                      {free.length === 0 ? t("No room free for these nights") : t("Select a room")}
                                    </span>
                                  )}
                                  <span className={`${theme.surfaceMuted2} text-xs`}>▾</span>
                                </button>
                                {open && free.length > 0 && (
                                  <ul className={`border ${theme.line} rounded-xl mt-1 overflow-hidden shadow-sm ${theme.surface}`}>
                                    {free.map((room) => {
                                      const rate = getRoomPrice(room.id);
                                      return (
                                        <li
                                          key={room.id}
                                          className={`flex items-center gap-3 px-3 py-2.5 ${theme.chromeHover} cursor-pointer`}
                                          onClick={() => {
                                            setRangeRooms((prev) => ({ ...prev, [key]: room.id }));
                                            // The form's single `room` field is what
                                            // validation watches; keep it fed so a
                                            // filled-in form is never called empty.
                                            setValue("room", room.id, { shouldValidate: true });
                                            setRoomDropdownOpen(null);
                                          }}
                                        >
                                          <input type="radio" readOnly checked={chosenId === room.id} className="pointer-events-none w-4 h-4" />
                                          <RoomBadge room={room} rooms={activeRooms} override={roomChip(room)} />
                                          {rate !== null && (
                                            <span className={`text-xs ${theme.surfaceMuted2} ml-auto`}>{t("${rate}/night", { rate })}</span>
                                          )}
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                                {price !== null && (() => {
                                  // The stay's own cost, deals included, as the total below adds it up.
                                  const cost = stayCost(chosen!.id, range.start, range.nights)!;
                                  return (
                                    <p className={`text-xs font-semibold ${theme.textPrimary} mt-1`}>
                                      ~${cost.total}{" "}
                                      {cost.dealNights > 0
                                        ? `🔥 ${t("incl. {n} deal nights", { n: cost.dealNights })}`
                                        : t("({n}n × ${rate}/night)", { n: range.nights, rate: price })}
                                    </p>
                                  );
                                })()}
                                {chosen && stayRange(chosen.id, range.start, range.nights) && (
                                  <p className={`text-xs font-semibold ${theme.textPrimary} mt-1`}>
                                    {t("~{range} estimated", { range: priceRangeText(stayRange(chosen.id, range.start, range.nights)!) })}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {/* Grand total across all groups */}
                    {(() => {
                      let total = 0;
                      let hasSomePricing = false;
                      // A new guest's stays as a range (stayRange), summed the
                      // same way, stay by stay.
                      const span = { min: 0, max: 0 };
                      let hasSomeRange = false;
                      for (const group of cartGroups) {
                        for (const range of group.ranges) {
                          // Per STAY, at that stay's own room rate — stays can
                          // now sit in different rooms, so one room's price
                          // times all the nights is simply the wrong sum.
                          const roomId = group.roomId ?? rangeRooms[rangeKey(range)] ?? null;
                          if (!roomId) continue;
                          const cost = stayCost(roomId, range.start, range.nights);
                          if (!cost) {
                            const r = stayRange(roomId, range.start, range.nights);
                            if (r) {
                              hasSomeRange = true;
                              span.min += r.min;
                              span.max += r.max;
                            }
                            continue;
                          }
                          hasSomePricing = true;
                          total += cost.total;
                        }
                      }
                      if (!hasSomePricing && hasSomeRange) {
                        return (
                          <div className={`flex justify-between items-center px-3 py-2 ${theme.tagBg} border ${theme.tagBorder} rounded-xl mt-1`}>
                            <span className={`text-sm font-semibold ${theme.surfaceText2}`}>{t("Total estimate")}</span>
                            <span className={`text-sm font-bold ${theme.textPrimary}`}>~{priceRangeText(span)}</span>
                          </div>
                        );
                      }
                      if (!hasSomePricing) return null;
                      return (
                        <>
                          <div className={`flex justify-between items-center px-3 py-2 ${theme.tagBg} border ${theme.tagBorder} rounded-xl mt-1`}>
                            <span className={`text-sm font-semibold ${theme.surfaceText2}`}>{t("Total estimate")}</span>
                            <span className={`text-sm font-bold ${theme.textPrimary}`}>~${total}</span>
                          </div>
                          {creditLines(total)}
                        </>
                      );
                    })()}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium mb-1">{t("Which room?")}</label>
                  {isLoadingRooms ? (
                    <p className={`text-sm ${theme.surfaceMuted2}`}>{t("Checking availability...")}</p>
                  ) : displayRooms.length === 0 ? (
                    <p className="text-sm text-red-400">{t("No rooms available — try different dates.")}</p>
                  ) : (() => {
                    const selectedRoom = activeRooms.find((r) => r.id === watchedRoom);
                    return (
                      <>
                        <input type="hidden" {...register("room", { required: t("Please choose a room") })} />
                        <button
                          type="button"
                          onClick={() => setRoomDropdownOpen((o) => (o === "single" ? null : "single"))}
                          className={`border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm flex items-center justify-between gap-2`}
                        >
                          {selectedRoom ? (
                            <RoomBadge room={selectedRoom} rooms={activeRooms} override={roomChip(selectedRoom)} />
                          ) : (
                            <span className={`${theme.surfaceMuted2}`}>{t("Select a room")}</span>
                          )}
                          <span className={`${theme.surfaceMuted2} text-xs`}>▾</span>
                        </button>
                        {roomDropdownOpen === "single" && (
                          <ul className={`border ${theme.line} rounded-xl mt-1 overflow-hidden shadow-sm ${theme.surface}`}>
                            {displayRooms.map((room) => {
                              const price = getRoomPrice(room.id);
                              return (
                                <li
                                  key={room.id}
                                  className={`flex items-center gap-3 px-3 py-2.5 ${theme.chromeHover} cursor-pointer`}
                                  onClick={() => { setValue("room", room.id, { shouldValidate: true }); setRoomDropdownOpen(null); }}
                                >
                                  <input type="radio" readOnly checked={watchedRoom === room.id} className="pointer-events-none w-4 h-4" />
                                  <RoomBadge room={room} rooms={activeRooms} override={roomChip(room)} />
                                  {price !== null && (
                                    <span className={`text-xs ${theme.surfaceMuted2} ml-auto`}>{t("${rate}/night", { rate: price })}</span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </>
                    );
                  })()}
                  {errors.room && <span className={`${theme.alertText2} text-xs`}>{errors.room.message}</span>}
                  {(() => {
                    if (!watchedRoom || !(watchedDuration > 0) || !watchedDate) return null;
                    const cost = stayCost(watchedRoom, String(watchedDate).slice(0, 10), watchedDuration);
                    if (!cost) {
                      // A new guest: the stay as the room's range (stayRange).
                      const r = stayRange(watchedRoom, String(watchedDate).slice(0, 10), watchedDuration);
                      if (!r) return null;
                      return (
                        <div className={`flex justify-between items-center px-3 py-2 ${theme.tagBg} border ${theme.tagBorder} rounded-xl mt-2`}>
                          <span className={`text-sm font-semibold ${theme.surfaceText2}`}>{t("Total estimate")}</span>
                          <span className={`text-sm font-bold ${theme.textPrimary}`}>~{priceRangeText(r)}</span>
                        </div>
                      );
                    }
                    const rate = getRoomPrice(watchedRoom);
                    return (
                      <>
                        <div className={`flex justify-between items-center px-3 py-2 ${theme.tagBg} border ${theme.tagBorder} rounded-xl mt-2`}>
                          <span className={`text-sm font-semibold ${theme.surfaceText2}`}>{t("Total estimate")}</span>
                          <span className={`text-sm font-bold ${theme.textPrimary}`}>
                            ~${cost.total}
                            <span className={`font-normal ${theme.surfaceMuted2} ml-1`}>
                              {cost.dealNights > 0
                                ? `🔥 ${t("incl. {n} deal nights", { n: cost.dealNights })}`
                                : t("({n}n × ${rate}/night)", { n: watchedDuration, rate: rate! })}
                            </span>
                          </span>
                        </div>
                        {creditLines(cost.total)}
                      </>
                    );
                  })()}
                </div>
              ))}

              {/* Wish list summary */}
              {hasWishList && (
                <div>
                  <label className="block text-sm font-medium mb-2">{t("Wish list dates")}</label>
                  <div className={`${theme.tagBg} border ${theme.tagBorder} rounded-xl px-3 py-2.5 flex flex-col gap-1`}>
                    {sortedWishListDates.map((d) => (
                      <div key={d} className="flex items-center gap-2">
                        <span className={`${theme.warmDim} text-sm`}>★</span>
                        <span className={`text-sm ${theme.surfaceText2}`}>{fmtDate(new Date(d + "T12:00:00"), "EEE, MMM d yyyy")}</span>
                      </div>
                    ))}
                    <p className={`text-xs ${theme.surfaceMuted2} mt-0.5`}>{t("We'll notify you if these open up.")}</p>
                  </div>
                </div>
              )}

              {/* Number of guests */}
              <div className="w-44">
                <label className="block text-sm font-medium mb-1">{t("How many people?")}</label>
                <select
                  className={`border ${theme.lineStrong} rounded-xl px-3 py-2 w-full text-sm focus:outline-none focus:ring-2 ${theme.focusRing}`}
                  {...register("numberOfGuests", { valueAsNumber: true })}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>{t(n === 1 ? "{n} person" : "{n} people", { n })}</option>
                  ))}
                </select>
              </div>

              {submitError && (
                <p className={`${theme.alertText2} text-sm`}>{t("Something went wrong — please try again.")}</p>
              )}

              {/* Cancellation policy — in the scroll flow, and quiet.
                  It was pinned between the form and the Send button, so it held
                  fixed height on every screen and was the last thing read before
                  committing: a wall of refund tiers sitting on top of the booking
                  the guest actually came to make. Now it scrolls with the form
                  and reads open, reassuring line first. Collapsing is the guest's
                  choice once they have read it, never the default. */}
              {cancellationFullRefundDays != null && cancellationHalfRefundDays != null && (
                <div className={`rounded-xl border ${theme.surfaceBorder} ${theme.surfaceSubtle}`}>
                  <button
                    type="button"
                    onClick={() => setPolicyOpen((o) => !o)}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left"
                  >
                    <svg className={`w-3.5 h-3.5 shrink-0 ${theme.textPrimary}`} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M12 2a10 10 0 100 20A10 10 0 0012 2z" />
                    </svg>
                    <span className={`flex-1 text-xs ${theme.surfaceMuted}`}>
                      {/* The deadline as a DATE once there are dates to count
                          from (Anh-Tuan, 2026-12-17: "clear cancellation
                          deadline"), so nobody does the sum against a policy.
                          The earliest night chosen, because that stay's
                          deadline comes first; a later stay only has longer. */}
                      {firstNight
                        ? cancellationDeadlineLines(
                            cancellationDeadlines(firstNight, format(new Date(), "yyyy-MM-dd"), cancellationFullRefundDays, cancellationHalfRefundDays),
                            cancellationHalfRefundDays,
                            (key) => fmtDate(parseISO(key), "EEE, MMM d yyyy"),
                            t,
                          ).join(" ")
                        : cancellationHeadline(cancellationFullRefundDays, t)}
                    </span>
                    <span className={`shrink-0 whitespace-nowrap text-xs font-semibold ${theme.surfaceMuted2}`}>
                      {policyOpen ? t("Hide ▴") : t("Details ▾")}
                    </span>
                  </button>
                  {policyOpen && (
                    <p className={`px-3 pb-2.5 text-xs leading-relaxed ${theme.surfaceMuted}`}>
                      {formatCancellationPolicy(cancellationFullRefundDays, cancellationHalfRefundDays, t)}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className={`flex-shrink-0 border-t ${theme.surfaceBorder} px-4 py-3`}>
              <button
                type="submit"
                disabled={isSubmitting || (!isWishListOnly && cartDates.size === 0 && displayRooms.length === 0)}
                className={`w-full ${theme.btn} ${theme.btnHover} ${theme.btnActive} text-white py-3 rounded-xl font-semibold disabled:opacity-50 transition-colors`}
              >
                {isSubmitting ? t("Sending...") : t("Book Now")}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Writing dates, on its own screen.
          Three things only: what they type, what we read, and the single
          button that acts on it. Nothing else is reachable while the keyboard
          is up, so there is no neighbouring button to hit by mistake. */}
      {dateSheetOpen && (
        <div
          className={`fixed inset-0 z-[60] flex flex-col justify-end ${theme.scrim}`}
          onClick={() => setDateSheetOpen(false)}
        >
          <div
            className={`flex max-h-[92svh] flex-col rounded-t-2xl ${theme.surface}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`flex shrink-0 items-center justify-between border-b ${theme.surfaceBorder} px-4 py-3`}>
              <p className={`text-base font-bold ${theme.surfaceStrong}`}>{t("Write your dates")}</p>
              <button
                type="button"
                onClick={() => setDateSheetOpen(false)}
                className={`px-1 text-xl leading-none ${theme.surfaceMuted2}`}
                aria-label={t("Close")}
              >
                &times;
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
              <textarea
                autoFocus
                rows={3}
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  if (datesError) setDatesError("");
                }}
                placeholder={t("e.g. May 1, 3–5, 20–21\nor anything else you'd like us to know")}
                className={`w-full resize-none rounded-xl border ${theme.lineStrong} px-3 py-2 text-sm focus:outline-none focus:ring-2 ${theme.focusRing}`}
              />

              {/* What we understood, shown back before anything is acted on.
                  The guest confirms a reading rather than trusting one — and if
                  we read them wrongly they see it here rather than discovering
                  it when the wrong night is booked. */}
              {/* Also opens for dates that are ONLY in the past. A guest who
                  typed last week's dates and got a blank panel would have no
                  idea whether TiBook had understood them at all. */}
              {(typed.dates.length > 0 || typed.past.length > 0) && (
                <div className={`rounded-xl border ${theme.line} ${theme.surfaceSubtle} p-2.5`}>
                  {typed.dates.length > 0 && (
                    <p className={`text-xs font-semibold ${theme.surfaceMuted}`}>
                      {typed.dates.length === 1
                        ? t("We read this date")
                        : t("We read these {n} dates", { n: typed.dates.length })}
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {typed.dates.map((d) => {
                      // A night they ALREADY HAVE is checked first. It is not
                      // free, but striking it through would tell a guest they
                      // cannot have the very date they are already booked into
                      // — the most alarming way to say the most reassuring
                      // thing.
                      const mine = myBookedDates?.has(d);
                      const inCart = cartDates.has(d);
                      // undefined means TiBook did not tell us — better to say
                      // nothing than to colour a date green on a guess.
                      const free = roomsFreeOn?.(d);
                      return (
                        <span
                          key={d}
                          className={`rounded-lg px-2 py-1 text-xs font-semibold ${
                            mine
                              ? `${theme.tagBg} ${theme.tagText} ring-1 ${theme.tagBorder}`
                              : inCart
                                ? theme.chipOn
                                : free === 0
                                  ? `${theme.surface} ${theme.surfaceMuted2} line-through ring-1 ${theme.ringLine}`
                                  : `${theme.surface} ${theme.surfaceText} ring-1 ${theme.ringLine2}`
                          }`}
                        >
                          {mine ? "✓ " : ""}
                          {dayLabel(d)}
                        </span>
                      );
                    })}
                  </div>
                  {/* Nights already behind us. Shown, not silently dropped:
                      the guest typed them, and a date vanishing without a word
                      is the one thing more confusing than a date they cannot
                      have. Named individually where there are only a few, so
                      somebody who meant next year can see exactly which day to
                      correct — and told what to write, rather than left to
                      guess at what the app wants. */}
                  {typed.past.length > 0 && (
                    <div className={typed.dates.length > 0 ? `mt-2 border-t ${theme.line} pt-2` : ""}>
                      <p className={`text-xs font-semibold ${theme.warmText2}`}>
                        {typed.past.length === 1
                          ? t("This night has already gone by")
                          : t("{n} of these nights have already gone by", { n: typed.past.length })}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {typed.past.map((d) => (
                          <span
                            key={d}
                            className={`rounded-lg ${theme.surface} px-2 py-1 text-xs font-semibold ${theme.warmText2} ring-1 ring-amber-200`}
                          >
                            {dayLabel(d)}
                          </span>
                        ))}
                      </div>
                      <p className={`mt-1.5 text-xs leading-relaxed ${theme.surfaceMuted}`}>
                        {typed.dates.length > 0
                          ? t("We've left those out and kept the rest.")
                          : t("Nothing to add from this yet.")}{" "}
                        {/* The example stays in English date form, German or
                            not: it is what to type, and parseDateText reads
                            English month names only. Chinese and Korean are
                            the exceptions: parseDateText reads 2027年5月3日
                            and 2027년 5월 3일 as well. */}
                        {t("If you meant next year, add the year — \"{example}\" — and we'll pick it up.", {
                          example:
                            lang === "zh"
                              ? `${parseISO(typed.past[0]).getFullYear() + 1}年${format(parseISO(typed.past[0]), "M月d日")}`
                              : lang === "ko"
                              ? `${parseISO(typed.past[0]).getFullYear() + 1}년 ${format(parseISO(typed.past[0]), "M월 d일")}`
                              // "1 de mayo de 2027", which parseDateText reads.
                              : lang === "es"
                              ? `${fmtDate(parseISO(typed.past[0]), "MMMM d")} de ${parseISO(typed.past[0]).getFullYear() + 1}`
                              // "1 tháng 5 năm 2027", which parseDateText reads.
                              : lang === "vi"
                              ? `${format(parseISO(typed.past[0]), "d")} tháng ${format(parseISO(typed.past[0]), "M")} năm ${parseISO(typed.past[0]).getFullYear() + 1}`
                              :`${format(parseISO(typed.past[0]), "d MMM")} ${parseISO(typed.past[0]).getFullYear() + 1}`,
                        })}
                      </p>
                    </div>
                  )}
                  {/* Said before anything about what is full, because it is the
                      difference between "you cannot have your date" and "you
                      already do". */}
                  {typedMine.length > 0 && (
                    <p className={`mt-1.5 text-xs font-semibold leading-relaxed ${theme.textPrimary}`}>
                      {typedMine.length === typed.dates.length
                        ? typedMine.length === 1
                          ? t("No need to book — that night is already yours.")
                          : t("No need to book — those nights are already yours.")
                        : typedMine.length === 1
                          ? t("{n} of these night is already booked in your name — nothing to do for it.", { n: typedMine.length })
                          : t("{n} of these nights are already booked in your name — nothing to do for them.", { n: typedMine.length })}
                    </p>
                  )}
                  {typedFull.length > 0 && (
                    <p className={`mt-1.5 text-xs leading-relaxed ${theme.surfaceMuted}`}>
                      {typedFull.length === 1
                        ? t("The crossed-out date is full tonight — we'll watch it for you and tell you the moment it opens up.")
                        : t("The crossed-out dates are full tonight — we'll watch them for you and tell you the moment they open up.")}
                    </p>
                  )}
                  {typedFree.length === 0 && typedNew.length === 0 && typedMine.length === 0 && (
                    <p className={`mt-1.5 text-xs font-medium ${theme.surfaceMuted}`}>
                      {t("All of these are already in your booking.")}
                    </p>
                  )}
                  {typed.leftover && (
                    <p className={`mt-1.5 border-l-2 ${theme.lineStrong} pl-2 text-xs italic leading-relaxed ${theme.surfaceMuted}`}>
                      {t("We'll pass this on too: \"{text}\"", { text: typed.leftover })}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* The one action, pinned. Adding the dates also closes the sheet:
                the guest has finished writing, and the next thing they want is
                the form they came from. */}
            <div className={`shrink-0 border-t ${theme.surfaceBorder} p-4`}>
              {typedFree.length > 0 || typedFullNew.length > 0 ? (
                <button
                  type="button"
                  onClick={takeTypedDates}
                  className={`w-full rounded-xl ${theme.btn} ${theme.btnHover} py-3 text-sm font-semibold text-white`}
                >
                  {typedFree.length > 0 && typedFullNew.length > 0
                    ? t(typedFree.length > 1 ? "Book {n} dates, watch {m} more" : "Book {n} date, watch {m} more", { n: typedFree.length, m: typedFullNew.length })
                    : typedFree.length > 0
                      ? t(typedFree.length > 1 ? "Add {n} dates to my booking" : "Add {n} date to my booking", { n: typedFree.length })
                      : t(typedFullNew.length > 1 ? "Watch {n} full dates for me" : "Watch {n} full date for me", { n: typedFullNew.length })}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setDateSheetOpen(false)}
                  className={`w-full rounded-xl ${theme.surfaceInset} py-3 text-sm font-semibold ${theme.surfaceText2}`}
                >
                  {t("Done")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookingRequestModal;