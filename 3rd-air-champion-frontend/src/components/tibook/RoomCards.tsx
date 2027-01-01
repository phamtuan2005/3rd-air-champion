import { RoomRating } from "./RoomStars";
import { useState } from "react";
import { roomType } from "../../util/types/roomType";
import RoomGalleryModal from "./RoomGalleryModal";
import { getRoomPhotos } from "../../util/roomFacts";
import { useTiBookTheme, useRoomChip } from "../../contexts/TiBookThemeContext";
import RoomBadge from "../shared/RoomBadge";
import { discountedNightly } from "../../util/loyaltyDiscount";
import { priceRangeOf } from "../../util/priceRange";
import { useTiBookLang } from "../../contexts/TiBookLanguageContext";

import { nightlyRate } from "../../util/airbnbPrice";
import { Deal, dealPercentOff, dealTagFor, houseTodayKey } from "../../util/lastMinuteDeal";

const BACKEND = import.meta.env.VITE_BACKEND_ENDPOINT || "";
const resolveUrl = (url: string) => url.startsWith("/") ? `${BACKEND}${url}` : url;

interface RoomCardsProps {
  rooms: roomType[];
  selectedRoomIds: Set<string> | null;
  onToggleRoom: (id: string) => void;
  onSelectAll: () => void;
  compact?: boolean;
  // Supplied only where the guest is allowed to change the banner's size — the
  // home header. Its presence is what puts the toggle on the banner; the
  // reduced filter shown over a dragged-up calendar passes nothing and stays
  // fixed, because there the calendar owns the height.
  onToggleCompact?: () => void;
  // This guest's own agreed rate per room, where they have one. Empty for a
  // stranger, and for a returning guest with no special price — both of whom
  // simply see the room's own rate.
  myRates?: Map<string, number>;
  // Each room's stars and number of reviews, by room id, for its photo window.
  roomRatings?: Record<string, RoomRating>;
  onRoomReviews?: (room: roomType) => void;
  // Dollars off every night for a guest with a loyalty discount; 0 or absent
  // for everyone else.
  loyaltyPerNight?: number;
  // Passed straight through to the gallery, which offers to text the host about
  // the price. Absent where the host record carries no number, and the gallery
  // then simply does not offer it.
  hostPhone?: string;
  hostName?: string;
  // Also straight through to the gallery, which offers chat beside the text
  // link — the route that still works for a guest whose phone is not on a
  // North American plan. Only TiBook.tsx owns the chat sheet, so the cards
  // carry the opener rather than knowing anything about it.
  onOpenChat?: () => void;
  // Last-minute prices the host put on rooms still empty in the next nights.
  deals?: Deal[];
}

