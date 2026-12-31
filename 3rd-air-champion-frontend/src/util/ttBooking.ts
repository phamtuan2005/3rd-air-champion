import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { KO_DAY, MONTHS, parseDateText, ZH_NUM, zhNumber } from "./dateText";
import { getRoomFacts } from "./roomFacts";
import { cancellationHeadline } from "./cancellationPolicy";
import { holidayLabelForGuest, usHolidayOn } from "./usHolidays";
import { priceRangeText } from "./priceRange";
import type { AskTTContext, TTRoom } from "./askTT";
// What TT says to the guest is in their language (t, fmtDate). What is SENT
// to the host — bookingRequestOf below — stays English, because the host
// reads it in English.
import { currentLang, fmtDate, t } from "../contexts/TiBookLanguageContext";

// Booking a stay by talking to TT.
//
// Until 2026-10-07 TT could tell a guest which rooms were free and put the
// nights on the calendar, and there it stopped: the guest still had to find
// the selection bar, open Review Request, and fill in the form TT had just
// been told everything for. The house asked for a guest to be able to say
// "book King Oct 10-12 for 2" and have it booked.
//
// Still no model, for the reasons askTT.ts gives. A stay is a room, a run of
// nights, a party size and who to text back — four things, each of which TT
// either read from what the guest typed or asks for in one line. Then it shows
// the whole request back and sends nothing until the guest says so
// (TIBOOK.md rule 3). What goes to the house is the SAME booking request the
// form sends (createBookingRequest), so the host's Requests screen cannot tell
// the two apart and nothing downstream needs a second path.
//
// Pure: the sheet (AskTT.tsx) keeps the draft and calls these.

// ── What the guest asked for ────────────────────────────────────────────────

// Words that mean "book it", not "is it free". A guest asking about THEIR
// booking, or about cancelling one, is not making a new one.
// The second half of each is German: TT answers German guests in German, and
// "Ich möchte King … buchen" was answered as a question about whether King is
// free, never offered the booking the English sentence gets. Chinese comes
// last, with no \b: JavaScript's \b only knows Latin letters and digits, and
// never fires between two Chinese characters. Korean likewise has no \b, and
// "예약" alone is not enough: it is also the noun in "내 예약" (my booking) and
// "예약 방법" (how to book), so only the verb forms count.
const BOOK_WORDS =
  /\b(?:book|reserve|request|hold)\b|\b(?:i'?d|i would|we'?d|we would) like\b|\b(?:i|we) (?:want|need|wanna)\b|\bcan (?:i|we) (?:get|have|stay|take)\b|\bsign me up\b|\b(?:buchen|reservieren|anfragen)\b|\b(?:ich|wir) (?:möchten?|will|wollen|brauchen?|hätten? gerne?)\b|预订|预定|订房|订一间|[想要]订|帮我订|[想要]住|예약\s*(?:하고\s*싶|할게|할래|하려|해\s*주|해줘|하겠|신청|부탁|할\s*수)|(?:묵|머물|숙박하|지내)고\s*싶/i;
const NOT_A_NEW_BOOKING =
  /\bmy (?:booking|bookings|reservation|reservations|stay|stays|request)\b|\bcancel|\brefund|\bbooked\b|\bhow (?:do|can) (?:i|we) book\b|\bmeine[nr]? (?:buchung|buchungen|reservierung|reservierungen|anfrage|aufenthalt)\b|\bstorn|\brückerstatt|\bgebucht\b|\bwie (?:kann|buche|können) (?:ich|wir)\b|我的(?:预订|预定|订单|住宿|申请)|取消|退款|已(?:经)?(?:预订|预定|订)|订了|(?:怎么|怎样|如何)(?:预订|预定|订)|(?:내|제|저의)\s*예약|취소|환불|예약\s*(?:했|한\s|된|돼\s*있|방법|하는\s*(?:법|방법))|어떻게\s*예약/i;
// Spanish has its own pair, with letter-aware edges: JavaScript's \b counts
// "é" and "ñ" as non-letters, so "reservé" would end mid-word. And "reserva"
// alone is the NOUN as often as the verb ("mi reserva"), so only "reservar",
// the imperatives, and "quiero/quisiera … una habitación" count.
const ES_BOOK =
  /(?<!\p{L})(?:reservar|resérvame|resérvanos|apártame|(?:quiero|quisiera|queremos|quisiéramos|necesito|necesitamos|me gustaría|nos gustaría)\s+(?:reservar|una habitación|un cuarto|quedarme|quedarnos|hospedarme|hospedarnos)|(?:puedo|podemos|podría|podríamos)\s+(?:reservar|quedarme|quedarnos))(?!\p{L})/iu;
const ES_NOT_A_NEW_BOOKING =
  /(?<!\p{L})(?:mis? (?:reservas?|reservaciones?|solicitud(?:es)?|estancias?|estadías?)|cancel|reembols|devoluci[oó]n|reservé(?!\p{L})|ya (?:tengo|hice|reserv)|(?:c[oó]mo|d[oó]nde) (?:puedo |podemos |se )?reserv)/iu;
// Vietnamese: "đặt phòng" is the verb ("tôi muốn đặt phòng") and the noun
// ("đặt phòng của tôi", my booking) alike, so the noun's forms are ruled out
// below, as are "đã đặt" (already booked) and "đặt thế nào" (how do I book).
// Vietnamese guests say "book" too: "book phòng King".
const VI_BOOK =
  /(?<![\p{L}\p{M}])(?:đặt\s+phòng|đặt\s+cho\s+(?:tôi|em|mình|chúng tôi)|(?:muốn|cần|định)\s+(?:đặt|thuê|ở|giữ)|(?:cho|giúp)\s+(?:tôi|em|mình)\s+(?:đặt|giữ)|giữ\s+chỗ\s+cho|thuê\s+phòng)(?![\p{L}\p{M}])/iu;
