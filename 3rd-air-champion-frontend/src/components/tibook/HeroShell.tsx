import HeldPayBar from "./HeldPayBar";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isSameMonth } from "date-fns";
import { roomType } from "../../util/types/roomType";
import { dayType } from "../../util/types/dayType";
import { getRoomPhotos } from "../../util/roomFacts";
import { discountedNightly } from "../../util/loyaltyDiscount";
import { useTiBookTheme, useRoomChip, useCalendarView } from "../../contexts/TiBookThemeContext";
import { AppearanceMenu } from "./NavBarDesktop";
import { AskTTButton } from "./AskTT";
import LastMinuteDealsStrip from "./LastMinuteDealsStrip";
import TrustBlock from "./TrustBlock";
import type { Deal } from "../../util/lastMinuteDeal";
import GuestCreditRibbon from "./GuestCreditRibbon";
import FitsOr from "./FitsOr";
import type { TTNudge } from "./AskTT";
import GuestCalendar, { MyStay } from "./Calendar/GuestCalendar";
import TodayButton from "./Calendar/TodayButton";
import CalendarViewToggle from "./Calendar/CalendarViewToggle";
import { upcomingHolidaysInMonth } from "../../util/usHolidays";
import { priceRangeOf } from "../../util/priceRange";
import { openNightsIn } from "../../util/nightStatus";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";
import RoomStars, { RoomRating } from "./RoomStars";

const BACKEND = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const resolveUrl = (url: string) => (url.startsWith("/") ? `${BACKEND}${url}` : url);

/*
 * The Hero layout.
 *
 * The rooms take two fifths of everything under the header and the month takes
 * the other three, kept as flex-grow rather than pixels so the proportion holds
 * on a short phone as well as a tall one.
 *
 * What this component does NOT do is decide anything. Swiping a card sets
 * selectedRoomIds, which is the same filter the room strip has always driven,
 * so the month answers "is this room free" through the one availability rule
 * there has ever been. No dates, no rates, no holds are computed here; they
 * arrive as props already worked out by TiBook.tsx. A layout that started
 * answering those questions itself would be a second TiBook, and the two would
 * eventually disagree in front of a guest (TIBOOK.md rule 1).
 */

// "Any room" is a card in the deck rather than a setting elsewhere: a guest who
// does not mind which room should be able to say so in the place they are
// already looking. null selection is what the rest of TiBook already means by
// "no room filter", so picking it is the same state the app starts in.
const ANY = "__any__";

// The mouse wheel and the deck — see the wheel handler in HeroShell for why.
//
// A single wheel event this big is one NOTCH of a mouse wheel (~100px in
// Chrome and Edge, 3 lines ≈ 48px in Firefox), and every notch moves one card.
const WHEEL_NOTCH = 40;
// Smaller deltas are a trackpad or a smooth-scrolling wheel. They add up to a
// deliberate push before moving a card, and a trackpad's momentum may move one
// card at most every WHEEL_GLIDE_MS, so a flick glides a few rooms rather than
// flinging to the end.
const WHEEL_GLIDE_STEP = 120;
const WHEEL_GLIDE_MS = 220;
// How long the wheel must be still before a new gesture counts from the card
// the deck is actually showing, rather than the one it was heading for.
const WHEEL_IDLE_MS = 400;
// How long the deck takes to glide to a card. Short on purpose: the outline
// moves the instant a room is chosen, and the deck has to keep up with it.
const DECK_GLIDE_MS = 220;

interface HeroShellProps {
  host: { name: string; airbnbName?: string };
  // The house's last-minute deals, shown above the rooms (LastMinuteDealsStrip).
  deals?: Deal[];
  rooms: roomType[];
  monthMap: Map<string, dayType>;
  selectedRoomIds: Set<string> | null;
  onSelectRoom: (id: string | null) => void;
  // Adds a room to the pick or drops it — the classic banner's toggle, so a
  // guest can pick two or three rooms here as they can there.
  onToggleRoom: (id: string) => void;
  myRates?: Map<string, number>;
  // Dollars off every night for a guest with a loyalty discount.
  loyaltyPerNight?: number;
  // Each room's average stars and number of reviews, by room id.
  roomRatings?: Record<string, RoomRating>;
  // Opens TT on what guests say about this room.
  onRoomReviews?: (room: roomType) => void;
  cartDates: Map<string, string | null>;
  wishListDates: Set<string>;
  newWishListDates: Set<string>;
  myBookingDates: Set<string>;
  myStays: MyStay[];
  reservedStays: MyStay[];
  reservedMap: Map<string, Set<string>>;
  currentMonth: Date;
  onMonthChange: (m: Date) => void;
  onDateClick: (d: Date) => void;
  onWishListClick: (d: Date) => void;
  onMyStayClick: (id: string) => void;
  onMyStayDetails: (id: string) => void;
  onReservedClick: () => void;
  // Straight to the ways to pay, from the held-bookings line.
  onPay?: () => void;
  scrollToTodayTrigger: number;
  scrollToMonthTrigger?: { month: Date; seq: number };
  onOpenPhotos: (room: roomType) => void;
  onScrollToToday: () => void;
  todayInList?: boolean;
  onTodayInViewChange?: (inView: boolean) => void;
  onMyBookings: () => void;
  onAskTT: () => void;
  ttNudge?: TTNudge | null;
  ttUnread?: number;
  onRequest: () => void;
  guestName?: string;
  actionLabel: string;
  hasSelection: boolean;
  // The usual-stay proposal's header button, when TT has stays lined up.
  usualCount?: number;
  onOpenUsual?: () => void;
  // Credit the house owes this guest, and the host's reason: the gold ribbon
  // under the nav (GuestCreditRibbon). 0 shows nothing.
  credit?: number;
  creditNote?: string;
  // Who the hosts are and the house's promise — the classic layout's host
  // banner, handed in from TiBook.tsx so both layouts show the same one. Given
  // the sheet's close, so the banner's own header can shut it.
  hostIntro?: (close: () => void) => ReactNode;
  // A first look at TiBook: open the host banner by itself, then close it.
  introduceHost?: boolean;
}

// How long the host banner stays open when Hero opens it by itself. Ten
// seconds at first; the host cut it to five and then to three the same day
// (2026-10-17: "still a little too long") — it opens on every visit, so a
// regular sees it each time, and it only has to show the faces and the promise.
const HOST_INTRO_MS = 3_000;
// Once per page load, not per mount: switching look and back remounts Hero,
// and a guest who has met the hosts should not be introduced twice.
let hostIntroduced = false;