const RoomCard = ({
  room,
  allRooms,
  selected,
  onSelect,
  onViewPhotos,
  myRate,
  loyaltyPerNight,
  deals = [],
}: {
  room: roomType;
  allRooms: roomType[];
  selected: boolean;
  onSelect: () => void;
  onViewPhotos: () => void;
  myRate?: number;
  loyaltyPerNight?: number;
  deals?: Deal[];
}) => {
  const { theme } = useTiBookTheme();
  const { t } = useTiBookLang();
  const loyalRate = discountedNightly(myRate, loyaltyPerNight);
  const range = priceRangeOf(room);
  // Measured against what this guest would pay anyway, so a deal is only
  // called one where it is lower.
  const deal = dealTagFor(deals, room.id, houseTodayKey(), loyalRate ?? myRate ?? ((night: string) => nightlyRate(room, night)));
  // From the same price as the line above, or the room's own for a stranger.
  const percentOff = deal && dealPercentOff(deal.price, loyalRate ?? myRate ?? nightlyRate(room, deal.night));
  const roomChip = useRoomChip();
  // Same list the gallery pages through, so the count badge below cannot
  // promise more pictures than the gallery actually has.
  const photos = getRoomPhotos(room).map(resolveUrl);
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`flex-shrink-0 w-24 sm:w-32 rounded-xl overflow-hidden shadow-sm border-2 transition-all ${theme.surface} ${
        selected ? `${theme.selectedBorder} ${theme.selectedShadow} ${theme.glow}` : theme.surfaceBorder
      }`}
    >
      <div
        className={`relative w-full h-11 sm:h-20 cursor-pointer active:opacity-80 ${theme.surfaceInset}`}
        onClick={photos.length > 0 ? onViewPhotos : undefined}
      >
        {photos.length > 0 && !imgError ? (
          <>
            <img
              src={photos[0]}
              alt={room.name}
              className="w-full h-full object-cover"
              onError={() => setImgError(true)}
              draggable={false}
            />
            {photos.length > 1 && (
              <span className="absolute bottom-1 right-1 bg-black bg-opacity-40 text-white text-[10px] px-1.5 py-0.5 rounded-full leading-none pointer-events-none flex items-center gap-0.5">
                <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 20 20"><path d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm0 2h12v7l-3-3-4 4-2-2-3 3V5z"/></svg>
                {photos.length}
              </span>
            )}
          </>
        ) : (
          <div className={`w-full h-full flex items-center justify-center text-white text-2xl font-bold ${room.color ?? "bg-gray-400"}`}>
            {room.name.charAt(0).toUpperCase()}
          </div>
        )}
        {selected && (
          <div className={`absolute top-1 left-1 w-4 h-4 rounded-full ${theme.btn} flex items-center justify-center pointer-events-none`}>
            <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
        )}
      </div>

      {/* One row, not three. "tap to select" said the same thing on every card
          and moved to the header once; "✓ selected" repeated the tick already
          drawn on the photo and the border already around the card. Both were
          costing a line of every card, and the cards sit above the calendar. */}
      {/* What THIS guest pays. Their agreed rate could only be seen several
          taps into a booking request, so a returning guest on $60 was quoted
          the room's $73 everywhere they actually looked.

          A guest on a deliberate $0 rate — family — is not shown "$0", which
          reads like a bug. They are told what it means. */}
      {myRate != null && (
        <div className="px-2 pt-1 text-[10px] leading-tight sm:text-[11px]">
          {myRate === 0 ? (
            <span className={`font-bold ${theme.textPrimary}`}>
              {t("Family — no charge")}
            </span>
          ) : loyalRate != null ? (
            // Her agreed rate struck through in red, what she pays beside it
            // (host, 2026-10-14). One strike only: the room's list price as
            // well would be two crossed-out numbers on a 96px card.
            <>
              <span className={`mr-1 line-through ${theme.alertText}`}>${myRate}</span>
              <span className={`font-bold ${theme.surfaceText}`}>${loyalRate}</span>
              <span className={theme.surfaceMuted}>{t("/night")}</span>
            </>
          ) : (
            <>
              {myRate < room.price && (
                <span className={`mr-1 line-through ${theme.surfaceMuted}`}>${room.price}</span>
              )}
              <span className={`font-bold ${theme.surfaceText}`}>${myRate}</span>
              <span className={theme.surfaceMuted}>{t("/night")}</span>
            </>
          )}
        </div>
      )}
      {/* No agreed rate: the room's own rate (util/priceRange), the price
          they will be booked at. Plain, not bold like an agreed rate, which
          is a price made for them. */}
      {/* The host's last-minute price: the one line on the card in red,
          because it is the one that will not be there tomorrow. */}
      {deal && (
        <div className={`px-2 pt-0.5 text-[10px] font-bold leading-tight sm:text-[11px] ${theme.alertText}`}>
          {deal.when === "tonight"
            ? t("Tonight's deal: {price}", { price: `$${deal.price}` })
            : deal.when === "tomorrow"
              ? t("Tomorrow's deal: {price}", { price: `$${deal.price}` })
              : t("{date} deal: {price}", { date: deal.date, price: `$${deal.price}` })}
          {percentOff != null && <span className="whitespace-nowrap"> · {t("{n}% off", { n: percentOff })}</span>}
        </div>
      )}
      {myRate == null && range && (
        <div className="px-2 pt-1 text-[10px] leading-tight sm:text-[11px]">
          {/* "from": each night has its own price (Mon-Thu busier), and one
              figure read as every night's to a first-time guest (host,
              2026-12-31). The calendar gives each night exactly. */}
          <span className={`font-semibold ${theme.surfaceText}`}>{t("from {price}", { price: `$${range.min}` })}</span>
          <span className={theme.surfaceMuted}>{t("/night")}</span>
        </div>
      )}

      <div
        className={`px-2 py-1.5 cursor-pointer flex items-center gap-1 ${theme.chromeHover}`}
        onClick={onSelect}
      >
        <RoomBadge room={room} rooms={allRooms} override={roomChip(room)} className="min-w-0" />
        {room.airbnbUrl && (
          <a
            href={room.airbnbUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title={t("View {room} on AirBnB", { room: room.name })}
            aria-label={t("View {room} on AirBnB", { room: room.name })}
            className="ml-auto flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-rose-200 text-[9px] font-bold leading-none text-[#FF5A5F] transition-colors hover:bg-rose-50"
          >
            ↗
          </a>
        )}
      </div>
    </div>
  );
};

