import { PayWays } from "../../../util/payWays";
import { fetchHostStayChanges } from "../../../util/stayChangeOperations";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { dealKey, type Deal } from "../../../util/lastMinuteDeal";
import CalendarNavigator from "./CalendarView/CalendarNavigatorDesktop";
import CustomCalendar from "./CalendarView/CustomCalendarDesktop";
import { dayType } from "../../../util/types/dayType";
import { airbnbGuestList } from "../../../util/airbnbGuestList";
import BookingModal from "../BookingModal/BookingModal";
import { bookingType } from "../../../util/types/bookingType";
import { addDays, endOfMonth, format, isWithinInterval, startOfMonth, startOfToday } from "date-fns";
import { toZonedTime } from "date-fns-tz";
import { roomType } from "../../../util/types/roomType";
import { createRoom, deleteRoom, fetchRooms, updateRoom } from "../../../util/roomOperations";
import { guestType } from "../../../util/types/guestType";
import { createGuest, deleteGuest, updateGuest, updateGuestPricing } from "../../../util/guestOperations";
import { fetchStaff, fetchWorkEntries } from "../../../util/staffOperations";
import { SearchWorker, workersForSearch } from "../../../util/searchWorkers";
import UrgentActionModal from "./UrgentActionModal";
import AskTiMagModal from "./AskTiMagModal";
import ReminderTemplateModal from "../NavBar/DropDown/ReminderTemplateModal";
import BookingTemplateModal from "../NavBar/DropDown/BookingTemplateModal";
import TiBookVisitorsModal from "../TiBookVisitorsModal";
import TTQuestionsModal from "../TTQuestionsModal";
import PhoneAlertsWindow from "../PhoneAlertsWindow";
import GuestReviewsModal from "../GuestReviewsModal";
import GuestView from "./GuestView/GuestView";
import BookButton from "../BookButton";
import { AddPaneContext, FooterContext, GuestModeContext, isSyncModalOpenContext } from "../../../context";
import { formatPhone } from "../../../util/formatPhone";
import DetailsModal from "./GuestView/DetailsModal";
import { holdBookingNights, updateBookingGuest, updateBookingAirbnbPrice, updateBookingReserved, updateUnbookGuest } from "../../../util/bookingOperations";
import { fetchAssignments, fetchCleaners, CleaningAssignmentType, CleanerType } from "../../../util/cleanerOperations";
import { fetchSentReminders } from "../../../util/reminderOperations";
import { CLEANING_FORECAST_DAYS, PLAN_DAYS_MAX, getCleaningForecast, getFullyBookedReach, isStaleCleaning } from "../../../util/cleaningTasks";
import { fetchHost, updateCleanPlanDays } from "../../../util/hostOperations";
import UnbookingConfirmation from "./GuestView/UnbookingConfirmation";
import ToDoList from "./ToDoList";
import AvailabilitiesModal from "./AvailabilitiesModal";
import BlockAirBnBModal from "./BlockAirBnBModal";
import BlockRoomsModal from "./BlockRoomsModal";
import ModifyBookingModal from "../ModifyBookingModal";
import BookingRequestManagerModal from "../BookingRequestManagerModal";
import GuestInboxModal from "../GuestInboxModal";
import { fetchHostThreads } from "../../../util/guestMessageOperations";
import GuestAddPane from "../BookingModal/GuestAddPane";
import EditRoomModal from "../NavBar/DropDown/EditRoomModal";
import ManageGuestModal from "../NavBar/DropDown/ManageGuestModal";
import CleanersModal from "./CleanersModal";
import MiscModal from "./MiscModal";
import ChargesModal from "./ChargesModal";
import GuestStatementModal from "../GuestStatementModal";
import GuestCreditsModal from "../GuestCreditsModal";
import AirbnbCheckModal from "./AirbnbCheckModal";
import { fetchCharges, isChargeInMonth } from "../../../util/chargeOperations";
import { updateBookingExpectedPayDate } from "../../../util/bookingOperations";
import DefaultRateGuestsModal from "./DefaultRateGuestsModal";
import StaffingModal from "./StaffingModal";
import CleanDaySheet from "./CleanDaySheet";
import { fetchBookingRequestsByHost, updateBookingRequestStatus } from "../../../util/bookingRequestOperations";
import { getHostWishLists } from "../../../util/wishListOperations";
import { fetchMiscExpenses, isExpenseInMonth } from "../../../util/miscOperations";
import { useCalendarData } from "./hooks/useCalendarData";
import { useCalendarStats } from "./hooks/useCalendarStats";
import { useMessaging } from "./hooks/useMessaging";
import MobilePanel from "./MobilePanel";
import MissingProfitModal from "./MissingProfitModal";
import { missingPayoutStays } from "../../../util/missingPayout";
import IcsModal from "./IcsModal";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import { DANGER_BUTTON } from "../../shared/dangerButton";
import { startLivePoll } from "../../../util/livePoll";
import { startVersionWatch } from "../../../util/versionWatch";

// Contact-info bottom-sheet heights (px).
const CONTACT_HANDLE_H = 30; // minimized: just the grip
const CONTACT_OPEN_H = 116; // comfortable height showing the full info
const CONTACT_MAX_H = 260;

interface MainViewProps {
  senderName: string; // who's logged in (Anh-Tuan or a cohost like Cindy) — signs cleaner texts
  calendarId: string;
  hostId: string;
  airbnbsync: { room: string; link: string }[] | undefined;
  doorCode: string;
  airbnbName: string;
  airbnbAddress: string;
  houseRules?: string;
  cleaningRules?: string;
  cleaningPlanDays?: number; // the host's saved Plan window, from the login fetch
  isTodoModalOpen: boolean;
  setIsTodoModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isModalOpen: boolean;
  setIsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAvailabilitiesModalOpen: boolean;
  setIsAvailabilitiesModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isBlockAirBnBModalOpen: boolean;
  setIsBlockAirBnBModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isBlockRoomsModalOpen: boolean;
  setIsBlockRoomsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAirbnbPendingCount: React.Dispatch<React.SetStateAction<number>>;
  setAvailableNightsCount: React.Dispatch<React.SetStateAction<number>>;
  setTodoCleanCount: React.Dispatch<React.SetStateAction<number>>;
  setCleanTodoCount: React.Dispatch<React.SetStateAction<number>>;
  setCleanUnassignedCount: React.Dispatch<React.SetStateAction<number>>;
  isRequestManagerOpen: boolean;
  setIsRequestManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isGuestInboxOpen: boolean;
  setIsGuestInboxOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setGuestMessageUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  setBookingRequestPendingCount: React.Dispatch<React.SetStateAction<number>>;
  setStayChangePendingCount: React.Dispatch<React.SetStateAction<number>>;
  setWishListAvailableCount: React.Dispatch<React.SetStateAction<number>>;
  setMiscCount: React.Dispatch<React.SetStateAction<number>>;
  setStaffPendingCount: React.Dispatch<React.SetStateAction<number>>;
  cancellationFullRefundDays?: number;
  cancellationHalfRefundDays?: number;
  payWays?: PayWays;
}

