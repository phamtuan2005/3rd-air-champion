import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { FaCalendarAlt, FaClipboardList, FaDollarSign } from "react-icons/fa";
import { MdCleaningServices } from "react-icons/md";
import ProfileDesktop from "./ProfileDesktop";
import TiBookVisitorsModal from "../TiBookVisitorsModal";
import TTQuestionsModal from "../TTQuestionsModal";
import GuestStatementModal from "../GuestStatementModal";
import GuestReviewsModal from "../GuestReviewsModal";
import PhoneAlertsWindow from "../PhoneAlertsWindow";
import { GuestModeContext } from "../../../context";

interface AirBnBInfo {
  doorCode: string;
  airbnbName: string;
  airbnbAddress: string;
  airbnbRating: number | "";
  airbnbReviewCount: number | "";
  reviewsFromRecord?: boolean;
  airbnbReviewsUrl: string;
  airbnbProfileUrl: string;
  cohostProfileUrl: string;
  airbnbSuperhost: boolean;
  highlights: string;
  houseRules: string;
  cleaningRules: string;
  phone: string;
  contactEmail: string;
  licenseNumber: string;
  cancellationFullRefundDays: number | "";
  cancellationHalfRefundDays: number | "";
  venmoUsername: string;
  venmoQr: string;
}

interface NavBarDesktopProps {
  name: string;
  handleLogout: () => void;
  setIsAboutModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  airBnBInfo: AirBnBInfo;
  onAirBnBInfoSaved: (info: AirBnBInfo) => void;
  isFooterVisible: boolean;
  onToggleFooter: () => void;
  isTodoModalOpen: boolean;
  setIsTodoModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isBookModalOpen: boolean;
  setIsBookModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isCleanersOpen: boolean;
  setIsCleanersOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isMiscOpen: boolean;
  setIsMiscOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIsChargesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isRatesOpen: boolean;
  setIsRatesOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isStaffingOpen: boolean;
  setIsStaffingOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isUrgentActionOpen: boolean;
  setIsUrgentActionOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAskTiMagOpen: boolean;
  setIsAskTiMagOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isAvailabilitiesModalOpen: boolean;
  setIsAvailabilitiesModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isBlockAirBnBModalOpen: boolean;
  setIsBlockAirBnBModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isBlockRoomsModalOpen: boolean;
  setIsBlockRoomsModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  airbnbPendingCount: number;
  availableNightsCount: number;
  todoCleanCount: number;
  cleanTodoCount: number;
  cleanUnassignedCount: number;
  staffPendingCount: number;
  isRequestManagerOpen: boolean;
  setIsRequestManagerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  isGuestInboxOpen: boolean;
  setIsGuestInboxOpen: React.Dispatch<React.SetStateAction<boolean>>;
  guestMessageUnreadCount: number;
  bookingRequestPendingCount: number;
  stayChangePendingCount: number;
  wishListAvailableCount: number;
  miscCount: number;
}