const RoomCards = ({ rooms, selectedRoomIds, onToggleRoom, onSelectAll, compact = false, onToggleCompact, myRates, roomRatings, onRoomReviews, loyaltyPerNight, hostPhone, hostName, onOpenChat, deals }: RoomCardsProps) => {
  const { theme } = useTiBookTheme();
  const { t } = useTiBookLang();
  const roomChip = useRoomChip();
  const [galleryRoom, setGalleryRoom] = useState<roomType | null>(null);
  const hostFirstName = (hostName ?? "").split(" ")[0] || t("the host");
  // In the order TiBook gives (guestRoomOrder: a returning guest's rooms first,
  // then by price) — not re-sorted here, or their rooms would sink again.
  const activeRooms = rooms.filter((r) => r.active);
  if (activeRooms.length === 0) return null;

  const isAll = selectedRoomIds === null;
  // How many rooms on show carry a rate agreed with THIS guest. A returning
  // guest is looking straight at their own prices, so sending them off to ask
  // for one is the app forgetting what it has just told them.
  const ratedCount = activeRooms.filter((r) => myRates?.get(r.id) != null).length;

  if (compact) {
    return (
      <div className={`flex shrink-0 items-center gap-2 border-b px-3 py-1.5 ${theme.surfaceBorder} ${theme.surfaceSubtle}`}>
        {/* The pills scroll; the button does NOT live among them.
            It used to, with ml-auto — which does nothing once the pills overflow,
            so with six rooms the only way to the photos sat off the right edge
            where nobody would think to swipe for it. */}
        <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={onSelectAll}
            className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
              isAll ? `${theme.btn} ${theme.glow} text-white shadow-sm` : `border ${theme.surface} ${theme.surfaceMuted} ${theme.chromeBorder}`
            }`}
          >
            {t("All")}
          </button>
          {activeRooms.map((room) => {
            const selected = !isAll && (selectedRoomIds?.has(room.id) ?? false);
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onToggleRoom(room.id)}
                className={`flex-shrink-0 px-3 py-1 rounded-full text-xs font-semibold text-white transition-all ${roomChip(room)} ${
                  selected ? `ring-2 ring-offset-1 scale-105 ${theme.chromeRing} ${theme.ringOffset}` : "opacity-75"
                }`}
              >
                {room.name}
              </button>
            );
          })}
        </div>
        {/* A first-time guest has not seen the rooms at all, so this cannot be a
            faint bit of text they have to notice — it is a real button, pinned
            outside the scroller and always on screen. */}
        {onToggleCompact && (
          <button
            type="button"
            onClick={onToggleCompact}
            aria-label={t("Show room photos")}
            className={`flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold shadow-sm transition-colors ${theme.surface} ${theme.chromeBorder} ${theme.surfaceText} ${theme.chromeHover}`}
          >
            {t("Photos")} ▾
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <div className={`tibook-type px-3 py-1.5 border-b ${theme.surfaceBorder} ${theme.surfaceSubtle}`}>
        <div className="mb-2 flex items-center justify-between gap-2">
          {/* The hint that used to repeat on every card, said once — and saying
              which HALF of the card selects. The photo opens the gallery and the
              name row selects the room, so "tap to select" pointed at the wrong
              half for anyone who tried the picture first.
              No truncate: an instruction that gets cut off is worse than one
              that wraps on the narrowest phones. */}
          <div className="min-w-0">
            <p className={`text-xs font-semibold uppercase tracking-wide ${theme.surfaceMuted}`}>
              {t("Our Rooms")}{" "}
              <span className="font-medium normal-case">· {t("tap on room name to select")}</span>
            </p>
            {/* Said once, in the same place the other card-wide hint lives,
                rather than five times over. Which sentence depends on what the
                guest can actually see: a card quotes a price only where this
                guest has an agreed rate, so a stranger sees none and is told how
                one gets set, while a returning guest is told the prices in front
                of them are theirs. This read "Open a room to ask" for everybody
                until Eddie — who has a rate on every room — was still being sent
                off to ask for a price already on his screen. Both phrased as
                what WILL happen.

                A card with no agreed rate shows the room's own rate
                (util/priceRange): booking is instant at that rate since
                2026-12-31, so there is no price left to ask for. */}
            <p className={`mt-0.5 text-xs ${theme.surfaceMuted}`}>
              {ratedCount === 0
                ? t("Prices are per night. Pick your dates and book.")
                : ratedCount === activeRooms.length
                  ? t("These are your prices, agreed with {name}.", { name: hostFirstName })
                  : t("Your agreed prices are shown; the others are each room's own price.")}
            </p>
          </div>
          {onToggleCompact && (
            <button
              type="button"
              onClick={onToggleCompact}
              aria-label={t("Hide room photos")}
              className={`shrink-0 text-xs font-semibold ${theme.surfaceMuted}`}
            >
              {t("Hide")} ▴
            </button>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1 items-center">
          <button
            type="button"
            onClick={onSelectAll}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              isAll
                ? `${theme.btn} ${theme.glow} text-white shadow-sm`
                : `border ${theme.surface} ${theme.surfaceMuted} ${theme.chromeBorder}`
            }`}
          >
            {t("All Rooms")}
          </button>

          {activeRooms.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              allRooms={activeRooms}
              selected={!isAll && (selectedRoomIds?.has(room.id) ?? false)}
              onSelect={() => onToggleRoom(room.id)}
              onViewPhotos={() => setGalleryRoom(room)}
              myRate={myRates?.get(room.id)}
              loyaltyPerNight={loyaltyPerNight}
              deals={deals}
            />
          ))}
        </div>
      </div>

      {galleryRoom && (
        <RoomGalleryModal
          room={galleryRoom}
          hostPhone={hostPhone}
          hostName={hostName}
          myRate={myRates?.get(galleryRoom.id)}
          rating={roomRatings?.[galleryRoom.id]}
          onOpenReviews={onRoomReviews ? () => onRoomReviews(galleryRoom) : undefined}
          loyaltyPerNight={loyaltyPerNight}
          onOpenChat={onOpenChat}
          onClose={() => setGalleryRoom(null)}
        />
      )}
    </>
  );
};

export default RoomCards;