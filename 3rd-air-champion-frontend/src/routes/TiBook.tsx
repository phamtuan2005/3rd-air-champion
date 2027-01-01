import { TIBOOK_ORIGIN } from "../util/tibookSite";
import { Deal } from "../util/lastMinuteDeal";
import { fetchDeals } from "../util/lastMinuteDealOperations";
import LastMinuteDealsStrip from "../components/tibook/LastMinuteDealsStrip";
import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { addDays, format, parseISO, startOfToday } from "date-fns";
import CalendarNavigator from "../components/tibook/Calendar/CalendarNavigatorDesktop";
import NavBarDesktop from "../components/tibook/NavBarDesktop";
import { TiBookThemeProvider, useTiBookTheme } from "../contexts/TiBookThemeContext";
import { TiBookLanguageProvider, useTiBookLang } from "../contexts/TiBookLanguageContext";
import { fetchHost } from "../util/hostOperations";
import { fetchTiBookToken } from "../util/authorizeUser";
import { hostType } from "../util/types/hostType";
import { roomType } from "../util/types/roomType";
import GuestCalendar from "../components/tibook/Calendar/GuestCalendar";
import { MONTHS_FORWARD } from "../components/tibook/Calendar/calendarScroll";
import { firstOpenMonth } from "../util/firstOpenMonth";
import HostProfileBanner from "../components/tibook/HostProfileBanner";
import HouseFactsStrip from "../components/tibook/HouseFactsStrip";
import TrustBlock from "../components/tibook/TrustBlock";
import { dayType } from "../util/types/dayType";
import { fetchDays } from "../util/dayOperations";
import { bookedNightly, stayPaidFromNights } from "../util/stayPaid";
import { fetchRooms } from "../util/roomOperations";
import BookingRequestModal from "../components/tibook/BookingRequestModal";
import RoomCards from "../components/tibook/RoomCards";
import MyBookingsSheet, { GuestBooking } from "../components/tibook/MyBookingsSheet";
import StayDetailPopup from "../components/tibook/StayDetailPopup";
import RoomPickerPopup from "../components/tibook/RoomPickerPopup";
import { roomNightQuote } from "../util/nightStatus";
import ReservedHoldsPopup from "../components/tibook/ReservedHoldsPopup";
import HeldPayBar from "../components/tibook/HeldPayBar";
import PayPopup from "../components/tibook/PayPopup";
import { canPay } from "../util/payWays";
import WishFreeCard from "../components/tibook/WishFreeCard";
import { getGuestWishList, toggleWishListDate } from "../util/wishListOperations";
import WishListDatePopup from "../components/tibook/WishListDatePopup";
import { createBookingRequest, fetchBookingRequestsByHost, fetchCalendarBookingsByGuest, fetchToPay, ToPay } from "../util/bookingRequestOperations";
import { ttBookingIsDryRun, TTBookingRequest } from "../util/ttBooking";
import { mergeOverlappingStays } from "../util/overlappingStays";
import { fetchGuestByPhone } from "../util/guestOperations";
import RememberMeDisclaimer from "../components/tibook/RememberMeDisclaimer";
import HeroShell from "../components/tibook/HeroShell";
import GuestCreditRibbon from "../components/tibook/GuestCreditRibbon";
import LanguageOffer from "../components/tibook/LanguageOffer";
import RoomGalleryModal from "../components/tibook/RoomGalleryModal";
import { getConsent, readRememberedGuest, rememberGuest, setConsent, revokeConsent } from "../util/guestConsent";
import HostChatSheet from "../components/tibook/HostChatSheet";
import AskTTSheet, { AskTTButton } from "../components/tibook/AskTT";
import StatsViewerGate from "../components/tibook/StatsViewerGate";
import { usHolidayOn } from "../util/usHolidays";
import type { TTNudge, TTSendOutcome } from "../components/tibook/AskTT";
import { toTTRoom, usualRoomOf } from "../util/askTT";
import { maxGuestsOf } from "../util/ttBooking";
import type { AskTTContext, TTAction } from "../util/askTT";
import { fetchGuestThread } from "../util/guestMessageOperations";
import { linkTiBookVisitToGuest, recordTiBookVisit, saveStatsCode, unlinkTiBookVisitGuest } from "../util/tibookVisitOperations";
import { fetchPublishedReviews, PublishedReviews } from "../util/ttQuestionLog";
import { markTiBookVisited } from "../util/tibookReturning";
import { STRUCTURED_DATA_ID, tibookStructuredData } from "../util/tibookStructuredData";
import { readHostView } from "../util/tibookHostView";
import { getRefreshToken, getToken } from "../util/authSession";
import { fillRate, habitsOf, lastStayOffer, seriesFor, Proposal } from "../util/bookingHabit";
import UsualStayCard, { chosenStays, isSnoozed, snooze, UsualStaysButton } from "../components/tibook/UsualStayCard";

// A re-read that brought nothing new keeps the list already on screen: the
// rooms feed most of the page, and a new array with the same prices in it
// would redraw all of it each time.
const keepIfSame = <T,>(was: T[], fresh: T[]): T[] =>
  !Array.isArray(fresh) || JSON.stringify(was) === JSON.stringify(fresh) ? was : fresh;

