import { firstName } from "../../../../util/firstName";
import { useEffect, useMemo, useState } from "react";
import { format, isSameDay, parseISO, startOfToday } from "date-fns";
import { dayType } from "../../../../util/types/dayType";
import { bookingType } from "../../../../util/types/bookingType";
import { roomType } from "../../../../util/types/roomType";
import CalendarGrid from "../../../shared/CalendarGrid";
import CleanerAvatar from "../../../shared/CleanerAvatar";
import EarlyCheckinTag from "../../../shared/EarlyCheckinTag";
import { getRoomColor } from "../../../../util/getRoomColor";
import { CleanerType } from "../../../../util/cleanerOperations";
import { holidayLabel, usHolidayOn, usHolidaysInMonth } from "../../../../util/usHolidays";
import { emptyNightPrice } from "../../../../util/calendarNightPrice";
import { houseTodayKey, type Deal } from "../../../../util/lastMinuteDeal";

interface CustomCalendarProps {
  currentMonth: Date;
  currentAirBnBGuest: string | null;
  currentGuest: string | null;
  monthMap: Map<string, dayType>;
  paidDates: Date[];
  rooms: roomType[];
  selectedRoomName: string | null;
  setCurrentBookings: React.Dispatch<
    React.SetStateAction<bookingType[] | null | undefined>
  >;
  scrollToTodayTrigger: number;
  setCurrentMonth: React.Dispatch<React.SetStateAction<Date>>;
  setIsMobileModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setPaidDates: React.Dispatch<React.SetStateAction<Date[]>>;
  setSelectedDate: React.Dispatch<React.SetStateAction<Date>>;
  // Guest mode: soft-hold dates selected for batch confirm-to-firm
  holdDates: Date[];
  setHoldDates: React.Dispatch<React.SetStateAction<Date[]>>;
  gapsMode?: boolean;
  reservedMode?: boolean;
  // Clean mode: label each stay with the cleaner who turns the room over after it
  cleanMode?: boolean;
  cleanerByRoomMorning?: Map<string, CleanerType>;
  onCleanDayClick?: (date: Date) => void;
  onTodayInViewChange?: (inView: boolean) => void;
  rowsPerPage?: number;
  rowHeight?: number;
  onRowHeightChange?: (n: number) => void;
  anchorDate?: string | null;
  // Which filter the calendar has already jumped for. Held by MainView, like
  // anchorDate and for the same reason: this component is unmounted on every
  // booking change, so a ref in here forgets and the jump happens again.
  revealedFilterKey?: string | null;
  onRevealedFilterKeyChange?: (key: string | null) => void;
  onAnchorDateChange?: (key: string) => void;
  // A day the host asked TT for by name ("Oct 19"). The grid brings it on
  // screen the way it brings a filtered guest's stay — a month can span two
  // pages on a phone, so being in the right month is not being on the day.
  // `seq` so asking for the same day twice still moves.
  jumpDate?: { key: string; seq: number } | null;
  // Last-minute prices, keyed room|night, as the To Do holds them. An open
  // night shows its deal price instead of the room's (util/calendarNightPrice).
  deals?: Map<string, Deal>;
}