const VI_NOT_A_NEW_BOOKING =
  /(?<![\p{L}\p{M}])(?:(?:đặt\s+phòng|yêu\s+cầu|kỳ\s+lưu\s+trú)\s+(?:của|cũ\s+của)\s+(?:tôi|em|mình)|đã\s+(?:đặt|book)|hủy|huỷ|hoàn\s+tiền|(?:làm\s+sao|làm\s+thế\s+nào|cách)\s+(?:để\s+)?đặt|đặt(?:\s+phòng)?\s+(?:như\s+)?thế\s+nào)/iu;
export const wantsToBook = (q: string): boolean =>
  (BOOK_WORDS.test(q) || ES_BOOK.test(q) || VI_BOOK.test(q.normalize("NFC"))) &&
  !NOT_A_NEW_BOOKING.test(q) &&
  !ES_NOT_A_NEW_BOOKING.test(q) &&
  !VI_NOT_A_NEW_BOOKING.test(q.normalize("NFC"));

// Rooms are booked by the NIGHT. The calendar, the cart and every request
// are lists of nights; a guest talks in check-in and check-out days. These
// turn the second into the first.

const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => format(d, "yyyy-MM-dd");
const nightsFrom = (first: string, count: number) =>
  Array.from({ length: count }, (_, i) => keyOf(addDays(parseISO(first), i)));

const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
};
const numberOf = (s: string) => WORD_NUM[s.toLowerCase()] ?? Number(s);

// "to", "until", "check out" — the day the guest LEAVES, so not a night.
// "to" is a common word ("I want to book"), which is why a side only counts
// when the text before it already holds a date.
const CHECKOUT = /\b(?:check(?:ing)?[\s-]?out(?:\s+on)?|leav(?:e|ing)(?:\s+on)?|depart(?:ing)?(?:\s+on)?|until|till|til|to)\b/gi;
// "through" — the guest is staying that night too.
const THROUGH = /\b(?:through|thru)\b/gi;
const N_NIGHTS = new RegExp(`\\b(\\d{1,2}|${Object.keys(WORD_NUM).join("|")})\\s*(?:nights?|nts?)\\b`, "i");
const N_WEEKS = /\b(?:(\d{1,2}|one|two|three|four)\s*weeks?|a week)\b/i;
// "住2晚", "两晚" — and "住3天", which a Chinese guest means as three nights. TT
// states the check-out day either way, so a different meaning is caught there.
const ZH_NIGHTS = new RegExp(`(\\d{1,2}|${ZH_NUM})\\s*个?\\s*[晚夜]|住\\s*(\\d{1,2}|${ZH_NUM})\\s*天`);
// Not "一周二", which is the Tuesday of "住一周二" rather than a week.
const ZH_WEEKS = /(\d{1,2}|[一两二三四])\s*个?\s*(?:周|週|星期|礼拜)(?![一二三四五六日天])/;
// "5月1日入住，5月3日退房": the guest named the day they leave.
const ZH_CHECKOUT = /退房|离店|離店/;
// "11월 3일 2박", and "2박 3일", which is how Korean writes a two-night stay:
// the 3일 counts DAYS, so it is lifted out with the 박 and never read as the 3rd.
// 하룻밤 is one night.
const KO_NIGHTS = /(\d{1,2})\s*박(?:\s*\d{1,2}\s*일)?|하룻밤/;
// "2주", "1주일", "일주일". Not 주말 (weekend) or 주차 (parking).
const KO_WEEKS = /(\d{1,2})\s*주(?:일|\s*동안)?(?![말차소년])|일주일|한\s*주(?![말차])/;
// "5월 1일 체크인, 5월 3일 체크아웃".
const KO_CHECKOUT = /체크\s*아웃|퇴실/;
// Spanish: "3 de noviembre, 2 noches", "una noche", "una semana". Its own
// numbers rather than more keys in WORD_NUM: "once" is eleven in Spanish and
// a word in English. "esta noche" (tonight) has no number, so it is never a
// count, and "fin de semana" (weekend) none either.
const ES_NUM: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14,
};
const esNumberOf = (s: string) => ES_NUM[s.toLowerCase()] ?? Number(s);
const ES_NIGHTS = new RegExp(`\\b(\\d{1,2}|${Object.keys(ES_NUM).join("|")})\\s*noches?\\b`, "i");
const ES_WEEKS = /\b(\d{1,2}|una|un|dos|tres|cuatro)\s*semanas?\b/i;
// "hasta el 5", "del 3 al 5 de nov", "salida el 5", "me voy el 5": the day the
// guest LEAVES, as "until" and "check out" are. "al" is Spanish's "to", and as
// with "to" a side only counts once the text before it holds a date. A bare
// "a" is left out: it is in nearly every Spanish sentence.
const ES_CHECKOUT = /(?<!\p{L})(?:hasta(?:\s+el)?|al|salida(?:\s+el)?|salgo(?:\s+el)?|me\s+voy(?:\s+el)?|nos\s+vamos(?:\s+el)?)(?!\p{L})/giu;