// The weekday letters over the grid, and not over the list, where every row
// names its own day. Its own component so that flipping Month/List redraws
// these seven letters and not the whole of Hero.
const HeroWeekdays = () => {
  const { theme } = useTiBookTheme();
  const { lang } = useTiBookLang();
  const { calendarView } = useCalendarView();
  if (calendarView !== "month") return null;
  // Picked by language rather than through t(): "T" alone is Tuesday AND
  // Thursday, so a single-letter key cannot say which German letter it means.
  const letters =
    lang === "de"
      ? ["S", "M", "D", "M", "D", "F", "S"]
      : lang === "zh"
        ? ["日", "一", "二", "三", "四", "五", "六"]
        : lang === "ko"
          ? ["일", "월", "화", "수", "목", "금", "토"]
          // Spanish calendars write miércoles as X: martes already has the M.
          : lang === "es"
            ? ["D", "L", "M", "X", "J", "V", "S"]
            // Vietnamese numbers its days, so all but Chủ nhật begin "T".
            : lang === "vi"
              ? ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]
              : ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <div className={`grid shrink-0 grid-cols-7 pb-1 text-center text-[11px] font-medium ${theme.surfaceMuted}`}>
      {letters.map((d, i) => <span key={i}>{d}</span>)}
    </div>
  );
};

/*
 * A line that SLIDES when it does not fit, instead of ending in "…" — the
 * same as TiMag's occupancy strip, and asked for here for the same reason.
 * On a phone Ask TT and the appearance menu leave the nav's lines about 150px,
 * and "Any room · swipe through all 5" lost the part that says how many rooms
 * there are: the line told the guest to swipe and hid what for (host,
 * 2026-10-15). No scrollbar drawn; the text cut off at the edge says there
 * is more, as it does in TiMag.
 */