// The nights held by "reserved" booking requests (unpaid holds), per night, as
// room ids — they are taken, not free, everywhere TiBook offers a night.
const heldNightsOf = (requests: any[] | undefined) => {
  const map = new Map<string, Set<string>>();
  (requests ?? []).filter((r: any) => r.status === "reserved").forEach((r: any) => {
    const start = parseISO(String(r.date).slice(0, 10));
    for (let i = 0; i < r.duration; i++) {
      const d = addDays(start, i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      if (!map.has(key)) map.set(key, new Set());
      map.get(key)!.add(r.room);
    }
  });
  return map;
};

// How much of the calendar shows under a header taller than the screen before
// the header holds still: the grip and the month's name, so the guest can see
// there is a calendar to pull up over it.
const CAL_PEEK_PX = 72;

const TiBookInner = () => {
  const { theme, vibe, layout, setLook } = useTiBookTheme();
  const { t, fmtDate, suggestLang, lang } = useTiBookLang();
  useEffect(() => { document.title = "TiBook"; }, []);
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prev = link?.getAttribute("href") ?? null;
    link?.setAttribute("href", "/tibookmanifest.webmanifest?v=2");
    return () => { if (link && prev) link.setAttribute("href", prev); };
  }, []);
  // Counted for the host's TiBook visitors screen in TiMag. Not waiting on the
  // sign-in: the visit happened whether or not the calendar loads.
  //
  // Again whenever the page comes back to the front, because a guest keeps
  // TiBook open on their phone for days and never reloads it (see the PWA
  // notes in vite.config). The server keeps one row a day per device;
  // recordTiBookVisit skips looks a few minutes apart.
  useEffect(() => {
    const hostId = import.meta.env.VITE_TI_BOOK_HOST_ID;
    recordTiBookVisit(hostId);
    const onVisible = () => {
      if (document.visibilityState === "visible") recordTiBookVisit(hostId);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);
  // Remembers that TiBook has been open on this device, which is what decides
  // whether NEXT time is a first look (Hero introduces the hosts, the Look
  // nudge invites rather than welcomes back — see util/tibookReturning).
  //
  // Kept out of recordTiBookVisit on purpose, even though both mean "somebody
  // opened TiBook". That one is the host's counting and is skipped on the dev
  // server, where /api reaches production; whether this guest has been here
  // before is a fact about their device and is true on the dev server too.
  useEffect(() => { markTiBookVisited(); }, []);

  const [token, setToken] = useState<string | null>(localStorage.getItem("tiBookToken") ?? null);
  const [currentHost, setCurrentHost] = useState<hostType | null>(null);
  const [rooms, setRooms] = useState<roomType[]>([]);
  const [days, setDays] = useState<dayType[]>([]);
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [scrollToTodayTrigger, setScrollToTodayTrigger] = useState(0);
  // Whether the list has tonight's row on screen (see TodayButton).
  const [todayInList, setTodayInList] = useState(true);
  const [scrollToMonthTrigger, setScrollToMonthTrigger] = useState<{ month: Date; seq: number } | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRoomIds, setSelectedRoomIds] = useState<Set<string> | null>(null);
  const [cartDates, setCartDates] = useState<Map<string, string | null>>(new Map());
  // The stacked layout SCROLLS AS A PAGE (host, 2026-10-14), as Hero already
  // did. The calendar used to be a panel dragged up over the banner + room
  // filter inside a screen-high box; nothing scrolled the page, so a phone's
  // browser never slid its address bar away — and the stacked layout is what a
  // NEW guest sees. Now swiping up scrolls the banner and rooms off the top and
  // the calendar fills the screen under the sticky nav.
  // pageScroll is how far the page has scrolled; "selecting" (the interactive
  // calendar) is once the header is all but gone.
  const [pageScroll, setPageScroll] = useState(0);
  const [headerH, setHeaderH] = useState(0);
  const headerRef = useRef<HTMLDivElement>(null);
  const isSelecting = headerH > 0 && pageScroll >= headerH - 24;
  // Hero has no headerRef and scrolls its own page; these leave it alone.
  const expandCal = () => {
    const el = headerRef.current;
    if (el) window.scrollTo({ top: el.offsetHeight, behavior: "smooth" });
  };
  const collapseCal = () => {
    if (headerRef.current) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // The grip is a DRAG again, on top of the page scroll. When the page began
  // scrolling (d32da58) the grip became a tap, and pulling on it was just an
  // ordinary swipe: the calendar coasted on the phone's momentum and stopped
  // wherever it ran out, half open, with nothing settling it — the smooth
  // pull-to-expand the grip had always given was gone (Anh-Tri, 2026-10-16).
  // Now the page follows the finger on the grip, 1:1, and on release it glides
  // the rest of the way, open or shut — a flick decides, otherwise whichever
  // side of halfway it was let go. It drives window.scrollTo, so the page is
  // still what scrolls; a swipe anywhere else is the browser's own and still
  // slides the address bar away. A press that never moves is the old tap.
  const gripRef = useRef<{ y: number; start: number; moved: boolean; lastY: number; lastT: number; v: number } | null>(null);
  const onGripDown = (e: React.PointerEvent) => {
    if (!headerRef.current) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    gripRef.current = { y: e.clientY, start: window.scrollY, moved: false, lastY: e.clientY, lastT: e.timeStamp, v: 0 };
  };
  const onGripMove = (e: React.PointerEvent) => {
    const g = gripRef.current;
    if (!g) return;
    const dy = g.y - e.clientY; // pulled up => positive => opens
    if (Math.abs(dy) > 4) g.moved = true;
    const dt = e.timeStamp - g.lastT;
    // Upward speed in px/ms, smoothed over the last few moves so one jittery
    // sample at release cannot flip the snap.
    if (dt > 0) g.v = 0.6 * ((g.lastY - e.clientY) / dt) + 0.4 * g.v;
    g.lastY = e.clientY;
    g.lastT = e.timeStamp;
    if (g.moved) window.scrollTo(0, Math.max(0, Math.min(Math.max(headerH, g.start), g.start + dy)));
  };
  const onGripUp = () => {
    const g = gripRef.current;
    gripRef.current = null;
    if (!g) return;
    if (!g.moved) {
      if (isSelecting) collapseCal();
      else expandCal();
      return;
    }
    if (g.v > 0.3) expandCal();
    else if (g.v < -0.3) collapseCal();
    else if (window.scrollY > headerH / 2) expandCal();
    else collapseCal();
  };
  const [wishListDates, setWishListDates] = useState<Set<string>>(new Set());
  const [persistedWishListDates, setPersistedWishListDates] = useState<Set<string>>(new Set());
  // The saved wish-list night tapped, while its popup is open.
  const [wishPopupDate, setWishPopupDate] = useState<Date | null>(null);
  // The night just removed from the wish list, while its Undo bar shows.
  const [wishUndo, setWishUndo] = useState<{ key: string; date: Date; name: string } | null>(null);
  const wishUndoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wishUndoBusy = useRef(false);
  // Read through the consent gate, never straight from localStorage: a number
  // saved before we started asking, or one belonging to a guest who has since
  // said no, must not come back to greet them. See util/guestConsent.
  //
  // Unless the host opened TiBook as one guest from TiMag's TT box
  // (util/tibookHostView). Then it is that guest, for this tab only: never
  // remembered, never asked about, and gone on a reload. Read once — the hash
  // is taken off the address straight after.
  const [hostView] = useState(() => readHostView(window.location.hash, !!(getToken() || getRefreshToken())));
  const [guestPhone, setGuestPhone] = useState(() => hostView?.phone ?? readRememberedGuest().phone);
  const [guestName, setGuestName] = useState(() => (hostView ? hostView.name : readRememberedGuest().name));
  useEffect(() => {
    if (!new URLSearchParams(window.location.hash.replace(/^#/, "")).has("as")) return;
    // A guest's phone does not stay in the address bar, the history, or a
    // screenshot of this tab — whether or not this browser could use it.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);
  // Leaving goes back to this browser's own TiBook, with whoever it remembers.
  const leaveHostView = () => window.location.assign(window.location.pathname);
  // The number waiting on an answer to the disclaimer. Held in memory only —
  // nothing is written until they say yes.
  const [pendingConsentPhone, setPendingConsentPhone] = useState<string | null>(null);
  // The host conversation: the sheet, and how many of his replies the guest has
  // not read. The count rides on the floating button so a guest who closed the
  // sheet still finds out he wrote back.
  const [chatOpen, setChatOpen] = useState(false);
  const [askTTOpen, setAskTTOpen] = useState(false);
  // What TT is asked as it opens — set by a tap on a room's "41 reviews", so
  // the guest lands on that room's reviews rather than an empty chat.
  const [askTTFirst, setAskTTFirst] = useState<{ query: string; label: string } | null>(null);
  const openRoomReviews = (room: roomType) => {
    setAskTTFirst({ query: `${room.name} reviews`, label: t("What guests say about {room}", { room: room.name }) });
    setAskTTOpen(true);
  };
  // What guests say, as the host published it in TiMag. Loaded beside the
  // page rather than when TT opens, so the first "What guests say" is
  // instant; a failure leaves TT saying it has no summary yet.
  const [publishedReviews, setPublishedReviews] = useState<PublishedReviews>({ house: "", rooms: {}, latest: {} });
  useEffect(() => {
    const hostId = import.meta.env.VITE_TI_BOOK_HOST_ID;
    if (!hostId) return;
    // Again when the guest changes language, so the reviews TT shows are in
    // the language TT is speaking — a Chinese TT quoting English reviews
    // read as half-translated (host, 2026-11-21).
    fetchPublishedReviews(hostId, lang).then(setPublishedReviews).catch(() => {});
  }, [lang]);
  // The house and its rooms in schema.org terms, for AI assistants browsing
  // TiBook for a guest (util/tibookStructuredData). In <head> only while
  // TiBook is open: the same index.html serves TiMag and TiWork, which must
  // not describe themselves as a place to stay. Named at booktthouse.com
  // whichever address the page was opened on, so a search engine reading the
  // old CloudFront copy is pointed at the real one, not at itself.
  useEffect(() => {
    if (rooms.length === 0) return;
    const tag = document.createElement("script");
    tag.type = "application/ld+json";
    tag.id = STRUCTURED_DATA_ID;
    tag.text = JSON.stringify(tibookStructuredData(currentHost, rooms, `${TIBOOK_ORIGIN}/book`));
    document.getElementById(STRUCTURED_DATA_ID)?.remove();
    document.head.appendChild(tag);
    return () => tag.remove();
  }, [rooms, currentHost]);
  // /book?stats — a guest the host gave access to, reading the visitor numbers.
  // That link opens it, and so does the row at the bottom of Your Bookings for
  // that guest; see StatsViewerGate.
  const [statsOpen, setStatsOpen] = useState(() => new URLSearchParams(window.location.search).has("stats"));
  const closeStats = () => {
    setStatsOpen(false);
    // Off the address bar, so a reload is plain TiBook again.
    const url = new URL(window.location.href);
    url.searchParams.delete("stats");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  };
  // /book?pay — the link in the booking confirmation (util/payWays). A text
  // cannot carry the Venmo QR code, so it carries this: TiBook opens on the
  // ways to pay. True until it has been answered, once per page load.
  const payLink = useRef(new URLSearchParams(window.location.search).has("pay"));
  useEffect(() => {
    if (!payLink.current) return;
    // Off the address bar, so a reload is plain TiBook again.
    const url = new URL(window.location.href);
    url.searchParams.delete("pay");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);
  const [payOpen, setPayOpen] = useState(false);
  // What the held stays come to and where to send it, from the server.
  const [toPay, setToPay] = useState<ToPay | null>(null);
  // Bumped to read the guest's own stays and credit again: a request they have
  // just sent is booked and held by the server at once, and a stay they have
  // just paid for stops being held.
  const [bookingsSeq, setBookingsSeq] = useState(0);
  const [unreadFromHost, setUnreadFromHost] = useState(0);
  // Whether the ask may appear OVER the booking modal.
  //
  // It waited for the modal to close, so as not to land on top of "All done!".
  // On a desktop that works — the guest clicks away and sees it. On a phone they
  // close the app at "All done!" instead, and the ask lived in React state, so
  // it died with the page: it was never seen on a phone at all, which is where
  // nearly every guest is.
  //
  // Queued from the phone LOOKUP it still waits — that is mid-flow and
  // interrupting a guest filling a form is what the gate was for. Queued from a
  // request that has already SUCCEEDED it shows straight away, over the success
  // screen: nothing is interrupted, and it is the only moment we know the guest
  // is still there.
  const [consentOverModal, setConsentOverModal] = useState(false);
  const pendingConsentNameRef = useRef<string>("");
  const [guestBookings, setGuestBookings] = useState<GuestBooking[]>([]);
  // The signed-in guest's own record id, set by the rates lookup further down.
  // Only the stopgap in util/stayPaid needs it, to find this guest's nights —
  // and it is declared up here because myStays reads it.
  const [myGuestId, setMyGuestId] = useState<string | undefined>(undefined);
  // A guest we already recognise by name has seen the rooms — the photo banner
  // is a first-visit pitch, and on their return it is just height taken from the
  // calendar they came for. Opened by hand with "Photos ▾"; not persisted, so
  // every visit starts on the calendar.
  // Open by default now, for everyone. It used to start shut for a returning
  // guest, on the reasoning that they had already seen the rooms — but the
  // cards carry THEIR agreed rate now, which is the one thing on this screen a
  // returning guest cannot get anywhere else. The introduction above collapses
  // for them instead; the height goes to what is new, not to what they know.
  // Still theirs to shut with "Photos ▾".
  const [roomsExpanded, setRoomsExpanded] = useState(true);
  const [reservedMap, setReservedMap] = useState<Map<string, Set<string>>>(new Map());
  // The host came to see this guest's stays, so they open on them.
  // And a guest on the pay link whose number this phone does not have yet: the
  // sheet asks for it, and the ways to pay open once their stays are found.
  const [myBookingsOpen, setMyBookingsOpen] = useState(() => !!hostView || (payLink.current && !guestPhone));
  const [bookingsFocusKey, setBookingsFocusKey] = useState<string | null>(null);
  const [bookingsOpenChange, setBookingsOpenChange] = useState(false);
  const [stayPopupId, setStayPopupId] = useState<string | null>(null);
  // A stay id is `${checkIn}|${roomId}`; Your bookings focuses on the same
  // pair without the bar. Same landing as the stay card's "View details".
  // changeIt: open that stay's "Change or cancel" panel too (StayDetailPopup).
  const openStayDetails = (stayId: string, changeIt = false) => {
    setBookingsFocusKey(stayId.replace("|", ""));
    setBookingsOpenChange(changeIt);
    setStayPopupId(null);
    setMyBookingsOpen(true);
  };
  const [reservedPopupOpen, setReservedPopupOpen] = useState(false);
  // "A night you wished for is free" (WishFreeCard). Once per visit. The ref
  // says it is up within the same commit, before the state has caught up, so
  // the usual-stay proposal cannot open on top of it.
  const [wishFreeOpen, setWishFreeOpen] = useState(false);
  const wishFreeShown = useRef(false);
  const wishFreeUp = useRef(false);
  const reservedAutoShownRef = useRef<string | null>(null);
  const [roomPickerDate, setRoomPickerDate] = useState<Date | null>(null);
  const [heroGalleryRoom, setHeroGalleryRoom] = useState<roomType | null>(null);
  const [bookAnother, setBookAnother] = useState<{ checkIn: Date; nights: number } | null>(null);
  // A guest has given their number and is owed the Hero look, but is still in
  // the middle of something. See rememberOrAsk for the rule and the effect
  // below for why it waits.
  const [heroOwed, setHeroOwed] = useState(false);
  const cohostNames = (import.meta.env.VITE_TI_BOOK_COHOST_NAMES as string | undefined)
    ?.split(",").map((s) => s.trim()).filter(Boolean) ?? [];

  /*
   * Held until every surface that can ask for a number is out of the way.
   *
   * A guest never types their phone on the bare calendar — it is always inside
   * the bookings sheet, the request modal or the chat, and the consent
   * disclaimer often follows it. Re-skinning the whole app underneath an open
   * sheet, mid-sentence, reads as a glitch rather than as a welcome. So they
   * finish what they were doing and meet the new look on the way out, which is
   * also the moment there is enough of the app on screen for it to mean
   * anything.
   *
   * setLook writes both axes and saves them, so nothing else is needed here to
   * make it stick.
   */
  useEffect(() => {
    if (!heroOwed) return;
    if (isBookingModalOpen || myBookingsOpen || chatOpen || pendingConsentPhone) return;
    setLook("vivid", "hero");
    setHeroOwed(false);
  }, [heroOwed, isBookingModalOpen, myBookingsOpen, chatOpen, pendingConsentPhone]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleRoom = (id: string) => {
    setSelectedRoomIds((prev) => {
      const next = new Set(prev ?? []);
      if (next.has(id)) { next.delete(id); return next.size === 0 ? null : next; }
      next.add(id);
      return next;
    });
  };

  const monthMap = useMemo(() => {
    const map = new Map<string, dayType>();
    days.forEach((day) => {
      const key = String(day.date).slice(0, 10);
      map.set(key, day);
    });
    return map;
  }, [days]);

  const authorizeTiBook = async () => {
    return fetchTiBookToken(import.meta.env.VITE_TI_BOOK_HOST_ID)
      .catch((err) => { console.error("Error authorizing user:", err); });
  };

  useEffect(() => {
    authorizeTiBook().then((token) => {
      if (token) { setToken(token); localStorage.setItem("tiBookToken", token); }
    });
  }, []);

  useEffect(() => {
    if (!token) return;
    const hostId = import.meta.env.VITE_TI_BOOK_HOST_ID;
    if (!hostId) return;
    setIsLoading(true);
    fetchHost(hostId, token)
      .then((host) => {
        if (host) setCurrentHost({ ...host, id: hostId });
        return Promise.all([fetchRooms(hostId, token), fetchDays(host?.calendar as string, token), fetchBookingRequestsByHost(hostId, token)]);
      })
      .then(([rooms, days, requests]) => {
        setRooms(rooms);
        setDays(days);
        setReservedMap(heldNightsOf(requests));
      })
      .finally(() => setIsLoading(false));
    // Last-minute prices on the room cards. Apart from the load above: a deal
    // that fails to arrive costs the guest a tag, never the page.
    fetchDeals(hostId, token).then(setDeals).catch(() => {});
  }, [token]);

  // The calendar again — bookings and holds — without the loading screen.
  //
  // It was read once, when TiBook opened, and a guest keeps TiBook open on their
  // phone for days: a night someone else booked meanwhile was still offered —
  // by the usual-stay proposal and by TT alike (host, 2026-10-07: "If so TT
  // assistant is not smart"). Re-read when the page comes back to the front,
  // when the proposal opens, and every minute while it is open. A failed
  // re-read keeps what was there.
  const lastRefresh = useRef(0);
  const refreshCalendar = useCallback(
    (force = false) => {
      const calendar = currentHost?.calendar;
      const hostId = import.meta.env.VITE_TI_BOOK_HOST_ID;
      if (!token || !calendar || !hostId) return;
      // At most every 20 seconds unless asked for: a phone flicking between
      // apps should not re-read the whole calendar each time.
      if (!force && Date.now() - lastRefresh.current < 20_000) return;
      lastRefresh.current = Date.now();
      // Back at the front, perhaps from their bank or Venmo: their own stays too.
      if (!force) setBookingsSeq((n) => n + 1);
      Promise.all([fetchDays(calendar, token), fetchBookingRequestsByHost(hostId, token)])
        .then(([days, requests]) => {
          setDays(days);
          setReservedMap(heldNightsOf(requests));
        })
        .catch(() => {});
      // The prices too. They were read once, when TiBook opened, from when a
      // room's price changed a few times a year. Since 2026-12-31 the host sets
      // them about once a day, and a booking is charged the price of the moment
      // it is sent, whatever a page opened yesterday still shows. Apart from
      // the nights, so a failed read of one never costs the other.
      fetchRooms(hostId, token).then((fresh) => setRooms((was) => keepIfSame(was, fresh))).catch(() => {});
      fetchDeals(hostId, token).then((fresh) => setDeals((was) => keepIfSame(was, fresh))).catch(() => {});
    },
    [token, currentHost?.calendar],
  );

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshCalendar();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshCalendar]);

  // Measure the header stack (banner + room filter): scrolled past all but the
  // last 24px of it, the calendar counts as open (isSelecting).
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => setHeaderH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
    // `layout` belongs here even though nothing in the body reads it.
    //
    // Hero does not render the stacked header at all, so headerRef is null
    // while it is on and this effect bails at the guard above. Without layout
    // in the deps it never runs again when the guest switches back to Classic
    // or Neon: the header remounts, but headerH stays whatever it was — 0 for
    // anyone whose first screen this visit was Hero, and a 0 here once pinned
    // the calendar shut.
    //
    // Reproduced (in the drag-grip days) by opening in Hero, switching to
    // Classic, and pulling the grip: the panel stayed at 346px instead of
    // growing to 654px.
  }, [currentHost, rooms.length, layout]);

  // How far the page has scrolled — the stacked layout only. Hero scrolls its
  // own page too, and reading it there would flip isSelecting under Hero.
  useEffect(() => {
    if (layout === "hero") {
      setPageScroll(0);
      return;
    }
    const onScroll = () => setPageScroll(window.scrollY);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [layout]);

  // The nav's and the selection bar's heights, so the calendar can fill
  // exactly the screen between them once the header has scrolled away.
  const navWrapRef = useRef<HTMLDivElement>(null);
  const selectionBarRef = useRef<HTMLDivElement>(null);
  const [navH, setNavH] = useState(48);
  const [selectionBarH, setSelectionBarH] = useState(0);

  // How many of the host's replies the guest has not read yet.
  //
  // Polled rather than pushed — there is no socket in this app. Only while the
  // chat sheet is SHUT: the sheet does its own, faster poll and marks them read
  // as it goes, so leaving this one running would race it and flash a badge
  // that is already cleared.
  useEffect(() => {
    if (!guestPhone || !currentHost || chatOpen) return;
    const count = () =>
      fetchGuestThread(currentHost.id, guestPhone)
        .then((rows) =>
          setUnreadFromHost(
            (rows ?? []).filter((m) => m.sender === "host" && !m.readByGuest).length,
          ),
        )
        .catch(() => {});
    count();
    const t = setInterval(count, 60000);
    return () => clearInterval(t);
  }, [guestPhone, currentHost, chatOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load wish list when phone + host are ready
  useEffect(() => {
    if (!guestPhone || !currentHost) return;
    getGuestWishList(currentHost.id, guestPhone)
      .then((result) => {
        const dates = new Set<string>(result.dates);
        setWishListDates(dates);
        setPersistedWishListDates(new Set(dates));
      })
      .catch(() => {});
  }, [guestPhone, currentHost]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load guest bookings for calendar dots when phone + host are ready.
  // Read calendar bookings only — the host's actual Day entries are the source
  // of truth (same source as "Your Bookings"). Booking requests are NOT flipped
  // to "cancelled" on unbook, so including them paints stale dots for cancelled stays.
  useEffect(() => {
    if (!guestPhone || !currentHost) return;
    fetchCalendarBookingsByGuest(currentHost.calendar, guestPhone)
      .then((calendarBookings) => {
        // Folded here, once, so the grid, the list, the bookings sheet and
        // the stay card all see the same stays — see overlappingStays.
        const stays: GuestBooking[] = mergeOverlappingStays(calendarBookings ?? []);
        setGuestBookings(stays);
        // The pay link after the money has arrived: nothing left to pay, so
        // the guest lands on their stays, which say so.
        if (payLink.current && !stays.some((b) => b.status === "reserved")) {
          payLink.current = false;
          setMyBookingsOpen(true);
        }
      })
      .catch(() => {});
  }, [guestPhone, currentHost, bookingsSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const myBookingDates = useMemo(() => {
    const dates = new Set<string>();
    guestBookings.filter((b) => b.status === "confirmed").forEach((b) => {
      const checkIn = parseISO(String(b.date).slice(0, 10));
      for (let i = 0; i < b.duration; i++) {
        const d = addDays(checkIn, i);
        dates.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
      }
    });
    return dates;
  }, [guestBookings]);

  // The guest's confirmed stays as spanning bars (room-coloured ribbons on the
  // calendar), plus the nearest upcoming/current one to open the calendar on.
  const myStays = useMemo(
    () =>
      guestBookings
        .filter((b) => b.status === "confirmed")
        .map((b) => {
          const room = rooms.find((r) => r.id === b.room);
          return {
            // The backend reuses `id` across a room's stays, so identify a stay
            // uniquely by check-in date + room instead.
            id: `${String(b.date).slice(0, 10)}|${b.room}`,
            startKey: String(b.date).slice(0, 10),
            nights: b.duration,
            roomName: room?.name ?? "",
            roomColor: room?.color,
            // A confirmed stay is a paid one — an unpaid stay is a hold, and
            // holds are the separate list below. The backend's own total wins;
            // stayPaidFromNights only covers a backend that predates it.
            paid: typeof b.total === "number"
              ? b.total
              : stayPaidFromNights(String(b.date).slice(0, 10), b.duration, b.room, myGuestId, monthMap, b.fees),
          };
        }),
    [guestBookings, rooms, myGuestId, monthMap],
  );

  // Reserved (R) holds — rooms the host is holding for this guest that aren't paid
  // yet. NOT drawn as confirmed stays (myStays filters "confirmed"); surfaced only
  // in a gentle "please pay or it may be released" popup. Upcoming holds only.
  // What THIS guest pays, not what the room lists at.
  //
  // A returning guest on an agreed rate could only see it several taps into a
  // booking request, so the room cards quoted them a price that was not theirs.
  // Asking "what's my rate?" should not require starting a booking.
  const [myRates, setMyRates] = useState<Map<string, number>>(new Map());
  const [deals, setDeals] = useState<Deal[]>([]);
  // The prices the host set on room-nights, for the calendar and the room
  // picker to price a night by (util/nightPrice; host, 2026-12-31).
  const setPrices = useMemo(() => new Map(deals.map((d) => [`${d.room}|${d.night}`, d.price] as const)), [deals]);
  // Dollars off every night for a guest who has earned it. Fetched with the
  // rates so the room cards can strike her rate through and print what she
  // actually pays — she was only ever told about it inside My Bookings.
  const [myLoyaltyPerNight, setMyLoyaltyPerNight] = useState(0);
  // Credit the house owes this guest — taken off the total in the holds popup,
  // and shown in gold under the nav on every screen (GuestCreditRibbon), with
  // the host's reason for it.
  const [myCredit, setMyCredit] = useState(0);
  const [myCreditNote, setMyCreditNote] = useState("");
  useEffect(() => {
    if (!guestPhone || !currentHost) {
      setMyRates(new Map());
      setMyLoyaltyPerNight(0);
      // Cleared with the rest: the ribbon is on screen at all times now, so a
      // guest who taps "not me" must not leave the last guest's credit
      // showing to whoever picks up the phone next.
      setMyCredit(0);
      setMyCreditNote("");
      setMyGuestId(undefined);
      return;
    }
    fetchGuestByPhone(guestPhone, currentHost.id)
      .then((guest) => {
        const next = new Map<string, number>();
        (guest?.pricing ?? []).forEach((p: { room: string; price: number }) => {
          if (typeof p.price === "number") next.set(p.room, p.price);
        });
        setMyRates(next);
        setMyLoyaltyPerNight(Number(guest?.loyaltyDiscountPerNight) || 0);
        setMyCredit(Number(guest?.creditLeft) || 0);
        setMyCreditNote(guest?.creditNote ?? "");
        setMyGuestId(guest?.id);
      })
      // A rate we cannot fetch is simply not shown. The room's own price is
      // still there, and a wrong price is far worse than a missing one.
      .catch(() => { setMyRates(new Map()); setMyLoyaltyPerNight(0); setMyCredit(0); setMyCreditNote(""); setMyGuestId(undefined); });
  }, [guestPhone, currentHost, bookingsSeq]);

  const reservedStays = useMemo(
    () =>
      // Nothing until the ROOMS are known.
      //
      // The rooms and this guest's bookings come from separate requests, and the
      // bookings usually win. Room names were then resolved against an empty
      // list, so every hold opened as a purple "Room" and repainted into "Queen"
      // a second later — the guest watching their own booking change in front of
      // them. Waiting costs nothing: the popup has nothing worth showing before
      // it can name the room.
      rooms.length === 0
        ? []
        : guestBookings
        .filter((b) => b.status === "reserved")
        .map((b) => {
          const room = rooms.find((r) => r.id === b.room);
          const startKey = String(b.date).slice(0, 10);
          const checkIn = parseISO(startKey);
          return {
            id: `${startKey}|${b.room}`,
            startKey,
            roomName: room?.name ?? "Room",
            roomColor: room?.color,
            checkIn,
            checkOut: addDays(checkIn, b.duration),
            nights: b.duration,
            // What the stay was booked at, which is what the total to pay is
            // made of (bookedNightly). Without it, this guest's own agreed rate
            // where they have one, otherwise the room's. `??` and not `||` on
            // purpose: a family guest's rate is a real, deliberate 0 and must
            // not fall through to the room price.
            nightly: bookedNightly(b.total, b.duration, b.fees) ?? myRates.get(b.room) ?? room?.price,
            // Fees are per STAY though they are stored on every night; the
            // backend already hands back only the start night's, so this adds
            // them once and never once per night.
            // Split by sign: what she owes extra and what has come off are two
            // different things to someone reading a price she is about to pay.
            fees: (b.fees ?? [])
              .filter((f) => (Number(f.amount) || 0) > 0)
              .reduce((sum, f) => sum + (Number(f.amount) || 0), 0),
            discount: -(b.fees ?? [])
              .filter((f) => (Number(f.amount) || 0) < 0)
              .reduce((sum, f) => sum + (Number(f.amount) || 0), 0),
            expectedPayDate: b.expectedPayDate ?? "",
          };
        })
        .filter((h) => h.checkOut > startOfToday()),
    [guestBookings, rooms, myRates],
  );

  // What to send and where. Cleared when the holds themselves change: a total
  // beside the wrong rooms is worse than a moment without one (the popup works
  // it out from the guest's rate meanwhile). A plain re-read keeps the last
  // answer up, so the QR code does not blink when the guest comes back to it.
  const holdsKey = reservedStays.map((h) => `${h.id}x${h.nights}`).sort().join(",");
  useEffect(() => setToPay(null), [holdsKey, guestPhone, currentHost]);
  useEffect(() => {
    if (!guestPhone || !currentHost || !holdsKey) return;
    let live = true;
    fetchToPay(currentHost.id, guestPhone)
      .then((answer) => {
        if (!live) return;
        setToPay(answer);
        if (payLink.current && answer) {
          payLink.current = false;
          if (answer.total > 0) setPayOpen(true);
        }
      })
      // An older server, or no signal: Zelle to the host's number still shows.
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [holdsKey, guestPhone, currentHost, bookingsSeq]);
  const payWays = toPay ?? (currentHost?.phone ? { zellePhone: currentHost.phone, zelleName: currentHost.name } : null);
  // A $0 rate is family, not a bug: they are never shown a Pay button.
  const owesNothing = toPay ? toPay.total <= 0 : reservedStays.every((h) => h.nightly === 0);
  const openPay = canPay(payWays) && !owesNothing ? () => setPayOpen(true) : undefined;

  // Auto-open the holds popup once per OPENING of TiBook, per unique set of
  // holds — so it nudges without nagging as the guest moves around inside the
  // app, and a new hold re-triggers it. The amber banner reopens it anytime.
  //
  // Held in a ref, NOT sessionStorage. Session storage lives as long as the
  // browsing context, and a phone keeps that context alive when the app is
  // backgrounded — so a guest who saw this once never saw it again until they
  // killed TiBook outright. A ref resets on a real page load, which is what
  // "opening TiBook" actually means, while still surviving every re-render and
  // every sheet opened and closed in between.
  //
  // Money is outstanding here. Once per opening is the right side of the line
  // between reminding somebody and pestering them.
  useEffect(() => {
    if (reservedStays.length === 0) return;
    const sig = reservedStays
      .map((s) => `${s.roomName}|${format(s.checkIn, "yyyy-MM-dd")}`)
      .sort()
      .join(",");
    if (reservedAutoShownRef.current === sig) return;
    reservedAutoShownRef.current = sig;
    setReservedPopupOpen(true);
  }, [reservedStays]);

  // On open, a returning guest lands on their next stay (not a blank "today").
  // Only once, and never while they're actively picking new dates.
  const didNavToStayRef = useRef(false);
  useEffect(() => {
    if (didNavToStayRef.current || isSelecting) return;
    const today = startOfToday();
    const next = myStays
      .filter((s) => addDays(parseISO(s.startKey), s.nights) > today) // checks out in the future
      .sort((a, b) => (a.startKey < b.startKey ? -1 : 1))[0];
    if (!next) return;
    didNavToStayRef.current = true;
    const d = parseISO(next.startKey);
    setScrollToMonthTrigger({ month: new Date(d.getFullYear(), d.getMonth(), 1), seq: Date.now() });
  }, [myStays, isSelecting]);

  // On open, a month sold out in every room is skipped: the calendar opens on
  // the first month, from today, with a night some room is free. See
  // util/firstOpenMonth for why.
  //
  // Once only, when the rooms and nights first arrive — after that, where the
  // calendar sits is the guest's to move. A returning guest's next stay above
  // wins: it is where they asked to be. That jump can land after this one (their
  // bookings load separately), in which case it simply moves the calendar on.
  //
  // "Free" is the grid's own rule, whole house: bookings, held (R) stays and
  // per-room blocks through availableRoomsForDate, and a whole-day block,
  // which the grid prints as blocked and never as bookable. The held stays
  // arrive in the same step as the nights (one batched render, in the load
  // above), so this never runs with the nights but without the holds — which
  // would count a held night as free, and a held night is occupied.
  const didSkipSoldOutRef = useRef(false);
  useEffect(() => {
    if (didSkipSoldOutRef.current || didNavToStayRef.current || isSelecting) return;
    if (!rooms.some((r) => r.active) || days.length === 0) return;
    didSkipSoldOutRef.current = true;
    const today = startOfToday();
    const month = firstOpenMonth(today, MONTHS_FORWARD, (key) =>
      monthMap.get(key)?.isBlocked ? 0 : availableRoomsForDate(parseISO(key), true).length,
    );
    if (month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()) return;
    setScrollToMonthTrigger({ month, seq: Date.now() });
  }, [rooms, days, reservedMap, isSelecting]); // eslint-disable-line react-hooks/exhaustive-deps

  const keyOfDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  // Rooms actually free on a given date, within the current room scope — or
  // across the whole house with `everyRoom`, for questions about the house
  // rather than about the rooms this guest has picked.
  const availableRoomsForDate = (date: Date, everyRoom = false) => {
    const key = keyOfDate(date);
    const scopedRooms = rooms.filter((r) => r.active && (everyRoom || selectedRoomIds === null || selectedRoomIds.has(r.id)));
    const day = monthMap.get(key);
    const bookedIds = new Set<string>([
      ...(day?.bookings.map((b) => b.room?.id).filter(Boolean) as string[] ?? []),
      ...(reservedMap.get(key) ?? []),
      ...((day?.blockedRooms?.map((r) => r?.id).filter(Boolean) as string[]) ?? []),
    ]);
    return scopedRooms.filter((r) => !bookedIds.has(r.id));
  };

  // Commit a date to the cart for a specific room. The choice is PER DATE only —
  // it must NOT lock the global room filter, or every other date would be forced
  // into this same room. Each new date re-asks so the guest can mix rooms.
  const addCartDateForRoom = (date: Date, roomId: string) => {
    expandCal();
    setScrollToMonthTrigger({ month: new Date(date.getFullYear(), date.getMonth(), 1), seq: Date.now() });
    setCartDates((prev) => new Map(prev).set(keyOfDate(date), roomId));
    setRoomPickerDate(null);
  };

  // Flexible guest: no room preference (null) — the host assigns any free room.
  // The filter is left untouched so the rest of the stay can also be added "any".
  const addCartDateAny = (date: Date) => {
    expandCal();
    setScrollToMonthTrigger({ month: new Date(date.getFullYear(), date.getMonth(), 1), seq: Date.now() });
    setCartDates((prev) => new Map(prev).set(keyOfDate(date), null));
    setRoomPickerDate(null);
  };

  // "Book another room" for an existing stay's exact dates: rooms free on EVERY
  // night of the range (the guest's current room is booked those nights, so it's
  // naturally excluded — they only see OTHER options).
  const availableRoomsForRange = (checkIn: Date, nights: number) => {
    const freeOn = (date: Date, r: roomType) => {
      const key = keyOfDate(date);
      const day = monthMap.get(key);
      const bookedIds = new Set<string>([
        ...(day?.bookings.map((b) => b.room?.id).filter(Boolean) as string[] ?? []),
        ...(reservedMap.get(key) ?? []),
        ...((day?.blockedRooms?.map((rm) => rm?.id).filter(Boolean) as string[]) ?? []),
      ]);
      return !bookedIds.has(r.id);
    };
    const nightsArr = Array.from({ length: nights }, (_, i) => addDays(checkIn, i));
    return rooms.filter((r) => r.active && nightsArr.every((d) => freeOn(d, r)));
  };

  // Start a fresh selection over the whole range for the chosen room (or "any"),
  // then the guest reviews and hits "Book".
  const startRangeSelection = (checkIn: Date, nights: number, roomId: string | null) => {
    expandCal();
    if (roomId) setSelectedRoomIds(new Set([roomId]));
    setScrollToMonthTrigger({ month: new Date(checkIn.getFullYear(), checkIn.getMonth(), 1), seq: Date.now() });
    const next = new Map<string, string | null>();
    for (let i = 0; i < nights; i++) next.set(keyOfDate(addDays(checkIn, i)), roomId);
    setCartDates(next);
    setBookAnother(null);
  };

  const toggleCartDate = (date: Date) => {
    const key = keyOfDate(date);
    // Tapping an already-selected date removes it.
    if (cartDates.has(key)) {
      setCartDates((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
      return;
    }
    expandCal();
    setScrollToMonthTrigger({ month: new Date(date.getFullYear(), date.getMonth(), 1), seq: Date.now() });
    // A US holiday always stops at the picker, which says it is one — even
    // where a tap would otherwise add the night straight away. A returning
    // guest tapping through their usual nights is exactly who added a holiday
    // without noticing and then had to cancel it (2026-10-05).
    if (usHolidayOn(key) && availableRoomsForDate(date).length > 0) {
      setRoomPickerDate(date);
      return;
    }
    // A room is already chosen (single-room filter) → add straight away.
    if (selectedRoomIds?.size === 1) {
      setCartDates((prev) => new Map(prev).set(key, Array.from(selectedRoomIds)[0]));
      return;
    }
    // Already building an "Any room" stay (every picked date is room-less) → keep
    // adding "any" without re-asking.
    const vals = [...cartDates.values()];
    if (vals.length > 0 && vals.every((v) => v === null)) {
      setCartDates((prev) => new Map(prev).set(key, null));
      return;
    }
    // Otherwise open the picker to DISCLOSE which room(s) are free and let the
    // guest choose (or "Any") — even for "1 left" it names the exact room.
    if (availableRoomsForDate(date).length > 0) setRoomPickerDate(date);
  };

  // The server's saved wish list after a change to night `key`: it is the
  // truth, so saved and on-screen both follow it. Other nights starred this
  // visit and not yet sent stay as they are.
  const applySavedWishList = (dates: string[], key: string) => {
    const saved = new Set<string>(dates);
    setPersistedWishListDates(saved);
    setWishListDates((prev) => {
      const next = new Set([...prev].filter((d) => d !== key || saved.has(d)));
      saved.forEach((d) => next.add(d));
      return next;
    });
  };

  const handleWishListClick = (date: Date) => {
    expandCal();
    setScrollToMonthTrigger({ month: new Date(date.getFullYear(), date.getMonth(), 1), seq: Date.now() });
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    // A night already SAVED asks first (WishListDatePopup). A night starred
    // this visit and not yet sent still toggles on the spot — nothing is
    // saved yet, so there is nothing to confirm.
    if (persistedWishListDates.has(key)) {
      setWishPopupDate(date);
      return;
    }
    setWishListDates((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  };

  // Called wherever a guest has just identified themselves by phone. Saves it
  // if they have already said yes; asks them if they have never been asked.
  // A guest who said no is neither saved nor asked again — their answer stands
  // until they clear this browser.
  const rememberOrAsk = (
    phone: string,
    name?: string,
    { afterSuccess = false, auto = false }: { afterSuccess?: boolean; auto?: boolean } = {},
  ) => {
    if (!phone.trim()) return;
    // The host looking as a guest is not that guest identifying themselves.
    // Saving the number would greet the guest on the HOST's browser from then
    // on; linking the visit would list the guest in TiBook visitors for a look
    // they never took; and the consent question is the guest's to answer. Nor
    // is the Hero look forced on the host's browser for them.
    if (hostView) return;
    // A guest who has just told us their number is not a stranger any more, so
    // the house puts them in Hero. Enforced rather than offered: it overrides a
    // look they had chosen before, and it is saved like any other choice so it
    // is still there on their next visit.
    //
    // They are not stuck with it. The Look menu behaves exactly as it always
    // has afterwards, so Classic is one tap away for anyone who wants it back.
    //
    // Set here, and not in the handlers that call this, because this function
    // is already the one place that means "a guest has just identified
    // themselves by phone" — a second list of those call sites would eventually
    // disagree with this one.
    //
    // Except when `auto`: the bookings sheet re-submits a number it already had
    // the moment it opens, and the guest typed nothing. Counting that would
    // undo their chosen look every time they glanced at their own stays, which
    // is the opposite of leaving the choice with them.
    if (!auto) setHeroOwed(true);
    const consent = getConsent();
    if (consent === "allowed") {
      rememberGuest(phone, name);
      // Their yes is already on file, so today's visit can say who it was.
      linkTiBookVisitToGuest(import.meta.env.VITE_TI_BOOK_HOST_ID, phone);
      return;
    }
    if (consent === null) {
      pendingConsentNameRef.current = name ?? "";
      setPendingConsentPhone(phone);
      if (afterSuccess) setConsentOverModal(true);
    }
  };

  const handlePhoneConfirmed = (phone: string, name?: string, opts?: { auto?: boolean }) => {
    setGuestPhone(phone);
    if (name?.trim()) setGuestName(name);
    rememberOrAsk(phone, name, { auto: opts?.auto });
    if (currentHost) {
      getGuestWishList(currentHost.id, phone)
        .then((result) => {
          const dates = new Set<string>(result.dates);
          setWishListDates(dates);
          setPersistedWishListDates(new Set(dates));
        })
        .catch(() => {});
    }
  };

  const findFirstAvailableDate = (month: Date): Date => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const candidate = new Date(month.getFullYear(), month.getMonth(), d);
      if (candidate < today) continue;
      const key = `${candidate.getFullYear()}-${String(candidate.getMonth() + 1).padStart(2, "0")}-${String(candidate.getDate()).padStart(2, "0")}`;
      const day = monthMap.get(key);
      if (!day || (!day.isBlocked && day.bookings.length === 0)) return candidate;
    }
    return new Date(month.getFullYear(), month.getMonth(), 1);
  };

  const openBookingModal = (date: Date | null) => {
    setSelectedDate(date ?? findFirstAvailableDate(currentMonth));
    setIsBookingModalOpen(true);
  };

  // Memoised so the calendar's list view can skip redrawing months while the
  // guest drags the grip: a fresh Set every render looked like new wish-list
  // news to it and redrew every row, every frame.
  const newWishListDates = useMemo(
    () => new Set([...wishListDates].filter((d) => !persistedWishListDates.has(d))),
    [wishListDates, persistedWishListDates],
  );
  const hasSelection = cartDates.size > 0 || newWishListDates.size > 0;
  useEffect(() => {
    const nav = navWrapRef.current;
    const bar = selectionBarRef.current;
    const measure = () => {
      if (nav) setNavH(nav.offsetHeight);
      setSelectionBarH(bar ? bar.offsetHeight : 0);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (nav) ro.observe(nav);
    if (bar) ro.observe(bar);
    return () => ro.disconnect();
  }, [layout, currentHost, hasSelection]);
  const barLabel = cartDates.size > 0 && newWishListDates.size > 0
    ? t(cartDates.size > 1 ? "{n} dates · ★ {w} wish list" : "{n} date · ★ {w} wish list", { n: cartDates.size, w: newWishListDates.size })
    : cartDates.size > 0
    ? t(cartDates.size > 1 ? "{n} dates selected" : "{n} date selected", { n: cartDates.size })
    : t(newWishListDates.size > 1 ? "★ {n} wish list dates" : "★ {n} wish list date", { n: newWishListDates.size });

  // The same name the nav bar greets them by. Tying the two together means the
  // banner can only shrink on a screen that already says who the guest is —
  // a stranger is never quietly dropped into the reduced view.
  const greetedName = guestBookings.find((b) => b.guestName)?.guestName ?? guestName;
  const isReturningGuest = !!greetedName.trim();
  // Somebody this browser has booked with before. Deliberately the PHONE, not
  // the name: the phone is what is saved first and what every lookup keys on,
  // and a guest whose name never came back is still not a stranger.
  const isKnownVisitor = isReturningGuest || !!guestPhone.trim();

  // Every overlay that takes the whole screen. The floating host button steps
  // aside for these — see the note where it is rendered.
  const modalOwnsScreen =
    myBookingsOpen ||
    isBookingModalOpen ||
    chatOpen ||
    askTTOpen ||
    statsOpen ||
    reservedPopupOpen ||
    payOpen ||
    wishFreeOpen ||
    !!stayPopupId ||
    !!bookAnother ||
    !!heroGalleryRoom ||
    !!roomPickerDate ||
    !!pendingConsentPhone;

  // What TT is allowed to know. Availability is the same rule the calendar and
  // the room picker use (`availableRoomsForDate`, whole house), handed over as
  // a function so TT never holds the day records — those carry other guests'
  // names, and TT only ever needs "which rooms are free that night".
  // Rooms go through `toTTRoom`, which copies the id, name and listing link
  // and nothing else: the room record carries the door code (`roomCode`), and
  // what TT is never given it can never say. The host is a first name, never
  // the record with its phone, email and door code. See askTT.ts, "Privacy".
  // The rooms a returning guest stays in, most-used first — ONE list, read by
  // Ask TT's greeting and by the usual-stay popup alike. With a pattern: every
  // room across their habits (bookingHabit ranking: nights in the last six
  // months, the pattern's own stays first). Without one: the room of their last
  // stay. Rooms no longer let are left out.
  const theirRooms = useMemo((): { ids: string[]; are: "usual" | "last" } => {
    const today = startOfToday();
    const active = new Set(rooms.filter((r) => r.active).map((r) => r.id));
    const stays = guestBookings.map((b) => ({ start: String(b.date).slice(0, 10), nights: b.duration, roomId: b.room }));
    const ranked = [
      ...new Set(
        habitsOf(stays, today)
          .flatMap((h) => h.rooms)
          .filter((id) => active.has(id)),
      ),
    ];
    if (ranked.length) return { ids: ranked, are: "usual" };
    const last = [...stays].sort((a, b) => a.start.localeCompare(b.start)).filter((st) => active.has(st.roomId)).pop();
    return { ids: last ? [last.roomId] : [], are: "last" };
  }, [guestBookings, rooms]);

  // The room panel in a returning guest's order: their rooms first, most-used
  // first, then the rest by price (as before). Both layouts read this — the
  // Hero deck and the classic room cards — so neither re-sorts by price and
  // sinks their rooms again.
  const roomsForGuest = useMemo(() => {
    const rank = (id: string) => {
      const i = theirRooms.ids.indexOf(id);
      return i === -1 ? theirRooms.ids.length : i;
    };
    return [...rooms].sort((a, b) => rank(a.id) - rank(b.id) || b.price - a.price);
  }, [rooms, theirRooms]);

  // Signed in, their rooms are PICKED at once — the panel opens on Cute,
  // Queen, Chill and King for Srinivas, and the calendar shows those rooms.
  // It used to open on "Any room is fine" as if TiBook had never met them
  // (host, 2026-10-07: "Once the guest login, we should immediately know the
  // rooms that guest like … like preselecting the room"). Once per guest, and
  // only over "any room": a room they already picked is theirs to keep, and
  // anything they change afterwards stays changed.
  const preselectedFor = useRef<string | null>(null);
  const theirRoomsKey = theirRooms.ids.join(",");
  useEffect(() => {
    if (!guestPhone || theirRooms.ids.length === 0) return;
    if (preselectedFor.current === guestPhone) return;
    preselectedFor.current = guestPhone;
    setSelectedRoomIds((prev) => prev ?? new Set(theirRooms.ids));
    // theirRoomsKey stands in for the array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guestPhone, theirRoomsKey]);

  const askTTContext: AskTTContext = {
    today: startOfToday(),
    rooms: rooms.filter((r) => r.active).map(toTTRoom),
    freeRoomsOn: (key) => availableRoomsForDate(parseISO(key), true).map(toTTRoom),
    myRates,
    hostFirstName: (currentHost?.name ?? "").trim().split(/\s+/)[0] || "your host",
    hostCanCall: !!currentHost?.phone,
    hostUnread: unreadFromHost,
    cancellationFullRefundDays: currentHost?.cancellationFullRefundDays,
    cancellationHalfRefundDays: currentHost?.cancellationHalfRefundDays,
    houseRules: currentHost?.houseRules,
    reviews: {
      ...publishedReviews,
      // The figures the host banner already shows, so TT and the banner say
      // the same rating.
      rating: currentHost?.airbnbRating || undefined,
      count: currentHost?.airbnbReviewCount || undefined,
    },
    // Somebody this device knows by phone is a returning guest to TT: it
    // greets them back, leads with their usual room and wish list, and its
    // buttons go on to the request. Their OWN stays and wish list only.
    guest: isKnownVisitor
      ? {
          firstName: greetedName.trim().split(/\s+/)[0] ?? "",
          // The same rooms, in the same order, the popup names (theirRooms).
          usualRoomId:
            theirRooms.ids[0] ??
            usualRoomOf(
              guestBookings.filter((b) => b.status === "confirmed").map((b) => ({ roomId: b.room, nights: b.duration })),
              rooms.filter((r) => r.active).map(toTTRoom),
            ),
          usualRoomIds: theirRooms.ids.slice(0, 4),
          roomsAre: theirRooms.are,
          wishList: [...wishListDates]
            .filter((d) => d >= keyOfDate(startOfToday()) && !myBookingDates.has(d))
            .sort(),
        }
      : undefined,
  };

  // TT's buttons do the thing, then get out of the way so the guest sees it
  // done: nights land in the selection with the calendar open on their month.
  // A regular's usual stay, and the next stays TiBook proposes from it — worked
  // out from their own stays and the calendar, nothing asked of them (see
  // util/bookingHabit). Their usual rooms that are no longer let are dropped;
  // a night is free only where nothing is booked, held or blocked.
  // Shown once per visit — opened by the effect below, closed for good by the
  // guest (Not now, a tap outside, or picking a stay).
  const [usualOpen, setUsualOpen] = useState(false);
  // Nights the guest unticked in the usual-stay popup. Kept HERE so closing
  // and reopening the popup keeps their picks, and "★ N stays" counts what is
  // still ticked (see UsualStayCard `off`). For this visit only.
  const [usualOff, setUsualOff] = useState<Set<string>>(() => new Set());
  const usualShown = useRef(false);
  // The phone TiBook already knew when this visit began. A guest who gives
  // their phone DURING the visit has just introduced themselves, and is greeted
  // with the proposal whatever an earlier "Not now" said — the snooze is for a
  // guest who merely opens TiBook again (host, 2026-10-07: after entering the
  // phone only the header button showed, "I want to pop it up by default").
  const phoneAtStart = useRef(guestPhone);
  const usualStay = useMemo(() => {
    if (!isKnownVisitor || guestBookings.length === 0) return null;
    const today = startOfToday();
    const active = new Set(rooms.filter((r) => r.active).map((r) => r.id));
    const stays = guestBookings.map((b) => ({ start: String(b.date).slice(0, 10), nights: b.duration, roomId: b.room }));
    const habits = habitsOf(stays, today)
      .map((h) => ({ ...h, rooms: h.rooms.filter((id) => active.has(id)) }))
      .filter((h) => h.rooms.length > 0);
    const isFree = (roomId: string, night: string) =>
      availableRoomsForDate(parseISO(night), true).some((r) => r.id === roomId);
    if (habits.length === 0) {
      // No pattern yet: their last stay as the example, if they have nothing
      // booked ahead (see bookingHabit.lastStayOffer).
      const party0 = Math.max(1, ...guestBookings.map((b) => b.numberOfGuests ?? 1));
      const others0 = rooms.filter((r) => r.active && maxGuestsOf(toTTRoom(r)) >= party0).map((r) => r.id);
      const offer = lastStayOffer(stays, today, isFree, others0, active);
      if (!offer) return null;
      return {
        habits: [offer.habit],
        series: { lastBooked: null, until: offer.proposals[offer.proposals.length - 1].nights.slice(-1)[0], proposals: offer.proposals },
        fill: { taken: 0, known: 0 },
        signature: `last:${offer.proposals.map((p) => `${p.start}:${p.roomId}`).join("|")}`,
        lastStay: offer.last,
      };
    }
    // Regulars book months ahead: the proposal is the months AFTER their last
    // booked stay (and any week left open before it), not the next few weeks.
    // Rooms beyond their own, for a week none of theirs is free: active, and
    // big enough for the most guests they have brought.
    const party = Math.max(1, ...guestBookings.map((b) => b.numberOfGuests ?? 1));
    const otherRooms = rooms
      .filter((r) => r.active && maxGuestsOf(toTTRoom(r)) >= party)
      .map((r) => r.id);
    const series = seriesFor(habits, today, isFree, stays, undefined, otherRooms);
    if (series.proposals.length === 0) return null;
    // "Already booked N of the next weeks" counts OTHER guests only. A week the
    // guest holds themselves is left out of the count: Rostam was told Chill was
    // "booked 7 of the next 8 weeks" when the seven were his own stays, which
    // read as someone else taking his room (host's screenshot, 2026-10-07).
    const theirNights = new Set(stays.flatMap((st) => Array.from({ length: st.nights }, (_, i) => keyOfDate(addDays(parseISO(st.start), i)))));
    const takenByOthers = (roomId: string, night: string) => (theirNights.has(night) ? null : isFree(roomId, night));
    const fill = fillRate(habits[0], habits[0].rooms[0], today, takenByOthers, 8);
    // What counts as "something new" for the quiet week: the stays on offer, and
    // whether their room has started filling.
    const goingFast = fill.known >= 3 && fill.taken / fill.known >= 0.5;
    const signature = `${series.proposals.map((p) => `${p.start}:${p.roomId}`).join("|")}#${goingFast}`;
    return { habits, series, fill, signature, lastStay: undefined };
    // availableRoomsForDate reads monthMap, reservedMap and rooms.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isKnownVisitor, guestBookings, rooms, monthMap, reservedMap]);
  // Wished-for nights that are free right now, by the calendar's own rule
  // across the whole house. A night the guest already has, holds or has asked
  // for is no longer a wish — the backend's job skips the same nights. The job
  // tells the guest in their chat; this is what the chat's "tap Book it" lands on.
  const freeWishNights = useMemo(() => {
    const todayKey = keyOfDate(new Date());
    const theirs = new Set<string>();
    guestBookings
      .filter((b) => b.status === "confirmed" || b.status === "pending" || b.status === "reserved")
      .forEach((b) => {
        const checkIn = parseISO(String(b.date).slice(0, 10));
        for (let i = 0; i < b.duration; i++) theirs.add(keyOfDate(addDays(checkIn, i)));
      });
    return [...persistedWishListDates]
      .filter((k) => k >= todayKey && !theirs.has(k))
      .sort()
      .map((night) => ({ night, rooms: availableRoomsForDate(parseISO(night), true) }))
      .filter((n) => n.rooms.length > 0);
    // availableRoomsForDate reads monthMap, reservedMap and rooms.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistedWishListDates, guestBookings, rooms, monthMap, reservedMap]);

  const closeWishFree = () => {
    wishFreeUp.current = false;
    setWishFreeOpen(false);
  };

  // Once per visit, over a quiet page, like the usual-stay proposal — and
  // ahead of it: a freed night goes to whoever asks first, a usual stay waits.
  useEffect(() => {
    if (freeWishNights.length === 0 || wishFreeShown.current) return;
    if (
      isBookingModalOpen || myBookingsOpen || chatOpen || askTTOpen || statsOpen ||
      reservedPopupOpen || usualOpen || stayPopupId || heroGalleryRoom || pendingConsentPhone
    ) return;
    wishFreeShown.current = true;
    wishFreeUp.current = true;
    setWishFreeOpen(true);
  }, [freeWishNights, isBookingModalOpen, myBookingsOpen, chatOpen, askTTOpen, statsOpen, reservedPopupOpen, usualOpen, stayPopupId, heroGalleryRoom, pendingConsentPhone]);

  // While it is open, read the live calendar, so a night someone else takes
  // meanwhile drops off the card rather than failing at Send.
  useEffect(() => {
    if (!wishFreeOpen) return;
    refreshCalendar(true);
    const t = setInterval(() => refreshCalendar(true), 60_000);
    return () => clearInterval(t);
  }, [wishFreeOpen, refreshCalendar]);

  // The nights into the request, then Review Request — the guest still reads it
  // and sends it. One free room is named; with several, the request goes as
  // "any room" and the host assigns one, as when a guest picks "Any".
  const bookWishNights = () => {
    closeWishFree();
    if (freeWishNights.length === 0) return;
    expandCal();
    const firstNight = parseISO(freeWishNights[0].night);
    setScrollToMonthTrigger({ month: new Date(firstNight.getFullYear(), firstNight.getMonth(), 1), seq: Date.now() });
    setCartDates((prev) => {
      const next = new Map(prev);
      freeWishNights.forEach(({ night, rooms }) => next.set(night, rooms.length === 1 ? rooms[0].id : null));
      return next;
    });
    openBookingModal(firstNight);
  };

  // "★ N stays" — the header button's count, hidden while the popup is open.
  const usualCount = usualStay && !usualOpen ? chosenStays(usualStay.series.proposals, usualOff).length : undefined;

  // Opens the proposal once per visit, and only over a quiet page: never on top
  // of the request, the bookings sheet, a chat, the pending-payment notice or the
  // phone consent, so two popups never stack. It waits for them to close.
  useEffect(() => {
    if (!usualStay || usualShown.current) return;
    // Shut for a week after "Not now", unless what is on offer has changed —
    // or the guest has just given their phone this visit.
    const justIdentified = guestPhone.trim() !== "" && guestPhone !== phoneAtStart.current;
    if (!justIdentified && isSnoozed(usualStay.signature)) return;
    if (
      isBookingModalOpen || myBookingsOpen || chatOpen || askTTOpen || statsOpen ||
      reservedPopupOpen || stayPopupId || heroGalleryRoom || pendingConsentPhone
    ) return;
    // A free wished-for night goes first (see the effect above).
    if (wishFreeUp.current || (freeWishNights.length > 0 && !wishFreeShown.current)) return;
    usualShown.current = true;
    setUsualOpen(true);
  }, [usualStay, guestPhone, isBookingModalOpen, myBookingsOpen, chatOpen, askTTOpen, statsOpen, reservedPopupOpen, stayPopupId, heroGalleryRoom, pendingConsentPhone, wishFreeOpen, freeWishNights]);

  // Many stays at once, each in its own room, into the request — the guest
  // reads them all in Review Request and sends them; each goes to the host as
  // its own request.
  const requestStays = (list: Proposal[]) => {
    if (list.length === 0) return;
    expandCal();
    const firstNight = parseISO(list[0].nights[0]);
    setScrollToMonthTrigger({ month: new Date(firstNight.getFullYear(), firstNight.getMonth(), 1), seq: Date.now() });
    setCartDates((prev) => {
      const next = new Map(prev);
      list.forEach((p) => p.nights.forEach((n) => next.set(n, p.roomId)));
      return next;
    });
    openBookingModal(firstNight);
  };

  // While the proposal is open it reads the live calendar: once as it opens,
  // then every minute, so a night booked meanwhile drops off the list (or moves
  // to another free room) while the guest is looking at it.
  useEffect(() => {
    if (!usualOpen) return;
    refreshCalendar(true);
    const t = setInterval(() => refreshCalendar(true), 60_000);
    return () => clearInterval(t);
  }, [usualOpen, refreshCalendar]);

  const onTTAction = (a: Exclude<TTAction, { kind: "ask" }>) => {
    setAskTTOpen(false);
    switch (a.kind) {
      case "pick": {
        expandCal();
        const firstNight = parseISO(a.dates[0]);
        setScrollToMonthTrigger({ month: new Date(firstNight.getFullYear(), firstNight.getMonth(), 1), seq: Date.now() });
        // Added to what is already picked rather than replacing it: a guest
        // asking about a second stretch keeps the first.
        setCartDates((prev) => {
          const next = new Map(prev);
          a.dates.forEach((d) => next.set(d, a.roomId));
          return next;
        });
        // A returning guest's "Request King →" goes on to Review Request with
        // those nights in it — the same modal the selection bar opens, so the
        // guest still reads it and sends it themselves.
        if (a.review) openBookingModal(firstNight);
        return;
      }
      case "wish": {
        const firstNight = parseISO(a.dates[0]);
        setScrollToMonthTrigger({ month: new Date(firstNight.getFullYear(), firstNight.getMonth(), 1), seq: Date.now() });
        setWishListDates((prev) => new Set([...prev, ...a.dates]));
        return;
      }
      case "room":
        setSelectedRoomIds(new Set([a.roomId]));
        return;
      case "photos": {
        const room = rooms.find((r) => r.id === a.roomId);
        if (room) setHeroGalleryRoom(room);
        return;
      }
      case "chat":
        setChatOpen(true);
        return;
      case "call":
        if (currentHost?.phone) window.location.href = `tel:${currentHost.phone}`;
        return;
      case "text":
        // Opens their messages app with the greeting typed, as the old bubble did.
        if (currentHost?.phone)
          window.location.href = `sms:${currentHost.phone}?&body=${encodeURIComponent(`Hi ${currentHost.name}, `)}`;
        return;
      case "bookings":
        setBookingsFocusKey(null);
        setMyBookingsOpen(true);
        return;
      case "request":
        openBookingModal(null);
        return;
    }
  };

  // A booking TT made in the conversation (ttBooking.ts). The same request the
  // form files, so the host's Requests screen cannot tell them apart; and the
  // same remembering afterwards, through rememberOrAsk — the one place that
  // decides whether a guest's number is kept.
  //
  // On the dev server it is shown and NOT sent: `/api` there is production.
  // VITE_TT_SEND_BOOKINGS_IN_DEV=true sends it, for a local backend.
  const ttDryRun = ttBookingIsDryRun({
    dev: import.meta.env.DEV,
    sendInDev: import.meta.env.VITE_TT_SEND_BOOKINGS_IN_DEV === "true",
  });
  const sendTTBooking = async (request: TTBookingRequest): Promise<TTSendOutcome> => {
    if (ttDryRun) {
      console.info("[Ask TT test mode] booking request NOT sent:", request);
      return "dryRun";
    }
    const saved = await createBookingRequest(request);
    setGuestPhone(request.guestPhone);
    setGuestName(request.guestName);
    rememberOrAsk(request.guestPhone, request.guestName, { afterSuccess: true });
    setBookingsSeq((n) => n + 1);
    // The server books a request for a free room as it arrives and answers
    // with it confirmed; TT then says "Booked", not "wait for the host".
    return saved?.status === "confirmed" ? "booked" : "sent";
  };

  // Which TT callout this guest is owed: the booking helper for somebody new,
  // the quick way to book for somebody back. None while a sheet owns the
  // screen — a callout pointing at a button behind a modal points at nothing.
  // None while TiBook is offering the guest their own language either: TT's
  // callout is in English until they answer, and comes afterwards in whichever
  // language they picked.
  const ttNudge: TTNudge | null = modalOwnsScreen || suggestLang ? null : isKnownVisitor ? "returning" : "new";

  // DYNAMIC viewport height. Plain 100vh (h-screen) is the height the page would
  // have with the browser chrome hidden, so on an iPhone the layout is taller
  // than the screen actually showing it — the header stack fills what you can
  // see and the calendar sits below the fold, looking like it never rendered.
  // 100dvh tracks the visible height; h-screen stays as the fallback for
  // anything without dvh. Same fix TiMag's root already carries.
  //
  // Hero goes further and pins the root to the screen's edges (fixed inset-0),
  // taking no viewport unit at all. In the INSTALLED TiBook app 100dvh still
  // came out taller than the screen, and after the keyboard had been up the
  // page was left scrolled — either way overflow-hidden cut off the bottom,
  // and in Hero the bottom is the bar with Request a Booking on it (Anh-Tri,
  // 2026-10-12). Both layouts have since moved on to scrolling as a page
  // (below).
  return (
    <div
      /* The vivid skin hangs off the root: the radius knob in index.css is
         inherited, so every rounded corner below opens up at once, and the neon
         wash sits behind the whole app rather than behind one panel. Classic
         carries neither class and is byte-for-byte the TiBook it always was. */
      // Hero is no longer pinned to the screen (fixed inset-0, overflow-hidden):
      // it scrolls as a page so the browser can slide its address bar away,
      // with its nav and bottom bar sticky (HeroShell, host 2026-10-12). Sticky
      // also keeps Request a Booking on screen after the keyboard — what the
      // pinned root was for. The stacked layout followed (host, 2026-10-14):
      // its screen-high, overflow-hidden root is what kept the address bar
      // from ever hiding for a new guest.
      className={`flex min-h-[100dvh] flex-col ${
        vibe === "vivid" ? "tibook-vibe-vivid tibook-vibe-vivid-backdrop" : ""
      }`}
    >
      {/* The host's own bar, so it is in TiMag's colours rather than the
          theme's: nothing a guest is ever shown looks like it, so the host
          cannot mistake it for part of what the guest sees. English, like
          everything TiBook says to the host. Anything sent from this tab —
          a request, a wish, a message — still goes in the guest's name, and
          the bar says so. */}
      {hostView && (
        <div className="flex items-center gap-3 bg-gray-900 px-4 py-2 text-sm text-white">
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Host view</span>
            {" · "}TiBook as {guestName || "this guest"} sees it. Anything you send here goes in their name.
          </span>
          <button
            type="button"
            onClick={leaveHostView}
            className="shrink-0 rounded-lg border border-white/30 px-2.5 py-1 text-xs font-semibold hover:bg-white/10"
          >
            Leave
          </button>
        </div>
      )}
      {layout === "hero" ? (
        !currentHost ? (
          /* Hero waits on its own. Falling through to the stacked branch while
             the host loaded meant a guest who chose Hero got a flash of the
             nav bar, the banner and the room strip — the layout they did not
             pick — every time they opened the app. */
          <div className={`flex min-h-0 flex-1 flex-col items-center justify-center gap-3 ${theme.surface}`}>
            <span className={`h-6 w-6 animate-spin rounded-full border-2 ${theme.spinner}`} />
            <p className={`text-sm ${theme.surfaceMuted}`}>{t("Loading…")}</p>
          </div>
        ) : (
        /* Same state, same handlers, same calendar — a different arrangement
           of them. Everything below this block (the modals, the consent gate,
           the popups) is shared, so a guest switching look mid-visit keeps
           their dates, their wish list and their place in the month. */
        <HeroShell
          host={currentHost}
          rooms={roomsForGuest}
          monthMap={monthMap}
          selectedRoomIds={selectedRoomIds}
          onSelectRoom={(id) => setSelectedRoomIds(id ? new Set([id]) : null)}
          onToggleRoom={handleToggleRoom}
          deals={deals}
          myRates={myRates}
          loyaltyPerNight={myLoyaltyPerNight}
          roomRatings={publishedReviews.roomRatings}
          onRoomReviews={openRoomReviews}
          cartDates={cartDates}
          wishListDates={wishListDates}
          newWishListDates={newWishListDates}
          myBookingDates={myBookingDates}
          myStays={myStays}
          reservedStays={reservedStays}
          reservedMap={reservedMap}
          currentMonth={currentMonth}
          onMonthChange={setCurrentMonth}
          onDateClick={toggleCartDate}
          onWishListClick={handleWishListClick}
          onMyStayClick={setStayPopupId}
          onMyStayDetails={openStayDetails}
          onReservedClick={() => setReservedPopupOpen(true)}
          onPay={openPay}
          scrollToTodayTrigger={scrollToTodayTrigger}
          scrollToMonthTrigger={scrollToMonthTrigger ?? undefined}
          onOpenPhotos={setHeroGalleryRoom}
          onScrollToToday={() => setScrollToTodayTrigger((n) => n + 1)}
          todayInList={todayInList}
          onTodayInViewChange={setTodayInList}
          onMyBookings={() => { setBookingsFocusKey(null); setMyBookingsOpen((o) => !o); }}
          onAskTT={() => setAskTTOpen(true)}
          ttNudge={ttNudge}
          ttUnread={unreadFromHost}
          onRequest={() => openBookingModal(null)}
          guestName={greetedName}
          actionLabel={barLabel}
          hasSelection={hasSelection}
          usualCount={usualCount}
          onOpenUsual={() => setUsualOpen(true)}
          credit={myCredit}
          creditNote={myCreditNote}
          // The classic layout's banner and house facts, the same components
          // fed the same host, so the two layouts cannot introduce the hosts
          // differently. Always open: the guest tapped to read it.
          // Every visit opens the banner by itself for three seconds — see
          // introduceHost in HeroShell. It was a first visit only; the host
          // wants every guest, every time, to see who the hosts are and the
          // house's promise to them (2026-10-17).
          introduceHost
          hostIntro={currentHost ? (close) => (
            <>
              <HostProfileBanner host={currentHost} cohostNames={cohostNames} onSummaryTap={close} />
              <HouseFactsStrip hostName={currentHost.name} />
            </>
          ) : undefined}
        />
        )
      ) : (
      <>
      {/* Sticky: the page scrolls under it, the nav stays. */}
      <div ref={navWrapRef} className="sticky top-0 z-40">
      <NavBarDesktop
        onBack={isSelecting ? collapseCal : undefined}
        host={currentHost}
        cohostNames={cohostNames}
        isFullCalendar={isSelecting}
        onMyBookings={() => { setBookingsFocusKey(null); setMyBookingsOpen((o) => !o); }}
        // With the calendar expanded these two float over it (below) rather
        // than ride in the nav: that is when the nav also carries the host's
        // face and Home, and on a phone the pills sat on top of the face.
        onAskTT={isSelecting ? undefined : () => setAskTTOpen(true)}
        ttNudge={ttNudge}
        ttUnread={unreadFromHost}
        guestName={greetedName}
        guestStays={guestBookings.filter((b) => b.status === "confirmed").length}
        usualCount={isSelecting ? undefined : usualCount}
        onOpenUsual={() => setUsualOpen(true)}
      />
      {/* Inside the sticky wrapper, so it stays on screen as the page scrolls
          and navH (measured off this wrapper) counts it: the header and the
          calendar below already make room for whatever height this is. */}
      <GuestCreditRibbon amount={myCredit} note={myCreditNote} />
      </div>
      {/* The page itself scrolls; nothing in here does. This column was once
          overflow-hidden at a fixed viewport height, which on a short phone
          squeezed the calendar to a sliver; then a scroll box of its own, which
          a phone's browser does not count as the page scrolling, so it never
          hid its address bar. */}
      <div className="flex flex-col">
        {/* Header stack — host banner + room filter. It STAYS PUT while the
            calendar slides up over it as a layer (Anh-Tri, 2026-10-16): with
            the page scrolling, the header used to scroll off the top with the
            calendar beneath it, which read as one long page moving rather
            than a calendar opening over the house. Sticky rather than fixed,
            so the page is still what scrolls and a phone's browser still
            slides its address bar away.
            Pinned under the nav when it fits. On a phone it usually does not
            — banner, facts and rooms are taller than the screen — so `top`
            goes negative: the header scrolls normally until its bottom (plus
            a peek of the calendar's grip and month) is on screen, and only
            then holds still for the calendar to cover it. A plain top: navH
            there would have left the rooms forever below the fold. */}
        <div
          ref={headerRef}
          className="sticky shrink-0"
          style={{ top: `min(${navH}px, calc(100dvh - ${headerH + selectionBarH + CAL_PEEK_PX}px))` }}
        >
          <TrustBlock />
          {currentHost && (
            <HostProfileBanner
              host={currentHost}
              cohostNames={cohostNames}
              defaultExpanded={!isKnownVisitor}
            />
          )}
          {/* Under the host, above the rooms: the two facts that hold for
              the whole house, put where a guest meets them before they get
              as far as choosing a room. Who looks after the place was in
              TiBook nowhere at all; the bathroom the AirBnB titles sell the
              house on was readable only per-room, one tap into a gallery a
              guest had to open a photo to reach.
              Outside the banner's collapse on purpose: that folds shut for a
              guest we already greet by name, and a returning guest has the
              most claim on still seeing them. */}
          {currentHost && <HouseFactsStrip hostName={currentHost.name} />}
          <LastMinuteDealsStrip
            deals={deals}
            rooms={roomsForGuest}
            myRates={myRates}
            loyaltyPerNight={myLoyaltyPerNight}
            onPickRoom={(id) => setSelectedRoomIds(new Set([id]))}
          />
          {rooms.length > 0 && (
            <RoomCards
              rooms={roomsForGuest}
              selectedRoomIds={selectedRoomIds}
              onToggleRoom={handleToggleRoom}
              onSelectAll={() => setSelectedRoomIds(null)}
              myRates={myRates}
              roomRatings={publishedReviews.roomRatings}
              onRoomReviews={openRoomReviews}
              loyaltyPerNight={myLoyaltyPerNight}
              deals={deals}
              hostPhone={currentHost?.phone}
              hostName={currentHost?.name}
              onOpenChat={() => setChatOpen(true)}
              compact={isReturningGuest && !roomsExpanded}
              onToggleCompact={isReturningGuest ? () => setRoomsExpanded((o) => !o) : undefined}
            />
          )}
        </div>

        {isLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className={`text-sm ${theme.surfaceMuted2}`}>{t("Loading...")}</p>
          </div>
        ) : currentHost ? (
          <div
            className={`relative z-10 flex shrink-0 flex-col ${theme.surface}`}
            // Exactly the screen less the nav and the selection bar, so once the
            // header has scrolled away the calendar fills what is left. dvh
            // follows the browser bar as it hides, so the calendar grows into
            // the freed space. The 26rem floor keeps six week-rows at a
            // tappable height (17rem) under the grip, the compact room filter
            // and the month header on a short phone; past it the page simply
            // scrolls further.
            style={{ height: `max(26rem, calc(100dvh - ${navH + selectionBarH}px))` }}
          >
            {/* The grip: pull it and the calendar follows the finger, then
                glides open or shut (see onGripDown). touch-none so the browser
                hands the pull to us rather than scrolling with momentum; the
                rest of the page still scrolls natively. */}
            <button
              type="button"
              aria-label={isSelecting ? t("Show the rooms") : t("Open the calendar")}
              className={`flex shrink-0 cursor-ns-resize touch-none select-none items-center justify-center pb-1 pt-1.5 ${theme.chrome}`}
              onPointerDown={onGripDown}
              onPointerMove={onGripMove}
              onPointerUp={onGripUp}
              onPointerCancel={onGripUp}
              // A pointer press is handled on pointerup; this is the keyboard's.
              onClick={(e) => {
                if (e.detail !== 0) return;
                if (isSelecting) collapseCal();
                else expandCal();
              }}
            >
              <span className={`h-1.5 w-10 rounded-full ${theme.handle}`} />
            </button>
            {/* Reduced room filter — kept visible once the calendar covers the
                full room banner, so the guest can still scope rooms at full size. */}
            {rooms.length > 0 && isSelecting && (
              <RoomCards
                rooms={roomsForGuest}
                selectedRoomIds={selectedRoomIds}
                onToggleRoom={handleToggleRoom}
                onSelectAll={() => setSelectedRoomIds(null)}
                roomRatings={publishedReviews.roomRatings}
                onRoomReviews={openRoomReviews}
                hostPhone={currentHost?.phone}
                hostName={currentHost?.name}
                onOpenChat={() => setChatOpen(true)}
                compact
              />
            )}
            <CalendarNavigator
              currentMonth={currentMonth}
              todayInList={todayInList}
              onScrollToToday={() => setScrollToTodayTrigger((n) => n + 1)}
              onBookingRequest={() => openBookingModal(null)}
            />
            {/* Gentle reminder that room(s) are being held pending payment */}
            {reservedStays.length > 0 && !isSelecting && (
              <HeldPayBar count={reservedStays.length} onReview={() => setReservedPopupOpen(true)} onPay={openPay} />
            )}
            {/* The floor that used to sit here (17rem, six week-rows at a
                tappable height) is the panel's own 26rem now: a fixed-height
                panel, not this row, decides how short the calendar may get. */}
            <div className="flex min-h-0 flex-1 flex-col">
              <GuestCalendar
                currentMonth={currentMonth}
                monthMap={monthMap}
                rooms={rooms}
                selectedRoomIds={selectedRoomIds}
                cartDates={cartDates}
                wishListDates={wishListDates}
                newWishListDates={newWishListDates}
                myBookingDates={myBookingDates}
                myStays={myStays}
                reservedStays={reservedStays}
                reservedMap={reservedMap}
                myRates={myRates}
                loyaltyPerNight={myLoyaltyPerNight}
                setPrices={setPrices}
                scrollToTodayTrigger={scrollToTodayTrigger}
                onTodayInViewChange={setTodayInList}
                scrollToMonthTrigger={scrollToMonthTrigger ?? undefined}
                simplified={!isSelecting}
                holidayBottom={`${selectionBarH}px`}
                onMonthChange={setCurrentMonth}
                onDateClick={toggleCartDate}
                onWishListClick={handleWishListClick}
                onMyStayClick={setStayPopupId}
                onMyStayDetails={openStayDetails}
                onReservedClick={() => setReservedPopupOpen(true)}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center">
            <p className={`text-sm ${theme.surfaceMuted2}`}>{t("No host selected")}</p>
          </div>
        )}
      </div>
      {/* "★ N stays" and TT, floating, while the calendar is expanded. In the
          nav they sat on the host's face on a phone: expanded, the nav also
          carries the faces and Home, and there is not the width for all of it.
          Side by side in the bottom-right corner, they sit over the last row
          of the month, which most months leave empty, and above the
          selection bar rather than on it. TT's callout opens upwards here.
          Fixed to the screen, now that the page is what scrolls. */}
      {isSelecting && (
        <div
          className={`fixed right-3 z-30 flex items-center gap-1.5 rounded-full p-1 shadow-lg ${theme.chrome}`}
          style={{ bottom: selectionBarH + 12 }}
        >
          {usualCount != null && <UsualStaysButton count={usualCount} onClick={() => setUsualOpen(true)} />}
          <AskTTButton
            onClick={() => setAskTTOpen(true)}
            nudge={ttNudge}
            unread={unreadFromHost}
            guestFirstName={greetedName?.trim().split(" ")[0]}
            align="right"
            drop="up"
          />
        </div>
      )}

      {/* Selection bar — shown for cart dates, wish list dates, or both.
          A ROW of the column, not a fixed overlay. Fixed, it sat on top of the
          calendar and hid the last week or two — and on a short phone those are
          exactly the nights being picked, so the bar covered the thing it was
          reporting on. As a row it takes its own height and the calendar keeps
          the rest (the calendar's height subtracts it).
          Sticky to the bottom, now that the page scrolls: with the rooms still
          showing, its row is below the fold, and Review Request must not be.
          Same type step as the request modal it opens, so the last thing read
          before that modal is not smaller than what follows. */}
      {hasSelection && (
        <div ref={selectionBarRef} className={`tibook-type tibook-type-lg sticky bottom-0 shrink-0 ${theme.btn} ${theme.glow} ${theme.btnMotion} px-4 py-2.5 flex items-center justify-between gap-3 z-40 shadow-lg`}>
          <span className="min-w-0 text-white text-sm font-medium">{barLabel}</span>
          <button
            type="button"
            className={`shrink-0 whitespace-nowrap bg-white ${theme.reviewText} text-sm font-semibold px-4 py-1.5 rounded-full ${theme.tileActive}`}
            onClick={() => openBookingModal(null)}
          >
            {t("Review Booking")} →
          </button>
        </div>
      )}
      </>
      )}

      {myBookingsOpen && currentHost && (
        <MyBookingsSheet
          hostId={currentHost.id}
          calendarId={currentHost.calendar}
          initialPhone={guestPhone}
          initialName={guestName}
          focusKey={bookingsFocusKey ?? undefined}
          openChangeForFocus={bookingsOpenChange}
          rooms={rooms}
          wishListDates={wishListDates}
          onToggleWishDate={(date) => setWishListDates((prev) => { const next = new Set(prev); if (next.has(date)) next.delete(date); else next.add(date); return next; })}
          onClose={() => { setMyBookingsOpen(false); setBookingsFocusKey(null); setBookingsOpenChange(false); }}
          onPhoneConfirmed={handlePhoneConfirmed}
          // "Not you?" in host view ends the host view. The rest of this would
          // revoke THIS browser's consent and unlink its visit — the host's,
          // which the guest being looked at never gave.
          onClear={() => { if (hostView) { leaveHostView(); return; } setGuestPhone(""); setGuestName(""); setGuestBookings([]); setWishListDates(new Set()); setPersistedWishListDates(new Set()); setCartDates(new Map()); setSelectedRoomIds(null); revokeConsent(); unlinkTiBookVisitGuest(import.meta.env.VITE_TI_BOOK_HOST_ID); saveStatsCode(""); }}
          onOpenStats={() => { setMyBookingsOpen(false); setBookingsFocusKey(null); setStatsOpen(true); }}
          heldCount={reservedStays.length}
          onReviewHeld={() => setReservedPopupOpen(true)}
          onPay={openPay}
          cancellationFullRefundDays={currentHost.cancellationFullRefundDays}
          cancellationHalfRefundDays={currentHost.cancellationHalfRefundDays}
          houseRules={currentHost.houseRules}
          // The same rule the calendar paints from: bookings, held requests and
          // per-room blocks all count as taken, and so does a whole blocked day.
          roomFreeOn={(night, roomId) =>
            !monthMap.get(night)?.isBlocked && availableRoomsForDate(parseISO(night), true).some((r) => r.id === roomId)
          }
        />
      )}

      {isBookingModalOpen && currentHost && (
        <BookingRequestModal
          hostId={currentHost.id}
          deals={deals}
          calendarId={currentHost.calendar}
          token={token as string}
          rooms={rooms}
          monthMap={monthMap}
          selectedDate={selectedDate}
          selectedRoomIds={selectedRoomIds}
          cartDates={cartDates}
          wishListDates={newWishListDates}
          allWishListDates={wishListDates}
          savedPhone={guestPhone}
          savedName={guestName}
          isReturningGuest={isReturningGuest}
          onClose={() => setIsBookingModalOpen(false)}
          onSuccess={() => setCartDates(new Map())}
          onRemoveCartRange={(keys) => setCartDates((prev) => { const next = new Map(prev); keys.forEach((k) => next.delete(k)); return next; })}
          onAddCartDates={(keys) =>
            // Typed dates land in the cart as "any room", the same as the
            // already-building-an-any-room-stay path in toggleCartDate. A guest
            // listing seven scattered nights is not choosing a room per night;
            // the host assigns them.
            setCartDates((prev) => {
              const next = new Map(prev);
              keys.forEach((k) => {
                if (!next.has(k)) next.set(k, null);
              });
              return next;
            })
          }
          roomsFreeOn={(key) => availableRoomsForDate(new Date(key + "T00:00:00")).length}
          myBookedDates={myBookingDates}
          cancellationFullRefundDays={currentHost.cancellationFullRefundDays}
          cancellationHalfRefundDays={currentHost.cancellationHalfRefundDays}
          houseRules={currentHost.houseRules}
          onRemoveWishDate={(date) => setWishListDates((prev) => { const next = new Set(prev); next.delete(date); return next; })}
          onGuestIdentified={(phone, name) => {
            setGuestPhone(phone);
            setGuestName(name);
            // Booked and held the moment it arrived: show it, with Pay.
            setBookingsSeq((n) => n + 1);
            // Their request is already in — asking now interrupts nothing, and
            // waiting for them to dismiss the success screen means never asking
            // the guests who simply close the app.
            rememberOrAsk(phone, name, { afterSuccess: true });
          }}
          onWishListSent={(phone, name, newDates) => {
            // Identity is onGuestIdentified's job now — this one only carries
            // the wish list, so there is a single place that decides whether a
            // guest gets remembered.
            setGuestPhone(phone);
            setGuestName(name);
            const dates = new Set<string>(newDates);
            setWishListDates(dates);
            setPersistedWishListDates(new Set(dates));
          }}
        />
      )}

      {/* Tap a stay on the calendar → a light detail card for that stay */}
      {stayPopupId && currentHost && (() => {
        const b = guestBookings.find(
          (x) => `${String(x.date).slice(0, 10)}|${x.room}` === stayPopupId,
        );
        if (!b) return null;
        const room = rooms.find((r) => r.id === b.room);
        const checkIn = parseISO(String(b.date).slice(0, 10));
        return (
          <StayDetailPopup
            roomName={room?.name ?? ""}
            roomColor={room?.color}
            // The codes and the address come with the guest's own stay, near
            // the date (backend util/stayCodes), never with the house.
            roomCode={b.roomCode}
            checkIn={checkIn}
            checkOut={addDays(checkIn, b.duration)}
            nights={b.duration}
            guests={b.numberOfGuests}
            address={b.address}
            doorCode={b.doorCode}
            hostPhone={currentHost.phone}
            hostName={currentHost.name}
            onViewDetails={() => openStayDetails(stayPopupId)}
            // Only a confirmed stay: a hold is changed by paying or letting it
            // go, and Your Bookings has no Change or cancel for one.
            onChangeOrCancel={b.status === "confirmed" ? () => openStayDetails(stayPopupId, true) : undefined}
            onBookAnother={() => {
              setStayPopupId(null);
              setBookAnother({ checkIn, nights: b.duration });
            }}
            onClose={() => setStayPopupId(null)}
          />
        );
      })()}

      {/* Rooms held for the guest, pending payment — gentle nudge to pay */}
      {usualOpen && usualStay && (
        <UsualStayCard
          firstName={greetedName.trim().split(/\s+/)[0] ?? ""}
          habits={usualStay.habits}
          series={usualStay.series}
          lastStay={usualStay.lastStay}
          fill={usualStay.fill}
          roomOf={(id) => rooms.find((r) => r.id === id)}
          // The ordinary request, filled in: the guest reads and sends it.
          onRequest={(stays) => {
            setUsualOpen(false);
            requestStays(stays);
          }}
          // "Not now", the ×, or a tap outside: quiet for a week on this phone.
          onClose={() => {
            snooze(usualStay.signature);
            setUsualOpen(false);
          }}
          off={usualOff}
          onOffChange={setUsualOff}
        />
      )}

      {wishFreeOpen && freeWishNights.length > 0 && (
        <WishFreeCard nights={freeWishNights} onBook={bookWishNights} onClose={closeWishFree} />
      )}

      {reservedPopupOpen && reservedStays.length > 0 && (
        <ReservedHoldsPopup
          holds={reservedStays}
          credit={toPay ? toPay.credit : myCredit}
          toPay={toPay?.total}
          received={toPay?.received}
          hostName={currentHost?.name}
          hostPhone={currentHost?.phone}
          onPay={openPay}
          onClose={() => setReservedPopupOpen(false)}
        />
      )}

      {/* Zelle and Venmo, behind every Pay button. Gone by itself once the
          stays are no longer held: they have been paid. */}
      {payOpen && payWays && openPay && reservedStays.length > 0 && (
        <PayPopup
          ways={payWays}
          total={toPay ? toPay.total : null}
          checkIns={toPay ? toPay.checkIns : reservedStays.map((s) => s.startKey)}
          hostName={currentHost?.name}
          onClose={() => setPayOpen(false)}
        />
      )}

      {/* Book another room for an existing stay's exact dates (e.g. parents) */}
      {bookAnother && (() => {
        const checkOut = addDays(bookAnother.checkIn, bookAnother.nights);
        const subtitle = `${fmtDate(bookAnother.checkIn, "MMM d")} → ${fmtDate(checkOut, "MMM d")} · ${t(bookAnother.nights === 1 ? "{n} night" : "{n} nights", { n: bookAnother.nights })}`;
        return (
          <RoomPickerPopup
            date={bookAnother.checkIn}
            rooms={availableRoomsForRange(bookAnother.checkIn, bookAnother.nights)}
            title={t("Book another room")}
            subtitle={subtitle}
            onPick={(roomId) => startRangeSelection(bookAnother.checkIn, bookAnother.nights, roomId)}
            onAny={() => startRangeSelection(bookAnother.checkIn, bookAnother.nights, null)}
            onClose={() => setBookAnother(null)}
          />
        );
      })()}

      {/* A saved wish-list night, tapped: keep waiting, or remove it. */}
      {wishPopupDate && currentHost && (
        <WishListDatePopup
          date={wishPopupDate}
          onClose={() => setWishPopupDate(null)}
          onRemove={async () => {
            // The /toggle route needs a name, and stores the one it is given —
            // so the guest's own, never a stand-in that would overwrite it.
            const name = (greetedName || guestName || "").trim();
            if (!guestPhone || !name) {
              // The popup shows this message to the guest, so it is in their language.
              throw new Error(t("Open Your Bookings with your phone number first, then try again."));
            }
            const key = keyOfDate(wishPopupDate);
            const result = await toggleWishListDate({ host: currentHost.id, guestPhone, guestName: name, date: key });
            applySavedWishList(result.dates, key);
            // A few seconds to take it back (host, 2026-10-20). No second
            // "are you sure?" in the popup — that asks the same question
            // twice — but a slip is still one tap from undone.
            if (wishUndoTimer.current) clearTimeout(wishUndoTimer.current);
            setWishUndo({ key, date: wishPopupDate, name });
            wishUndoTimer.current = setTimeout(() => setWishUndo(null), 6000);
          }}
        />
      )}

      {/* "Read TiBook in Korean?" for a guest whose phone lists a language
          TiBook speaks but who opened in English. Not over a sheet: it waits,
          and is still there when the sheet closes. Not beside the Undo bar,
          which sits in the same place and has a few seconds to live. */}
      {!modalOwnsScreen && !wishUndo && <LanguageOffer />}

      {/* The Undo bar after a night comes off the wish list. Above the bottom
          bar, so it never covers Request a Booking. */}
      {wishUndo && currentHost && (
        <div className="tibook-type pointer-events-none fixed inset-x-0 bottom-24 z-[130] flex justify-center px-4">
          <div className={`pointer-events-auto flex items-center gap-3 rounded-xl border ${theme.surface} px-4 py-2.5 text-sm shadow-2xl ${theme.line}`}>
            <span className={theme.surfaceText3}>{t("{date} removed from your wish list", { date: fmtDate(wishUndo.date, "MMM d") })}</span>
            <button
              type="button"
              className={`font-bold ${theme.textPrimary}`}
              onClick={async () => {
                // Guards the write: a second tap lands before the bar goes.
                if (wishUndoBusy.current) return;
                wishUndoBusy.current = true;
                const { key, name } = wishUndo;
                if (wishUndoTimer.current) clearTimeout(wishUndoTimer.current);
                setWishUndo(null);
                try {
                  // /toggle again puts the night back, as the server keeps it.
                  const result = await toggleWishListDate({ host: currentHost.id, guestPhone, guestName: name, date: key });
                  applySavedWishList(result.dates, key);
                } catch {
                  // The night is still off the list; the empty star says so,
                  // and a tap on it starts it again.
                } finally {
                  wishUndoBusy.current = false;
                }
              }}
            >
              {t("Undo")}
            </button>
          </div>
        </div>
      )}

      {/* Hero opens the gallery from its own card; the stacked layout keeps
          RoomCards' copy. Same modal either way. */}
      {heroGalleryRoom && (
        <RoomGalleryModal
          room={heroGalleryRoom}
          hostPhone={currentHost?.phone}
          hostName={currentHost?.name}
          myRate={myRates.get(heroGalleryRoom.id)}
          rating={publishedReviews.roomRatings?.[heroGalleryRoom.id]}
          onOpenReviews={() => openRoomReviews(heroGalleryRoom)}
          loyaltyPerNight={myLoyaltyPerNight}
          // The gallery stays open UNDERNEATH the chat sheet, which covers it
          // whole. Closing the photos to ask a question about them would send
          // the guest back through the room card and 29 pictures to reach the
          // one they were looking at when they thought of it.
          onOpenChat={() => setChatOpen(true)}
          onClose={() => setHeroGalleryRoom(null)}
        />
      )}

      {/* Tap an open date → pick the exact room right away (1-left names it) */}
      {roomPickerDate && (
        <RoomPickerPopup
          date={roomPickerDate}
          // "Only 1 room left" is wrong for a guest who picked their one room
          // and was stopped here because the night is a holiday.
          title={usHolidayOn(keyOfDate(roomPickerDate)) ? t("Add this holiday night?") : undefined}
          rooms={availableRoomsForDate(roomPickerDate)}
          priceOf={(r) => roomNightQuote(r, keyOfDate(roomPickerDate), myRates, myLoyaltyPerNight, setPrices)}
          onPick={(roomId) => addCartDateForRoom(roomPickerDate, roomId)}
          onAny={() => addCartDateAny(roomPickerDate)}
          onClose={() => setRoomPickerDate(null)}
        />
      )}

      {/* Reaching the host, from anywhere in TiBook.
          Rendered HERE, outside the layout branch, so it is the same button in
          Classic, Neon and Hero — a guest switching look keeps it, and its
          position, exactly where it was. Fixed, so it stays put through any
          amount of scrolling.
          It stands down while a sheet or modal owns the screen. Those are
          full-screen flows with their own controls, and a draggable button
          floating over "Review Booking" is something to fight rather than
          something to use — the chat sheet carries its own call and text links
          for a guest who needs the host mid-flow. */}
      {/* The floating "Ask Anh-Tuan" bubble used to sit here too. Chat and
          Call live inside Ask TT now (askTT hostDoors) — one door for asking
          anybody, the TT pill in the header, which carries the unread count
          the bubble used to (host, 2026-10-07). */}

      {statsOpen && (
        <StatsViewerGate
          hostFirstName={(currentHost?.name ?? "").trim().split(/\s+/)[0] || "your host"}
          onClose={closeStats}
        />
      )}

      {askTTOpen && currentHost && (
        <AskTTSheet
          ctx={askTTContext}
          hostId={currentHost.id}
          guestName={greetedName}
          guestPhone={guestPhone}
          testMode={ttDryRun}
          onBook={sendTTBooking}
          roomColors={Object.fromEntries(rooms.map((r) => [r.id, r.color]))}
          onAction={onTTAction}
          initialAsk={askTTFirst ?? undefined}
          onClose={() => { setAskTTOpen(false); setAskTTFirst(null); }}
        />
      )}

      {chatOpen && currentHost && (
        <HostChatSheet
          hostId={currentHost.id}
          hostName={currentHost.name}
          hostPhone={currentHost.phone}
          savedPhone={guestPhone}
          savedName={guestName}
          onIdentified={(phone, name) => {
            setGuestPhone(phone);
            setGuestName(name);
            // Same gate as the booking flow. Their message is already sent, so
            // asking now interrupts nothing.
            rememberOrAsk(phone, name, { afterSuccess: true });
          }}
          onClose={() => {
            setChatOpen(false);
            // The sheet marked them read on the way in; clear the badge with it
            // rather than waiting a poll to catch up.
            setUnreadFromHost(0);
          }}
        />
      )}

      {/* Asked the first time a guest gives us their number, before it is
          written anywhere. Sits above the other overlays (z-140) because it is
          answering for the sheet the guest is already looking at.

          It waits for the booking modal to close rather than rendering over it:
          the request path fires this on success, and a storage question landing
          on top of "All done!" steps on the one moment the guest is being told
          their request reached the house. The ask queues; nothing is stored
          while it waits. */}
      {pendingConsentPhone && (consentOverModal || !isBookingModalOpen) && (
        <RememberMeDisclaimer
          phone={pendingConsentPhone}
          onAllow={() => {
            setConsent("allowed");
            rememberGuest(pendingConsentPhone, pendingConsentNameRef.current);
            // They just agreed to be remembered -- tie today's visit to them.
            linkTiBookVisitToGuest(import.meta.env.VITE_TI_BOOK_HOST_ID, pendingConsentPhone);
            setPendingConsentPhone(null);
            setConsentOverModal(false);
          }}
          onDeny={() => {
            // Nothing to undo — we never wrote it. React state keeps the guest
            // signed in for this visit; only the next visit differs.
            setConsent("denied");
            setPendingConsentPhone(null);
            setConsentOverModal(false);
          }}
        />
      )}
    </div>
  );
};

const TiBook = () => (
  <TiBookLanguageProvider>
    <TiBookThemeProvider>
      <TiBookInner />
    </TiBookThemeProvider>
  </TiBookLanguageProvider>
);

export default TiBook;