// Vietnamese: "3 tháng 11, 2 đêm", "một tuần". Not "tối" (evening) as a
// count, though people say "2 tối": "8 tối" is also 8pm. "tuần sau" and
// "tuần tới" are next week, not a week-long stay.
const VI_NUM: Record<string, number> = {
  một: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10,
};
const viNumberOf = (s: string) => VI_NUM[s.toLowerCase()] ?? Number(s);
const VI_NIGHTS = /(?<![\p{L}\p{M}\d])(\d{1,2}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s*đêm(?![\p{L}\p{M}])/iu;
const VI_WEEKS = /(?<![\p{L}\p{M}\d])(\d{1,2}|một|hai|ba|bốn)\s*tuần(?![\p{L}\p{M}])(?!\s*(?:sau|tới|này|trước|nữa))/iu;
// "từ 10 tháng 12 đến 12 tháng 12", "trả phòng ngày 5": the day the guest
// LEAVES. "đến" is also "arrive" — "tôi đến ngày 5" — which is why, as with
// "to", it only counts once the text before it already holds a date.
const VI_CHECKOUT = /(?<![\p{L}\p{M}])(?:đến|tới|trả\s+phòng|check\s*-?\s*out)(?:\s+ngày)?(?![\p{L}\p{M}])/giu;

// The first date a piece of text names, from the date parser — or, for the
// right-hand side of "Oct 10 to 12", a bare day number in the left's month.
const firstDate = (text: string, today: Date, after?: string): string | null => {
  const p = parseDateText(text, today, { lang: currentLang() });
  const all = [...p.past, ...p.dates].sort();
  if (all.length > 0) return all[0];
  if (!after) return null;
  // "hasta el 12" leaves "el 12" on the right, as "to the 12th" leaves "the
  // 12th", and "đến ngày 12" "ngày 12".
  const bare = text.match(/^\s*(?:the\s+|el\s+|ngày\s+)?(\d{1,2})(?:st|nd|rd|th)?\b/i);
  if (!bare) return null;
  const a = parseISO(after);
  const d = Number(bare[1]);
  // "Oct 30 to 2" runs into the next month.
  const month = d > a.getDate() ? a.getMonth() : a.getMonth() + 1;
  const when = new Date(a.getFullYear(), month, d);
  return when.getDate() === d ? keyOf(when) : null;
};

export interface StayRead {
  // Nights, today or later, ascending and consecutive.
  dates: string[];
  // Nights that have already gone, said rather than dropped (as dateText does).
  past: string[];
}

const split = (nights: string[], todayKey: string): StayRead => ({
  dates: nights.filter((k) => k >= todayKey),
  past: nights.filter((k) => k < todayKey),
});

/**
 * A stay written the way people write stays: "Oct 20 to Oct 23", "from the
 * 20th until the 23rd", "check in Nov 3 check out Nov 5", "Dec 20 through Dec
 * 27", "Nov 3 for 2 nights", "Oct 10 for a week".
 *
 * The date parser reads none of these as a stay: "Oct 20 to Oct 23" came back
 * as two single nights, which TT then offered as two separate one-night stays
 * — the guest asked for three nights and was shown two (2026-10-07). Null when
 * the text is not one of these shapes, so the caller falls back to the plain
 * dates.
 */
export const readStay = (q: string, today: Date): StayRead | null => {
  const todayKey = keyOf(today);
  const text = q.normalize("NFC").replace(/[–—]/g, "-");

  const viNights = text.match(VI_NIGHTS);
  const viWeeks = viNights ? null : text.match(VI_WEEKS);
  if (viNights || viWeeks) {
    const count = viNights ? viNumberOf(viNights[1]) : 7 * viNumberOf(viWeeks![1]);
    const start = firstDate(text.replace((viNights ?? viWeeks)![0], " "), today);
    if (start && count >= 1 && count <= 90) return split(nightsFrom(start, count), todayKey);
  }

  // "Nov 3 for 2 nights" / "Nov 3 for a week": the count is lifted out
  // first, so its number is not read as a second day of the month.
  const nights = text.match(N_NIGHTS);
  const weeks = text.match(N_WEEKS);
  if (nights || weeks) {
    const count = nights ? numberOf(nights[1]) : 7 * (weeks![1] ? numberOf(weeks![1]) : 1);
    const start = firstDate(text.replace((nights ?? weeks)![0], " "), today);
    if (start && count >= 1 && count <= 90) return split(nightsFrom(start, count), todayKey);
  }

  const esNights = text.match(ES_NIGHTS);
  const esWeeks = esNights ? null : text.match(ES_WEEKS);
  if (esNights || esWeeks) {
    const count = esNights ? esNumberOf(esNights[1]) : 7 * esNumberOf(esWeeks![1]);
    const start = firstDate(text.replace((esNights ?? esWeeks)![0], " "), today);
    if (start && count >= 1 && count <= 90) return split(nightsFrom(start, count), todayKey);
  }

  const zhNights = text.match(ZH_NIGHTS);
  const zhWeeks = text.match(ZH_WEEKS);
  if (zhNights || zhWeeks) {
    const count = zhNights ? zhNumber(zhNights[1] ?? zhNights[2]) : 7 * zhNumber(zhWeeks![1]);
    const start = firstDate(text.replace((zhNights ?? zhWeeks)![0], " "), today);
    if (start && count >= 1 && count <= 90) return split(nightsFrom(start, count), todayKey);
  }
  const koNights = text.match(KO_NIGHTS);
  const koWeeks = koNights ? null : text.match(KO_WEEKS);
  if (koNights || koWeeks) {
    const count = koNights ? (koNights[1] ? Number(koNights[1]) : 1) : 7 * (koWeeks![1] ? Number(koWeeks![1]) : 1);
    const start = firstDate(text.replace((koNights ?? koWeeks)![0], " "), today);
    if (start && count >= 1 && count <= 90) return split(nightsFrom(start, count), todayKey);
  }
  if (ZH_CHECKOUT.test(text) || KO_CHECKOUT.test(text)) {
    const p = parseDateText(text, today, { lang: currentLang() });
    const all = [...p.past, ...p.dates].sort();
    if (all.length >= 2) {
      const count = differenceInCalendarDays(parseISO(all[all.length - 1]), parseISO(all[0]));
      if (count >= 1 && count <= 90) return split(nightsFrom(all[0], count), todayKey);
    }
  }

  for (const [re, inclusive] of [[THROUGH, true], [CHECKOUT, false], [ES_CHECKOUT, false], [VI_CHECKOUT, false]] as const) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const start = firstDate(text.slice(0, m.index), today);
      if (!start) continue;
      const end = firstDate(text.slice(m.index + m[0].length), today, start);
      if (!end || end <= start) continue;
      const count = differenceInCalendarDays(parseISO(end), parseISO(start)) + (inclusive ? 1 : 0);
      if (count < 1 || count > 90) continue;
      return split(nightsFrom(start, count), todayKey);
    }
  }
  return null;
};