const SLIDES = "overflow-x-auto overscroll-x-contain whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const HeroShell = ({
  host, rooms, monthMap, selectedRoomIds, onSelectRoom, onToggleRoom, myRates, loyaltyPerNight, roomRatings, onRoomReviews,
  cartDates, wishListDates, newWishListDates, myBookingDates, myStays,
  reservedStays, reservedMap, currentMonth, onMonthChange, onDateClick,
  onWishListClick, onMyStayClick, onMyStayDetails, onReservedClick, onPay, scrollToTodayTrigger,
  scrollToMonthTrigger, onOpenPhotos, onScrollToToday, todayInList, onTodayInViewChange, onMyBookings, onAskTT, ttNudge, ttUnread, onRequest, guestName,
  actionLabel, hasSelection, usualCount, onOpenUsual, hostIntro, introduceHost, credit = 0, creditNote = "", deals = [],
}: HeroShellProps) => {
  const { theme } = useTiBookTheme();
  const { t, localeTag } = useTiBookLang();
  const [hostOpen, setHostOpen] = useState(false);
  useEffect(() => {
    if (!hostOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setHostOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hostOpen]);

  /*
   * Hero opens the host banner by itself and closes it after HOST_INTRO_MS
   * (Anh-Tri, 2026-10-17) — on every visit since the same day (host: first
   * visits only was not enough), once per page load. A first look used to get Classic,
   * whose banner sits on the page; Hero keeps it behind the house name, so a
   * newcomer in Hero never learned who the hosts are or what the house
   * promises them. The guest can shut it sooner the usual ways — the arrow,
   * a tap outside, Escape.
   *
   * While it is up, TT's nudge and the Look nudge wait. Both point at buttons
   * in the nav, under the banner, and TT's would have played out unseen
   * behind it; held back, they follow it in their usual order.
   */
  const [introducing, setIntroducing] = useState(() => !!introduceHost && !hostIntroduced);
  const introOpened = useRef(false);
  useEffect(() => {
    if (!introducing) return;
    // The banner needs the host. If they never load, give up on the intro
    // rather than holding the nudges back for good.
    if (!hostIntro) {
      const giveUp = setTimeout(() => { hostIntroduced = true; setIntroducing(false); }, 4000);
      return () => clearTimeout(giveUp);
    }
    hostIntroduced = true;
    setHostOpen(true);
    const t = setTimeout(() => setHostOpen(false), HOST_INTRO_MS);
    return () => clearTimeout(t);
  }, [introducing, !!hostIntro]); // eslint-disable-line react-hooks/exhaustive-deps
  // Over once the banner has been open and is shut, by the timer or the guest.
  useEffect(() => {
    if (!introducing) return;
    if (hostOpen) introOpened.current = true;
    else if (introOpened.current) setIntroducing(false);
  }, [hostOpen, introducing]);
  const roomChip = useRoomChip();
  // In the order TiBook gives (roomsForGuest: a returning guest's rooms
  // first, then by price) — not re-sorted here, or their rooms would sink.
  const activeRooms = useMemo(() => rooms.filter((r) => r.active), [rooms]);
  // The host's set prices by room and night, for the month's prices, as the
  // classic calendar gets them from TiBook. Hero's calendar was given none, so
  // the deals strip said "Cozy $45 tomorrow" over a $55 in that night's cell
  // (host, 2026-12-31: "It is inconsistent", then "Same" after the fix missed
  // this calendar).
  const setPrices = useMemo(
    () => new Map((deals ?? []).map((d) => [`${d.room}|${d.night}`, d.price] as const)),
    [deals],
  );

  // The rooms the month is about — the same Set the classic banner toggles.
  const picked = selectedRoomIds ?? new Set<string>();
  // Several rooms picked. The deck used to hold the pick to none or one — a
  // card is either a room or "any" — and Anh-Tuan found (2026-09-30) that in
  // the classic layout he could tap two or three room names in the banner and
  // see the month for those rooms, while Hero let him pick one. The name on a
  // card is now that toggle (see the card below), and the deck keeps turning.
  const multi = picked.size > 1;
  // The card at the front, which is one id whatever the pick: with none or one
  // room picked it IS the pick, as it always was; with several it is only
  // where the deck is turned to, and the outlines mark the picks.
  const [multiFront, setMultiFront] = useState<string>(ANY);
  const activeId = multi ? multiFront : picked.size === 1 ? [...picked][0] : ANY;
  // So that the deck does not jump when the second room is added: the front
  // stays on the card that was in front.
  useEffect(() => { if (!multi) setMultiFront(activeId); }, [activeId, multi]);
  // Several rooms picked from outside the deck — a returning guest's rooms,
  // preselected on sign-in — with the deck still on "Any room": turn it to
  // the first of them, so the panel opens on their room, not on "any".
  useEffect(() => {
    if (!multi || multiFront !== ANY) return;
    const first = activeRooms.find((r) => picked.has(r.id));
    if (first) setMultiFront(first.id);
    // picked is rebuilt each render; multi and the rooms say when it matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [multi, multiFront, activeRooms]);

  const cards = useMemo(
    () => [{ id: ANY, room: null as roomType | null }, ...activeRooms.map((r) => ({ id: r.id, room: r }))],
    [activeRooms],
  );

  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  // Set while a tap is scrolling the deck, so the scroll handler does not fight
  // the animation it triggered and snap the guest back.
  const scrollingTo = useRef<string | null>(null);

  /*
   * Where the deck scrolls to in order to bring a card to the front: the
   * card's own left edge, or as far as the deck goes, whichever is nearer.
   *
   * The last cards can never reach the left edge — there is nothing after
   * them to scroll into the space — and on a wide screen that is the last TWO
   * rooms, not one. Everything below measured "arrived" against the card's
   * edge, so picking one of those rooms left scrollingTo waiting for an
   * arrival that could not happen, and every swipe and wheel after it was
   * ignored until something else was tapped: the deck appeared to hang.
   * Measured against where the card CAN get to, it arrives.
   */
  const reachOf = (node: HTMLElement, el: HTMLElement) =>
    Math.min(node.offsetLeft, el.scrollWidth - el.clientWidth);

  // Which card the deck has settled on. Read from scroll rather than from a tap
  // so a SWIPE selects too — the swipe is the point of the layout, and a deck
  // that only responded to taps would be a row of buttons wearing a photo.
  const onScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    // A tap or the wheel already chose the card; wait for the deck to get
    // there rather than selecting each card it passes on the way.
    if (scrollingTo.current) {
      const node = cardRefs.current.get(scrollingTo.current);
      if (node && Math.abs(reachOf(node, el) - el.scrollLeft) > 2) return;
      scrollingTo.current = null;
      return;
    }
    let best: string | null = null;
    let bestDist = Infinity;
    cardRefs.current.forEach((node, id) => {
      // <=, so where the last cards share the deck's end the LATER one wins:
      // a guest who swiped all the way along meant the last room.
      const d = Math.abs(reachOf(node, el) - el.scrollLeft);
      if (d <= bestDist) { bestDist = d; best = id; }
    });
    if (!best) return;
    // ...unless the room already selected is one of those sharing the spot.
    // On a wide screen the last THREE rooms share the deck's end, and a guest
    // who clicked the middle one of them watched the deck glide over and then
    // hand the outline to the last room instead: the scroll events after the
    // glide landed found a tie and gave it to the later card. The selection
    // already standing there is the one they chose; a tie never overrides it.
    const current = cardRefs.current.get(activeId);
    if (current && Math.abs(reachOf(current, el) - el.scrollLeft) <= bestDist + 2) return;
    if (best !== activeId) {
      selectedByDeck.current = best;
      // With several rooms picked a swipe is a look, not a choice: it turns
      // the deck and leaves the picks alone, or a glance at the third card
      // would throw away the two names the guest had just tapped.
      if (multi) setMultiFront(best);
      else onSelectRoom(best === ANY ? null : best);
    }
  };

  // The card the deck's own scrolling just selected. The effect further down
  // brings a card chosen ELSEWHERE into view; it must not answer the deck's
  // own choices, or a swipe passing a card got pulled back to that card
  // mid-flight — the deck selects each card it passes — and a fast swipe
  // stopped a room or two short of where it was thrown.
  const selectedByDeck = useRef<string | null>(null);

  /*
   * A tap means two different things depending on which card it lands on, and
   * that is the ordinary behaviour of a deck: the first tap brings a card to
   * the front, a second tap on the card you are already looking at opens it.
   *
   * Before this, every tap only selected — so tapping the room you were already
   * on did nothing at all, and the photographs looked like buttons that were
   * broken. The stacked layout has always opened the gallery from the picture;
   * this is the same promise kept in a deck.
   */
  const tapCard = (id: string, room: roomType | null, photos: number) => {
    if (id !== activeId) { pick(id); return; }
    if (room && photos > 0) onOpenPhotos(room);
  };

  // Bring a tapped card to the front of the deck.
  const pick = (id: string) => {
    // "Any" clears every pick, in a deck of one or of many. A room card while
    // several are picked only turns the deck to it, as a swipe does — the
    // names are the picks.
    if (id === ANY) onSelectRoom(null);
    else if (multi) setMultiFront(id);
    else onSelectRoom(id);
    bringToFront(id);
  };

  /*
   * The deck's own glide, instead of the browser's smooth scroll.
   *
   * With scrollTo({ behavior: "smooth" }) the browser starts its easing over
   * on every retarget, slow off the mark each time, so under a continuous
   * wheel the deck fell further and further behind the selection. The green
   * outline — which moves the instant a notch lands — ran off ahead onto cards
   * still out of view, and the guest lost it altogether.
   *
   * This eases OUT from wherever the deck is, fastest at the start, so each
   * new notch picks the motion up at speed rather than from a standstill. A
   * short glide with a quick start keeps the deck within about a card of the
   * outline however fast the wheel turns.
   *
   * Snapping is switched off while it runs: a snap container re-snaps after
   * every programmatic scroll, and a scrollLeft set each frame was being
   * yanked to the nearest card each frame. It lands exactly on a card, so
   * turning snapping back on moves nothing.
   */
  const glide = useRef<number | null>(null);
  const stopGlide = () => {
    if (glide.current != null) cancelAnimationFrame(glide.current);
    glide.current = null;
    if (trackRef.current) trackRef.current.style.scrollSnapType = "";
  };
  const glideTo = (el: HTMLElement, left: number) => {
    stopGlide();
    const from = el.scrollLeft;
    const start = performance.now();
    el.style.scrollSnapType = "none";
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / DECK_GLIDE_MS);
      el.scrollLeft = from + (left - from) * (1 - Math.pow(1 - t, 3));
      if (t < 1) glide.current = requestAnimationFrame(frame);
      else stopGlide();
    };
    glide.current = requestAnimationFrame(frame);
  };

  // Scrolls, and only waits for an arrival when there is somewhere to go. On a
  // wide screen the last two rooms share the deck's end, so moving between
  // them scrolls nowhere, fires no scroll event, and a scrollingTo set anyway
  // would never be cleared — the same hang as above, by another door.
  // Stopping the glide there also stops one still heading for another card,
  // which would otherwise land there and select it.
  const bringToFront = (id: string) => {
    const node = cardRefs.current.get(id);
    const el = trackRef.current;
    if (!node || !el) return;
    const left = reachOf(node, el);
    if (Math.abs(left - el.scrollLeft) <= 2) {
      scrollingTo.current = null;
      stopGlide();
      return;
    }
    scrollingTo.current = id;
    glideTo(el, left);
  };

  /*
   * The mouse wheel moves through the deck, one card per notch.
   *
   * The deck scrolls sideways and a mouse wheel scrolls up and down, so on a
   * desktop the wheel over the pictures did nothing at all — the only ways
   * across were Shift+wheel, which nobody knows, or clicking the next card.
   * A guest scrolling over five photographs expects to see the next one.
   *
   * One CARD per notch, not pixels: the deck snaps, and feeding deltaY into
   * scrollLeft fought the snapping, stuttering part-way and springing back.
   * Moving by card goes through pick(), the same path a click takes, so the
   * month follows exactly as it does for a tap or a swipe.
   *
   * Notches QUEUE. The first version locked the wheel for 450ms after each
   * card so a fast spin could not race to the end — and a fast spin is exactly
   * what a guest does, so it felt like the deck hung, swallowing every notch
   * but the first. Now each notch aims one card further on from where the deck
   * is HEADING (`target`), not from where it is: the glide retargets
   * mid-flight and three quick notches glide three rooms. Counting from the
   * selected card instead lost notches that arrived before React re-rendered.
   *
   * Heard over the header bar as well as the cards. Over the pictures only,
   * the wheel stopped working the moment the cursor drifted off a photo. The
   * month below keeps the wheel to itself: that is how a guest scrolls it.
   *
   * A trackpad swiping SIDEWAYS already scrolls the deck natively, so any
   * gesture that is mostly horizontal is left alone. At either end of the deck
   * the wheel is let through rather than swallowed.
   */
  const navRef = useRef<HTMLElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  // The nav's height, so the month can fill exactly what is left of the screen
  // between it and the bottom bar once the room photos have scrolled away.
  const [navH, setNavH] = useState(48);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const measure = () => setNavH(nav.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);
  const wheelState = useRef({ activeId, cards, pick });
  wheelState.current = { activeId, cards, pick };

  useEffect(() => {
    const track = trackRef.current;
    const areas = [navRef.current, deckRef.current].filter((n): n is HTMLElement => !!n);
    if (!track || areas.length === 0) return;
    let acc = 0;
    let target: number | null = null;
    let lastGlide = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      // Firefox reports a wheel notch in LINES (deltaMode 1, deltaY ≈ 3), not
      // pixels, which would never reach the steps above.
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * track.clientHeight : e.deltaY;
      const { activeId, cards, pick } = wheelState.current;
      const from = target ?? cards.findIndex((c) => c.id === activeId);
      const dir = Math.sign(dy);
      const next = cards[from + dir];
      if (!next) { acc = 0; return; }
      // Non-passive (see addEventListener below), so this really does stop the
      // page behind the deck from scrolling while the cards move.
      e.preventDefault();
      clearTimeout(idle);
      idle = setTimeout(() => { target = null; acc = 0; }, WHEEL_IDLE_MS);
      if (Math.abs(dy) < WHEEL_NOTCH) {
        if (Math.sign(acc) !== dir) acc = 0;
        acc += dy;
        if (Math.abs(acc) < WHEEL_GLIDE_STEP) return;
        if (performance.now() - lastGlide < WHEEL_GLIDE_MS) return;
        lastGlide = performance.now();
      }
      acc = 0;
      target = from + dir;
      pick(next.id);
    };
    // A finger or a mouse press on the deck takes it over from the glide, so a
    // guest who grabs the cards mid-glide is not dragged on to where it was
    // heading. Clearing scrollingTo lets their swipe select as it goes.
    const takeOver = () => {
      if (glide.current == null) return;
      stopGlide();
      scrollingTo.current = null;
      target = null;
    };
    // React's onWheel is passive and cannot preventDefault, hence the listener.
    areas.forEach((a) => a.addEventListener("wheel", onWheel, { passive: false }));
    track.addEventListener("pointerdown", takeOver);
    return () => {
      clearTimeout(idle);
      stopGlide();
      areas.forEach((a) => a.removeEventListener("wheel", onWheel));
      track.removeEventListener("pointerdown", takeOver);
    };
  }, []);

  // A room chosen from somewhere else (a room picker, a stay) should bring its
  // card into view rather than leaving the deck showing something the month is
  // no longer about.
  // Skipped while the deck is already heading somewhere: during a fast wheel
  // spin activeId runs ahead of the scroll, and re-aiming at each card it
  // named would drag the deck back to rooms the wheel had already passed.
  useEffect(() => {
    if (scrollingTo.current) return;
    if (selectedByDeck.current === activeId) { selectedByDeck.current = null; return; }
    const node = cardRefs.current.get(activeId);
    const el = trackRef.current;
    if (!node || !el) return;
    if (Math.abs(reachOf(node, el) - el.scrollLeft) < 8) return;
    bringToFront(activeId);
    // bringToFront reads only refs, so a fresh copy each render changes
    // nothing; listing it would re-run this on every render, not on a new room.
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeRoom = activeRooms.find((r) => r.id === activeId) ?? null;
  // The rooms the month is about, in deck order. picked is rebuilt each
  // render, so this keys on selectedRoomIds, the Set TiBook actually holds.
  const pickedRooms = useMemo(
    () => activeRooms.filter((r) => selectedRoomIds?.has(r.id)),
    [activeRooms, selectedRoomIds],
  );

  // A chip in the room row. Adding a room turns the deck to its card, so the
  // guest sees the room they just added; dropping one leaves the deck alone.
  const toggleFromRow = (id: string) => {
    const adding = !picked.has(id);
    onToggleRoom(id);
    if (!adding) return;
    if (picked.size >= 1) setMultiFront(id);
    bringToFront(id);
  };
  // The HOST is the person, not the listing. airbnbName is the title of the
  // place ("TT House in Silicon Valley"), so taking a first name off it gave a
  // card that said "TT picks the room".
  const hostFirstName = (host.name || "").split(" ")[0] || t("the host");

  // What the month is showing, said in words above it. Counted by the rule the
  // grid prints from (util/nightStatus), so the sentence and the grid cannot
  // disagree. The picked rooms, as the grid scopes by them — not the card in
  // front, which with several picked is only where the deck is turned.
  const freeNights = useMemo(
    () => openNightsIn(currentMonth, pickedRooms.length > 0 ? pickedRooms : activeRooms, monthMap, reservedMap),
    [monthMap, currentMonth, pickedRooms, activeRooms, reservedMap],
  );
  // The rooms and nights arrive a moment after the house does. Until then there
  // is nothing to count, and "0 nights open" would say the house is full.
  const roomsKnown = activeRooms.length > 0;

  // The month's line, said of the PICKED rooms. It was said of the card in
  // front, so with Cozy and Cute picked it read "Cozy is free 30 nights" over
  // a month counting both.
  const one = freeNights === 1;
  const monthSummary =
    pickedRooms.length === 1
      ? t(one ? "{room} is free {n} night" : "{room} is free {n} nights", { room: pickedRooms[0].name, n: freeNights })
      : pickedRooms.length > 1
        ? t(one ? "{rooms} · {n} night open" : "{rooms} · {n} nights open", { rooms: pickedRooms.map((r) => r.name).join(t(" or ")), n: freeNights })
        : t(one ? "{n} night open" : "{n} nights open", { n: freeNights });
  // The same line with the picked rooms COUNTED, for when their names would run
  // off the screen (FitsOr, host 2026-12-11: "4 rooms selected"). Only several
  // picked rooms have a shorter form; anything else is already as short as it
  // gets and stays as it is.
  const monthSummaryShort =
    pickedRooms.length > 1
      ? t(one ? "{rooms} · {n} night open" : "{rooms} · {n} nights open", {
          rooms: t("{n} rooms selected", { n: pickedRooms.length }),
          n: freeNights,
        })
      : monthSummary;
  // Beside the month name while the holiday line under the calendar has
  // holidays to name; in the line's strip when it has none left.
  const summaryInHeader = upcomingHolidaysInMonth(currentMonth).length > 0;

  /*
   * A room's list price is not a price anyone pays. What a guest pays is
   * agreed with the host, which is why the gallery says so and why the room
   * cards have never quoted r.price to a stranger.
   *
   * Hero was quoting it — myRates.get(id) ?? r.price — so a first-time guest
   * saw "$75 / night" for a number nobody had agreed with them. Only a rate
   * THIS guest already has is a price, and that one is worth showing: it is
   * the outcome of the conversation, and it is the one thing on this screen a
   * returning guest cannot get anywhere else.
   *
   * A guest with no rate sees the room's own rate (util/priceRange). From
   * 2026-11 to 2026-12-31 it was a range labelled "flexible", while the exact
   * price was still agreed with the host; booking is instant at the room's
   * rate now, so the rate IS their price. Before 2026-11 they saw no figure
   * at all and could not tell a $55 room from a $95 one without messaging.
   */
  const myRate = (r: roomType) => myRates?.get(r.id);

  return (
    // Hero SCROLLS AS A PAGE (host, 2026-10-12): it filled the screen in fixed
    // shares and nothing scrolled, so a phone's browser never hid its address
    // bar the way it does on AirBnB's site. Now swiping up moves the room
    // photos off the top — a page scroll, which slides the address bar away —
    // and the month then fills the screen between the nav and the bottom bar,
    // which both stay pinned (sticky) so Ask TT and Request a Booking are
    // always in reach. Swiping down brings the photos back.
    <div className="flex flex-col">

      {/* The header used to ride ON the photo, with a scrim across the top of
          the card, to buy the picture another 46px. It bought the wrong thing:
          a title, a subtitle and two controls sat over the part of a room
          photo you actually look at, and a scrim dark enough to keep them
          readable is a scrim dark enough to spoil the picture underneath.
          Its own row costs 46px of card and gives back a clean photograph. */}
      {/* A real <nav>. The room gallery opens itself just below the nav so a
          guest can still see their own name while looking at the pictures, and
          it MEASURES that bar rather than guessing — with a plain div here it
          found nothing, fell back to a hardcoded 72px, and left a strip of the
          room deck showing above the sheet. */}
      {/* Lifted over the host banner's z-40 ONLY while the banner is open. The
          nav is its own stacking context, so the Look menu's z-50 only counts
          inside it: at z-30 a guest who opened the hosts and then Look got a
          menu drawn UNDER the banner. Everywhere else Hero keeps z-30. */}
      {/* A column: the bar itself, then the guest's credit ribbon under it.
          The ribbon lives INSIDE the nav so it is sticky with it and navH —
          which sizes the month and places the host banner and the gallery —
          counts it without a second measurement. */}
      <nav ref={navRef} className={`sticky top-0 ${hostOpen ? "z-[45]" : "z-30"} flex shrink-0 flex-col ${theme.chrome}`}>
        <div className="flex items-center gap-2 px-3 py-2">
        {/* TiBook's own icon, not TiMag's logo: this is the guest's app, and
            the one place in Hero where it can say so — the stacked layout says
            it in a nav bar Hero does not have. */}
        {/* The icon and the house name open the host banner. Hero had no
            banner at all, so a guest here never learned who the hosts are or
            what the house promises them — the first thing the classic layout
            says. Behind a tap rather than on the page: Hero gives its height
            to the photos and the month. A plain row when there is nothing to
            open, so it does not look like a button that does nothing. */}
        <button
          type="button"
          disabled={!hostIntro}
          onClick={() => setHostOpen((o) => !o)}
          aria-expanded={hostIntro ? hostOpen : undefined}
          aria-label={hostIntro ? t("About {name} and its hosts", { name: host.airbnbName || host.name }) : undefined}
          className="flex min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-default"
        >
        <img
          src="/tibook-icon-192.png"
          alt="TiBook"
          className="h-7 w-7 shrink-0 rounded-lg"
        />
        <div className="min-w-0 flex-1">
          <div className={`flex min-w-0 items-center gap-1 text-sm font-extrabold leading-tight ${theme.chromeText}`}>
            <span className={`min-w-0 ${SLIDES}`}>{host.airbnbName || host.name}</span>
            {hostIntro && (
              <svg
                aria-hidden
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${theme.chromeMuted} ${hostOpen ? "rotate-180" : ""}`}
                fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            )}
          </div>
          {/* "1 of 5 · swipe" said what to do and never what for. Both lines
              name the thing being swiped through now. */}
          <div className={`${SLIDES} text-[11px] leading-tight ${theme.chromeMuted}`}>
            {multi
              ? t("{n} rooms picked · swipe to see each", { n: picked.size })
              : activeRoom
              ? t("Room {i} of {n} · swipe for more", { i: activeRooms.findIndex((r) => r.id === activeId) + 1, n: activeRooms.length })
              : roomsKnown
              ? t("Any room · swipe through all {n}", { n: activeRooms.length })
              : t("Loading…")}
          </div>
        </div>
        </button>
        {/* The bookings pill used to sit here as well as in the bottom bar,
            which is the same door twice — and for a guest we do not know yet it
            reads "Your bookings", 110px of a 320px bar, which is what pushed
            the line under the house name off the end. The bottom bar keeps it,
            where a thumb reaches it, and greets a guest we know by name. */}
        {/* "★ 35 stays" sat here and pushed the house name into "TT House in
            Silico…" against it. It lives in the bottom bar now, where Dates was. */}
        <AskTTButton
          onClick={onAskTT}
          nudge={introducing ? null : ttNudge}
          unread={ttUnread}
          guestFirstName={guestName?.trim().split(" ")[0]}
          align="right"
        />
        <AppearanceMenu holdHint={introducing} languageFirst />
        </div>
        <GuestCreditRibbon amount={credit} note={creditNote} />
      </nav>

      {/* Drops from under the nav, not over it, so the name that opened it
          stays in sight as the way to close it. Fixed, so it holds still if
          the page has scrolled the photos away. */}
      {hostOpen && hostIntro && (
        <>
          <div
            className={`fixed inset-x-0 bottom-0 z-40 ${theme.scrim}`}
            style={{ top: navH }}
            onClick={() => setHostOpen(false)}
          />
          <div
            role="dialog"
            aria-label={t("About {name}", { name: host.airbnbName || host.name })}
            className={`fixed inset-x-0 z-40 max-h-[70dvh] overflow-y-auto overscroll-contain rounded-b-2xl shadow-2xl ${theme.surface}`}
            style={{ top: navH }}
          >
            {hostIntro(() => setHostOpen(false))}
          </div>
        </>
      )}

      <TrustBlock />

      {/* Deals before the rooms: Hero drew no deal at all, so a $55 night
          changed nothing a guest could see (host, 2026-12-16). */}
      <LastMinuteDealsStrip deals={deals} rooms={activeRooms} myRates={myRates} loyaltyPerNight={loyaltyPerNight} onPickRoom={(id) => onSelectRoom(id)} large />
      {/* ── The rooms: 2 of the 5 parts under the header ─────────────────── */}
      {/* A fixed height, not a share of the screen: this is the part that
          scrolls away. svh — the screen WITH the browser bar — so the photos
          do not jump in size as the bar slides in and out. */}
      <div className="flex h-[40svh] shrink-0 flex-col">
      <div ref={deckRef} className="relative min-h-0 flex-1">
        <div
          ref={trackRef}
          onScroll={onScroll}
          className="absolute inset-0 flex snap-x snap-mandatory gap-2 overflow-x-auto pl-3 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {cards.map(({ id, room }) => {
            // Outlined: a picked room, or "any" when nothing is picked. With
            // none or one picked that is the card in front, as it always was.
            const on = room ? picked.has(room.id) : picked.size === 0;
            // In front but not picked happens only with several picked: it is
            // shown at full strength, so the guest can see what they turned to.
            const front = id === activeId;
            const photo = room ? getRoomPhotos(room).map(resolveUrl)[0] : undefined;
            const count = room ? getRoomPhotos(room).length : 0;
            return (
              <div
                key={id}
                ref={(n) => { if (n) cardRefs.current.set(id, n); else cardRefs.current.delete(id); }}
                onClick={() => tapCard(id, room, count)}
                /* 17rem is a phone's card: on a 1280px screen that left the
                   photographs small and the deck mostly empty space. It grows
                   with the viewport from sm upward, so a desktop gets a
                   picture worth looking at and a phone is untouched. */
                /* transition-OPACITY, not transition-all. The outline and its
                   glow faded in over 150ms, and a wheel turning a card every
                   50ms moved on before any card had finished fading in — the
                   outline vanished for as long as the guest kept scrolling.
                   It now switches instantly; only the dimming of the other
                   cards still fades. */
                className={`relative w-[17rem] sm:w-[22rem] md:w-[26rem] lg:w-[32rem] shrink-0 snap-start cursor-pointer overflow-hidden rounded-3xl border transition-opacity ${
                  on ? theme.selectedBorder : theme.surfaceBorder
                } ${on ? theme.glow : front ? "" : "opacity-70"}`}
              >
                {room ? (
                  <>
                    {photo ? (
                      <img src={photo} alt={room.name} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
                    ) : (
                      <div className={`absolute inset-0 ${theme.surfaceInset}`} />
                    )}
                    {/* The foot of the card is where the name and price live,
                        because the head is where the bar is. */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
                    {/* Only on the card in front: on the others the tap
                        selects, and offering "details" for something a tap
                        will not open is worse than offering nothing. */}
                    {/* One row, so the pill and the price cannot land on each
                        other. They were both absolute and bottom-3 — the text
                        ran full width underneath the pill and "Your price is
                        agreed with Anh-Tuan" was cut off mid-sentence by it. */}
                    <div className="absolute inset-x-3 bottom-3 flex items-end gap-2">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                      {/* The name is the toggle, as it is in the classic
                          banner: a tap adds this room to the pick or drops it,
                          and the deck stays where it is. The card around it
                          still turns the deck and opens the photos. */}
                      <button
                        type="button"
                        aria-pressed={picked.has(room.id)}
                        onClick={(e) => { e.stopPropagation(); onToggleRoom(room.id); }}
                        className={`rounded-lg px-3 py-1 text-sm font-bold text-white ${roomChip(room)} ${
                          picked.has(room.id) ? `ring-2 ring-offset-1 ${theme.chromeRing} ${theme.ringOffset}` : ""
                        }`}
                      >
                        {picked.has(room.id) ? `✓ ${room.name}` : room.name}
                      </button>
                      <RoomStars rating={roomRatings?.[room.id]} onOpen={onRoomReviews ? () => onRoomReviews(room) : undefined} />
                      <span className="flex min-w-0 items-baseline gap-1.5">
                        {/* A guest on a deliberate $0 rate is family. Saying
                            "$0" reads as a bug, so it says what it means. */}
                        {myRate(room) === 0 ? (
                          <span className={`text-lg font-bold ${theme.textPrimary}`}>{t("Family — no charge")}</span>
                        ) : discountedNightly(myRate(room), loyaltyPerNight) != null ? (
                          // Her agreed rate struck through in red and what
                          // she pays beside it, as on the classic room cards.
                          <>
                            <span className={`text-base font-bold line-through ${theme.alertText}`}>${myRate(room)}</span>
                            <span className={`text-2xl font-extrabold tracking-tight ${theme.textPrimary}`}>${discountedNightly(myRate(room), loyaltyPerNight)}</span>
                            <span className="text-xs text-white/80">{t("/ night · your rate")}</span>
                          </>
                        ) : myRate(room) != null ? (
                          <>
                            <span className={`text-2xl font-extrabold tracking-tight ${theme.textPrimary}`}>${myRate(room)}</span>
                            <span className="text-xs text-white/80">{t("/ night · your rate")}</span>
                          </>
                        ) : priceRangeOf(room) ? (
                          <>
                            {/* "from" the quiet-night price: nights differ, and a bare
                                "$68" read as every night's to a first-time guest
                                (host, 2026-12-31). */}
                            <span className={`text-xl font-extrabold tracking-tight ${theme.textPrimary}`}>{t("from {price}", { price: `$${priceRangeOf(room)!.min}` })}</span>
                            <span className="text-xs text-white/80">{t("/ night")}</span>
                          </>
                        ) : (
                          /* A room with no rate set: says what will happen
                             rather than showing a number that is not theirs. */
                          <span className="text-xs leading-snug text-white/85">{t("Your price is agreed with {name}", { name: hostFirstName })}</span>
                        )}
                      </span>
                    </div>
                    {front && count > 0 && (
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); onOpenPhotos(room); }}
                        className="mb-0.5 shrink-0 whitespace-nowrap rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        {count > 1 ? t("{n} photos", { n: count }) : t("Details")} ›
                      </button>
                    )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className={`absolute inset-0 ${theme.surface}`} />
                    <div className={`absolute inset-0 bg-gradient-to-br ${theme.vibe === "vivid" ? "from-emerald-400/20 to-cyan-500/10" : "from-gray-100 to-white"}`} />
                    <div className="absolute inset-x-4 top-1/4 flex gap-1.5">
                      {activeRooms.map((r) => (
                        <span key={r.id} className={`h-6 w-6 rounded-lg ${roomChip(r)}`} />
                      ))}
                    </div>
                    <div className="absolute inset-x-4 bottom-3 flex flex-col gap-1">
                      <span className={`text-xl font-extrabold tracking-tight ${theme.surfaceText}`}>{t("Any room is fine")}</span>
                      {/* Both facts in one sentence: the two lines each named
                          the host and read as a form letter. */}
                      <span className={`text-xs leading-snug ${theme.surfaceMuted}`}>
                        {/* Its own fallback: here the host is the one doing it,
                            and German names him differently than "with the host".
                            It once said he "agrees your price": booking is instant
                            now, at the night's shown price, so it says that. */}
                        {t("{name} picks the room, booked at that night's price. Same house, same bathrooms.", {
                          name: (host.name || "").split(" ")[0] || t("Your host"),
                        })}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })}
          <div className="w-3 shrink-0" />
        </div>

      </div>

        {/* Every room as a chip, in one row above the month. Picking several
            rooms was already possible — the name on each card toggles — but
            nothing said so, and the picks were spread over cards you had to
            swipe to: Anh-Tri asked for it as if it did not exist (2026-10-12).
            Here every pick is in sight at once, the way the classic banner
            has always shown them. Same selectedRoomIds, same toggle.
            It sits in the deck's column, not the month's: inside the month it
            cost the grid its height, and on a 6-inch phone the nights lost
            their "2 left" counts to make room for it. The photos give way
            instead. */}
        <div
          role="group"
          aria-label={t("Rooms to show in the month")}
          className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-1 pt-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            aria-pressed={picked.size === 0}
            onClick={() => pick(ANY)}
            className={`flex h-8 shrink-0 items-center rounded-full border px-3 text-[13px] font-semibold transition-colors ${
              picked.size === 0 ? `border-transparent text-white ${theme.btn}` : `${theme.surfaceBorder} ${theme.surfaceMuted}`
            }`}
          >
            {t("Any room")}
          </button>
          {activeRooms.map((r) => {
            const on = picked.has(r.id);
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleFromRow(r.id)}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors ${
                  on ? `border-transparent text-white ${roomChip(r)}` : `${theme.surfaceBorder} ${theme.surfaceText}`
                }`}
              >
                {on ? <span aria-hidden>✓</span> : <span aria-hidden className={`h-2 w-2 rounded-full ${roomChip(r)}`} />}
                {r.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── The month: the other 3 ───────────────────────────────────────── */}
      {/* Exactly the screen less the nav and the bottom bar: once the photos
          are scrolled away the month fills what is left. dvh follows the
          browser bar as it hides, so the month grows into the freed space. */}
      <div
        className={`flex shrink-0 flex-col border-t ${theme.line} ${theme.surface}`}
        style={{ height: `calc(100dvh - ${navH}px - 4.6rem)` }}
      >
        <div className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-1.5">
          {/* One dot per picked room, so the line names what the month shows. */}
          {pickedRooms.length > 1 ? (
            <span className="flex shrink-0 -space-x-1">
              {pickedRooms.map((r) => (
                <span key={r.id} className={`h-2.5 w-2.5 rounded-full ring-1 ${theme.ringOffset} ${roomChip(r)}`} />
              ))}
            </span>
          ) : (
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={pickedRooms.length === 1
              ? { boxShadow: "0 0 9px 0 currentColor" }
              : undefined}
          >
            <span className={`block h-full w-full rounded-full ${pickedRooms.length === 1 ? roomChip(pickedRooms[0]) : theme.btn}`} />
          </span>
          )}
          {/* The year is named only when it is not this year. "December" alone
              was 2026 or 2027 to a guest who scrolled on, so those say which;
              the months of the year they are in do not need it said again. */}
          {/* 18px, and the line beside it 15: the holiday line under the
              month went up to 15px, and the host asked for the month to read
              as large (2026-10-17). The name stays a step above it, as the
              heading the holidays sit under. */}
          <span className={`shrink-0 text-[18px] font-bold leading-tight ${theme.surfaceText}`}>
            {currentMonth.toLocaleString(localeTag(), {
              month: "long",
              ...(currentMonth.getFullYear() !== new Date().getFullYear() ? { year: "numeric" as const } : {}),
            })}
          </span>
          {/* Beside the month name — unless the month has no holiday left, when
              it moves down into the holiday line's strip, which would otherwise
              sit empty, and gets its whole width there instead of being cut
              off at the toggle (host, 2026-10-20). See monthSummary below. */}
          <span className={`min-w-0 flex-1 ${SLIDES} text-[15px] ${theme.surfaceMuted}`}>
            {summaryInHeader && roomsKnown && <FitsOr full={`· ${monthSummary}`} short={`· ${monthSummaryShort}`} />}
          </span>
          {/* The same way back to now the stacked layout has always had, and
              the same component, so it disables itself on the current month
              rather than pretending to be a button that does nothing. */}
          <CalendarViewToggle />
          <TodayButton isCurrentMonth={isSameMonth(currentMonth, new Date())} todayInList={todayInList} onScrollToToday={onScrollToToday} />
        </div>

        {/* The weekday header. GuestCalendar draws only the grid — in the
            stacked layout these letters come from CalendarNavigator, which
            Hero does not use, so the month was running without them. Not
            over the list, where every row names its own day. */}
        <HeroWeekdays />

        {reservedStays.length > 0 && (
          <HeldPayBar count={reservedStays.length} onReview={onReservedClick} onPay={onPay} />
        )}

        {/* The same calendar the stacked layout uses, scoped by the same
            selectedRoomIds. Nothing about availability is re-decided here.
            Only its type differs: Hero's month reads a size up (largeType),
            which Anh-Tuan asked for in this layout and not in the classic. */}
        <div className="flex min-h-0 flex-1 flex-col">
          <GuestCalendar
            largeType
            // The small calendar opens on today's week, not on the 1st,
            // which by the 15th is mostly the past (host, 2026-10-17).
            todayOnTop
            // Above the sticky bottom bar (h-[4.6rem]).
            holidayBottom="4.6rem"
            holidayFallback={summaryInHeader || !roomsKnown ? undefined : <FitsOr full={monthSummary} short={monthSummaryShort} />}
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
            loyaltyPerNight={loyaltyPerNight}
            setPrices={setPrices}
            scrollToTodayTrigger={scrollToTodayTrigger}
            onTodayInViewChange={onTodayInViewChange}
            scrollToMonthTrigger={scrollToMonthTrigger}
            onMonthChange={onMonthChange}
            onDateClick={onDateClick}
            onWishListClick={onWishListClick}
            onMyStayClick={onMyStayClick}
            onMyStayDetails={onMyStayDetails}
            onReservedClick={onReservedClick}
          />
        </div>
      </div>

      {/* ── The bottom bar, so nothing important sits in a top corner ──────
          The action is a ROW ITEM, not an absolutely-centred one. Floated, it
          sat on top of Dates and You and ate both tap targets — and the label
          grows ("2 dates · ★ 1 wish list"), so no fixed width would have held.
          In the row it takes the space it needs and the other two keep theirs;
          the lift is cosmetic and cannot overlap anything. */}
      <div className={`sticky bottom-0 z-30 flex h-[4.6rem] shrink-0 items-center gap-2 border-t px-3 ${theme.surfaceBorder} ${theme.chrome}`}>
        {/* The stays TT lined up, where Dates used to be. Dates did what the
            Today button above the calendar does — the same door twice (host,
            2026-10-07: "Dates should be removed … replaced by 35 stays"). For
            a guest with nothing lined up the slot stays empty, so Request a
            Booking keeps its place in the middle of the bar. */}
        {usualCount != null && onOpenUsual ? (
          <button
            type="button"
            onClick={onOpenUsual}
            title={t("Stays TT lined up for you")}
            /* In a tinted rounded box: bare, "★ 35" read as a rating, not as
               something to tap (host, 2026-10-07). Tinted, never filled, so
               Request a Booking beside it stays the first thing the eye finds. */
            /* Same height as Request a Booking and You, all three centred in
               the bar: at its own height the boxes' edges missed each other,
               and lifted they sat off the bar's middle (host, 2026-10-07). */
            className={`flex h-[3.25rem] w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border transition-colors ${theme.tagBg} ${theme.tagText} ${theme.selectedBorder} active:scale-95`}
          >
            <span className="flex h-5 items-center text-base font-extrabold leading-none">★ {usualCount}</span>
            <span className="text-[11px] font-bold">{t(usualCount === 1 ? "stay" : "stays")}</span>
          </button>
        ) : (
          <span className="w-16 shrink-0" aria-hidden />
        )}

        <button
          type="button"
          onClick={onRequest}
          /* Centre of the bar: on a 6-inch phone this is the one spot a thumb
             reaches without regripping. It used to be lifted 8px clear of the
             bar; with the stays box and You beside it, all three now sit on
             the bar's middle line instead (host, 2026-10-07). */
          className={`flex h-[3.25rem] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold text-white ${theme.btn} ${theme.btnHover} ${theme.btnMotion} ${theme.glow} shadow-lg`}
        >
          <span className="min-w-0 truncate">{hasSelection ? actionLabel : t("Book")}</span>
          <svg className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2.6} viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </button>

        <button type="button" onClick={onMyBookings} className={`flex h-[3.25rem] w-16 shrink-0 flex-col items-center justify-center gap-1 ${guestName?.trim() ? theme.chromeAccent : theme.chromeMuted}`}>
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
            <circle cx="12" cy="8" r="4" /><path strokeLinecap="round" d="M4 21c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
          <span className="max-w-[4.5rem] truncate text-[11px] font-semibold">{guestName?.trim().split(" ")[0] || t("You")}</span>
        </button>
      </div>
    </div>
  );
};

export default HeroShell;