const MainView = ({
  senderName,
  calendarId,
  hostId,
  airbnbsync,
  doorCode,
  airbnbName,
  airbnbAddress,
  houseRules = "",
  cleaningRules = "",
  cleaningPlanDays,
  isTodoModalOpen,
  setIsTodoModalOpen,
  isModalOpen,
  setIsModalOpen,
  isAvailabilitiesModalOpen,
  setIsAvailabilitiesModalOpen,
  isBlockAirBnBModalOpen,
  setIsBlockAirBnBModalOpen,
  isBlockRoomsModalOpen,
  setIsBlockRoomsModalOpen,
  setAirbnbPendingCount,
  setAvailableNightsCount,
  setTodoCleanCount,
  setCleanTodoCount,
  setCleanUnassignedCount,
  isRequestManagerOpen,
  setIsRequestManagerOpen,
  isGuestInboxOpen,
  setIsGuestInboxOpen,
  setGuestMessageUnreadCount,
  setBookingRequestPendingCount,
  setStayChangePendingCount,
  setWishListAvailableCount,
  setMiscCount,
  setStaffPendingCount,
  cancellationFullRefundDays,
  cancellationHalfRefundDays,
  payWays,
}: MainViewProps) => {
  const token = localStorage.getItem("token");

  // A TiMag left open for days picks up a new version by itself, when the host
  // is not in the middle of something (util/versionWatch).
  useEffect(() => startVersionWatch(), []);

  const context = useContext(isSyncModalOpenContext) as {
    shouldCallOnSync: boolean;
    setShouldCallOnSync: React.Dispatch<React.SetStateAction<boolean>>;
  };
  const { shouldCallOnSync, setShouldCallOnSync } = context;

  const addPaneContext = useContext(AddPaneContext) as {
    showAddPane: "guest" | "room" | null;
    setShowAddPane: React.Dispatch<React.SetStateAction<"guest" | "room" | null>>;
    guestErrorMessage: string;
    setGuestErrorMessage: React.Dispatch<React.SetStateAction<string>>;
    roomErrorMessage: string;
    setRoomErrorMessage: React.Dispatch<React.SetStateAction<string>>;
    isEditRoomOpen: boolean;
    setIsEditRoomOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isManageGuestOpen: boolean;
    setIsManageGuestOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isCleanersOpen: boolean;
    setIsCleanersOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isMiscOpen: boolean;
    isChargesOpen: boolean;
    isAirbnbCheckOpen: boolean;
    setIsAirbnbCheckOpen: React.Dispatch<React.SetStateAction<boolean>>;
    setIsChargesOpen: React.Dispatch<React.SetStateAction<boolean>>;
    setIsMiscOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isRatesOpen: boolean;
    setIsRatesOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isStaffingOpen: boolean;
    isUrgentActionOpen: boolean;
    setIsUrgentActionOpen: React.Dispatch<React.SetStateAction<boolean>>;
    isAskTiMagOpen: boolean;
    setIsAskTiMagOpen: React.Dispatch<React.SetStateAction<boolean>>;
    setIsStaffingOpen: React.Dispatch<React.SetStateAction<boolean>>;
    staffingOnHours: boolean;
    setStaffingOnHours: React.Dispatch<React.SetStateAction<boolean>>;
    rowsPerPage: number;
    rowHeight: number;
    setRowHeight: (n: number) => void;
  };
  const {
    showAddPane,
    setShowAddPane,
    guestErrorMessage,
    setGuestErrorMessage,
    isEditRoomOpen,
    setIsEditRoomOpen,
    isManageGuestOpen,
    setIsManageGuestOpen,
    isCleanersOpen,
    setIsCleanersOpen,
    isMiscOpen,
    setIsMiscOpen,
    isChargesOpen,
    setIsChargesOpen,
    isAirbnbCheckOpen,
    setIsAirbnbCheckOpen,
    isRatesOpen,
    setIsRatesOpen,
    isStaffingOpen,
    staffingOnHours,
    setStaffingOnHours,
    isUrgentActionOpen,
    setIsUrgentActionOpen,
    isAskTiMagOpen,
    setIsAskTiMagOpen,
    setIsStaffingOpen,
    rowsPerPage,
    rowHeight,
    setRowHeight,
  } = addPaneContext;

  const { currentGuest, setCurrentGuest, currentAirBnBGuest, setCurrentAirBnBGuest } =
    useContext(GuestModeContext)!;

  // Contact-info sheet — a draggable bottom sheet the host can pull up when they
  // want the property/license details and minimize away when they don't, so it
  // never eats calendar space (esp. the short lane-packed guest-filter view).
  const { isFooterVisible, phone, contactEmail, licenseNumber } = useContext(FooterContext)!;
  // Sheet height model:
  //   "auto"           → open, fits its content exactly (CSS-sized, no measuring)
  //   CONTACT_HANDLE_H → minimized to just the grip
  //   any number       → a height the host dragged it to
  const [contactH, setContactH] = useState<number | "auto">(CONTACT_HANDLE_H);
  const [contactDragging, setContactDragging] = useState(false);
  // Last-minute prices as the To Do reads them, so an open night on the
  // calendar shows the deal price TiBook shows, without a second fetch.
  const [deals, setDeals] = useState<Map<string, Deal>>(new Map());
  // A price the host sets from a tapped day shows at once, and the To Do reads
  // its list again (dealsKey), so its "Last-minute" row and the calendar agree.
  const [dealsKey, setDealsKey] = useState(0);
  const onDealChange = useCallback((roomId: string, night: string, deal: Deal | null) => {
    setDeals((prev) => {
      const next = new Map(prev);
      const k = dealKey(roomId, night);
      if (deal) next.set(k, deal);
      else next.delete(k);
      return next;
    });
    setDealsKey((n) => n + 1);
  }, []);
  const contactSheetRef = useRef<HTMLDivElement | null>(null);
  // The sheet element itself, as state: it mounts only once the contact
  // details load, and measuring has to start the moment it exists.
  const [contactSheetEl, setContactSheetEl] = useState<HTMLDivElement | null>(null);
  // Stable, so React calls it only when the sheet mounts or unmounts — an
  // inline function is detached and re-attached on every render.
  const contactSheetCallbackRef = useCallback((node: HTMLDivElement | null) => {
    contactSheetRef.current = node;
    setContactSheetEl(node);
  }, []);
  const contactDragRef = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const isContactOpen = contactH !== CONTACT_HANDLE_H;
  const onContactDragStart = (e: React.PointerEvent) => {
    // Seed from the current rendered pixel height so dragging from "auto" is smooth.
    const cur = contactSheetRef.current?.offsetHeight ?? CONTACT_OPEN_H;
    contactDragRef.current = { y: e.clientY, h: cur, moved: false };
    setContactDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onContactDragMove = (e: React.PointerEvent) => {
    const d = contactDragRef.current;
    if (!d) return;
    const dy = d.y - e.clientY; // drag up ⇒ taller
    if (Math.abs(dy) > 3) d.moved = true;
    // Let it climb almost to the top of the screen — cap at 92% of the viewport.
    const maxH = Math.max(CONTACT_MAX_H, window.innerHeight * 0.92);
    setContactH(Math.min(maxH, Math.max(CONTACT_HANDLE_H, d.h + dy)));
  };
  const onContactDragEnd = () => {
    const d = contactDragRef.current;
    contactDragRef.current = null;
    setContactDragging(false);
    // A tap (no real drag) toggles between minimized and auto-fit open.
    if (d && !d.moved) setContactH((h) => (h === CONTACT_HANDLE_H ? "auto" : CONTACT_HANDLE_H));
  };
  // Show Contact Info → auto-open (fits content); hide → minimize. But not on
  // load: the setting starts ON every visit, so this opened the sheet over the
  // bottom of the calendar every time TiMag was opened (host, 2026-11-04: it
  // "is always maximized and covers up the calendar"). It starts as its grip
  // now, and opens when the host taps or pulls it, or turns it back on.
  // Compared with the last value rather than skipping the first run: StrictMode
  // runs effects twice on mount, and a run-once flag opened it on the second.
  const contactSettingWas = useRef(isFooterVisible);
  useEffect(() => {
    if (contactSettingWas.current === isFooterVisible) return;
    contactSettingWas.current = isFooterVisible;
    setContactH(isFooterVisible ? "auto" : CONTACT_HANDLE_H);
  }, [isFooterVisible]);
  // The sheet's real height on screen, so the calendar column can end just
  // above it. Measured, not taken from contactH: "auto" is sized by its
  // content, and the height animates. The holiday line under the calendar was
  // hidden behind the open sheet (host, 2026-11-03: "the holiday banner should
  // raised up avoiding being overlapped").
  const [contactPx, setContactPx] = useState(CONTACT_HANDLE_H);
  // Keyed on the ELEMENT. It was keyed on isFooterVisible and contactH, and on
  // first load both settle before the contact details arrive and the sheet
  // mounts — so nothing was measured, the sheet opened over the holiday line,
  // and it stayed hidden until the host touched the sheet (2026-11-03).
  useEffect(() => {
    const el = contactSheetEl;
    if (!el) return;
    const ro = new ResizeObserver(() => setContactPx(el.offsetHeight));
    ro.observe(el);
    setContactPx(el.offsetHeight);
    return () => ro.disconnect();
  }, [contactSheetEl]);

  // ── Local UI state ────────────────────────────────────────────────────────
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  // Bookings whose dates still need blocking on Airbnb — shown as a toast
  const [blockReminders, setBlockReminders] = useState<
    { room: string; start: string; end: string }[]
  >([]);
  const [currentBookings, setCurrentBookings] = useState<bookingType[] | null>();
  const [selectedRoomName, setSelectedRoomName] = useState<string | null>(null);
  const [gapsMode, setGapsMode] = useState(false);
  // Reserved lens: the same calendar, with everything that is actually paid for
  // pushed into the background so the unpaid holds are all that stands out.
  const [reservedMode, setReservedMode] = useState(false);
  // Calendar view mode: same bars and geometry, but each stay is labelled with
  // the cleaner who turns that room over instead of the guest staying in it.
  const [cleanMode, setCleanMode] = useState(false);
  const [cleaningAssignments, setCleaningAssignments] = useState<CleaningAssignmentType[]>([]);
  // Date whose cleaning sheet is open (yyyy-MM-dd), from tapping a day in Clean mode
  const [cleanDayKey, setCleanDayKey] = useState<string | null>(null);
  // One refresh signal for every nav badge, so none of them needs a page reload.
  // Bumps whenever a panel that can change a count opens or closes, and again on
  // the 30s poll — so a change made by a cohost on another device lands too.
  // Some counts can't be derived from monthMap alone: completed to-dos live in
  // localStorage, and the wish list is its own fetch.
  const [badgeTick, setBadgeTick] = useState(0);
  // Which requests there are and where each stands, so the To Do reads its
  // open ones again only when one arrived or was answered.
  const [requestsKey, setRequestsKey] = useState("");
  useEffect(() => {
    setBadgeTick((t) => t + 1);
  }, [
    isTodoModalOpen,
    isCleanersOpen,
    isMiscOpen,
    isRequestManagerOpen,
    isAvailabilitiesModalOpen,
  ]);
  // Set only when the Cleaners modal is opened with a destination in mind (the
  // day sheet's Change button wants Plan); cleared on close so the next open
  // goes back to choosing for itself.
  const [cleanersInitialTab, setCleanersInitialTab] = useState<"upcoming" | "pay" | "week" | undefined>(undefined);
  // A week of cleaning asked of TT ("Henry next week"): which week the Clean
  // window opens on, and whose rows, if a cleaner was named.
  const [cleanersWeek, setCleanersWeek] = useState<{ offset: 0 | 1; cleanerId?: string } | undefined>(undefined);
  // The house's staff and cleaners, for the search box, and the one it was
  // asked to open a window on. Loaded here because the search lives in the
  // calendar's header, while Staffing and Clean each load their own people
  // only once they are open. Refetched when either closes: a name, a phone or
  // a new hire changed in there should be findable straight away.
  const [workers, setWorkers] = useState<SearchWorker[]>([]);
  const [staffingFocus, setStaffingFocus] = useState<string | undefined>(undefined);
  const [cleanerFocus, setCleanerFocus] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!hostId || !token || isStaffingOpen || isCleanersOpen) return;
    const todayKey = format(startOfToday(), "yyyy-MM-dd");
    // Either list failing leaves the other searchable.
    Promise.all([
      fetchStaff(hostId, token).catch(() => []),
      fetchCleaners(hostId, token).catch(() => []),
    ]).then(([staff, cleaners]) => setWorkers(workersForSearch(staff, cleaners, todayKey)));
  }, [hostId, token, isStaffingOpen, isCleanersOpen]);
  const [editingRoomId, setEditingRoomId] = useState<string>("");
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [scrollToTodayTrigger, setScrollToTodayTrigger] = useState(0);
  const [todayInView, setTodayInView] = useState(true);
  // The calendar page (a day on it) the host was reading. Held HERE, not in the
  // grid: isCalendarLoading unmounts the grid on every booking change, so a ref
  // down there dies with it and the week is thrown away.
  const [calendarAnchorDate, setCalendarAnchorDate] = useState<string | null>(null);
  // Which guest filter the calendar has already jumped to a stay for. Here for
  // the same reason as the anchor above: the calendar is unmounted on every
  // booking change, and a memory that dies with it makes the jump repeat.
  const [revealedFilterKey, setRevealedFilterKey] = useState<string | null>(null);
  // How many mornings past today the cleaning Plan forecasts, host-tunable from
  // the Plan tab. It lives HERE rather than inside the modal because the Clean
  // button's "unassigned" badge counts from the same forecast: owned by the
  // modal, the badge would go on counting a different window than the tab shows.
  // Clamped rather than trusted; a bad stored value would otherwise either empty
  // the tab or walk the whole month map.
  //
  // Saved with the HOST, not the phone. It was per device (localStorage, like
  // the calendar's row settings), and that split the house in two: Anh-Tuan
  // stretched his plan to 13 days and assigned cleaners out there, and Cindy's
  // phone went on showing 9 — the assignments were on the server, the window
  // to see them was not. localStorage stays as the value to show before the
  // server answers, and the offline fallback.
  const clampPlanDays = (n: number) => Math.min(PLAN_DAYS_MAX, Math.max(1, n));
  const [planDays, setPlanDaysState] = useState<number>(() => {
    if (cleaningPlanDays != null) return clampPlanDays(cleaningPlanDays);
    const v = parseInt(localStorage.getItem("cleanPlanDays") || String(CLEANING_FORECAST_DAYS), 10);
    return Number.isFinite(v) ? clampPlanDays(v) : CLEANING_FORECAST_DAYS;
  });
  // The save trails the taps by a moment: - - + is one write, not three racing
  // PUTs whose replies could land out of order and leave the server on a
  // count nobody chose.
  const planDaysSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Every phone re-reads the saved window when the Clean modal opens, so a
  // change made on one phone is on the other the next time it looks — without
  // anyone reloading the app. The login fetch alone left an open app stale.
  useEffect(() => {
    if (!isCleanersOpen || !hostId || !token) return;
    fetchHost(hostId, token)
      .then((h) => {
        // A tap made while this was in flight wins: the server is about to be
        // told the new count, so its old one must not undo the tap.
        if (planDaysSaveTimer.current) return;
        if (typeof h?.cleaningPlanDays === "number") {
          const clamped = clampPlanDays(h.cleaningPlanDays);
          setPlanDaysState(clamped);
          localStorage.setItem("cleanPlanDays", String(clamped));
        }
      })
      .catch(() => {}); // keep what we have; the tab still works from the last-known window
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCleanersOpen, hostId, token]);
  const setPlanDays = (n: number) => {
    const clamped = clampPlanDays(n);
    setPlanDaysState(clamped);
    localStorage.setItem("cleanPlanDays", String(clamped));
    if (!hostId || !token) return;
    if (planDaysSaveTimer.current) clearTimeout(planDaysSaveTimer.current);
    planDaysSaveTimer.current = setTimeout(() => {
      planDaysSaveTimer.current = null;
      updateCleanPlanDays(hostId, clamped, token).catch((err) =>
        console.error("Could not save the cleaning Plan window:", err),
      );
    }, 600);
  };
  const [pendingAcceptRequestIds, setPendingAcceptRequestIds] = useState<string[]>([]);
  const [acceptCompletedTick, setAcceptCompletedTick] = useState(0);
  const [bookingPrefills, setBookingPrefills] = useState<Array<{
    guestId: string | null;
    roomId: string;
    date: Date;
    duration: number;
    numberOfGuests: number;
  }> | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(startOfToday());
  const [selectedRoom, setSelectedRoom] = useState<roomType>();
  const [selectedBooking, setSelectedBooking] = useState<bookingType | null>(null);
  // One or many stays queued for the unbook confirmation (single card action or
  // the whole hold-bar selection).
  const [unbookBookings, setUnbookBookings] = useState<bookingType[] | null>(null);
  const [selectedModifyBooking, setSelectedModifyBooking] = useState<bookingType | null>(null);
  const [paidDates, setPaidDates] = useState<Date[]>([]);
  // Guest mode: soft-hold dates double-tapped for batch confirm-to-firm
  const [holdDates, setHoldDates] = useState<Date[]>([]);
  const [isConfirmingHolds, setIsConfirmingHolds] = useState(false);
  const [confirmHoldsError, setConfirmHoldsError] = useState("");
  // Drag offset of the floating confirm bar (movable so panels can't trap it)
  const [holdBarOffset, setHoldBarOffset] = useState({ x: 0, y: 0 });

  // ── Data & sync hook ──────────────────────────────────────────────────────
  const {
    days,
    setDays,
    rooms,
    setRooms,
    guests,
    setGuests,
    isCalendarLoading,
    setIsCalendarLoading,
    calendarErrorMessage,
    monthMap,
    blockedAirBnBDates,
    onAirbnbPriceUpdate,
    onFeesUpdate,
    onSpecialRequestUpdate,
    airBnBBookingCount,
    guestBookingCount,
    syncStatus,
  } = useCalendarData({
    calendarId,
    hostId,
    token: token as string,
    airbnbsync,
    shouldCallOnSync,
    setShouldCallOnSync,
  });

  // Reminders already texted, shared across the account so the badge does not
  // count work a cohost has done. See util/reminderOperations.
  const [sentReminderIds, setSentReminderIds] = useState<string[]>([]);
  useEffect(() => {
    if (!hostId || !token) return;
    let live = true;
    const load = () =>
      fetchSentReminders(hostId, token)
        .then((rows) => { if (live) setSentReminderIds(rows.map((r) => r.taskId)); })
        .catch(() => {});
    load();
    // The badge has to move when the OTHER phone ticks something, so refresh on
    // return-to-foreground rather than only on mount.
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", load);
    };
  }, [hostId, token, badgeTick]);

  const { occupancy, profit } = useCalendarStats({
    monthMap,
    days,
    rooms,
    currentMonth,
    selectedRoomName,
    blockedAirBnBDates,
    setAirbnbPendingCount,
    setAvailableNightsCount,
    setTodoCleanCount,
    refreshKey: badgeTick,
    sentReminderIds,
  });

  // Guest charges landing in the month on screen. useCalendarStats works from
  // monthMap alone, and a charge has no stay and so no place in monthMap — the
  // header would report a month's money while leaving out a fee earned in it.
  // badgeTick brings it back after one is added or marked in the Charges modal.
  //
  // Kept with the month it was counted for. The header used to show the total
  // without charges at load and only add them about a minute later (host,
  // 2026-11-29): a failed fetch here set the charges to 0 and nothing asked
  // again until the 30s poll, sometimes two polls later. Now a failure keeps
  // the last good figure and asks again in a few seconds, a stale answer for
  // a month no longer on screen is dropped, and until this month's charges are
  // known the header holds its total rather than show one that is too low.
  const [monthCharges, setMonthCharges] = useState<{ month: string; total: number } | null>(null);
  const [chargeRetry, setChargeRetry] = useState(0);
  const chargeMonthKey = format(currentMonth, "yyyy-MM");
  useEffect(() => {
    if (!hostId || !token) return;
    let stale = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    fetchCharges(hostId, token)
      .then((items) => {
        if (stale) return;
        setMonthCharges({
          month: chargeMonthKey,
          total: items
            .filter((c) => isChargeInMonth(c, chargeMonthKey))
            .reduce((sum, c) => sum + c.amount, 0),
        });
      })
      .catch(() => {
        if (!stale) retryTimer = setTimeout(() => setChargeRetry((n) => n + 1), 3000);
      });
    return () => {
      stale = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [hostId, token, chargeMonthKey, badgeTick, isChargesOpen, chargeRetry]);
  const chargesReady = monthCharges?.month === chargeMonthKey;
  // Something in To Do changed the calendar or the money: a paid stay, or a
  // cancelled one and its fee. The tick reads the charges again now rather than
  // at the next poll, so the fee is in the total when the host looks up.
  const refreshAfterToDo = () => {
    setIsCalendarLoading(true);
    setBadgeTick((t) => t + 1);
  };
  const monthChargeTotal = chargesReady ? monthCharges.total : 0;

  // Cleaner labels for the calendar. Only fetched while Clean mode is on, and
  // only around the month in view — the calendar browses 24 months back, and
  // pulling every assignment to label one screen would be wasteful.
  useEffect(() => {
    if (!cleanMode || !hostId || !token) return;
    const start = format(addDays(startOfMonth(currentMonth), -7), "yyyy-MM-dd");
    const end = format(addDays(endOfMonth(currentMonth), 7), "yyyy-MM-dd");
    fetchAssignments(hostId, start, end, token)
      .then(setCleaningAssignments)
      .catch(() => setCleaningAssignments([]));
  }, [cleanMode, hostId, token, currentMonth]);

  // "Who turns this room over after this stay" — keyed by room + the CHECKOUT
  // MORNING, which is the night after the stay's last night. That is the date
  // assignments are stored against.
  // Holds the whole cleaner, not just a name — the calendar draws their avatar
  // beside the label, and that needs photo/character to resolve.
  const cleanerByRoomMorning = useMemo(() => {
    const m = new Map<string, CleanerType>();
    cleaningAssignments.forEach((a) => {
      if (a.room && a.cleaner) m.set(`${a.room.id}|${a.date}`, a.cleaner);
    });
    return m;
  }, [cleaningAssignments]);

  // The Plan reaches past the host's own window on its own when a night beyond
  // it is already sold out — every room turning over on a morning the tab was
  // not showing, so nobody had a cleaner arranged for it. `planReach` is the
  // furthest such night, or null when the host's count already covers it; the
  // window the tab AND the badge use is the wider of the two.
  const planReach = useMemo(
    () => getFullyBookedReach(monthMap, rooms, planDays + 1, PLAN_DAYS_MAX),
    [monthMap, rooms, planDays],
  );
  const effectivePlanDays = planReach ?? planDays;

  // Clean button badges, refetched when the Clean modal opens/closes:
  //  • cleanTodoCount       = finished cleanings (<= today) still needing hours
  //                           logged (per cleaner-day, matches Clean → Hours)
  //  • cleanUnassignedCount = upcoming forecast cleanings (the Plan tab's own
  //                           window, planDays) with no cleaner assigned yet
  //                           (matches Clean → Plan "Unassigned")
  useEffect(() => {
    if (!hostId || !token) return;
    const monthStart = `${format(startOfToday(), "yyyy-MM")}-01`;
    const todayStr = format(startOfToday(), "yyyy-MM-dd");
    const end = format(addDays(startOfToday(), effectivePlanDays), "yyyy-MM-dd");
    // Shared with Clean → Hours and the calendar's day sheet, so the badge
    // counts the same cleaner-days those show rather than orphaned ones.
    const isStale = (roomId: string, morningKey: string) =>
      isStaleCleaning(monthMap, roomId, morningKey);
    fetchAssignments(hostId, monthStart, end, token)
      .then((assigns) => {
        const days = new Set<string>();
        assigns.forEach((a) => {
          if (
            a.date <= todayStr &&
            a.hours == null &&
            a.cleaner &&
            a.room &&
            !isStale(a.room.id, a.date)
          )
            days.add(`${a.cleaner.id}|${a.date}`);
        });
        setCleanTodoCount(days.size);

        let unassigned = 0;
        getCleaningForecast(monthMap, effectivePlanDays).forEach((day) =>
          day.entries.forEach((e) => {
            const has = assigns.some(
              (a) =>
                a.date === day.morningKey &&
                a.room?.id === e.checkoutBooking.room.id &&
                a.cleaner,
            );
            if (!has) unassigned++;
          }),
        );
        setCleanUnassignedCount(unassigned);
      })
      .catch(() => {
        setCleanTodoCount(0);
        setCleanUnassignedCount(0);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostId, token, isCleanersOpen, monthMap, effectivePlanDays]);

  // Hours submitted from TiWork and not yet ruled on — the Staffing badge.
  // Refetched when the panel opens AND when it closes, so approving the last
  // one clears the badge without a reload. Asked of the server with the status
  // filter rather than counted client-side: the badge should not depend on the
  // panel having been opened once to populate a list.
  useEffect(() => {
    if (!hostId || !token) return;
    fetchWorkEntries(hostId, token, "submitted")
      .then((entries) => setStaffPendingCount(entries.length))
      .catch(() => setStaffPendingCount(0));
  }, [hostId, token, isStaffingOpen, setStaffPendingCount]);

  // ── Messaging hook ────────────────────────────────────────────────────────
  const {
    icsModal,
    setIcsModal,
    getCurrentGuestBill,
    handleBookingConfirmation,
    handleHoldConfirmation,
    handleHoldConfirmationForStays,
    buildConfirmationForBookings,
    handleSendCalEvents,
    calEventsHint,
  } = useMessaging({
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
  });

  const [pricingEditOnOpen, setPricingEditOnOpen] = useState(false);

  const onPricingEdit = (booking: bookingType) => {
    setPricingEditOnOpen(true);
    setSelectedBooking(booking);
  };

  // The guest's answer to "when will you send payment?" on a held stay. Written
  // across every night of the stay by the resolver, so the calendar is refreshed
  // from what comes back rather than patched in place.
  const onExpectedPayDateChange = async (booking: bookingType, date: string) => {
    try {
      const updatedDays = await updateBookingExpectedPayDate(
        { id: booking.id, expectedPayDate: date },
        token as string,
      );
      // CloudFront answers an unknown /api/* path with index.html and a 200, so
      // a route that is not deployed yet arrives looking like success — and
      // feeding that HTML to onDaysUpdate would wipe the calendar rather than
      // fail ([[project-cloudfront-masks-api-errors]]).
      if (!Array.isArray(updatedDays)) throw new Error("Pay date was not saved");
      onDaysUpdate(updatedDays);
      // onDaysUpdate refreshes `days` (and so monthMap), but the open card list
      // renders from `currentBookings` — a SNAPSHOT taken when the day was
      // opened. Without this the date field stayed blank until the card was
      // closed and reopened, which read as the save having failed.
      //
      // Patched by stay identity (guest + room + start night) rather than by
      // re-reading a day: the whole stay carries one promise, and matching this
      // way needs no date-key arithmetic to get right.
      setCurrentBookings((prev) =>
        prev
          ? prev.map((b) =>
              b.room?.id === booking.room?.id &&
              b.guest?.id === booking.guest?.id &&
              b.startDate === booking.startDate
                ? { ...b, expectedPayDate: date }
                : b,
            )
          : prev,
      );
    } catch (err) {
      console.error("Error saving expected pay date:", err);
    }
  };

  // Filtering from the header rather than from a booking card.
  //
  // The calendar is also moved to the month of their next stay. Filtering and
  // then landing on a month they are not in reads as "this guest has nothing" —
  // which is exactly the wrong answer when the whole point was to go and look at
  // their stays.
  const onGuestFilter = (guestId: string | null) => {
    filterJustSet.current = guestId;
    setCurrentGuest(guestId);
    // A house guest and an AirBnB guest are one choice: picking a guest, or
    // "Everyone" (null), drops whichever AirBnB guest was filtered. Everyone
    // used to leave an AirBnB filter standing, which did not matter while the
    // header had no way to set one.
    setCurrentAirBnBGuest(null);
    if (!guestId) return;

    const todayKey = format(startOfToday(), "yyyy-MM-dd");
    let next: string | null = null;
    let last: string | null = null;
    monthMap.forEach((day, dateKey) => {
      if (!day.bookings.some((b) => b.guest?.id === guestId && b.room)) return;
      if (dateKey >= todayKey) {
        if (!next || dateKey < next) next = dateKey;
      } else if (!last || dateKey > last) last = dateKey;
    });
    // Their next stay if they have one, otherwise their most recent — a guest
    // with only past stays should still land somewhere they can be seen.
    const target = next ?? last;
    if (target) setCurrentMonth(new Date(target + "T00:00:00"));
  };

  // The same from the header for an AirBnB guest, picked by the name AirBnB
  // gave them. Until 2026-10-02 the only way to filter one was the Filter pill
  // on their booking card — and half the house's guests are AirBnB's.
  const onAirBnBGuestFilter = (alias: string) => {
    filterJustSet.current = alias;
    setCurrentAirBnBGuest(alias);
    setCurrentGuest(null);
    // To the month of their stay, for the same reason as above: landing on a
    // month they are not in reads as "this guest has nothing".
    const row = airbnbGuestList(monthMap, format(startOfToday(), "yyyy-MM-dd")).find((r) => r.alias === alias);
    const target = row?.next ?? row?.last;
    if (target) setCurrentMonth(new Date(target + "T00:00:00"));
  };

  // One of the house's own people, picked in the search. The calendar is left
  // exactly as it is — whoever is filtered stays filtered — and their window
  // opens on them: Staffing for staff, Clean for a cleaner. "Depending on the
  // target, you will display either the calendar or the staffing modal or the
  // cleaner modal" (Anh-Tuan, 2026-10-02).
  const onWorkerPick = (worker: SearchWorker) => {
    if (worker.kind === "cleaner") {
      setCleanerFocus(worker.id);
      // Pay is where a cleaner's own page is: their hours, what is owed, and
      // the payouts.
      setCleanersInitialTab("pay");
      setIsCleanersOpen(true);
    } else {
      setStaffingFocus(worker.id);
      setIsStaffingOpen(true);
    }
  };

  // ── The rest of what TT understands (util/ttIntents) ─────────────────────
  //
  // A day, a screen, a question. Each was a button or a menu item and still
  // is; TT is a second way to the same place, by naming it.

  // A day asked for by name: the calendar goes to its month, brings the day on
  // screen, and opens it — the same as tapping that day, which is what the
  // host would have done once they had paged to it.
  const [jumpDate, setJumpDate] = useState<{ key: string; seq: number } | null>(null);
  // The guest the box filtered a moment ago, when a time was typed beside the
  // name ("Susan Dec"). The calendar jumps to a newly filtered guest's next
  // stay in an effect, which runs AFTER this handler and overrode the month
  // asked for: Anh-Tuan tapped "Susan · December" and was shown Susan's
  // October stay. Marking the filter as already revealed, in the same render,
  // stops that jump, and the host's own choice of month stands.
  const filterJustSet = useRef<string | null>(null);
  const settleFilterJump = () => {
    if (filterJustSet.current) setRevealedFilterKey(filterJustSet.current);
    filterJustSet.current = null;
  };
  const onDateJump = (dateKey: string) => {
    const [y, m, d] = dateKey.split("-").map(Number);
    settleFilterJump();
    setCurrentMonth(new Date(y, m - 1, 1));
    setJumpDate((prev) => ({ key: dateKey, seq: (prev?.seq ?? 0) + 1 }));
    setSelectedDate(new Date(y, m - 1, d));
    setCurrentBookings(monthMap.get(dateKey)?.bookings ?? null);
    setIsMobileModalOpen(true);
  };
  // A month asked for by name — "Dec", or "Susan Dec" once Susan is filtered:
  // the calendar turns to it and brings its first day on screen. No day is
  // opened; the host asked for the month's page, not one night.
  const onMonthJump = (dateKey: string) => {
    const [y, m] = dateKey.split("-").map(Number);
    settleFilterJump();
    setCurrentMonth(new Date(y, m - 1, 1));
    setJumpDate((prev) => ({ key: dateKey, seq: (prev?.seq ?? 0) + 1 }));
  };

  // Five screens have no open-state out here: the two templates live in the
  // profile menu, and the visitors chart, TT questions and guest reviews in
  // the nav bar. Each is a
  // self-contained modal, so TT mounts its own copy rather than reaching into
  // those components for their switches.
  const [ttModal, setTtModal] = useState<"reminderTemplate" | "bookingTemplate" | "visitors" | "ttQuestions" | "reviews" | "alerts" | "statements" | "credits" | null>(null);
  // Guest reviews opened from Ask TT at a place: "reviews:<review id>" opens
  // that review in its edit pop-up, "reviews:house" the House tab with Draft
  // and Publish, "reviews:room:<id>" a room (host, 2026-10-10: "tap there and
  // bring me to edit it" — the review, or the overview).
  const [reviewsAt, setReviewsAt] = useState<string | null>(null);
  // The booking form opened as an AirBnB booking ("add AirBnB booking" in the
  // TT box). Cleared when the form closes, so the next ordinary "Book" does
  // not open with AirBnB ticked.
  const [bookAsAirbnb, setBookAsAirbnb] = useState(false);
  useEffect(() => {
    if (!isModalOpen) setBookAsAirbnb(false);
  }, [isModalOpen]);

  // The start night of a reservation pasted into the booking form, to bring on
  // screen once the form is done.
  //
  // Jumping at the moment of the paste was not enough. Saving the booking
  // flips isCalendarLoading, which unmounts and remounts the grid, and the jump
  // did not survive it: Kain's Dec 30 stay was saved and the calendar came back
  // on Dec 1 (host, 2026-11-18). So the day is remembered here and asked for
  // AGAIN when the form has closed and the calendar has finished reloading —
  // the same jump TT's "Dec 30" makes, on a grid that is mounted and staying.
  const [stayToShow, setStayToShow] = useState<string | null>(null);
  const onStayRead = (dateKey: string) => {
    setStayToShow(dateKey);
    onMonthJump(dateKey);
  };
  useEffect(() => {
    if (!stayToShow || isModalOpen || isCalendarLoading) return;
    onMonthJump(stayToShow);
    // And as the day a remount restores to, in case one more reload follows
    // the close: the grid comes back on the page holding this day.
    setCalendarAnchorDate(stayToShow);
    setStayToShow(null);
  }, [stayToShow, isModalOpen, isCalendarLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScreen = (key: string) => {
    if (key.startsWith("reviews:")) {
      setReviewsAt(key.slice("reviews:".length));
      setTtModal("reviews");
      return;
    }
    const open: Record<string, () => void> = {
      book: () => setIsModalOpen(true),
      "book:airbnb": () => {
        setBookAsAirbnb(true);
        setIsModalOpen(true);
      },
      guests: () => setIsManageGuestOpen(true),
      // A blank prefill is the add form — the one a booking request opens.
      "guests:add": () => openGuestPrefill({ name: "", phone: "" }),
      requests: () => setIsRequestManagerOpen(true),
      messages: () => setIsGuestInboxOpen(true),
      blockAirbnb: () => setIsBlockAirBnBModalOpen(true),
      checkAirbnb: () => setIsAirbnbCheckOpen(true),
      blockRooms: () => setIsBlockRoomsModalOpen(true),
      todo: () => setIsTodoModalOpen(true),
      clean: () => setIsCleanersOpen(true),
      urgent: () => setIsUrgentActionOpen(true),
      staffing: () => setIsStaffingOpen(true),
      stats: () => setIsAvailabilitiesModalOpen(true),
      misc: () => setIsMiscOpen(true),
      charges: () => setIsChargesOpen(true),
      statements: () => setTtModal("statements"),
      credits: () => setTtModal("credits"),
      rates: () => setIsRatesOpen(true),
      assistant: () => setIsAskTiMagOpen(true),
      reminderTemplate: () => setTtModal("reminderTemplate"),
      bookingTemplate: () => setTtModal("bookingTemplate"),
      visitors: () => setTtModal("visitors"),
      ttQuestions: () => setTtModal("ttQuestions"),
      reviews: () => setTtModal("reviews"),
      alerts: () => setTtModal("alerts"),
    };
    open[key]?.();
  };

  // A question, handed to the assistant with the words already typed, so the
  // host is not asked to type them twice.
  // A week of cleaning, this one or next, for everyone or for one cleaner:
  // Clean opens on its Week tab, which is where the week is arranged. Asked
  // of the model it took nine seconds and a tool call; here it is instant,
  // and the rooms nobody is on are already amber on the same screen.
  const onWeek = (offset: 0 | 1, cleanerId?: string) => {
    setCleanersWeek({ offset, cleanerId });
    setCleanersInitialTab("week");
    setIsCleanersOpen(true);
  };
  const [ttQuestion, setTtQuestion] = useState<string | undefined>(undefined);
  const onAsk = (question: string) => {
    setTtQuestion(question);
    setIsAskTiMagOpen(true);
  };

  const shiftDate = (delta: number) => {
    const newDate = addDays(selectedDate, delta);
    setSelectedDate(newDate);
    setCurrentBookings(monthMap.get(newDate.toISOString().split("T")[0])?.bookings ?? null);
  };

  // ── Booking request count + alert sound ────────────────────────────────
  const prevPendingCountRef = useRef<number | null>(null);
  // When the other badges were last asked to refresh. Set to the first poll's
  // time, since each badge already loads itself on mount.
  const lastBadgeBumpRef = useRef(0);
  const playAlert = () => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.4);
    } catch { /* AudioContext not available */ }
  };
  useEffect(() => {
    if (!token) return;
    const fetchCount = () => {
      fetchBookingRequestsByHost(hostId, token)
        .then((reqs: { id: string; status: string }[]) => {
          setRequestsKey((reqs ?? []).map((r) => `${r.id}${r.status}`).join());
          const count = (reqs ?? []).filter((r) => r.status === "pending").length;
          if (prevPendingCountRef.current !== null && count > prevPendingCountRef.current) {
            playAlert();
          }
          prevPendingCountRef.current = count;
          setBookingRequestPendingCount(count);
        })
        .catch(() => setBookingRequestPendingCount(0));
      // Guests asking to move or cancel a stay. They reach the inbox as a
      // message too, but a message reads as a question, and these are jobs
      // with money in them (the refund) that stay open until the host marks
      // them done or declined on the Changes tab (host, 2026-12-09). A staff
      // login is refused by that route — no count, never an error.
      fetchHostStayChanges(token)
        .then((rows) => setStayChangePendingCount(rows.filter((r) => r.status === "pending").length))
        .catch(() => setStayChangePendingCount(0));
    };
    // Requests are asked for every 10 s while TiMag is on screen, at once when
    // it comes back to the front, and every 30 s in a background tab (so the
    // alert still sounds at a desk). This used to be a flat 30 s timer with no
    // check on return: a phone freezes timers off screen, so the host opened
    // TiMag and saw the old count for up to half a minute (host, 2026-12-13).
    // See util/livePoll.
    //
    // The same loop drives every other badge, so one timer keeps them all
    // honest rather than each growing its own poll — but the rest only move
    // every ~30 s as before. Ten-second polling of expenses, wish lists and
    // the inbox would triple the load to tell the host nothing new; requests
    // are the one where a guest is waiting for an answer.
    if (lastBadgeBumpRef.current === 0) lastBadgeBumpRef.current = Date.now();
    const stop = startLivePoll(() => {
      fetchCount();
      const now = Date.now();
      if (now - lastBadgeBumpRef.current >= 25_000) {
        lastBadgeBumpRef.current = now;
        setBadgeTick((t) => t + 1);
      }
    }, { visibleMs: 10_000, hiddenMs: 30_000 });
    return stop;
  }, [hostId, token, isRequestManagerOpen, acceptCompletedTick, setBookingRequestPendingCount, setStayChangePendingCount]);

  // How many house expenses are logged for the month in view — a COUNT of
  // items, not their total: a badge showing dollars would read as money owed,
  // and the amount already has a home in Stats.
  useEffect(() => {
    if (!hostId || !token) return;
    const monthKey = format(currentMonth, "yyyy-MM");
    fetchMiscExpenses(hostId, token)
      .then((items) => setMiscCount(items.filter((e) => isExpenseInMonth(e, monthKey)).length))
      .catch(() => setMiscCount(0));
  }, [hostId, token, currentMonth, setMiscCount, badgeTick]);

  useEffect(() => {
    if (!token) return;
    getHostWishLists(hostId, token)
      .then((entries) => setWishListAvailableCount(entries.filter((e) => e.dates.length > 0).length))
      .catch(() => setWishListAvailableCount(0));
  }, [hostId, token, setWishListAvailableCount, badgeTick]);

  // Guests waiting on a reply. On the shared badge tick like the rest, and
  // recounted when the inbox closes so reading a thread drops the badge
  // straight away instead of on the next tick.
  useEffect(() => {
    if (!token) return;
    fetchHostThreads(hostId, token)
      .then((rows) =>
        setGuestMessageUnreadCount(
          (rows ?? []).reduce((sum, t) => sum + (t.unreadForHost || 0), 0),
        ),
      )
      .catch(() => setGuestMessageUnreadCount(0));
  }, [hostId, token, setGuestMessageUnreadCount, badgeTick, isGuestInboxOpen]);

  useEffect(() => {
    if (isTodoModalOpen) {
      setCurrentMonth(new Date());
      setScrollToTodayTrigger((t) => t + 1);
    }
  }, [isTodoModalOpen]);

  // A booking request from somebody not in the guest list yet: "+ Add" opens
  // the guest form with what they typed already in it. Creating the record
  // silently behind the button looked like nothing had happened, and gave the
  // host no chance to fix a name or a mistyped digit before it was saved.
  const [guestPrefill, setGuestPrefill] = useState<{ name: string; phone: string } | null>(null);
  // The guest gets created before their rates are posted, so a rate that fails
  // leaves a real person already saved with the Add button still live. Pressing
  // it again must not make a second copy — this remembers who exists and sends
  // the retry straight back to the rates.
  const createdGuestIdRef = useRef<string | null>(null);
  const openGuestPrefill = (guest: { name: string; phone: string }) => {
    createdGuestIdRef.current = null;
    setGuestPrefill(guest);
    setIsManageGuestOpen(true);
  };

  // ── CRUD handlers ─────────────────────────────────────────────────────────
  const onAddGuest = (guestObject: { name: string; phone: string }) => {
    createGuest(guestObject, token as string)
      .then((result) => {
        setGuests([...guests, result]);
        setShowAddPane(null);
      })
      .catch((err) => {
        setGuestErrorMessage(err);
        console.error("Error creating guest:", err);
      });
  };

  const onAddRoomFromModal = (
    roomObject: { name: string; price: number; roomCode?: string; color?: string },
    onError: (msg: string) => void,
  ) => {
    createRoom(roomObject, token as string)
      .then((result) => {
        setRooms((prev) => [...prev, result]);
        setIsEditRoomOpen(false);
      })
      .catch((err) => {
        onError(typeof err === "string" ? err : "Failed to create room. Please try again.");
      });
  };

  const onSaveRoom = (room: roomType, onError: (msg: string) => void) => {
    updateRoom(room, token as string)
      .then(() => {
        setRooms((prev) => prev.map((r) => (r.id === room.id ? room : r)));
        setEditingRoomId(room.id);
        setIsEditRoomOpen(false);
        fetchRooms(hostId, token as string)
          .then(setRooms)
          .catch((err) => console.error("Error refreshing rooms after save:", err));
      })
      .catch((err) => {
        onError(typeof err === "string" ? err : "Failed to update room. Please try again.");
      });
  };

  const onDeleteRoom = (roomId: string, onError: (msg: string) => void) => {
    deleteRoom(roomId, token as string)
      .then(() => {
        setRooms((prev) => prev.filter((r) => r.id !== roomId));
        setIsEditRoomOpen(false);
      })
      .catch((err) => {
        onError(typeof err === "string" ? err : "Failed to delete room. Please try again.");
      });
  };

  const onAddGuestFromModal = (
    guestObject: {
      name: string;
      phone: string;
      email?: string;
      notes?: string;
      returning: boolean;
      pricing?: { room: string; price: number }[];
    },
    onError: (msg: string) => void,
    // Given, the form stays open on the saved guest (with its rates) so the
    // host can text them a welcome; absent, it closes as it always has.
    onDone?: (guest: guestType) => void,
  ) => {
    const { pricing = [], ...fields } = guestObject;
    const existingId = createdGuestIdRef.current;
    const guestSaved = existingId
      ? Promise.resolve({ id: existingId })
      : createGuest(fields, token as string).then((created) => {
          createdGuestIdRef.current = created.id;
          setGuests((prev) => [...prev, created]);
          return created;
        });

    guestSaved
      .then(async (created) => {
        // /guest/create takes no rates, so they go on one at a time straight
        // after. Sequential, not Promise.all: every response carries the guest's
        // WHOLE pricing list, so concurrent posts race and whichever lands last
        // wins with a list that is missing the others.
        let result: any = created;
        for (const p of pricing) {
          result = await updateGuestPricing(
            { guest: created.id, room: p.room, price: p.price },
            token as string,
          );
        }
        return result;
      })
      .then((result) => {
        setGuests((prev) =>
          prev.some((g) => g.id === result.id)
            ? prev.map((g) => (g.id === result.id ? { ...g, ...result } : g))
            : [...prev, result],
        );
        createdGuestIdRef.current = null;
        if (onDone) {
          onDone(result as guestType);
          return;
        }
        setIsManageGuestOpen(false);
        setGuestPrefill(null);
      })
      .catch((err) => {
        const msg = typeof err === "string" ? err : "Failed to create guest. Please try again.";
        // Says which half failed. "Failed to create guest" on a guest who is
        // already saved sends the host looking for a record that is right there.
        onError(
          createdGuestIdRef.current
            ? `${msg} ${fields.name} was added — press Add guest again to retry just the rates.`
            : msg,
        );
      });
  };

  const onUpdateGuestFromModal = (guest: guestType, onError: (msg: string) => void) => {
    // Only the rates that actually changed. Posting every room on every save
    // would write a $0 override onto rooms the host never touched, and some
    // guests are on deliberate $0 rates — so a spurious zero is indistinguishable
    // from an intended one after the fact.
    const before = new Map(
      (guests.find((g) => g.id === guest.id)?.pricing ?? []).map((p) => [p.room, p.price]),
    );
    const priceUpdates = (guest.pricing ?? [])
      .filter((p) => before.get(p.room) !== p.price)
      .map((p) => ({ guest: guest.id, room: p.room, price: p.price }));

    Promise.all(priceUpdates.map((u) => updateGuestPricing(u, token as string)))
      .then(() =>
        updateGuest(
          { id: guest.id, name: guest.name, phone: guest.phone, email: guest.email, notes: guest.notes, returning: guest.returning, character: guest.character ?? "" },
          token as string,
        ),
      )
      .then((result) => {
        setGuests((prev) =>
          prev.map((g) =>
            g.id === guest.id ? { ...g, ...result, pricing: guest.pricing ?? g.pricing } : g,
          ),
        );

        // Every booking carries its OWN copy of the guest, fetched with the
        // calendar. Updating the guests list alone leaves those copies behind,
        // so a changed avatar — or a renamed guest — kept showing the old value
        // on the booking cards until the next full reload. Patch the embedded
        // copies here; monthMap is rebuilt from days, so the calendar and the
        // day list both catch up in the same render.
        setDays((prev) =>
          prev.map((d) => ({
            ...d,
            bookings: d.bookings.map((b) =>
              b.guest?.id === guest.id
                ? { ...b, guest: { ...b.guest, ...result, character: guest.character ?? "" } }
                : b,
            ),
          })),
        );

        setIsManageGuestOpen(false);
      })
      .catch((err) => {
        onError(typeof err === "string" ? err : "Failed to update guest. Please try again.");
      });
  };

  const onDeleteGuestFromModal = (guestId: string, onError: (msg: string) => void) => {
    deleteGuest(guestId, token as string)
      .then(() => {
        setGuests((prev) => prev.filter((g) => g.id !== guestId));
        setIsManageGuestOpen(false);
      })
      .catch((err) => {
        onError(typeof err === "string" ? err : "Failed to delete guest. Please try again.");
      });
  };

  const onBookingComplete = (bookedDays: dayType[]) => {
    setDays((prev) => [...prev, ...bookedDays]);
    setIsCalendarLoading(true);
    if (pendingAcceptRequestIds.length > 0) {
      pendingAcceptRequestIds.forEach((id) =>
        updateBookingRequestStatus(id, "confirmed", token as string).catch(() => {}),
      );
      setPendingAcceptRequestIds([]);
      setBookingPrefills(null);
      setAcceptCompletedTick((n) => n + 1);
    }
  };

  const onBooking = (roomName: string, date: Date, duration: number, bookedDays: dayType[]) => {
    if (blockedAirBnBDates && roomName in blockedAirBnBDates) {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const dateRanges = blockedAirBnBDates[
        roomName as keyof typeof blockedAirBnBDates
      ].map((dateRange: { start: string; duration: number }) => {
        const start = toZonedTime(dateRange.start, timeZone);
        const end = addDays(start, dateRange.duration - 1);
        return { start, end };
      });

      const bookingStart = toZonedTime(date.toISOString().split("T")[0], timeZone);
      const bookingEnd = addDays(bookingStart, duration - 1);

      const isBlocked = dateRanges.some(({ start, end }) => {
        if (isWithinInterval(bookingEnd, { start, end }) || isWithinInterval(bookingStart, { start, end })) {
          console.log(
            `${bookingStart.toISOString().split("T")[0]} to ${bookingEnd.toISOString().split("T")[0]} is within ${start.toISOString().split("T")[0]} to ${end.toISOString().split("T")[0]}`,
          );
          return true;
        }
      });

      if (isBlocked) console.log("Dates are blocked on AirBnB Calendar");

      const room = rooms.find((room) => room.id === roomName);
      if (!isBlocked) {
        // In-design toast instead of a browser alert — links to the Block panel
        setBlockReminders((prev) => [
          ...prev,
          {
            room: room?.name ?? "",
            start: date.toISOString().split("T")[0],
            end: bookingEnd.toISOString().split("T")[0],
          },
        ]);
      }
    }

    setDays([...days, ...bookedDays]);
    setIsCalendarLoading(true);
  };

  const onUpdateGuest = (data: {
    id: string;
    alias: string;
    numberOfGuests: number;
    notes?: string;
    earlyCheckin?: boolean;
    earlyCheckinAt?: string;
    lateCheckout?: boolean;
    sofaBed?: boolean;
    specialRequest?: string;
    confirmationCode?: string;
  }) => {
    updateBookingGuest(data, token as string)
      .then((result) => {
        console.log(result);
        setCurrentBookings(null);
        setIsMobileModalOpen(false);
        setIsCalendarLoading(true);
      })
      .catch((err) => console.error("Error updating booked guest:", err));
  };

  const onUnbook = (ids: string[]) => {
    setUnbookBookings(null);
    setHoldDates([]);

    const unbookSequentially = (index: number) => {
      if (index >= ids.length) {
        setCurrentBookings(null);
        setIsMobileModalOpen(false);
        setIsCalendarLoading(true);
        return;
      }

      const id = ids[index];
      updateUnbookGuest(id, token as string)
        .then((result) => {
          console.log(`Successfully unbooked guest with ID: ${id}`, result);
          unbookSequentially(index + 1);
        })
        .catch((err) => {
          console.error(`Error unbooking guest with ID: ${id}`, err);
          unbookSequentially(index + 1);
        });
    };

    unbookSequentially(0);
  };

  const onPricingUpdate = (data: { guest: string; room: string; price: number }[]) => {
    Promise.all(data.map((priceUpdate) => updateGuestPricing(priceUpdate, token as string)))
      .then((results) => {
        console.log("All updates completed:", results);
        setCurrentBookings(null);
        setIsMobileModalOpen(false);
        setIsCalendarLoading(true);
      })
      .catch((err) => console.error("Error updating guest pricing:", err));
  };

  const onDaysUpdate = (updated: dayType[]) =>
    setDays((prev) => {
      const ids = new Set(updated.map((d) => d.id));
      return [...prev.filter((d) => !ids.has(d.id)), ...updated];
    });

  // Distinct stays covered by the double-tapped (amber) dates, split by direction:
  // reserved stays get confirmed to firm, firm stays get downgraded to soft hold.
  // One entry per stay (guest+room+startDate) — actions flip the WHOLE stay.
  const { reservedHoldStays, firmHoldStays, allHoldStays, firmHoldNights } = useMemo(() => {
    const reserved = new Map<string, string>(); // stayKey -> a booking id within the stay
    const firm = new Map<string, string>();
    const all = new Map<string, bookingType>(); // stayKey -> the stay (for batch unbook)
    // The nights PICKED of each firm stay: "→ soft hold" holds those nights
    // only, splitting the stay when they are not all of it (host, 2026-10-10).
    const firmNights = new Map<string, string[]>();
    if (!currentGuest) return { reservedHoldStays: reserved, firmHoldStays: firm, allHoldStays: all, firmHoldNights: firmNights };
    holdDates.forEach((d) => {
      const dateKey = format(d, "yyyy-MM-dd");
      const day = monthMap.get(dateKey);
      day?.bookings.forEach((b) => {
        if (b.guest?.id !== currentGuest || !b.room) return;
        const key = `${b.room.id}|${b.startDate}`;
        if (b.reserved) reserved.set(key, b.id);
        else {
          firm.set(key, b.id);
          firmNights.set(key, [...(firmNights.get(key) ?? []), dateKey]);
        }
        all.set(key, b);
      });
    });
    return { reservedHoldStays: reserved, firmHoldStays: firm, allHoldStays: all, firmHoldNights: firmNights };
  }, [holdDates, monthMap, currentGuest]);
  const firmHoldNightCount = [...firmHoldNights.values()].reduce((n, list) => n + list.length, 0);

  const totalHoldSelection = reservedHoldStays.size + firmHoldStays.size;

  // The nights double-tapped red: what this guest has paid for, as the host
  // marks it. The amount is the same per-night sum the confirmation text
  // carries, so the bar and the message cannot name two different figures.
  //
  // The bar below used to appear for amber picks only. A red pick had no
  // button anywhere on the calendar: the "Send Confirmation" that reads these
  // nights sits in the guest's card palette — single-tap a night, then "⋯" —
  // three taps from the pick, and Anh-Tuan could not find it (2026-09-30).
  // The amber bar is where the eye goes after a pick, so a red pick gets the
  // same bar. The card's row stays, for whoever still reaches it that way.
  const paidPick = useMemo(() => {
    let count = 0;
    let total = 0;
    if (!currentGuest) return { count, total, phone: "" };
    paidDates.forEach((d) => {
      const day = monthMap.get(format(d, "yyyy-MM-dd"));
      const b = day?.bookings.find((x) => x.guest?.id === currentGuest && !x.reserved);
      if (!b) return;
      count += 1;
      total += b.price ?? 0;
    });
    return { count, total, phone: guests.find((g) => g.id === currentGuest)?.phone ?? "" };
  }, [paidDates, monthMap, currentGuest, guests]);

  const runHoldAction = async (stays: Map<string, string>, reserved: boolean) => {
    if (stays.size === 0) return;
    setIsConfirmingHolds(true);
    setConfirmHoldsError("");
    try {
      // Sequential to avoid write races on shared Day docs.
      for (const id of stays.values()) {
        const updatedDays = await updateBookingReserved({ id, reserved }, token as string);
        onDaysUpdate(updatedDays);
      }
      setHoldDates([]);
    } catch (err) {
      // Surface in the bar — console-only errors are invisible on the phone.
      console.error("Error updating holds:", err);
      setConfirmHoldsError(typeof err === "string" ? err : "Update failed. Please try again.");
    }
    setIsConfirmingHolds(false);
  };

  const onConfirmHolds = () => runHoldAction(reservedHoldStays, false);
  // Soft-hold the nights picked. A whole stay picked is held as before; part
  // of one is split off by the server so only those nights are held — picking
  // the 19th and 20th of a long stay used to hold every night of it (host,
  // 2026-10-10).
  const onDowngradeHolds = async () => {
    if (firmHoldStays.size === 0) return;
    setIsConfirmingHolds(true);
    setConfirmHoldsError("");
    const nightsIn = (b: bookingType) =>
      Math.round(
        (Date.parse(`${String(b.endDate).slice(0, 10)}T00:00:00Z`) - Date.parse(`${String(b.startDate).slice(0, 10)}T00:00:00Z`)) /
          86_400_000,
      ) + 1;
    try {
      // Sequential to avoid write races on shared Day docs.
      for (const [key, id] of firmHoldStays) {
        const stay = allHoldStays.get(key);
        const picked = firmHoldNights.get(key) ?? [];
        const updatedDays =
          !stay || picked.length >= nightsIn(stay)
            ? await updateBookingReserved({ id, reserved: true }, token as string)
            : await holdBookingNights({ id, nights: picked }, token as string);
        onDaysUpdate(updatedDays);
      }
      setHoldDates([]);
    } catch (err) {
      console.error("Error holding nights:", err);
      setConfirmHoldsError(typeof err === "string" ? err : "Update failed. Please try again.");
    }
    setIsConfirmingHolds(false);
  };
  // Unbook the whole hold selection — route it through the same confirmation the
  // per-card Unbook uses, which expands each stay to its night ids on Confirm.
  const onUnbookHolds = () => setUnbookBookings([...allHoldStays.values()]);
  // Text the guest about exactly the held stays picked on the calendar. Only the
  // reserved ones: a firm stay in the selection is already paid for and has
  // nothing to be held about.
  const onSendHoldConfirmation = () =>
    handleHoldConfirmationForStays(
      [...reservedHoldStays.keys()]
        .map((key) => allHoldStays.get(key))
        .filter((b): b is bookingType => !!b),
    );

  // The confirm bar is draggable (pointer events) so it can be pulled clear of
  // whatever panel happens to occupy the bottom of the screen.
  const holdBarDragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const holdBarMovedRef = useRef(false);
  const onHoldBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    holdBarDragRef.current = { startX: e.clientX, startY: e.clientY, baseX: holdBarOffset.x, baseY: holdBarOffset.y };
    holdBarMovedRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHoldBarPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = holdBarDragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.abs(dx) + Math.abs(dy) > 6) holdBarMovedRef.current = true;
    setHoldBarOffset({ x: drag.baseX + dx, y: drag.baseY + dy });
  };
  const onHoldBarPointerUp = () => {
    holdBarDragRef.current = null;
  };
  // Suppress the click that follows a drag so releasing over a button doesn't fire it.
  const holdBarClickGuard = (action: () => void) => () => {
    if (holdBarMovedRef.current) return;
    action();
  };

  // Every upcoming AirBnB stay with no payout, whichever month is on screen,
  // plus the viewed month's own gaps — see missingPayoutStays for why the
  // month on screen stopped being the gate.
  const missingProfitBookings = useMemo(
    () =>
      missingPayoutStays(monthMap, format(currentMonth, "yyyy-MM"), format(startOfToday(), "yyyy-MM-dd")),
    [monthMap, currentMonth],
  );

  const [isMissingProfitModalOpen, setIsMissingProfitModalOpen] = useState(false);

  // Opens when the LIST changes, not on every page turn. It used to reopen on
  // each month change, which was right while the list belonged to one month.
  // Now upcoming stays are in it everywhere, so that rule would put the same
  // pop-up back in front of the host on every swipe after he had closed it. A
  // new booking arriving, or paging to a month with gaps of its own, changes
  // the list and opens it; so does opening TiMag.
  const missingProfitKey = missingProfitBookings.map((b) => b.id).join(",");
  useEffect(() => {
    setIsMissingProfitModalOpen(missingProfitKey !== "");
  }, [missingProfitKey]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <div className="col-span-5 bg-gray-100 overflow-hidden sm:col-span-4 flex flex-col">
        {isCalendarLoading ? (
          <div className="flex items-center justify-center h-full">Loading...</div>
        ) : calendarErrorMessage ? (
          <div className="flex items-center justify-center h-full text-red-500">
            {calendarErrorMessage}
          </div>
        ) : (
          <>
            <CalendarNavigator
              currentGuest={
                currentGuest
                  ? (guests.find((guest) => guest.id === currentGuest)?.name as string)
                  : null
              }
              guests={guests}
              currentGuestId={currentGuest}
              onGuestFilter={onGuestFilter}
              onAirBnBGuestFilter={onAirBnBGuestFilter}
              workers={workers}
              onWorkerPick={onWorkerPick}
              hostName={senderName}
              onDateJump={onDateJump}
              onMonthJump={onMonthJump}
              onWeek={onWeek}
              onScreen={onScreen}
              onAsk={onAsk}
              currentAirBnBGuest={currentAirBnBGuest}
              monthMap={monthMap}
              occupancy={occupancy}
              currentMonth={currentMonth}
              paidDates={paidDates}
              profit={{ total: profit.total + monthChargeTotal, airbnb: profit.airbnb }}
              profitPending={!chargesReady}
              rooms={rooms}
              selectedRoomName={selectedRoomName}
              getCurrentGuestBill={getCurrentGuestBill}
              onGoToToday={() => {
                setCurrentMonth(new Date());
                setScrollToTodayTrigger((t) => t + 1);
              }}
              todayInView={todayInView}
              setPaidDates={setPaidDates}
              setSelectedRoomName={setSelectedRoomName}
              gapsMode={gapsMode}
              setGapsMode={setGapsMode}
              reservedMode={reservedMode}
              setReservedMode={setReservedMode}
              cleanMode={cleanMode}
              setCleanMode={setCleanMode}
            />
            <CustomCalendar
              currentGuest={currentGuest}
              currentAirBnBGuest={currentAirBnBGuest}
              currentMonth={currentMonth}
              monthMap={monthMap}
              paidDates={paidDates}
              rooms={rooms}
              selectedRoomName={selectedRoomName}
              setCurrentBookings={setCurrentBookings}
              setCurrentMonth={setCurrentMonth}
              setIsMobileModalOpen={setIsMobileModalOpen}
              setPaidDates={setPaidDates}
              setSelectedDate={setSelectedDate}
              holdDates={holdDates}
              setHoldDates={setHoldDates}
              scrollToTodayTrigger={scrollToTodayTrigger}
              jumpDate={jumpDate}
              deals={deals}
              anchorDate={calendarAnchorDate}
              onAnchorDateChange={setCalendarAnchorDate}
              revealedFilterKey={revealedFilterKey}
              onRevealedFilterKeyChange={setRevealedFilterKey}
              gapsMode={gapsMode}
              cleanMode={cleanMode}
              cleanerByRoomMorning={cleanerByRoomMorning}
              onCleanDayClick={(date) => setCleanDayKey(format(date, "yyyy-MM-dd"))}
              onTodayInViewChange={setTodayInView}
              rowsPerPage={rowsPerPage}
              rowHeight={rowHeight}
              onRowHeightChange={setRowHeight}
              reservedMode={reservedMode}
            />
            {/* Room for the contact sheet, which is pinned over the bottom of the
                screen. As tall as the sheet is right now — its grip when
                minimized, all of it when pulled up — so the calendar and the
                holiday line under it end just above the sheet rather than
                behind it (host, 2026-11-03). Only while the sheet is shown. */}
            {isFooterVisible && (licenseNumber || phone || contactEmail || airbnbName || airbnbAddress) && (
              <div aria-hidden className="shrink-0" style={{ height: contactPx }} />
            )}
            {/* Contact-info sheet — a draggable bottom sheet. Pull the grip up to
                reveal the property/license details, tap or drag it down to minimize
                to a slim handle, so it never covers the calendar unless wanted.
                Fixed overlay (calendar stays compact and untouched). z-40 sits below
                the hold bar (z-[60]) and modals (z-50). */}
            {isFooterVisible && (licenseNumber || phone || contactEmail || airbnbName || airbnbAddress) && (
              <div
                ref={contactSheetCallbackRef}
                className="modal-type fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-300 rounded-t-2xl shadow-[0_-6px_16px_-6px_rgba(0,0,0,0.25)] flex flex-col overflow-hidden"
                style={{
                  height: contactH,
                  maxHeight: "92vh",
                  touchAction: "none",
                  // Animate auto-open / minimize, but track the finger 1:1 while dragging.
                  transition: contactDragging ? "none" : "height 0.28s cubic-bezier(0.4,0,0.2,1)",
                }}
              >
                {/* Drag handle */}
                <div
                  className="flex-shrink-0 flex items-center justify-center h-[30px] cursor-grab active:cursor-grabbing select-none relative"
                  onPointerDown={onContactDragStart}
                  onPointerMove={onContactDragMove}
                  onPointerUp={onContactDragEnd}
                >
                  <span className="h-1.5 w-10 rounded-full bg-gray-300" />
                  <span className="absolute right-3 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                    {isContactOpen ? "Contact ⌄" : "Contact ⌃"}
                  </span>
                </div>
                {/* Info. In auto-open mode the container must size to its content
                    (natural height) so the sheet's height:auto actually grows —
                    flex-1 + basis:0 would collapse it to nothing. Only when the
                    host drags to an explicit pixel height do we let it flex-fill
                    and scroll. */}
                <div
                  className={`${typeof contactH === "number" ? "flex-1 min-h-0" : ""} overflow-y-auto px-4 pb-3`}
                >
                  <p className="text-xs text-center leading-relaxed text-gray-700">
                    {licenseNumber && (
                      <>
                        {airbnbName} is permitted for STR. License# {licenseNumber}
                        {phone || contactEmail || airbnbAddress ? "  |  " : ""}
                      </>
                    )}
                    {phone && (
                      <>
                        {formatPhone(phone)}
                        {contactEmail || airbnbAddress ? "  |  " : ""}
                      </>
                    )}
                    {contactEmail && (
                      <>
                        {contactEmail}
                        {airbnbAddress ? "  |  " : ""}
                      </>
                    )}
                    {airbnbAddress && <>{airbnbAddress.replace("\n", ", ")}</>}
                  </p>
                </div>
              </div>
            )}
            {/* Floating hold bar — appears once dates are double-tapped into the amber
                selection, or the red one (see paidPick). Confirms holds → firm, or
                downgrades firm → hold, per what's selected, and sends the paid
                confirmation for red nights. z-[60] keeps it above the guest contact
                panel (z-50); drag to move. */}
            {(totalHoldSelection > 0 || paidPick.count > 0) && (
              <div
                className="fixed bottom-24 left-1/2 z-[60] flex flex-col items-center gap-1"
                style={{
                  transform: `translate(calc(-50% + ${holdBarOffset.x}px), ${holdBarOffset.y}px)`,
                  touchAction: "none",
                }}
                onPointerDown={onHoldBarPointerDown}
                onPointerMove={onHoldBarPointerMove}
                onPointerUp={onHoldBarPointerUp}
              >
                {/* Two rows: what is selected on top, what you can do with it beneath.
                    One line grew past the width of a phone once "Confirm hold"
                    joined it, and a bar that runs off the screen hides the
                    action at its end. rounded-2xl rather than rounded-full —
                    a pill shape only reads right on a single line. */}
                <div className="flex flex-col gap-1.5 bg-white border border-amber-300 shadow-lg rounded-2xl px-2.5 py-2 cursor-grab active:cursor-grabbing">
                  <div className="flex items-center justify-center gap-2.5">
                  {/* Grip dots — signals the bar is movable */}
                  <span className="text-gray-300 text-sm leading-none select-none">⠿</span>
                  <span className="text-sm font-medium text-amber-700 whitespace-nowrap select-none">
                    {totalHoldSelection > 0 && paidPick.count > 0
                      ? `${totalHoldSelection} held · ${paidPick.count} paid`
                      : totalHoldSelection > 0
                      ? `${totalHoldSelection} selected`
                      : `${paidPick.count} paid ${paidPick.count === 1 ? "night" : "nights"}`}
                  </span>
                  <button
                    type="button"
                    onClick={holdBarClickGuard(() => { setHoldDates([]); setPaidDates([]); setConfirmHoldsError(""); })}
                    className="text-xs text-gray-400 hover:text-gray-600"
                  >
                    Clear
                  </button>
                  </div>

                  {/* The actions, wrapping rather than overflowing */}
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {reservedHoldStays.size > 0 && (
                    <button
                      type="button"
                      onClick={holdBarClickGuard(onConfirmHolds)}
                      disabled={isConfirmingHolds}
                      className="bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold px-3.5 py-1.5 rounded-full disabled:opacity-50 whitespace-nowrap"
                    >
                      {isConfirmingHolds ? "Working…" : `Confirm ${reservedHoldStays.size} as booked`}
                    </button>
                  )}
                  {reservedHoldStays.size > 0 && (
                    <button
                      type="button"
                      onClick={holdBarClickGuard(onSendHoldConfirmation)}
                      disabled={isConfirmingHolds}
                      className="border border-blue-400 text-blue-600 hover:bg-blue-50 text-sm font-semibold px-3.5 py-1.5 rounded-full disabled:opacity-50 whitespace-nowrap"
                    >
                      💬 Confirm hold ({reservedHoldStays.size})
                    </button>
                  )}
                  {firmHoldStays.size > 0 && (
                    <button
                      type="button"
                      onClick={holdBarClickGuard(onDowngradeHolds)}
                      disabled={isConfirmingHolds}
                      className="border border-amber-400 text-amber-600 hover:bg-amber-50 text-sm font-semibold px-3.5 py-1.5 rounded-full disabled:opacity-50 whitespace-nowrap"
                    >
                      {isConfirmingHolds
                        ? "Working…"
                        : `${firmHoldNightCount} night${firmHoldNightCount === 1 ? "" : "s"} → soft hold`}
                    </button>
                  )}
                  {/* The paid confirmation, from the same bar as the hold
                      actions. Same sender as the card's "Send Confirmation",
                      so it is one message with one wording, not two. Emerald:
                      this button is about money that has arrived. */}
                  {paidPick.count > 0 && (
                    <button
                      type="button"
                      onClick={holdBarClickGuard(() => handleBookingConfirmation(paidPick.phone))}
                      disabled={!paidPick.phone}
                      title={paidPick.phone ? undefined : "This guest has no phone number"}
                      className="border border-emerald-500 text-emerald-700 hover:bg-emerald-50 text-sm font-semibold px-3.5 py-1.5 rounded-full disabled:opacity-50 whitespace-nowrap"
                    >
                      💬 Send confirmation · ${paidPick.total.toLocaleString("en-US", { maximumFractionDigits: 2 })}
                    </button>
                  )}
                  {/* Batch unbook the whole hold selection, from the same pill.
                      Only for amber picks: a red pick is a paid night, and
                      "Unbook 0" is not a button anyone should be able to press. */}
                  {totalHoldSelection > 0 && (
                    <button
                      type="button"
                      onClick={holdBarClickGuard(onUnbookHolds)}
                      disabled={isConfirmingHolds}
                      className={`${DANGER_BUTTON} whitespace-nowrap`}
                    >
                      Unbook {totalHoldSelection}
                    </button>
                  )}
                  </div>
                </div>
                {confirmHoldsError && (
                  <span className="bg-white border border-red-200 text-red-500 text-xs rounded-full px-3 py-1 shadow">
                    {confirmHoldsError}
                  </span>
                )}
              </div>
            )}
            {showAddPane === "guest" && (
              <div
                className="modal-type fixed inset-0 bg-gray-800 bg-opacity-50 flex items-center justify-center z-50"
                onClick={() => setShowAddPane(null)}
              >
                <div
                  className="w-full max-w-md bg-white p-4 rounded-lg shadow-lg"
                  onClick={(e) => e.stopPropagation()}
                >
                  <GuestAddPane
                    guestErrorMessage={guestErrorMessage}
                    onAddGuest={(guestData) => {
                      onAddGuest(guestData);
                      setShowAddPane(null);
                    }}
                  />
                </div>
              </div>
            )}
            {selectedModifyBooking && (
              <ModifyBookingModal
                calendarId={calendarId}
                monthMap={monthMap}
                onBooking={onBooking}
                rooms={rooms}
                selectedModifyBooking={selectedModifyBooking}
                setSelectedModifyBooking={setSelectedModifyBooking}
              />
            )}
          </>
        )}
        {isModalOpen && (
          <BookingModal
            calendarId={calendarId}
            guests={guests}
            rooms={rooms}
            monthMap={monthMap}
            guestBookingCount={guestBookingCount}
            selectedDate={selectedDate}
            selectedRoom={selectedRoom}
            showAddPane={showAddPane}
            prefills={bookingPrefills ?? undefined}
            startAirbnb={bookAsAirbnb}
            // The month turns and the day comes on screen, but the day is not
            // OPENED: the booking form is in front, and a day sheet opening
            // under it would be the first thing seen when it closes.
            onStayRead={onStayRead}
            onBooking={onBookingComplete}
            setIsModalOpen={setIsModalOpen}
            setShowAddPane={setShowAddPane}
            buildConfirmationForBookings={buildConfirmationForBookings}
          />
        )}
      </div>

      {/* Desktop side panel */}
      <div className="modal-type hidden bg-white border-l sm:flex sm:flex-col min-h-0">
        {isBlockRoomsModalOpen ? (
          <BlockRoomsModal
            calendarId={calendarId}
            monthMap={monthMap}
            rooms={rooms}
            token={token as string}
            onDaysUpdate={onDaysUpdate}
          />
        ) : isBlockAirBnBModalOpen ? (
          <BlockAirBnBModal
            monthMap={monthMap}
            rooms={rooms}
            blockedAirBnBDates={
              blockedAirBnBDates as
                | Record<string, { start: string; duration: number }[]>
                | undefined
            }
            token={token as string}
            onDaysUpdate={onDaysUpdate}
          />
        ) : isAvailabilitiesModalOpen ? (
          <AvailabilitiesModal
            monthMap={monthMap}
            rooms={rooms}
            currentMonth={currentMonth}
            airbnbName={airbnbName}
            hostId={hostId}
            token={token as string}
            isOpen={isAvailabilitiesModalOpen}
          />
        ) : isTodoModalOpen ? (
          <ToDoList
            monthMap={monthMap}
            rooms={rooms}
            doorCode={doorCode}
            airbnbName={airbnbName}
            airbnbAddress={airbnbAddress}
            houseRules={houseRules}
            hostId={hostId}
            token={token}
            senderName={senderName}
            onPaid={refreshAfterToDo}
            requestsKey={requestsKey}
            onDealsChange={setDeals}
            dealsKey={dealsKey}
            onOpenRequests={() => {
              setIsTodoModalOpen(false);
              setIsRequestManagerOpen(true);
            }}
          />
        ) : isGuestInboxOpen ? (
          <GuestInboxModal
            hostId={hostId}
            token={token as string}
            onUnreadChange={setGuestMessageUnreadCount}
            onClose={() => setIsGuestInboxOpen(false)}
          />
        ) : isRequestManagerOpen ? (
          <BookingRequestManagerModal
            hostId={hostId}
            token={token as string}
            rooms={rooms}
            guests={guests}
            monthMap={monthMap}
            deals={deals}
            onClose={() => setIsRequestManagerOpen(false)}
            onAccept={(items) => {
              setPendingAcceptRequestIds(items.map((i) => i.requestId));
              setBookingPrefills(items.map((i) => i.prefill));
              const first = items[0];
              setSelectedDate(first.prefill.date);
              const room = rooms.find((r) => r.id === first.prefill.roomId);
              if (room) setSelectedRoom(room);
              setIsRequestManagerOpen(false);
              setIsModalOpen(true);
            }}
            onAddGuest={openGuestPrefill}
            onUnbook={onUnbook}
            onCalendarChanged={() => setIsCalendarLoading(true)}
          />
        ) : (
          <>
            <div className="flex items-center justify-center gap-2 px-2 py-1 border-b border-gray-200">
              <button onClick={() => shiftDate(-1)} className="p-1 rounded hover:bg-gray-100 text-gray-500">
                <FaChevronLeft size={12} />
              </button>
              <h2 className="text-base font-bold text-gray-700">
                {selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
              </h2>
              <button onClick={() => shiftDate(1)} className="p-1 rounded hover:bg-gray-100 text-gray-500">
                <FaChevronRight size={12} />
              </button>
            </div>
            <GuestView
              airBnBBookingCount={airBnBBookingCount}
              guestBookingCount={guestBookingCount}
              calendarId={calendarId}
              token={token as string}
              hostId={hostId}
              senderName={senderName}
              currentBookings={currentBookings || []}
              currentAirBnBGuest={currentAirBnBGuest}
              currentGuest={currentGuest}
              monthMap={monthMap}
              rooms={rooms}
              selectedDate={selectedDate}
              handleBookingConfirmation={handleBookingConfirmation}
              handleHoldConfirmation={handleHoldConfirmation}
              handleSendCalEvents={handleSendCalEvents}
              onAirbnbPriceUpdate={onAirbnbPriceUpdate}
              onDaysUpdate={onDaysUpdate}
              guests={guests}
              setCurrentGuest={setCurrentGuest}
              setCurrentAirBnBGuest={setCurrentAirBnBGuest}
              setCurrentMonth={setCurrentMonth}
              setSelectedBooking={setSelectedBooking as React.Dispatch<React.SetStateAction<bookingType>>}
              setSelectedModifyBooking={setSelectedModifyBooking as React.Dispatch<React.SetStateAction<bookingType>>}
              onRequestUnbook={(b) => setUnbookBookings([b])}
              onPricingEdit={onPricingEdit}
              onExpectedPayDateChange={onExpectedPayDateChange}
              deals={deals}
              onDealChange={onDealChange}
            >
              <BookButton setIsModalOpen={setIsModalOpen} setSelectedRoom={setSelectedRoom} />
            </GuestView>
          </>
        )}
      </div>

      {/* Mobile slide-up panels */}
      {/* Booking list uses the same resizable MobilePanel as the ToDo panel */}
      <MobilePanel
        isOpen={isMobileModalOpen}
        onClose={() => {
          setCurrentBookings(null);
          setIsMobileModalOpen(false);
        }}
      >
        <div className="flex h-full flex-col">
        <div className="flex items-center justify-center gap-2 px-2 py-1 border-b border-gray-200">
          <button onClick={() => shiftDate(-1)} className="p-1 rounded hover:bg-gray-100 text-gray-500">
            <FaChevronLeft size={12} />
          </button>
          <h2 className="text-base font-bold text-gray-700">
            {selectedDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
          </h2>
          <button onClick={() => shiftDate(1)} className="p-1 rounded hover:bg-gray-100 text-gray-500">
            <FaChevronRight size={12} />
          </button>
        </div>
        <div className="min-h-0 flex-1">
        <GuestView
          airBnBBookingCount={airBnBBookingCount}
          guestBookingCount={guestBookingCount}
          calendarId={calendarId}
          token={token as string}
          hostId={hostId}
          senderName={senderName}
          currentBookings={currentBookings || []}
          currentAirBnBGuest={currentAirBnBGuest}
          currentGuest={currentGuest}
          monthMap={monthMap}
          rooms={rooms}
          selectedDate={selectedDate}
          handleBookingConfirmation={handleBookingConfirmation}
          handleHoldConfirmation={handleHoldConfirmation}
          handleSendCalEvents={handleSendCalEvents}
          onAirbnbPriceUpdate={onAirbnbPriceUpdate}
          onDaysUpdate={onDaysUpdate}
          guests={guests}
          setCurrentAirBnBGuest={setCurrentAirBnBGuest}
          setCurrentGuest={setCurrentGuest}
          setCurrentMonth={setCurrentMonth}
          setIsMobileModalOpen={setIsMobileModalOpen}
          setSelectedBooking={setSelectedBooking as React.Dispatch<React.SetStateAction<bookingType>>}
          setSelectedModifyBooking={setSelectedModifyBooking as React.Dispatch<React.SetStateAction<bookingType>>}
          onRequestUnbook={(b) => setUnbookBookings([b])}
          onPricingEdit={onPricingEdit}
          onExpectedPayDateChange={onExpectedPayDateChange}
          deals={deals}
          onDealChange={onDealChange}
        >
          <BookButton
            setIsModalOpen={setIsModalOpen}
            setIsMobileModalOpen={setIsMobileModalOpen}
            setSelectedRoom={setSelectedRoom}
          />
        </GuestView>
        </div>
        </div>
      </MobilePanel>

      <MobilePanel isOpen={isTodoModalOpen} onClose={() => setIsTodoModalOpen(false)}>
        <ToDoList
          monthMap={monthMap}
          rooms={rooms}
          doorCode={doorCode}
          airbnbName={airbnbName}
          airbnbAddress={airbnbAddress}
          houseRules={houseRules}
          hostId={hostId}
          token={token}
          senderName={senderName}
          onPaid={refreshAfterToDo}
          requestsKey={requestsKey}
          onDealsChange={setDeals}
          dealsKey={dealsKey}
          onOpenRequests={() => {
            setIsTodoModalOpen(false);
            setIsRequestManagerOpen(true);
          }}
        />
      </MobilePanel>

      <MobilePanel
        isOpen={isAvailabilitiesModalOpen}
        onClose={() => setIsAvailabilitiesModalOpen(false)}
        defaultHeightVh={80}
      >
        <AvailabilitiesModal
          monthMap={monthMap}
          rooms={rooms}
          currentMonth={currentMonth}
          airbnbName={airbnbName}
          hostId={hostId}
          token={token as string}
          isOpen={isAvailabilitiesModalOpen}
        />
      </MobilePanel>

      <MobilePanel
        isOpen={isBlockAirBnBModalOpen}
        onClose={() => setIsBlockAirBnBModalOpen(false)}
      >
        <BlockAirBnBModal
          monthMap={monthMap}
          rooms={rooms}
          blockedAirBnBDates={
            blockedAirBnBDates as
              | Record<string, { start: string; duration: number }[]>
              | undefined
          }
          token={token as string}
          onDaysUpdate={onDaysUpdate}
        />
      </MobilePanel>

      <MobilePanel
        isOpen={isBlockRoomsModalOpen}
        onClose={() => setIsBlockRoomsModalOpen(false)}
      >
        <BlockRoomsModal
          calendarId={calendarId}
          monthMap={monthMap}
          rooms={rooms}
          token={token as string}
          onDaysUpdate={onDaysUpdate}
        />
      </MobilePanel>

      <MobilePanel
        isOpen={isGuestInboxOpen}
        onClose={() => setIsGuestInboxOpen(false)}
      >
        {isGuestInboxOpen && token && (
          /* No onClose: MobilePanel draws the X and the grab handle itself. */
          <GuestInboxModal
            hostId={hostId}
            token={token}
            onUnreadChange={setGuestMessageUnreadCount}
          />
        )}
      </MobilePanel>

      <MobilePanel
        isOpen={isRequestManagerOpen}
        onClose={() => setIsRequestManagerOpen(false)}
      >
        {isRequestManagerOpen && token && (
          <BookingRequestManagerModal
            hostId={hostId}
            token={token}
            rooms={rooms}
            guests={guests}
            monthMap={monthMap}
            deals={deals}
            onClose={() => setIsRequestManagerOpen(false)}
            onAccept={(items) => {
              setPendingAcceptRequestIds(items.map((i) => i.requestId));
              setBookingPrefills(items.map((i) => i.prefill));
              const first = items[0];
              setSelectedDate(first.prefill.date);
              const room = rooms.find((r) => r.id === first.prefill.roomId);
              if (room) setSelectedRoom(room);
              setIsRequestManagerOpen(false);
              setIsModalOpen(true);
            }}
            onAddGuest={openGuestPrefill}
            onUnbook={onUnbook}
            onCalendarChanged={() => setIsCalendarLoading(true)}
          />
        )}
      </MobilePanel>

      {/* Overlay modals */}
      {selectedBooking && (
        <DetailsModal
          booking={selectedBooking}
          rooms={rooms}
          startWithPricingEdit={pricingEditOnOpen}
          airBnBBookingCount={airBnBBookingCount}
          guestBookingCount={guestBookingCount}
          onClose={() => { setSelectedBooking(null); setPricingEditOnOpen(false); }}
          onUpdateGuests={onUpdateGuest}
          onAirbnbPriceUpdate={onAirbnbPriceUpdate}
          onFeesUpdate={onFeesUpdate}
          onSpecialRequestUpdate={onSpecialRequestUpdate}
          onPricingUpdate={onPricingUpdate}
          onRequestRemove={(b) => {
            setSelectedBooking(null);
            setPricingEditOnOpen(false);
            setUnbookBookings([b]);
          }}
        />
      )}
      {unbookBookings && unbookBookings.length > 0 && (
        <UnbookingConfirmation
          monthMap={monthMap}
          bookings={unbookBookings}
          cancellationFullRefundDays={cancellationFullRefundDays}
          cancellationHalfRefundDays={cancellationHalfRefundDays}
          hostId={hostId}
          token={token}
          onClose={() => setUnbookBookings(null)}
          onUnbook={onUnbook}
        />
      )}
      {isEditRoomOpen && rooms.length > 0 && (
        <EditRoomModal
          rooms={rooms}
          defaultRoomId={editingRoomId}
          onClose={() => setIsEditRoomOpen(false)}
          onSave={onSaveRoom}
          onAdd={onAddRoomFromModal}
          onDelete={onDeleteRoom}
          airbnbsync={airbnbsync}
          hostId={hostId}
          token={token as string}
        />
      )}
      {/* Block-on-Airbnb reminder toast — replaces the old browser alert */}
      {blockReminders.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-[220] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 overflow-hidden rounded-2xl border border-amber-300 bg-amber-50 shadow-2xl">
          <div className="flex items-start gap-3 p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-800">Block these dates on Airbnb</p>
              {blockReminders.map((r, i) => (
                <p key={i} className="mt-0.5 text-xs text-amber-700">
                  <span className="font-semibold">{r.room}</span> ·{" "}
                  {format(new Date(r.start + "T00:00:00"), "MMM d")} –{" "}
                  {format(new Date(r.end + "T00:00:00"), "MMM d")}
                </p>
              ))}
            </div>
            <button
              className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white"
              onClick={() => {
                setBlockReminders([]);
                setIsBlockAirBnBModalOpen(true);
              }}
            >
              Review
            </button>
            <button
              className="shrink-0 px-1 text-lg leading-none text-amber-400"
              onClick={() => setBlockReminders([])}
              aria-label="Dismiss"
            >
              &times;
            </button>
          </div>
        </div>
      )}

      {isCleanersOpen && (
        <CleanersModal
          hostId={hostId}
          token={token as string}
          monthMap={monthMap}
          rooms={rooms}
          initialTab={cleanersInitialTab}
          focusCleanerId={cleanerFocus}
          initialWeek={cleanersWeek?.offset}
          weekCleanerId={cleanersWeek?.cleanerId}
          cleaningRules={cleaningRules}
          senderName={senderName}
          planDays={effectivePlanDays}
          planReach={planReach}
          onPlanDaysChange={setPlanDays}
          onClose={() => {
            setIsCleanersOpen(false);
            setCleanersInitialTab(undefined);
            setCleanersWeek(undefined);
            // So the next open, from the Clean button, is not still on them.
            setCleanerFocus(undefined);
          }}
        />
      )}
      {isAirbnbCheckOpen && (
        <AirbnbCheckModal
          monthMap={monthMap}
          token={token as string}
          onDaysUpdate={onDaysUpdate}
          onClose={() => setIsAirbnbCheckOpen(false)}
        />
      )}
      {isChargesOpen && (
        <ChargesModal
          hostId={hostId}
          token={token as string}
          currentMonth={currentMonth}
          guests={guests}
          monthMap={monthMap}
          onClose={() => setIsChargesOpen(false)}
        />
      )}
      {isMiscOpen && (
        <MiscModal
          hostId={hostId}
          token={token as string}
          currentMonth={currentMonth}
          onClose={() => setIsMiscOpen(false)}
        />
      )}
      {isRatesOpen && (
        <DefaultRateGuestsModal
          guests={guests}
          rooms={rooms}
          monthMap={monthMap}
          guestBookingCount={guestBookingCount}
          token={token as string}
          // Patch the guest in place rather than refetching: the row disappears
          // the moment the rate lands, which is the confirmation.
          onSaved={(guestId, roomId, price) =>
            setGuests((prev) =>
              prev.map((g) => {
                if (g.id !== guestId) return g;
                const pricing = g.pricing ?? [];
                const has = pricing.some((p) => p.room === roomId);
                return {
                  ...g,
                  pricing: has
                    ? pricing.map((p) => (p.room === roomId ? { ...p, price } : p))
                    : [...pricing, { room: roomId, price }],
                };
              }),
            )
          }
          // The room as the server saved it: its rate is now the AirBnB price
          // less 15%, and every screen reading `rooms` shows it at once.
          onRoomSaved={(room) => setRooms((prev) => prev.map((r) => (r.id === room.id ? room : r)))}
          onClose={() => setIsRatesOpen(false)}
        />
      )}
      {isAskTiMagOpen && (
        <AskTiMagModal
          token={token as string}
          initialQuestion={ttQuestion}
          onClose={() => {
            setIsAskTiMagOpen(false);
            // So the next open, from the menu, starts on an empty conversation.
            setTtQuestion(undefined);
          }}
        />
      )}
      {ttModal === "reminderTemplate" && <ReminderTemplateModal onClose={() => setTtModal(null)} />}
      {ttModal === "bookingTemplate" && <BookingTemplateModal onClose={() => setTtModal(null)} />}
      {ttModal === "visitors" && <TiBookVisitorsModal onClose={() => setTtModal(null)} />}
      {ttModal === "ttQuestions" && <TTQuestionsModal onClose={() => setTtModal(null)} />}
      {ttModal === "alerts" && <PhoneAlertsWindow onClose={() => setTtModal(null)} />}
      {ttModal === "statements" && <GuestStatementModal senderName={senderName} onClose={() => setTtModal(null)} />}
      {ttModal === "credits" && <GuestCreditsModal guests={guests} onClose={() => setTtModal(null)} />}
      {ttModal === "reviews" && (
        <GuestReviewsModal
          openAt={reviewsAt}
          onClose={() => {
            setTtModal(null);
            setReviewsAt(null);
          }}
        />
      )}
      {isUrgentActionOpen && (
        <UrgentActionModal
          monthMap={monthMap}
          onClose={() => setIsUrgentActionOpen(false)}
          onGoToStay={(booking, dateKey) => {
            const date = new Date(dateKey + "T00:00:00");
            setSelectedDate(date);
            setCurrentBookings(monthMap.get(dateKey)?.bookings ?? null);
            setSelectedBooking(booking);
            setIsUrgentActionOpen(false);
          }}
        />
      )}
      {isStaffingOpen && (
        <StaffingModal
          hostId={hostId}
          token={token as string}
          senderName={senderName}
          focusId={staffingFocus}
          initialTab={staffingOnHours ? "hours" : undefined}
          onClose={() => {
            setIsStaffingOpen(false);
            setStaffingFocus(undefined);
            setStaffingOnHours(false);
          }}
        />
      )}
      {cleanDayKey && (
        <CleanDaySheet
          dateKey={cleanDayKey}
          monthMap={monthMap}
          assignments={cleaningAssignments}
          rooms={rooms}
          onClose={() => setCleanDayKey(null)}
          onChangePlan={() => {
            setCleanDayKey(null);
            setCleanersInitialTab("upcoming");
            setIsCleanersOpen(true);
          }}
        />
      )}
      {isManageGuestOpen && (guestPrefill || guests.length > 0) && (
        <ManageGuestModal
          // Remounts when switching between editing and adding, so the rates and
          // avatar held in the modal's state start blank rather than carrying the
          // last-selected guest's values onto the new person.
          key={guestPrefill ? "new" : "manage"}
          guests={guests}
          rooms={rooms}
          prefill={guestPrefill}
          // Opened from the menu there used to be no way to add anyone except
          // typing a new name over an existing guest and catching the "Add new"
          // prompt below the form. Now a guest search that finds nobody offers
          // the same add form a booking request opens.
          onNewGuest={openGuestPrefill}
          onClose={() => {
            // Forgotten on close, or the next add (from any path) would post its
            // rates onto whoever a half-failed earlier add created.
            createdGuestIdRef.current = null;
            setIsManageGuestOpen(false);
            setGuestPrefill(null);
          }}
          onSave={onUpdateGuestFromModal}
          onAdd={onAddGuestFromModal}
          // Signs the welcome text a new guest can be sent.
          senderName={senderName}
          onDelete={onDeleteGuestFromModal}
        />
      )}

      <IcsModal icsModal={icsModal} setIcsModal={setIcsModal} airbnbName={airbnbName} />

      {/* Cal Events hint toast */}
      {calEventsHint && (
        <div className="fixed top-48 sm:top-64 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none">
          <div className="flex items-center gap-3 px-6 py-4 rounded-2xl shadow-xl text-base font-semibold text-white bg-amber-500 transition-all max-w-[90vw]">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
            {calEventsHint}
          </div>
        </div>
      )}

      {/* Sync status toast */}
      {syncStatus && (
        <div className="fixed top-48 sm:top-64 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none">
          <div className={`flex items-center gap-3 px-6 py-4 rounded-2xl shadow-xl text-base font-semibold text-white transition-all
            ${syncStatus === "syncing" ? "bg-blue-500" : "bg-green-500"}`}>
            {syncStatus === "syncing" ? (
              <>
                <svg className="w-5 h-5 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Syncing with Airbnb…
              </>
            ) : (
              <>
                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                Sync complete
              </>
            )}
          </div>
        </div>
      )}

      {isMissingProfitModalOpen && (
        <MissingProfitModal
          bookings={missingProfitBookings}
          onClose={() => setIsMissingProfitModalOpen(false)}
          onSave={({ bookingId, alias, numberOfGuests, profit, confirmationCode }) => {
            Promise.all([
              updateBookingAirbnbPrice({ id: bookingId, airbnbPrice: profit }, token as string),
              updateBookingGuest({ id: bookingId, alias, numberOfGuests, ...(confirmationCode ? { confirmationCode } : {}) }, token as string),
            ])
              .then(() => setIsCalendarLoading(true))
              .catch((err) => console.error("Error saving missing profit booking:", err));
          }}
        />
      )}
    </>
  );
};

export default MainView;