/**
 * The other way to read "Oct 10-12".
 *
 * The date parser reads a dash as every night from the first day to the last
 * — three nights here — and the whole of TiBook agrees with it. A guest
 * booking a hotel often means check in the 10th, check out the 12th: two
 * nights. TT does not guess between them. It books the parser's reading, says
 * the check-out day in so many words, and offers this one on a button.
 */
export const checkoutReading = (q: string, dates: string[]): string[] | null => {
  if (dates.length < 2) return null;
  // German writes the same span "10.–12." or "10. bis 12.", and is owed the
  // same button: "vom 10. bis 12." is two nights to most German travellers.
  // Chinese writes it "10-12日" or "10日到12日", and 到 usually means the same.
  // Korean writes "10~12일" or "10일부터 12일까지", Spanish "del 10 al 12",
  // Vietnamese "từ 10 đến 12".
  if (!/\d(?:st|nd|rd|th|\.|[日号號일])?\s*(?:[-–—~～]|\bbis(?: zum)?\b|\bal\b|\bhasta(?: el)?\b|(?:đến|tới)(?: ngày)?|到|至|부터|에서)\s*\d/i.test(q.normalize("NFC"))) return null;
  return dates.slice(0, -1);
};

/**
 * A month named on its own — "anything in November?" — as its nights from
 * today on. Answered as a question about the month, never booked: thirty
 * nights is not a stay anybody asked for.
 */