const CustomCalendar = ({
  currentMonth,
  currentAirBnBGuest,
  currentGuest,
  monthMap,
  paidDates,
  rooms,
  selectedRoomName,
  setCurrentBookings,
  scrollToTodayTrigger,
  setCurrentMonth,
  setIsMobileModalOpen,
  setPaidDates,
  setSelectedDate,
  holdDates,
  setHoldDates,
  gapsMode = false,
  reservedMode = false,
  cleanMode = false,
  cleanerByRoomMorning,
  onCleanDayClick,
  onTodayInViewChange,
  rowsPerPage,
  rowHeight,
  onRowHeightChange,
  anchorDate,
  revealedFilterKey = null,
  onRevealedFilterKeyChange,
  onAnchorDateChange,
  jumpDate = null,
  deals,
}: CustomCalendarProps) => {
  const [useMonthMap, setUseMonthMap] = useState<Map<string, dayType>>(monthMap);
  // The filtered guest's stay to bring on screen (yyyy-MM-dd), or null when no
  // filter is on. Held as a string so an unchanged target cannot re-fire the
  // scroll on every monthMap refresh the way a new Date object would.
  const [revealDate, setRevealDate] = useState<string | null>(null);
  // The days on the grid's visible page (MonthHolidayStrip).
  const [visibleDays, setVisibleDays] = useState("");

  // A day asked for by name: reveal it, through the same door as a filtered
  // guest's stay.
  useEffect(() => {
    if (jumpDate) setRevealDate(jumpDate.key);
  }, [jumpDate?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Rooms visible in guest mode: only rooms that had bookings for this guest
  const overrideRooms = useMemo(() => {
    if (!currentGuest && !currentAirBnBGuest) return undefined;
    const roomMap = new Map<string, roomType>();
    // "Is this key in the month on screen" is a yyyy-MM prefix test. It went
    // through toZonedTime, which reads a bare yyyy-MM-dd as UTC midnight and
    // hands back a local time hours EARLIER west of UTC — so the 1st of the
    // month landed in the previous month and its rooms were dropped.
    const viewedMonth = format(currentMonth, "yyyy-MM");
    monthMap.forEach((dayEntry, dateStr) => {
      if (dateStr.slice(0, 7) !== viewedMonth) return;
      dayEntry.bookings.forEach((booking) => {
        const matchesGuest = currentGuest
          ? booking.guest?.id == currentGuest
          : booking.alias === currentAirBnBGuest;
        if (matchesGuest && booking.room && (!selectedRoomName || booking.room.name === selectedRoomName)) {
          roomMap.set(booking.room.name, booking.room);
        }
      });
    });
    return [...roomMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [currentGuest, currentAirBnBGuest, monthMap, currentMonth, selectedRoomName]);

  // Filter monthMap to only this guest's bookings
  //
  // Guarded on the SOURCE map, not on the filtered one. Reading useMonthMap.size
  // meant that filtering a guest with no stays at all emptied it, and the next
  // guest picked after them failed the guard and fell through to the unfiltered
  // map — the calendar then showed every guest's bookings packed into lanes
  // built for one.
  useEffect(() => {
    if (currentGuest && !currentAirBnBGuest && monthMap.size > 0) {
      const filteredMap = new Map<string, dayType>();
      const newPaidDates: Date[] = [];
      monthMap.forEach((dayEntry, date) => {
        const guestBookings = dayEntry.bookings.filter(
          (booking) => booking.guest.id == currentGuest,
        );
        if (guestBookings.length > 0) {
          filteredMap.set(date, { ...dayEntry, bookings: guestBookings });
        }
      });
      setPaidDates(newPaidDates);
      setUseMonthMap(filteredMap);
    } else if (currentAirBnBGuest && monthMap.size > 0) {
      const filteredMap = new Map<string, dayType>();
      monthMap.forEach((dayEntry, date) => {
        const airbnbBookings = dayEntry.bookings.filter(
          (booking) => booking.alias === currentAirBnBGuest,
        );
        if (airbnbBookings.length > 0) {
          filteredMap.set(date, { ...dayEntry, bookings: airbnbBookings });
        }
      });
      // Once, after the map is built — this ran inside the loop, so it published
      // a partial map on every day and published nothing at all for an AirBnB
      // guest whose filter produced no days.
      setUseMonthMap(filteredMap);
    } else {
      setUseMonthMap(monthMap);
    }
  }, [currentGuest, currentAirBnBGuest, monthMap]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filtering a guest jumps the calendar to a month they actually stay in.
  //
  // Without this, filtering a guest with no booking in the month on screen
  // produced a completely blank page: overrideRooms is built only from THIS
  // month's bookings, so it comes back empty, the filtered monthMap has nothing
  // for these dates, and every tile renders null. Nothing was broken — the
  // calendar was faithfully showing "this guest is not here", in a way
  // indistinguishable from a crash.
  //
  // Prefers their next stay from today, falling back to their most recent one,
  // so filtering someone who has already been and gone still lands on them
  // rather than on empty space.
  //
  // Fires when the FILTER changes — not every time the data reloads. Editing a
  // booking flips isCalendarLoading, which remounts this component and rebuilds
  // monthMap; without the guard below, that re-ran the jump and threw the host
  // back to the guest's next stay from today. Edit a stay in a month you had
  // paged to, close the modal, and you were somewhere else.
  useEffect(() => {
    const filterKey = currentGuest ?? currentAirBnBGuest ?? null;
    if (!filterKey) {
      setRevealDate(null);
      if (revealedFilterKey) onRevealedFilterKeyChange?.(null);
      return;
    }
    // Already jumped for this guest. Where the host has paged to since is
    // theirs, and a data refresh is not a reason to take it away.
    if (revealedFilterKey === filterKey) return;

    const todayKey = format(startOfToday(), "yyyy-MM-dd");
    const stayKeys: string[] = [];
    monthMap.forEach((dayEntry, dateStr) => {
      const hit = dayEntry.bookings.some((b) =>
        currentGuest ? b.guest?.id == currentGuest : b.alias === currentAirBnBGuest,
      );
      if (hit) stayKeys.push(dateStr);
    });
    // No stays yet almost always means the data has not arrived. Return WITHOUT
    // marking this filter as done, so the jump still happens once it has.
    if (stayKeys.length === 0) return;

    onRevealedFilterKeyChange?.(filterKey);
    stayKeys.sort();
    // Sorted date strings, so the first one on or after today IS the next stay —
    // no interval maths needed.
    const target = stayKeys.find((k) => k >= todayKey) ?? stayKeys[stayKeys.length - 1];

    // The DAY, always — even when the right month is already on screen. A month
    // can span two pages on a phone, so "already looking at the month" does not
    // mean the stay is on the page in front of the host.
    setRevealDate(target);

    const viewedMonth = format(currentMonth, "yyyy-MM");
    if (target.slice(0, 7) === viewedMonth) return; // month already correct

    const [y, m] = target.split("-").map(Number);
    setCurrentMonth(new Date(y, m - 1, 1));
    // currentMonth is deliberately NOT a dependency: this should fire when the
    // FILTER changes, not every time the host pages to another month, or they
    // could never look at a month the guest is absent from.
  }, [currentGuest, currentAirBnBGuest, monthMap, revealedFilterKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset modal / paid dates / hold selection when guest filter changes
  useEffect(() => {
    setIsMobileModalOpen(false);
    setHoldDates([]);
    if (!currentGuest && !currentAirBnBGuest) setPaidDates([]);
  }, [currentGuest, currentAirBnBGuest]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDateClick = (date: Date) => {
    // In Clean mode the tap answers the cleaning question, not the billing one —
    // the guest panel belongs to the Guest view.
    if (cleanMode && onCleanDayClick) {
      onCleanDayClick(date);
      return;
    }
    setSelectedDate(date);
    setIsMobileModalOpen(true);
    const dateKey = date.toISOString().split("T")[0];
    const day = useMonthMap.get(dateKey);
    setCurrentBookings(day?.bookings ?? null);
  };

  const handleDoubleClick = (date: Date) => {
    if (currentGuest) {
      const bookedDate = useMonthMap.get(date.toISOString().split("T")[0]);
      if (!bookedDate) return;
      // Soft-hold night → toggle it in the confirm-to-firm selection (amber ring).
      const reservedBooking = bookedDate.bookings.find((b) => b.reserved);
      if (reservedBooking) {
        setHoldDates((prev) =>
          prev.some((hd) => isSameDay(hd, date))
            ? prev.filter((hd) => !isSameDay(hd, date))
            : [...prev, date],
        );
        return;
      }
      const booking = bookedDate.bookings.find((b) => !b.reserved);
      if (!booking) return;
      // Firm night → cycle: paid (red) → downgrade-selected (amber) → clear.
      // Marking paid stays a single double-tap, so the billing flow is unchanged.
      const isPaid = paidDates.some((pd) => isSameDay(pd, date));
      const isHeld = holdDates.some((hd) => isSameDay(hd, date));
      if (!isPaid && !isHeld) {
        setPaidDates([...paidDates, date]);
      } else if (isPaid) {
        setPaidDates(paidDates.filter((pd) => !isSameDay(pd, date)));
        setHoldDates((prev) => [...prev, date]);
      } else {
        setHoldDates((prev) => prev.filter((hd) => !isSameDay(hd, date)));
      }
    }
  };

  // Whoever prepared this room for this guest: assignments are dated by the
  // cleaning morning, which at near-full occupancy is the guest's arrival day.
  const cleanerFor = (booking: bookingType) => {
    const room = booking.room?.id;
    if (!room || !booking.startDate) return undefined;
    return cleanerByRoomMorning?.get(`${room}|${booking.startDate.split("T")[0]}`);
  };

  // Avatar inside the bar, so a cleaner is recognisable before the name is read
  // — the bars are narrow and a first name truncates on short stays.
  const resolveBarIcon = (booking: bookingType) => {
    // The ⏰ chip sits at the start of the stay's bar, which is the arrival
    // day, where the early check-in actually happens. Shown in Clean mode too,
    // because whoever cleans that room is the one it affects most. TiBook's
    // calendar never passes resolveBarIcon, so guests don't see it.
    const early = <EarlyCheckinTag on={booking.earlyCheckin} at={booking.earlyCheckinAt} compact />;
    if (!cleanMode) return early;
    const c = cleanerFor(booking);
    if (!c) return early;
    return (
      <>
        {early}
        <CleanerAvatar
          name={c.name}
          photo={c.photo}
          character={c.character}
          sizeClass="h-4 w-4"
          textClass="text-[8px]"
        />
      </>
    );
  };

  // A cleaning into an EMPTY room: the turnover happened, but no guest arrived
  // to give it a bar. Without this the calendar silently dropped those, and
  // disagreed with the Plan tab about who worked that morning.
  const renderEmptyCell = (room: roomType, date: Date) => {
    if (!cleanMode) return null;
    const c = cleanerByRoomMorning?.get(`${room.id}|${format(date, "yyyy-MM-dd")}`);
    if (!c) return null;
    return (
      <span
        className="absolute inset-y-[1px] left-[20%] right-[-20%] flex items-center gap-0.5 overflow-hidden rounded-lg border border-dashed border-gray-500 pl-1 text-[0.8rem] font-bold text-black"
        title={`${c.name} cleaned ${room.name} — room stayed empty`}
      >
        {/* The room's own colour, faded, behind the label — the room stays
            identifiable at a glance, while the wash plus the dashed edge still
            reads as "cleaned, nobody in it" rather than an occupied night. */}
        <span className={`${getRoomColor(room.name, room.color)} absolute inset-0 opacity-40`} />
        <CleanerAvatar
          name={c.name}
          photo={c.photo}
          character={c.character}
          sizeClass="h-4 w-4"
          textClass="text-[8px]"
        />
        <span className="relative truncate">{c.name.trim().split(" ")[0]}</span>
      </span>
    );
  };

  // An open night carries what TiBook charges for it (host, 2026-12-31: "fill
  // the empty room with price as well"), from the house's today so a night is
  // for sale until the house's own midnight. The key is the tile's own day,
  // as the Clean-mode lookup above reads it.
  const todayKey = houseTodayKey();
  const renderOpenNight = (room: roomType, date: Date) => {
    const price = emptyNightPrice(room, format(date, "yyyy-MM-dd"), todayKey, deals);
    return price == null ? null : `$${price}`;
  };

  const resolveBarLabel = (booking: bookingType) => {
    // Clean mode: same bars, same geometry — the label becomes the cleaner who
    // prepared this room for this guest, looked up on the stay's START date.
    //
    // The label is drawn once per stay, at its start, so it has to describe the
    // day the bar begins. Keying it to the checkout instead named whoever cleans
    // when the stay ENDS — days later, and nothing to do with the day you are
    // looking at, which is why the calendar disagreed with the Plan tab.
    //
    // At near-full occupancy a turnover is same-day: the outgoing guest's last
    // night is D-1, the cleaning is dated D, and the new guest arrives on D.
    if (cleanMode) {
      const cleaner = cleanerFor(booking);
      // "·" rather than blank for an unassigned turnover, so a hole in the
      // cleaning plan reads as a hole instead of missing data.
      return cleaner ? cleaner.name.trim().split(" ")[0] : "·";
    }
    if (booking.guest?.name === "AirBnB" && booking.alias) return `${booking.alias} (A)`;
    // (R) trails again, now that the amber hatch carries the meaning.
    //
    // It led while the text was the ONLY signal, so it had to survive a bar too
    // narrow for the whole label. The hatched banner is now visible whether or
    // not the label fits, which frees the name to start where the eye lands.
    if (currentGuest)
      return booking.reserved ? `${booking.room?.name ?? ""} (R)` : (booking.room?.name ?? "");
    if (booking.reserved) return `${firstName(booking.guest.name)} (R)`;
    return firstName(booking.guest?.name);
  };

  return (
    <>
    <CalendarGrid
      // US federal holidays on the date row — they move occupancy and
      // pricing (host, 2026-11-03). The names are in the line below.
      showHolidays
      currentMonth={currentMonth}
      monthMap={useMonthMap}
      rooms={rooms}
      selectedRoomName={selectedRoomName}
      scrollToTodayTrigger={scrollToTodayTrigger}
      monthsBack={24}
      paidDates={paidDates}
      holdDates={holdDates}
      overrideRooms={overrideRooms}
      revealDate={revealDate}
      anchorDate={anchorDate}
      onAnchorDateChange={onAnchorDateChange}
      onMonthChange={setCurrentMonth}
      onDateClick={handleDateClick}
      onDoubleClick={handleDoubleClick}
      resolveBarLabel={resolveBarLabel}
      resolveBarIcon={resolveBarIcon}
      renderEmptyCell={renderEmptyCell}
      renderOpenNight={renderOpenNight}
      gapsMode={gapsMode}
      // Muting rather than hiding: a held night means nothing without the stays
      // around it. Hiding the paid bookings would leave holds floating in what
      // looks like an empty month and invite double-booking the gap.
      //
      // Availability bars stay on for the same reason — an open night beside a
      // hold is exactly the context that makes the hold worth chasing.
      dimBooking={reservedMode ? (b) => !b.reserved : undefined}
      onTodayInViewChange={onTodayInViewChange}
      onVisibleDaysChange={setVisibleDays}
      rowsPerPage={rowsPerPage}
      rowHeight={rowHeight}
      onRowHeightChange={onRowHeightChange}
    />
    <MonthHolidayStrip month={currentMonth} visibleDays={visibleDays} />
    </>
  );
};

/*
 * The US federal holidays on the dates ON SCREEN, named in full under the
 * calendar. The dates carry only a red number and dot: a name squeezed into a
 * phone cell read "Vet…" and meant nothing (host, 2026-11-03). TiBook's
 * concept — the mark on the date, the words in one line under the grid.
 *
 * The page on screen, not the month: listing November put Thanksgiving under
 * a page showing Nov 1-14, a holiday with no date in sight to match it (host,
 * 2026-11-03: it belongs on the page where Nov 26 is). `visibleDays` comes
 * from the grid; until it has reported, the month's list stands in.
 *
 * Always the same height, even with none to name (then blank): the grid takes the
 * height that is left, and a line that came and went would resize every row
 * as the host paged — TiBook had exactly that jump until it kept its line.
 *
 * Past ones stay, greyed: unlike a guest, the host looks back at a month to
 * see why a week sold the way it did.
 */
const MonthHolidayStrip = ({ month, visibleDays }: { month: Date; visibleDays: string }) => {
  const holidays = visibleDays
    ? visibleDays
        .split(",")
        .map((key) => ({ key, holiday: usHolidayOn(key) }))
        .filter((h): h is { key: string; holiday: NonNullable<typeof h.holiday> } => !!h.holiday)
    : usHolidaysInMonth(month.getFullYear(), month.getMonth());
  const todayKey = format(startOfToday(), "yyyy-MM-dd");
  // Nothing to name: the line's room stays, but empty — no words, no border,
  // the page's own grey. "No federal holidays on these dates" was one more
  // thing to read on most pages of the year (host, 2026-11-03: "remove the
  // whole banner ... to avoid distracting"). Removing the room itself would
  // bring back the rows resizing as the host pages.
  if (holidays.length === 0) return <div aria-hidden className="h-7 shrink-0" />;
  return (
    <div className="flex h-7 shrink-0 items-center gap-3 overflow-x-auto whitespace-nowrap border-t border-gray-200 bg-white px-3 text-[13px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {holidays.map(({ key, holiday }) => (
          <span
            key={key}
            className={`font-semibold ${key < todayKey ? "text-gray-400" : "text-rose-600"}`}
          >
            <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-current align-middle" />
            {format(parseISO(key), "EEE MMM d")} – {holidayLabel(holiday)}
          </span>
      ))}
    </div>
  );
};

export default CustomCalendar;