const NavBarDesktop = ({
  name,
  handleLogout,
  setIsAboutModalOpen,
  airBnBInfo,
  onAirBnBInfoSaved,
  isFooterVisible,
  onToggleFooter,
  isTodoModalOpen,
  setIsTodoModalOpen,
  isBookModalOpen,
  setIsBookModalOpen,
  isCleanersOpen,
  setIsCleanersOpen,
  isMiscOpen,
  setIsMiscOpen,
  setIsChargesOpen,
  isRatesOpen,
  setIsRatesOpen,
  isStaffingOpen,
  setIsStaffingOpen,
  isUrgentActionOpen,
  setIsUrgentActionOpen,
  isAskTiMagOpen,
  setIsAskTiMagOpen,
  isAvailabilitiesModalOpen,
  setIsAvailabilitiesModalOpen,
  isBlockAirBnBModalOpen,
  setIsBlockAirBnBModalOpen,
  isBlockRoomsModalOpen,
  setIsBlockRoomsModalOpen,
  airbnbPendingCount,
  availableNightsCount,
  todoCleanCount,
  cleanTodoCount,
  cleanUnassignedCount,
  staffPendingCount,
  isRequestManagerOpen,
  setIsRequestManagerOpen,
  isGuestInboxOpen,
  setIsGuestInboxOpen,
  guestMessageUnreadCount,
  bookingRequestPendingCount,
  stayChangePendingCount,
  wishListAvailableCount,
  miscCount,
}: NavBarDesktopProps) => {
  const { currentGuest, currentAirBnBGuest, setCurrentGuest, setCurrentAirBnBGuest } = useContext(GuestModeContext)!;
  const isGuestMode = !!(currentGuest || currentAirBnBGuest);
  // The toolbar groups seven actions under three category buttons; tapping one
  // opens this picker. Keeps the bar from overflowing on a narrow phone.
  const [pickerGroup, setPickerGroup] = useState<null | "calendar" | "tasks" | "money">(null);
  // Held here rather than in App like the other overlays: nothing else opens
  // it or reacts to it, and it needs no calendar data — the server takes the
  // house from the token — so threading it through App and MainView would be
  // four files of plumbing for one button.
  const [isTiBookVisitorsOpen, setIsTiBookVisitorsOpen] = useState(false);
  // Held here for the same reason: self-contained, the house from the token.
  const [isTTQuestionsOpen, setIsTTQuestionsOpen] = useState(false);
  const [isGuestReviewsOpen, setIsGuestReviewsOpen] = useState(false);
  // Held here for the same reason: the server takes the house from the token
  // and adds the year up itself.
  const [isGuestStatementsOpen, setIsGuestStatementsOpen] = useState(false);
  const [isAlertsOpen, setIsAlertsOpen] = useState(false);

  const closeAllPanels = () => {
    setIsTodoModalOpen(false);
    setIsAvailabilitiesModalOpen(false);
    setIsBlockAirBnBModalOpen(false);
    setIsBlockRoomsModalOpen(false);
    setIsRequestManagerOpen(false);
    setIsGuestInboxOpen(false);
  };

  // A pending count. `pos` places it on the category button; the action cards
  // list their badges in a row, so it's ignored there.
  type Badge = { n: number; cls: string; pos?: "mid" | "left" | "right" };

  // A pickable action within a category. `badges` surface pending counts both on
  // the category button and on the action card.
  type PickAction = {
    label: string;
    desc: string;
    emoji: React.ReactNode; // emoji string, or an icon component (e.g. Clean)
    hover: string; // per-card hover accent (hardcoded so Tailwind keeps the class)
    badges?: Badge[];
    run: () => void;
  };

  // Position carries meaning alongside colour, and both are consistent across
  // every group: gold in the middle is money coming in, red on the right is
  // something blocked, green on the left is a guest wish waiting.
  // -top-4 rather than -top-2: a 22px badge hanging only 8px above the edge
  // covered half the button's label. This clears the text and still reads as
  // attached to the button.
  const BADGE_POS = {
    mid: "-top-4 left-1/2 -translate-x-1/2",
    left: "-top-4 left-2",
    right: "-top-4 right-2",
  } as const;
  const YELLOW = "bg-yellow-400 text-black";
  const GREEN = "bg-green-500 text-white";
  const ROSE = "bg-rose-500 text-white";
  // Staffing's own accent, the indigo its card already hovers to. A fourth
  // colour rather than reusing yellow: two yellow badges on one button would
  // say "something is waiting" without saying which panel is waiting, which is
  // the only thing the number is for.
  const INDIGO = "bg-indigo-500 text-white";
  // A guest's change or cancellation: the sky of the Requests screen's Changes
  // tab, so the badge and the tab it leads to are the same colour.
  const SKY = "bg-sky-500 text-white";

  const GROUPS: Record<
    "calendar" | "tasks" | "money",
    {
      title: string;
      icon: React.ReactNode;
      btn: string; // button background
      shadow: string; // active drop-shadow
      active: boolean;
      badges: Badge[];
      actions: PickAction[];
    }
  > = {
    calendar: {
      title: "Calendar",
      icon: <FaCalendarAlt className="text-sm" />,
      btn: "bg-blue-500",
      shadow: "drop-shadow-[0_4px_6px_rgba(59,130,246,0.5)]",
      active:
        isBookModalOpen ||
        isRequestManagerOpen ||
        isGuestInboxOpen ||
        isBlockAirBnBModalOpen ||
        isBlockRoomsModalOpen,
      // Three separate counts, not a sum: requests and blocks are different
      // jobs in different panels, and lumping them said only "something is
      // waiting". Corner tells them apart where the colour doesn't.
      badges: [
        { n: bookingRequestPendingCount, cls: YELLOW, pos: "mid" }, // money coming
        { n: stayChangePendingCount, cls: SKY, pos: "mid" }, // a stay to move or cancel
        { n: wishListAvailableCount, cls: GREEN, pos: "left" }, // wishes waiting
        { n: airbnbPendingCount, cls: ROSE, pos: "right" }, // blocks to push
        { n: guestMessageUnreadCount, cls: INDIGO, pos: "mid" }, // guests waiting on a reply
      ],
      actions: [
        {
          label: "Book a stay",
          desc: "Create a new direct booking on the calendar.",
          emoji: "➕",
          hover: "hover:border-blue-300 hover:text-blue-600",
          run: () => setIsBookModalOpen(true),
        },
        {
          label: "Requests",
          desc: "Booking requests, guests' changes and cancellations, and wish-lists.",
          emoji: "📩",
          hover: "hover:border-violet-300 hover:text-violet-600",
          badges: [
            { n: bookingRequestPendingCount, cls: YELLOW },
            { n: stayChangePendingCount, cls: SKY },
            { n: wishListAvailableCount, cls: GREEN },
          ],
          run: () => {
            closeAllPanels();
            setIsRequestManagerOpen(true);
          },
        },
        {
          label: "Messages",
          desc: "Questions guests have written from TiBook.",
          emoji: "💬",
          hover: "hover:border-indigo-300 hover:text-indigo-600",
          badges: [{ n: guestMessageUnreadCount, cls: INDIGO }],
          run: () => {
            closeAllPanels();
            setIsGuestInboxOpen(true);
          },
        },
        {
          label: "Block AirBnB",
          desc: "Mark non-AirBnB bookings as blocked on your AirBnB calendar.",
          emoji: "🛑",
          hover: "hover:border-rose-300 hover:text-rose-600",
          badges: [{ n: airbnbPendingCount, cls: YELLOW }],
          run: () => {
            closeAllPanels();
            setIsBlockAirBnBModalOpen(true);
          },
        },
        // Check AirBnB used to sit here. It came off the Calendar menu on
        // 2026-11-21 at the host's request; the panel still opens from Ask TT
        // ("airbnb check", "payouts") for when it is wanted.
        {
          label: "Block Rooms",
          desc: "Reserve specific rooms for a date range so they can't be booked.",
          emoji: "🔒",
          hover: "hover:border-orange-300 hover:text-orange-600",
          run: () => {
            closeAllPanels();
            setIsBlockRoomsModalOpen(true);
          },
        },
      ],
    },
    tasks: {
      title: "Tasks",
      icon: <FaClipboardList className="text-sm" />,
      btn: "bg-orange-500",
      shadow: "drop-shadow-[0_4px_6px_rgba(249,115,22,0.5)]",
      active:
        isTodoModalOpen ||
        isCleanersOpen ||
        isStaffingOpen ||
        isUrgentActionOpen ||
        isAskTiMagOpen,
      // One badge per action inside, rather than a single sum: yellow is To Do
      // (reminders + rooms to clean), rose is Clean (hours to record + turnovers
      // with nobody on them). Lumped together you could not tell which panel
      // wanted you, which is the only thing the number is for.
      badges: [
        { n: todoCleanCount, cls: YELLOW, pos: "mid" },
        { n: cleanTodoCount + cleanUnassignedCount, cls: ROSE, pos: "right" },
        { n: staffPendingCount, cls: INDIGO, pos: "left" },
      ],
      actions: [
        {
          label: "To Do",
          desc: "Today's guest reminders and cleaning checklist.",
          emoji: "✅",
          hover: "hover:border-gray-400 hover:text-gray-800",
          badges: [{ n: todoCleanCount, cls: YELLOW }],
          run: () => {
            closeAllPanels();
            setIsTodoModalOpen(true);
          },
        },
        {
          label: "Clean",
          desc: "Cleaner schedule, recorded hours and pay.",
          emoji: <MdCleaningServices className="text-teal-600" />,
          hover: "hover:border-orange-300 hover:text-orange-600",
          badges: [
            { n: cleanTodoCount, cls: YELLOW },
            { n: cleanUnassignedCount, cls: ROSE },
          ],
          run: () => setIsCleanersOpen(true),
        },
        {
          // Straight under Clean: the two panels that are about the people doing
          // the work sit together, so the host finds the team where the
          // cleaners already are.
          label: "Staffing",
          desc: "The people helping run the business, their pay and performance.",
          emoji: "👤",
          hover: "hover:border-indigo-300 hover:text-indigo-600",
          // Hours submitted from TiWork that nobody has ruled on yet. A person
          // is waiting on each one to hear that their claim counts, so it is
          // worth a number on the outside of the panel.
          badges: [{ n: staffPendingCount, cls: INDIGO }],
          run: () => {
            closeAllPanels();
            setIsStaffingOpen(true);
          },
        },
        {
          label: "Ask TT",
          desc: "A conversation with your books — occupancy, money, guests, cleanings.",
          emoji: "💬",
          hover: "hover:border-violet-300 hover:text-violet-600",
          run: () => {
            closeAllPanels();
            setIsAskTiMagOpen(true);
          },
        },
        {
          // First in the list, not last. When this one is wanted, it is wanted
          // NOW — a guest's text is sitting unread and a room is about to be
          // decided on.
          label: "Urgent Action",
          desc: "Paste a guest's last-minute message and get a reading of it.",
          emoji: "🚨",
          hover: "hover:border-rose-300 hover:text-rose-600",
          run: () => {
            closeAllPanels();
            setIsUrgentActionOpen(true);
          },
        },
        {
          // Its own item, not a switch tucked into Requests: the host wanted
          // it "not hidden somewhere in the requests" (2026-12-14). Cindy
          // finds it here for the cleaners' hours, the host for requests.
          label: "Alerts",
          desc: "What this phone buzzes for: booking requests, cleaner hours.",
          emoji: "🔔",
          hover: "hover:border-green-300 hover:text-green-600",
          run: () => setIsAlertsOpen(true),
        },
      ],
    },
    money: {
      title: "Money",
      icon: <FaDollarSign className="text-sm" />,
      btn: "bg-emerald-600",
      shadow: "drop-shadow-[0_4px_6px_rgba(5,150,105,0.5)]",
      active: isAvailabilitiesModalOpen || isMiscOpen || isRatesOpen,
      // Only two here, so they sit at the outer corners rather than crowding
      // the middle: gold right for nights still sellable, red left for house
      // expenses logged this month — a COUNT of items, not their total, since a
      // dollar figure on a badge reads as money owed.
      badges: [
        { n: availableNightsCount, cls: YELLOW, pos: "right" },
        { n: miscCount, cls: ROSE, pos: "left" },
      ],
      actions: [
        {
          label: "Stats",
          desc: "Occupancy, profit and booking trends.",
          emoji: "📊",
          hover: "hover:border-emerald-300 hover:text-emerald-600",
          badges: [{ n: availableNightsCount, cls: YELLOW }],
          run: () => {
            closeAllPanels();
            setIsAvailabilitiesModalOpen(true);
          },
        },
        {
          // Beside Stats because it answers the same kind of question — how is
          // the business doing — for the booking page rather than the rooms.
          label: "TiBook visitors",
          desc: "How many people open TiBook, who comes back, and from which continent.",
          emoji: "📈",
          hover: "hover:border-sky-300 hover:text-sky-600",
          run: () => setIsTiBookVisitorsOpen(true),
        },
        {
          // TiBook's other numbers: what its visitors asked TT.
          label: "TT questions",
          desc: "What guests ask TT in TiBook — and what it couldn't answer.",
          emoji: "💬",
          hover: "hover:border-violet-300 hover:text-violet-600",
          run: () => setIsTTQuestionsOpen(true),
        },
        {
          label: "Guest reviews",
          desc: "Turn your AirBnB reviews into the summaries TT shows guests.",
          emoji: "⭐",
          hover: "hover:border-amber-300 hover:text-amber-600",
          run: () => setIsGuestReviewsOpen(true),
        },
        {
          label: "Misc",
          desc: "House expenses — supplies, utilities, maintenance.",
          emoji: "🧾",
          hover: "hover:border-teal-300 hover:text-teal-600",
          badges: [{ n: miscCount, cls: ROSE }],
          run: () => setIsMiscOpen(true),
        },
        {
          label: "Charges",
          desc: "Fees a guest owes with no stay behind them.",
          emoji: "💸",
          hover: "hover:border-amber-300 hover:text-amber-600",
          run: () => setIsChargesOpen(true),
        },
        {
          // Beside Charges: a guest's charges are on their statement too.
          // Alaa asked for his 2026 bills and their total (2026-12-16).
          label: "Guest bills",
          desc: "A guest's stays and total for a year, ready to send them.",
          emoji: "🧾",
          hover: "hover:border-emerald-300 hover:text-emerald-600",
          run: () => setIsGuestStatementsOpen(true),
        },
        {
          label: "Rates",
          desc: "Returning guests paying less than the room now charges.",
          emoji: "💲",
          hover: "hover:border-emerald-300 hover:text-emerald-600",
          run: () => setIsRatesOpen(true),
        },
      ],
    },
  };

  return (
    <div className="px-1 flex items-center justify-between w-full h-[80px] bg-white drop-shadow-md z-50 lg:h-[120px]">
      {/* Profile Section */}
      <div className="">
        <ProfileDesktop handleLogout={handleLogout} name={name} airBnBInfo={airBnBInfo} onAirBnBInfoSaved={onAirBnBInfoSaved} isFooterVisible={isFooterVisible} onToggleFooter={onToggleFooter}>
          {name}
        </ProfileDesktop>
      </div>

      {/* Centered Navigation Buttons */}
      <div className="flex min-w-0 flex-1 flex-col items-center gap-3">
        <div className="flex items-center gap-2">
          {/* Logo, inline with the title — also opens About */}
          <button
            type="button"
            onClick={() => setIsAboutModalOpen(true)}
            aria-label="About"
            title="About"
            className="shrink-0"
          >
            <img
              className="h-7 w-7 sm:h-10 sm:w-10"
              alt="TT House"
              src="./TiMagLogo.svg"
            />
          </button>
          <h1 className="p-1 sm:p-2 text-base sm:text-xl font-bold tracking-wide text-gray-800">
            TT House Manager
          </h1>
        </div>
        {isGuestMode ? (
          <button
            type="button"
            title="Back to full calendar"
            className="flex items-center gap-1.5 text-white bg-gray-700 hover:bg-gray-900 px-3 py-1.5 text-xs rounded-md transition-colors"
            // Leaving guest mode clears the filter only. The contact sheet is
            // on by default and is the host's own toggle to make.
            onClick={() => {
              setCurrentGuest(null);
              setCurrentAirBnBGuest(null);
            }}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
              <line x1="16" y1="2" x2="16" y2="6" />
              <line x1="8" y1="2" x2="8" y2="6" />
              <line x1="3" y1="10" x2="21" y2="10" />
            </svg>
          </button>
        ) : <div className="flex w-full justify-center gap-1.5 sm:w-auto sm:gap-2 [&>button]:min-w-0">
          {(["calendar", "tasks", "money"] as const).map((key) => {
            const g = GROUPS[key];
            return (
              <button
                key={key}
                type="button"
                title={g.title}
                onClick={() => setPickerGroup(key)}
                className={`relative flex flex-1 max-w-[8rem] items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold text-white whitespace-nowrap sm:max-w-none sm:flex-none sm:px-4 sm:text-base ${g.btn} ${
                  g.active ? g.shadow : ""
                }`}
              >
                {g.icon}
                {g.title}
                {/* One badge per thing waiting, in a fixed corner each — a group
                    can carry three (Calendar: requests, wishes, blocks), and a
                    corner is what tells them apart when two share a colour. */}
                {/* Badges that share a corner sit side by side. They used to be
                    drawn on the same spot, so with requests AND unread messages
                    waiting one hid the other — and a third (Changes, 2026-12-09)
                    would have hidden two. */}
                {(["left", "mid", "right"] as const).map((pos) => {
                  const here = g.badges.filter((b) => b?.n > 0 && (b.pos ?? "right") === pos);
                  return here.length > 0 ? (
                    <span key={pos} className={`absolute ${BADGE_POS[pos]} flex gap-0.5`}>
                      {here.map((b, i) => (
                        <span
                          key={i}
                          className={`min-w-[22px] h-[22px] px-1 rounded-full text-[12px] font-bold flex items-center justify-center leading-none ${b.cls}`}
                        >
                          {b.n}
                        </span>
                      ))}
                    </span>
                  ) : null;
                })}
              </button>
            );
          })}
        </div>}
      </div>

      {/* Spacer — balances the profile on the left so the title stays centered.
          Desktop only; hidden on mobile where the button row needs the width. */}
      <div className="hidden shrink-0 sm:block sm:h-[76px] sm:w-[76px]" aria-hidden="true" />

      {/* Category action picker — opened by a group button, lists that group's
          actions as cards (same look as the old Block chooser). */}
      {pickerGroup && createPortal(
        <div
          className="modal-type fixed inset-0 bg-black/40 flex items-center justify-center z-[300] p-4"
          onClick={() => setPickerGroup(null)}
        >
          {/* Capped to the viewport, with the cards scrolling inside it. The
              panel used to size to its content: fine at three actions, but
              Calendar is at six now and on a short screen the last cards fell
              past the bottom with overflow-hidden clipping them — reachable
              nowhere, since the backdrop centres the panel rather than letting
              the page scroll.

              Plain vh, and 85 rather than 100 minus the padding: dvh is not in
              older Samsung Internet, and calc() inside a Tailwind arbitrary
              value needs its spaces written as underscores or it emits
              calc(100dvh-2rem), which is invalid CSS and silently ignored. The
              15% left over covers the phone toolbar that dvh was there for. */}
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex max-h-[85vh] flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between px-5 py-3 border-b border-gray-100">
              <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800">
                <span className="text-gray-500">{GROUPS[pickerGroup].icon}</span>
                {GROUPS[pickerGroup].title}
              </h2>
              <button
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
                onClick={() => setPickerGroup(null)}
              >
                &times;
              </button>
            </div>

            {/* Action cards. min-h-0 so this actually shrinks inside the flex
                column instead of pushing the panel past its cap, and
                overscroll-contain so reaching the end does not start scrolling
                the calendar behind the backdrop. */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 flex flex-col gap-2">
              {GROUPS[pickerGroup].actions.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  className={`text-left w-full rounded-xl border-2 border-gray-200 bg-white px-4 py-3 transition-all hover:shadow-md ${a.hover}`}
                  onClick={() => {
                    setPickerGroup(null);
                    a.run();
                  }}
                >
                  <div className="flex items-center gap-2.5 mb-0.5">
                    <span className="text-xl">{a.emoji}</span>
                    <span className="font-bold text-base text-gray-800">{a.label}</span>
                    {a.badges && a.badges.some((b) => b.n > 0) && (
                      <span className="ml-auto flex items-center gap-1">
                        {a.badges.map(
                          (b, i) =>
                            b.n > 0 && (
                              <span
                                key={i}
                                className={`min-w-[22px] h-[22px] px-1 rounded-full text-[12px] font-bold flex items-center justify-center leading-none ${b.cls}`}
                              >
                                {b.n}
                              </span>
                            ),
                        )}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-gray-500 leading-snug pl-[34px]">{a.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Portalled for the same reason as the picker: this bar's drop-shadow
          is a CSS filter, and a filter turns `fixed` children into children of
          the bar — the overlay would be trapped inside an 80px strip. */}
      {isTiBookVisitorsOpen &&
        createPortal(
          <TiBookVisitorsModal onClose={() => setIsTiBookVisitorsOpen(false)} />,
          document.body,
        )}
      {isTTQuestionsOpen && createPortal(<TTQuestionsModal onClose={() => setIsTTQuestionsOpen(false)} />, document.body)}
      {isGuestReviewsOpen && createPortal(<GuestReviewsModal onClose={() => setIsGuestReviewsOpen(false)} />, document.body)}
      {/* Portals itself, like ChargesModal. */}
      {isGuestStatementsOpen && (
        <GuestStatementModal senderName={name} onClose={() => setIsGuestStatementsOpen(false)} />
      )}
      {isAlertsOpen && createPortal(<PhoneAlertsWindow onClose={() => setIsAlertsOpen(false)} />, document.body)}
    </div>
  );
};

export default NavBarDesktop;