export const monthAsked = (q: string, today: Date): string[] | null => {
  // A month alone, or with its YEAR ("Jan 2027") — four digits, so "Jan 20"
  // stays a date. Without the year the next such month is meant; with it, that
  // one. "anything in Jan 2027?" used to fall through: the digits after the
  // month read as a day and the month was not taken at all.
  const hit = q
    .toLowerCase()
    .match(new RegExp(`\\b(?:in|during|for|of|this|next)?\\s*(${Object.keys(MONTHS).join("|")})\\b(?:\\s+(\\d{4}))?(?!\\s*\\d)`));
  // "12月", "十二月份", "2027年1月". Not "3个月", which has 个 in the way, and not
  // "12月3日", which names a day and belongs to the date reader.
  const zh = hit ? null : q.match(new RegExp(`(?:(\\d{4})\\s*年\\s*)?(?<!\\d)(\\d{1,2}|${ZH_NUM})\\s*月份?(?!的?\\s*(?:\\d|${ZH_NUM}\\s*[日号號]))`));
  // "12월", "2027년 1월". Not "3개월" (three months), and not "12월 3일", which
  // the date reader has — but "12월 2명" is still December, for two people.
  const ko = hit || zh ? null : q.match(new RegExp(`(?:(\\d{4})\\s*년\\s*)?(?<!\\d)(\\d{1,2})\\s*월(?!\\s*${KO_DAY})`));
  // "tháng 12", "tháng 1 năm 2027". Not "3 tháng 12", which names a day and
  // belongs to the date reader, and not "2 tháng" (two months), whose number
  // comes first.
  const vi =
    hit || zh || ko
      ? null
      : q.normalize("NFC").toLowerCase().match(/(?<![\p{L}\p{M}]|\d\s*)(?:tháng|thang|thg)\s*(\d{1,2})(?!\d)(?!\s*\d{1,2}(?!\d))(?:\s*(?:năm|,)?\s*(\d{4}))?/u);
  if (!hit && !zh && !ko && !vi) return null;
  const m = hit ? MONTHS[hit[1]] : zh ? zhNumber(zh[2]) - 1 : ko ? Number(ko[2]) - 1 : Number(vi![1]) - 1;
  if (!(m >= 0 && m <= 11)) return null;
  const year = hit ? hit[2] : vi ? vi[2] : (zh ?? ko)![1];
  const y = year ? Number(year) : m < today.getMonth() ? today.getFullYear() + 1 : today.getFullYear();
  const days = new Date(y, m + 1, 0).getDate();
  const todayKey = keyOf(today);
  const out: string[] = [];
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(d)}`;
    if (k >= todayKey) out.push(k);
  }
  return out.length > 0 ? out : null;
};

// ── The room ────────────────────────────────────────────────────────────────

export const maxGuestsOf = (room: TTRoom): number => getRoomFacts(room.airbnbUrl)?.maxGuests ?? 4;

const consecutive = (dates: string[]) =>
  dates.every((k, i) => i === 0 || keyOf(addDays(parseISO(dates[i - 1]), 1)) === k);

export type RoomChoice =
  // One room, free every night: book it.
  | { kind: "room"; room: TTRoom }
  // Several free and the guest did not say which: they choose.
  | { kind: "choose"; rooms: TTRoom[] }
  // Not one stay TT can book in a single request.
  | { kind: "none" };

/**
 * Which room a booking goes into, when the guest asked to book.
 *
 * The room they named, if it is free every night and holds the party. Then
 * their usual room, if it is. Then, when exactly one room fits, that one.
 * When several fit TT ASKS: the rooms differ — a shared bathroom, a sofa bed —
 * and picking for a guest who did not say is choosing something they will
 * live with for the stay.
 */
export const chooseRoom = (
  dates: string[],
  ctx: AskTTContext,
  named: TTRoom | null,
  party: number | null,
): RoomChoice => {
  if (dates.length === 0 || !consecutive(dates)) return { kind: "none" };
  const fits = (r: TTRoom) => party == null || maxGuestsOf(r) >= party;
  const freeAll = ctx.rooms.filter((r) => fits(r) && dates.every((k) => ctx.freeRoomsOn(k).some((f) => f.id === r.id)));
  if (named) return freeAll.some((r) => r.id === named.id) ? { kind: "room", room: named } : { kind: "none" };
  const usual = freeAll.find((r) => r.id === ctx.guest?.usualRoomId);
  if (usual) return { kind: "room", room: usual };
  if (freeAll.length === 1) return { kind: "room", room: freeAll[0] };
  if (freeAll.length > 1) return { kind: "choose", rooms: freeAll };
  return { kind: "none" };
};

// ── The conversation ────────────────────────────────────────────────────────

export interface TTBookingDraft {
  // Each booking TT starts gets its own id, so a button left on an earlier
  // message cannot act on a later booking.
  id: number;
  roomId: string;
  dates: string[];
  // The two-night reading of "Oct 10-12", when there is one.
  alt?: string[];
  party: number | null;
  name: string;
  phone: string;
  // The guest said yes to the US holiday nights in the stay.
  holidaysKept: boolean;
}

export type TTBookingStep = "party" | "contact" | "name" | "holiday" | "confirm";

const phoneDigits = (phone: string) => phone.replace(/\D/g, "");
export const phoneLooksReal = (phone: string) => {
  const n = phoneDigits(phone).length;
  return n >= 7 && n <= 15;
};

export const holidaysIn = (dates: string[]) => dates.filter((k) => usHolidayOn(k));

/** What TT still needs before the request can be shown back for sending. */
export const nextStep = (d: TTBookingDraft): TTBookingStep => {
  if (d.party == null) return "party";
  if (!phoneLooksReal(d.phone)) return "contact";
  if (!d.name.trim()) return "name";
  if (!d.holidaysKept && holidaysIn(d.dates).length > 0) return "holiday";
  return "confirm";
};

/**
 * A name and a phone number out of one line — "Mai, 408 555 0123", "I'm Mai
 * Tran and my number is (408) 555-0123".
 *
 * Whatever is not the number and not a filler word is the name. Kept as typed:
 * the host reads it, and "mai tran" is how Mai writes her name.
 */
export const readContact = (typed: string): { name: string; phone: string } => {
  // NFC, or a decomposed "Tuấn" from a Windows keyboard would not match "tên" etc.
  const text = typed.normalize("NFC");
  // From a "+" or "(" if there is one, so "(408) 555-0123" comes back whole.
  const hit = text.match(/[+(]?\d(?:[\s().-]*\d){6,}/);
  const phone = hit ? hit[0].trim() : "";
  const name = (hit ? text.replace(hit[0], " ") : text)
    .replace(/\b(?:my name is|my name's|name is|name|i am|i'm|im|this is|it's|its|my|phone number|phone|number|cell|mobile|tel|is|and|call me|text me|at|on)\b:?/gi, " ")
    // Whole phrases only: a lone 是 or 和 can be part of somebody's name.
    .replace(/我叫|我是|我的名字是|名字是|名字|姓名是|姓名|(?:我的)?(?:电话|手机)(?:号码|号)?是?|号码是?/g, " ")
    // Korean, the same way: whole phrases, and the polite endings only where a
    // word ends ("김민지예요" → 김민지), never from inside a name.
    .replace(/(?:제|저의)?\s*(?:이름|성함)(?:은|이)?|저는|(?:제\s*)?(?:전화\s*번호|전화|휴대폰|핸드폰|연락처|번호)(?:는|은)?/g, " ")
    .replace(/(?:입니다|이에요|예요|이고요|이고|이요|고요)(?=[\s,.!]|$)/g, " ")
    // Spanish: "me llamo Ana y mi celular es 408…". Whole words only, with
    // letter-aware edges, so the "es" in "Estela" and the "y" in "Yolanda" stay.
    // Not in Vietnamese text: "Mi" is a Vietnamese name ("Trà Mi"), and was
    // being cut off as Spanish "my".
    .replace(/(?<!\p{L})(?:me llamo|mi nombre es|nombre|soy|mi|tel[eé]fono|n[uú]mero|celular|cel|es|y|ll[aá]mame|escr[ií]beme|al)(?!\p{L}):?/giu, (m) =>
      /[ăâđêôơưẠ-ỹ]/i.test(text.normalize("NFC")) ? m : " ")
    // Vietnamese: "tên tôi là Lan, số điện thoại 408…". Longest phrases first,
    // whole words only; "tôi"/"em"/"mình" only inside a phrase, never alone.
    .replace(
      /(?<![\p{L}\p{M}])(?:tên\s+(?:tôi|em|mình)\s+là|(?:tôi|em|mình)\s+tên\s+là|(?:tôi|em|mình)\s+tên|(?:tôi|em|mình)\s+là|tên\s+là|tên|số\s+điện\s+thoại|số\s+đt|sđt|sdt|điện\s+thoại|số|của\s+(?:tôi|em|mình)|là|và|(?:gọi|nhắn)(?:\s+tin)?\s+cho\s+(?:tôi|em|mình)|ạ)(?![\p{L}\p{M}]):?/giu,
      " ",
    )
    .replace(/[^\p{L}' -]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  return { name, phone };
};

/** A party size typed on its own — "2", "two", "2 of us", "just me". */
export const readParty = (text: string): number | null => {
  const t = text.trim().toLowerCase();
  if (/^(?:just )?(?:me|myself|only me|1 person|alone)\b/.test(t)) return 1;
  if (/^(?:me and (?:my|a) \w+|the two of us|a couple|couple|us two)\b/.test(t)) return 2;
  const m = t.match(/^(?:we are |we're |there are |there'?ll be )?(\d{1,2}|one|two|three|four|five|six)\b/);
  if (m) return numberOf(m[1]);
  // German, now that TT asks German guests in German. Without it a guest
  // answering "zu zweit" was asked the same question again, with no hint why.
  if (/^(?:nur ich|ich allein|allein|ich)$/.test(t)) return 1;
  if (/^(?:zu zweit|wir zwei|wir beide)\b/.test(t)) return 2;
  const de = t.match(/^(?:wir sind |zu )?(\d{1,2}|eins|einer|zwei|drei|vier|fünf|sechs)\b/);
  if (de) return DE_NUM[de[1]] ?? Number(de[1]);
  // Chinese, for the same reason. "我和朋友" is two; "我和两个朋友" is not, and goes
  // back to the question rather than being guessed at.
  if (/^就?我?(?:一个人?|自己)/.test(t) || t === "我") return 1;
  if (/^(?:我们?俩|两口子|夫妻|情侣)/.test(t) || /^我[和跟](?!.*(?:\d|[两二三四五六七八九十]))/.test(t)) return 2;
  const zh = t.match(new RegExp(`^(?:我们|一共|总共|共)*(?:是|有)?\\s*(${ZH_NUM})(?![月日号號年])`));
  // "二三个", two or three, is no one number: TT asks again rather than guess.
  const n = zh ? zhNumber(zh[1]) : NaN;
  if (!Number.isNaN(n)) return n;
  // Korean. 혼자 is one; 둘이서, 부부 and "저랑 친구" two — not "저랑 친구 두 명",
  // which is three, and goes back to the question.
  if (/^(?:저\s*|나\s*)?혼자/.test(t)) return 1;
  if (/^(?:둘이|부부|커플|두\s*사람)/.test(t) || /^(?:저|나)(?:랑|하고|와)\s(?!.*(?:\d|두|세|네|다섯))/.test(t)) return 2;
  // "2명", "두 명", "셋이요". 네, 세, 한 and 두 must carry a counter: 네 alone is
  // "yes", and a guest saying yes to TT was not telling it there are four.
  const ko = t.match(/^(?:저희는?|우리는?|총|모두|전부)?\s*(?:(\d{1,2})\s*(?:명|분|사람|인)?|(하나|한|둘|두|셋|세|넷|네|다섯|여섯)\s*(?:명|분|사람)|(하나|둘|셋|넷|다섯|여섯))(?:이에요|이요|요|입니다|이서)?[.!\s]*$/);
  if (ko) return ko[1] ? Number(ko[1]) : KO_NUM[ko[2] ?? ko[3]];
  // Spanish. "mi esposa y yo" is two; "mi esposa, mis dos hijos y yo" is not,
  // and goes back to the question rather than being guessed at.
  if (/^(?:s[oó]lo yo|yo solo|yo sola|yo|una persona|1 persona)[.!\s]*$/u.test(t)) return 1;
  if (/^(?:nosotros dos|nosotras dos|los dos|las dos|una pareja|en pareja|pareja)[.!\s]*$/u.test(t) || /^(?:con )?mi \p{L}+ y yo[.!\s]*$/u.test(t) || /^yo y mi \p{L}+[.!\s]*$/u.test(t)) return 2;
  const es = t.match(/^(?:somos |seremos |vamos a ser |en total |para )?(\d{1,2}|una|uno|dos|tres|cuatro|cinco|seis)(?:\s*(?:personas?|adultos?|hu[eé]spedes))?[.!\s]*$/u);
  if (es) return esNumberOf(es[1]);
  // Vietnamese. "một mình" (on my own) is one; "hai vợ chồng" (husband and
  // wife) and "tôi và vợ" two — not "tôi, vợ và hai con", which goes back to
  // the question. A closing "ạ", "nhé" or "thôi" changes nothing.
  const v = t.normalize("NFC");
  const END = "(?:\\s*(?:ạ|nhé|nha|thôi|thôi ạ))?[.!\\s]*$";
  if (new RegExp(`^(?:chỉ\\s+)?(?:một mình|1 mình|mình tôi|tôi|em|mình|1 người|một người)${END}`, "u").test(v)) return 1;
  if (
    new RegExp(`^(?:hai vợ chồng|vợ chồng(?: tôi| em| mình)?|cặp đôi|một cặp|hai đứa|2 đứa)${END}`, "u").test(v) ||
    new RegExp(`^(?:tôi|em|mình)\\s+(?:và|với)\\s+(?:vợ|chồng|bạn|bạn trai|bạn gái|người yêu|mẹ|bố|ba|má|con|anh|chị|em)(?:\\s+(?:tôi|em|mình))?${END}`, "u").test(v)
  ) return 2;
  const vi = v.match(
    new RegExp(`^(?:chúng tôi|chúng em|bọn tôi|tụi tôi|tụi mình|nhà tôi|tổng cộng|tất cả)?\\s*(?:có\\s+|là\\s+|đi\\s+)?(\\d{1,2}|một|hai|ba|bốn|năm|sáu)\\s*(?:người(?:\\s+lớn)?|khách)?${END}`, "u"),
  );
  return vi ? viNumberOf(vi[1]) : null;
};
const KO_NUM: Record<string, number> = { 하나: 1, 한: 1, 둘: 2, 두: 2, 셋: 3, 세: 3, 넷: 4, 네: 4, 다섯: 5, 여섯: 6 };
const DE_NUM: Record<string, number> = { eins: 1, einer: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 };

// German answers sit beside the English ones for the same reason as readParty's.
// Each ends where a LETTER ends, not at \b: JavaScript's \b fires before an
// accented letter, so Vietnamese "ý tôi là…" ("I mean…") read as "y" — yes,
// send it — and "nói chuyện…" or "nếu…" as "n", no.
const YES = /^(?:y|yes|yeah|yep|yup|sure|ok|okay|send|send it|confirm|confirmed|go|go ahead|do it|book it|please|yes please|sounds good|perfect|correct|that'?s right|looks good|ja|jawohl|jep|genau|klar|gerne?|passt|senden|abschicken|bestätigen|richtig|stimmt)(?![\p{L}\p{M}\d_])/iu;
const NO = /^(?:n|no|nope|cancel|stop|never ?mind|forget it|don'?t|nein|nee|abbrechen|stopp|vergiss es|lieber nicht)(?![\p{L}\p{M}\d_])/iu;
// Chinese must match the WHOLE reply. A yes here can SEND the request, and a
// question can begin with one: "可以取消吗" (can I cancel?) starts with 可以, and
// a prefix match like the English would have sent the booking.
const ZH_YES = /^(?:是|是的|好|好的|好啊|好吧|行|可以|对|对的|没错|确认|确定|发送|发吧|发送吧|嗯|嗯嗯|当然|当然可以|订吧|没问题)[。!！~～,，\s]*(?:谢谢)?[。!！~～\s]*$/;
const ZH_NO = /^(?:不|不是|不要|不用|不行|不了|否|别|取消|取消预订|算了|停|先不|暂时不|不订)(?:了|吧)?[。!！~～,，\s]*(?:谢谢)?[。!！~～\s]*$/;
// Korean, whole reply too, for the same reason: "네, 근데 취소할 수 있어요" (yes,
// but can I cancel) must not send. 괜찮아요 is left out on purpose — it means
// "that's fine" and "no thanks" alike, and TT would be guessing. Up to two of
// the phrases may come together — "네, 보내 주세요" — but nothing else may.
const KO_YES_WORD = "(?:네|넵|넹|네네|예|응|그래요|그래|좋아요|좋습니다|좋아|맞아요|맞습니다|맞아|확인|보내|보내요|보내\\s*주세요|보내줘|예약해\\s*주세요|예약할게요|오케이|당연하죠|알겠습니다|부탁해요|부탁합니다)";
const KO_NO_WORD = "(?:아니요|아니오|아뇨|아니|아니에요|싫어요|취소|취소해\\s*주세요|취소할게요|그만|그만할게요|됐어요|안\\s*할게요|안\\s*할래요|다음에요|나중에요)";
const KO_YES = new RegExp(`^${KO_YES_WORD}(?:[.!~,\\s]+${KO_YES_WORD})?[.!~,\\s]*(?:감사합니다|고마워요)?[.!~\\s]*$`);
const KO_NO = new RegExp(`^${KO_NO_WORD}(?:[.!~,\\s]+${KO_NO_WORD})?[.!~,\\s]*(?:감사합니다|고마워요)?[.!~\\s]*$`);
// Spanish, whole reply as well: "si" is also "if", and "si cancelo, ¿me
// devuelven el dinero?" begins with it. No \b either — JavaScript's ends "sí"
// at the í. Up to two phrases together ("sí, envíala").
const ES_YES_WORD = "(?:s[ií]|claro|claro que s[ií]|dale|ok|okey|vale|de acuerdo|perfecto|correcto|exacto|eso es|as[ií] es|confirmo|confirmar|confirmado|env[ií]a(?:la|lo)?|enviar|m[aá]nda(?:la|lo)|res[eé]rvala|adelante|por favor|est[aá] bien|bueno|listo|muy bien)";
const ES_NO_WORD = "(?:no|nop|cancela|cancelar|canc[eé]lala|mejor no|todav[ií]a no|a[uú]n no|ahora no|olv[ií]dalo|d[eé]jalo)";
const ES_YES = new RegExp(`^[¡\\s]*${ES_YES_WORD}(?:[.!,\\s]+${ES_YES_WORD})?[.!,\\s]*(?:gracias)?[.!\\s]*$`, "iu");
const ES_NO = new RegExp(`^[¡\\s]*${ES_NO_WORD}(?:[.!,\\s]+${ES_NO_WORD})?[.!,\\s]*(?:gracias)?[.!\\s]*$`, "iu");
// Vietnamese, whole reply too: "có" is yes, and also how a question begins —
// "có hủy được không?" (can I cancel?). Polite "dạ"/"vâng" may lead, and "ạ",
// "nhé", "nha" close a reply without changing it. Unaccented spellings are
// there because plenty of guests type without a Vietnamese keyboard.
const VI_YES_WORD =
  "(?:có|co|vâng|vang|dạ|da|ừ|ừm|uh|ok|oke|okê|okay|được|duoc|được rồi|đồng ý|dong y|đúng|đúng rồi|dung roi|chính xác|chắc chắn|tất nhiên|gửi|gửi đi|gửi luôn|gui di|đặt đi|đặt luôn|xác nhận|tốt|tuyệt|tuyệt vời)";
const VI_NO_WORD =
  "(?:không|khong|ko|k|hông|thôi|thoi|không cần|không cần đâu|chưa|chưa đâu|hủy|huỷ|huy|hủy đi|đừng|đừng gửi|không gửi|để sau|lúc khác|không được)";
const VI_TAIL = "(?:\\s*(?:ạ|nhé|nha|nhá|luôn))?";
const VI_YES = new RegExp(`^(?:dạ\\s+|vâng\\s+)?${VI_YES_WORD}${VI_TAIL}(?:[.!,\\s]+${VI_YES_WORD}${VI_TAIL})?[.!,\\s]*(?:cảm ơn|cám ơn|cảm ơn bạn)?[.!\\s]*$`, "iu");
const VI_NO = new RegExp(`^(?:dạ\\s+|vâng\\s+)?${VI_NO_WORD}${VI_TAIL}(?:[.!,\\s]+${VI_NO_WORD}${VI_TAIL})?[.!,\\s]*(?:cảm ơn|cám ơn|cảm ơn bạn)?[.!\\s]*$`, "iu");
export const readYesNo = (text: string): "yes" | "no" | null => {
  const a = text.normalize("NFC").trim();
  return YES.test(a) || ZH_YES.test(a) || KO_YES.test(a) || ES_YES.test(a) || VI_YES.test(a)
    ? "yes"
    : NO.test(a) || ZH_NO.test(a) || KO_NO.test(a) || ES_NO.test(a) || VI_NO.test(a) ? "no" : null;
};

// A reply that is really a question is not an answer to TT's question. Chinese
// marks one with its own full-width ？, or with only 吗 and no mark at all.
// Korean often leaves the ? off too, and ends the sentence in 나요, 까(요) or 니까.
// Spanish opens one with ¿, and a phone keyboard often loses the closing ?.
// Vietnamese ends one on a particle — "…được không", "…chưa", "…nhỉ" — and
// rarely types the ?. But "không" and "chưa" alone are also no and not-yet,
// so a whole yes or no is never taken for a question.
const VI_QUESTION = /(?<![\p{L}\p{M}])(?:không|khong|ko|chưa|nhỉ|hả|chứ|sao|vậy|thế|nào|gì|đâu|mấy|bao nhiêu)\s*(?:ạ|vậy|thế|nhỉ|hả)?[.!\s]*$/iu;
export const looksLikeQuestion = (text: string) => {
  if (/[?？¿]|吗\s*$|(?:나요|까요?|니까)\s*$/.test(text)) return true;
  const a = text.normalize("NFC").trim();
  return VI_QUESTION.test(a) && !VI_YES.test(a) && !VI_NO.test(a);
};

// ── What the guest reads ────────────────────────────────────────────────────

const day = (k: string) => fmtDate(parseISO(k), "EEE MMM d");
const checkOutOf = (dates: string[]) => keyOf(addDays(parseISO(dates[dates.length - 1]), 1));
// Keyed by the English with its "s", so German gets its own line for each.
const plural = (n: number, w: string) => t(n === 1 ? `{n} ${w}` : `{n} ${w}s`, { n });

/** "Check in Sat Oct 10 · check out Tue Oct 13 · 3 nights" — the stay in a guest's words. */
export const stayLine = (dates: string[]) =>
  t("Check in {in} · check out {out} · {nights}", { in: day(dates[0]), out: day(checkOutOf(dates)), nights: plural(dates.length, "night") });

// The same line for the HOST, always English whatever the guest reads: it goes
// into the request's note, and a note in German would reach a host who reads
// English. Byte for byte what stayLine says in English.
const stayLineForHost = (dates: string[]) => {
  const enDay = (k: string) => format(parseISO(k), "EEE MMM d");
  const n = dates.length;
  return `Check in ${enDay(dates[0])} · check out ${enDay(checkOutOf(dates))} · ${n} night${n === 1 ? "" : "s"}`;
};

/** The phone as the guest can recognise it without the whole number on screen. */
export const phoneHint = (phone: string) => t("phone ending {digits}", { digits: phoneDigits(phone).slice(-4) });

/**
 * The request, read back in full before it is sent.
 *
 * Everything that goes to the host is here — room, check-in, check-out,
 * nights, party, name, phone — plus what the guest is agreeing to: their own
 * rate if the house has one for them (never a list price, as askTT.ts), and
 * the cancellation terms. Without one, the room's own rate (util/priceRange),
 * the figure the card showed them and the one they are booked at.
 */
export const summaryLines = (d: TTBookingDraft, room: TTRoom, ctx: AskTTContext): string[] => {
  const rate = ctx.myRates.get(room.id);
  const host = ctx.hostFirstName;
  const holidays = holidaysIn(d.dates);
  return [
    t("Here's your booking — check it, then I'll book it:"),
    `${room.name} · ${stayLine(d.dates)}`,
    t("{guests} · under {name}, {phone}", { guests: plural(d.party ?? 1, "guest"), name: d.name.trim(), phone: phoneHint(d.phone) }),
    ...(holidays.length > 0
      ? [t("Includes {days}.", { days: holidays.map((k) => `${day(k)} (${holidayLabelForGuest(usHolidayOn(k)!)})`).join(", ") })]
      : []),
    rate == null
      ? room.priceRange
        ? room.priceRange.min !== room.priceRange.max
          ? // A pasted AirBnB range: weeknights are the busy ones (util/airbnbPrice).
            t("The price is {low} a night Friday to Sunday and {high} Monday to Thursday.", {
              low: priceRangeText({ min: room.priceRange.min, max: room.priceRange.min }),
              high: priceRangeText({ min: room.priceRange.max, max: room.priceRange.max }),
            })
          : t("The price is {range} a night.", { range: priceRangeText(room.priceRange) })
        : t("{host} will text you the price for these nights.", { host })
      : rate === 0
        ? t("Family — no charge, as agreed with {host}.", { host })
        : t("Your price: ${rate}/night, as agreed with {host}.", { rate, host }),
    ...(ctx.cancellationFullRefundDays != null ? [cancellationHeadline(ctx.cancellationFullRefundDays, t) + t(".")] : []),
    // Booked as it arrives if the room is still free (since 2026-12-17).
    t("If it's still free when you send this, it's booked for you straight away. Booking confirmed in about 4 minutes, by text."),
  ];
};

// ── Sending ─────────────────────────────────────────────────────────────────

// What createBookingRequest takes. Built here so the test can pin exactly what
// reaches the host.
export interface TTBookingRequest {
  host: string;
  guestName: string;
  guestPhone: string;
  date: string;
  room: string;
  duration: number;
  numberOfGuests: number;
  notes: string;
}

export const bookingRequestOf = (d: TTBookingDraft, room: TTRoom, hostId: string): TTBookingRequest => ({
  host: hostId,
  guestName: d.name.trim(),
  guestPhone: d.phone.trim(),
  date: d.dates[0],
  room: room.id,
  duration: d.dates.length,
  numberOfGuests: d.party ?? 1,
  // The form writes "Dates from calendar: …"; this says where the request
  // came from, and the stay in the guest's own check-in/check-out terms, so
  // the host reading Requests sees what the guest saw.
  notes: `Requested through Ask TT: ${room.name}, ${stayLineForHost(d.dates)}.`,
});

/**
 * Whether TT's "Send" only pretends.
 *
 * On the dev server it always does unless told otherwise: `/api` there is the
 * PRODUCTION backend (vite.config.ts), and a developer trying TT's booking
 * would be filing real requests into the host's Requests screen. The same
 * rule visit counting and the question log follow. To watch a request land in
 * a LOCAL backend's TiMag, set VITE_TT_SEND_BOOKINGS_IN_DEV=true in
 * .env.development.local.
 */
export const ttBookingIsDryRun = (env: { dev: boolean; sendInDev: boolean }) => env.dev && !env.sendInDev;
