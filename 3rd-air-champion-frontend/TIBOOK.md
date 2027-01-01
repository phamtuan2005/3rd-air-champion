# Working on TiBook

TiBook is the **guest-facing** app: the page a guest opens to see the rooms, look
at what is free, and ask to book. It lives at `/book`.

The other two apps in this repo are TiMag (the host's, at `/`) and TiWork (the
team's, at `/work`). They share components and utilities, so a change in
`src/components/shared/` or `src/util/` reaches all three — check before editing
there.

## Running it

```bash
cd 3rd-air-champion-frontend
npm install
npm run dev          # then open http://localhost:5173/book
```

You need `.env.development`, which is **not** in git. Ask Anh-Tuan for it. It
holds `VITE_BACKEND_ENDPOINT` plus the TiBook sign-in variables.

Two things about that file:

- Anything named `VITE_*` is **compiled into the public bundle** and readable by
  anyone who opens devtools. Never put a real secret behind that prefix.
- Point `VITE_BACKEND_ENDPOINT` at a development backend unless you have been
  told otherwise. Pointed at production, your dev server writes to real bookings
  that real guests are in.

## The map

| Path | What it is |
|---|---|
| `src/routes/TiBook.tsx` | The whole screen: state, data loading, the cart |
| `src/components/tibook/BookingRequestModal.tsx` | The request flow — step 1 dates, step 2 details |
| `src/components/tibook/StayChangePanel.tsx` | Asking to move or cancel a stay, from Your Bookings |
| `src/components/tibook/Calendar/` | The guest calendar and its filters — a month grid, or a day-by-day list (`GuestDayList`) the guest switches to beside Today; the choice is remembered per device |
| `src/util/nightStatus.ts` | Free / partly taken / sold out for one night — the one rule both calendar views print from |
| `src/components/tibook/RoomCards.tsx` | The room banner, photos, and the guest's own rate |
| `src/components/tibook/GuestCreditRibbon.tsx` | The gold credit ribbon under the nav, in both layouts — shown only while the guest has unused credit (`src/util/guestCreditDisplay.ts`) |
| `src/components/tibook/PayPopup.tsx` | Behind Pay: Zelle and Venmo ("Paying for a held stay", below) |
| `src/util/dateText.ts` | Reads dates out of what a guest types |
| `src/util/cartGrouping.ts` | Turns chosen dates into stays |
| `src/contexts/TiBookThemeContext.tsx` | Colour tokens, the two skins and the two layouts — use `theme.*`, never a hardcoded colour |
| `src/components/tibook/HeroShell.tsx` | The Hero layout: rooms as a swipeable deck over the month |
| `src/util/askTT.ts` | TT's answers to guests — no model, only what TiBook already shows |
| `src/util/ttBooking.ts` | Booking a stay by talking to TT: reading the stay, choosing the room, the read-back |
| `src/util/tibookVisitOperations.ts` | Counts that a guest opened TiBook, for the host's **TiBook visitors** screen in TiMag (Money menu) |

### German

TiBook speaks English, German, Chinese, Korean, Spanish or Vietnamese (`src/contexts/TiBookLanguageContext.tsx`).
A phone set to German opens in German; the guest can switch under **Look**, and
the choice is remembered per device. (How a guest finds the switch is under
"Switching language", after Spanish.)

- Words go through `t("the English")`, and dates the guest reads through
  `fmtDate` (German puts the day first). The German is in `src/i18n/de/`, keyed
  by the exact English, so a new line with no German yet shows in English.
  A component that shows words calls `useTiBookLang()` — that is what redraws
  it when the guest switches.
- **Only what the guest reads is translated.** Booking request notes, texts
  to the host and logged questions stay English: the host reads them.
- Informal "du", worded like Airbnb.de and Booking.com. "Ask TT" is a name
  and stays English.
- The date box and TT also read German dates ("1. Mai", "3.9.", "vom 10. bis
  12. Dezember") and a few German words (buchen, ja/nein, zu zweit, WLAN…).
  Questions TT does not recognise go to the host, as in English.
- The host's highlight pills are typed in TiMag in English; a new one shows
  in English until its German is added to `src/i18n/de/shell.ts`.

### Chinese

TiBook also speaks Simplified Chinese, the same way: `src/i18n/zh/`, keyed by
the exact English, chosen under **Look → 语言**. What differs from German:

- **Who starts in it.** A phone with Simplified Chinese listed before English
  (`langOfDevice`). An English phone with Chinese as a second language stays
  English, and so does a Traditional one (Taiwan, Hong Kong, Macau) until the
  guest chooses: the text is Simplified, and that is theirs to accept.
- **"您", worded like Airbnb China** — 房东, 超赞房东, 心愿单, 入住/退房. Punctuation is
  full-width (`zh.test.ts` fails on an ASCII mark).
- **TT and the date box read Chinese, and its examples are Chinese.** 5月1日,
  10月10-12日, 本周末, 下周五, 11月3日住2晚, 两个人. A dash or 到 is every night, like
  "Oct 10-12", with the shorter reading on a button.
- **Regexes.** `\b` never fires between Chinese characters, so `has()` drops it
  for a Chinese word. Words go in `ZH_ASKED` and `ZH_AMENITY`. A sentence has no
  spaces, so a word matches anywhere in it: keep each one specific.
- **A Chinese yes must match the whole reply** (`ZH_YES`). A yes can send the
  request, and 可以取消吗 ("can I cancel?") begins with 可以 ("yes, OK").
- **The privacy guard has Chinese patterns too.** A new way for TT to read a
  question needs a matching refusal, or a date inside "谁住在 King 10月10日" gets
  it answered.

As with German, only what the guest reads is translated. Requests, texts and
notes to the host stay English, and a guest's own typed words go as they wrote
them.

### Korean

Korean follows Chinese: `src/i18n/ko/`, keyed by the exact English, started on a
phone with Korean listed before English, offered (below) to one with it after.

- **Polite 해요체, worded like Airbnb Korea** — 호스트, 슈퍼호스트, 위시리스트,
  체크인/체크아웃, 내 예약. Never 당신. Korean uses ASCII punctuation, so there is no
  "." entry.
- **No particle straight after a slot.** 은/는, 이/가, 을/를 and 과/와 depend on how
  the word before ends, and `{host}` or `{room}` hides that word. Anchor the slot
  instead — "{host} 님이", "{room} 객실은" — or follow it with 의, 에, 도, 부터,
  까지. `ko.test.ts` fails on a slot followed by one.
- **TT and the date box read Korean.** 5월 1일, 10월 10-12일, 10일부터 12일까지,
  11월 3일 2박 (and 2박 3일, which is two nights), 이번 주말, 다음 주 금요일, 2명.
  Words go in `KO_ASKED` and `KO_AMENITY`; like Chinese they match anywhere in
  the sentence, so a short one carries a lookahead (방 begins 방법 and 방문).
- **A Korean yes must be the whole reply** (`KO_YES`), and 네 ("yes") is never
  read as four people: 네, 세, 한 and 두 only count with a counter (명, 분).
- **The privacy guard has Korean patterns too**, as Chinese does.

### Spanish

Spanish follows Korean: `src/i18n/es/`, keyed by the exact English, started on a
phone with Spanish listed before English, offered to one with it after. That
last group is the biggest in California, which is why Spanish does not take
German's rule (any German in the list opens in German).

- **Latin American Spanish with "tú", worded like Airbnb** — anfitrión,
  Superanfitrión, huésped, reserva, estadía, lista de deseos, llegada/salida.
  Never "vosotros" or "vos" (`es.test.ts` fails on either), and no Spain-only
  words (móvil, ordenador). A held stay is **apartada**: "reservada" reads as
  confirmed.
- **Gender.** Spanish genders adjectives, and TiBook rarely knows the guest's
  gender or a room name's. Write around it: "Hola de nuevo", not
  "Bienvenido/a"; "{room} está libre", not "ocupada".
- **Every ¿…? and ¡…!** opens with its mark (`es.test.ts` checks).
- **Dates.** Day first and lowercase, as Spanish writes them: "mar 3 nov",
  "3 de noviembre de 2026". The clock stays 12-hour. "M/d" is **not** turned
  round: the date box reads a slash month first, so a page showing "3/11" for
  the 3rd of November would be read back as March 11. The phone weekday header
  is D L M X J V S — miércoles is X because martes has the M.
- **TT and the date box read Spanish.** 1 de mayo, 10-12 de octubre, del 10 al
  12 de diciembre, 1, 3 y 5 de mayo, hoy / mañana / pasado mañana, este fin de
  semana, el próximo viernes, los lunes de noviembre, 3 de noviembre 2 noches,
  una semana, hasta el 6, somos dos. Words go in `ES_ASKED` and `ES_AMENITY`.
  They match from the start of a word like the English, but `\b` does not see
  an accented letter, so a pattern that must END on one (sí, reservé) uses
  `(?!\p{L})` with the `u` flag.
- **Left out on purpose.** "ago" and "set" are not months (English words); "por
  la mañana" is the morning, not tomorrow; "tarde" is not a late arrival
  ("buenas tardes"); "estación" is not parking (a train station).
- **A Spanish yes must be the whole reply** (`ES_YES`): "si" is also "if", and
  "si cancelo, ¿me devuelven?" must never send a request.
- **The privacy guard has Spanish patterns too**, as Korean does. The cases
  are in `src/util/spanishGuest.test.ts`.

### Vietnamese

Vietnamese follows Spanish: `src/i18n/vi/`, keyed by the exact English, started
on a phone with Vietnamese listed before English, offered to one with it after.

- **"bạn", worded like Airbnb Vietnam** — chủ nhà, Chủ nhà siêu cấp, khách, đặt
  phòng, kỳ lưu trú, danh sách yêu thích, nhận phòng/trả phòng. Never "quý
  khách" or "anh/chị" (`vi.test.ts` fails on either). TT calls itself "mình";
  the host is "anh ấy". A held stay is **đang giữ chỗ**, never "đã đặt".
- **Dates.** Day first: "3 thg 11", "Thứ Ba, 3 tháng 11", a 24-hour clock, and
  CN T2 … T7 over the phone calendar. Unlike Spanish, **a slash is day first**
  — shown ("3/11") and read — because a Vietnamese guest reads "10/12" as the
  10th of December whatever the page does. Only TiBook passes
  `parseDateText(…, { lang: "vi" })`; TiMag's date box still reads 8/23 as August.
- **TT and the date box read Vietnamese.** 1 tháng 5, ngày 1 tháng 5, mùng 5
  tháng 5, 10-12 tháng 10, từ 10 đến 12 tháng 12, 1, 3-5 và 20-21 tháng 5, hôm
  nay / tối nay / ngày mai / ngày mốt, cuối tuần này, thứ Sáu tuần sau, T2, các
  thứ Hai trong tháng 11, 3 tháng 11 2 đêm, một tuần, trả phòng ngày 14, 2
  người, hai vợ chồng. "tháng N" is rewritten in place as Spanish's "de
  <month>", padded to the same length, so one set of rules reads both.
  Words go in `VI_ASKED` and `VI_AMENITY`.
- **Accents.** Every Vietnamese pattern uses letter-aware edges: `\b` does not
  see "đ" or "ở", so `has()` starts a word that begins with one after any
  non-letter. Input is NFC-normalised first: a Windows keyboard can type "ặ"
  as three code points. Unaccented spellings (tieng viet, khong, dong y) are
  read too.
- **Left out on purpose.** "mai" alone is tomorrow only when the text is
  Vietnamese — "im Mai" is German May. "1 tháng 2 người" is a month and two
  people, not the 1st of February. "lần thứ hai" is the second time, not
  Monday; "sân" alone is not outdoor space (sân bay is the airport).
- **A Vietnamese yes must be the whole reply** (`VI_YES`): "có" also begins
  "có hủy được không?" (can I cancel?). And the English YES/NO now end where a
  letter ends rather than at `\b`, which had read "ý tôi là…" (I mean…) as
  "y", yes, and "nói…"/"nếu…" as "n", no.
- **The privacy guard has Vietnamese patterns too**, as Spanish does. "ai"
  (who) counts only with a verb after it, since "AI" is English too. The cases
  are in `src/util/vietnameseGuest.test.ts`.

### Switching language

Three ways, because the guest who most needs the switch is the one least able to
read the menu it sits in.

- **The offer** (`LanguageOffer.tsx`). TiBook keeps an English phone with
  Chinese, Korean, Spanish or Vietnamese added in English — on purpose, see `langOfDevice`. Those
  guests get one card above the bottom bar, in THEIR language: "TiBook을 한국어로
  보시겠어요?" with the switch and "Keep English". Either tap is stored as a
  choice, so it never comes back. It waits behind any open sheet, and the TT
  and Look callouts wait for it. Who is asked: `languageToSuggest`.
- **The menu.** Under Look, a list with one language a line, each named in its
  own language, under a heading that is every language's word for "language" at
  once (🌐 Language · Sprache · 语言 · 언어 · Idioma · Ngôn ngữ), folded to one row that shows the
  current language until tapped. It was a row of pills; four no
  longer fitted a phone. A new language is one line in `LANGS`.
- **Asking TT** (`src/util/ttLanguage.ts`). "한국어로 바꿔 주세요", "auf Deutsch
  bitte", "说中文", "en español, por favor", "chuyển sang tiếng Việt", "English please" — in any of
  TiBook's languages, naming any of them. TT switches the page and says so in the new language; a booking
  under way keeps going and asks its next question again in that language.
  A language name counts only alone or with a word asking for the switch, so
  "Korean food nearby?" is still a question about food. Not logged for the
  host: it is a setting, not a question. A new language needs its names in
  `NAMES` and a line in `SWITCHED`.

### Visitor counting

TiBook tells the backend once a day per device that someone is looking: a
random id the device keeps, and the time zone it is set to. The continent comes
from the **country CloudFront reads from the connection** (the
`CloudFront-Viewer-Country` header; the backend never sees the IP), falling back
to the time zone when the header is missing. The header only arrives once the
CloudFront origin request policy for `/api/*` includes it. No name goes with it, and a **phone number only once the guest has
agreed to TiBook remembering it** (`guestConsent`) — that is what lets TiMag list
which guests visited; "Not you?" unlinks the day's visit. **Every look counts, whoever is
looking** — including the host and cohosts on a device signed in to TiMag. That
was once skipped; the house reversed it. The only thing not counted is the dev
server, whose `/api` reaches production. To test counting against a **local**
backend, put `VITE_COUNT_TIBOOK_VISITS_IN_DEV=true` in `.env.development.local`.

The numbers are read only through `/api/tibook-stats`, behind the JWT gate and
`requireManager`. Keep them out of GraphQL: `/graphql` answers only the
backend itself (backend `util/internalGraphQL`), and nothing private should
depend on that one key.

### What guests ask TT, and what guests say

TT (`src/util/askTT.ts`) still answers on the phone, with no model. Every answer
carries a `category` and whether TT really `answered`. A hand-off to the host is
**not** answered, and a privacy refusal **is** answered. After the answer is on
screen, `src/util/ttQuestionLog.ts` sends the question, scrubbed of phone
numbers, emails and links, to `/api/tt/question`. The backend scrubs it again
and caps it per address. The host reads the questions in TiMag's **TT
questions** screen (Money menu), split into answered and not answered and then
by category, through `/api/tt-host`, which sits behind `requireManager`. The dev
server does not log, for the same reason it does not count visits.

A guest the host gave the stats code to reads the same questions at
`/book?stats`. There is a *Visitors · TT questions* switch, and the questions
come from `/api/tibook-stats-viewer/tt-questions`, which checks the code exactly
as the visitor numbers do. The code box adds the dashes itself and stops at
twelve characters (`formatStatsCode`).

### When a wished-for night opens up

The house tells the guest itself. Until 2026-10-23 this waited on the host
spotting the night in TiMag and texting by hand, and a freed night could sit
unannounced for hours.

- **The backend** (`jobs/wishListNotify.ts`, at :15 and :45 every hour) checks
  every wish list with TiBook's own rule, `nightStatus`. The rule is copied into
  the backend by `scripts/sync-cleaning-rule.js`, so the chat and the calendar
  cannot disagree. Held (reserved) requests and per-room blocks count as taken.
  A night the guest already has or has already asked for is skipped.
- A night must be free on **two runs in a row** before anyone is told, so a
  glitchy AirBnB sync cannot set off messages to every guest. The guest gets one
  message in their TiBook chat, naming the night and the free room(s), and the
  wish turns **Notified**. They are never told the same news twice.
- **No room is held.** Everyone who wished for the night is told, and the first
  request wins (host's call).
- **TiBook** opens `WishFreeCard` once per visit when a wished-for night is
  free. **Book it** puts the nights into Review Request, and the guest sends it.
- **TiMag**'s wish-list panel shows "TiBook told … in their chat". "Contact now"
  becomes a quieter "Text them as well" once every open night has been
  announced.

The chat message is English, like everything else in the host's thread.

### Paying for a held stay

The house books a request at once and HOLDS it until the money comes. Until
2026-12-29 the guest had to ask how to send it. Now they are told, twice:

- **The confirmation text** says it under "To pay": Zelle to the host's number,
  and Venmo with a link, `/book?pay`. A text cannot carry the QR code. The words
  are `payLines` in `src/util/payWays.ts`, inside `confirmationText.ts`, so the
  server's text and TiMag's own buttons say the same. A paid stay and a $0
  family stay get none of it.
- **Pay** on TiBook opens `PayPopup`: Zelle and Venmo, both at once. It is on the
  amber line over the calendar (`HeldPayBar`, both layouts), in the held-bookings
  popup and in Your Bookings, and only while a stay is held and unpaid.
  `/book?pay` opens it directly, asking for the phone number first on a device
  that does not know the guest.

**The amount is the server's** (`POST /api/booking-request/to-pay`, backend
`util/howToPay`), read from the list a payment is matched against when it
arrives. Do not work it out from the guest's rate: that misses the credit taken
off at booking, and a guest who pays the wrong total waits for the host's tap.
Each held stay is listed at the rate it was booked at (`bookedNightly`), not at
the room's price of today, which changes about daily and would not add up to it.

**The host sets Venmo in TiMag**, My AirBnB → Payment: the Venmo name and a
picture of the QR code. Zelle uses the number under Contact. What is not set up
is not mentioned. The QR is shown as uploaded, never drawn from the name.

TiBook takes no money and never marks a stay paid; the payment's own text does
that (backend `util/settlePayment`). The note TiBook asks for ("TT House
Jan 10") is one `datesInNote` reads, and stays English in every language.

### Changing or cancelling a stay

A guest asks from **Your Bookings**. Each confirmed stay that has not begun has
**Change or cancel**. It opens `StayChangePanel` under the stay.

- **It is a request.** Nothing on the calendar changes. The host moves or
  cancels the stay in TiMag, refunds as they see fit, and replies in the chat.
  The panel says this before the guest sends, so nobody rebooks a flight
  thinking the new dates are already theirs.
- **Change dates** shows whether the stay's room is free on the new nights,
  using TiBook's one availability rule (passed in from `TiBook.tsx`). The stay's
  own nights count as free (rule 4 below). A taken night does not block the
  request: the guest can still send it, and the host may find another room.
- **Cancel stay** works out the refund for THIS stay from the host's policy:
  full, 50% or none, and how many days before check-in
  (`src/util/stayChange.ts`, tested). The policy alone is a table the guest
  would have to do sums against.
- **Where it goes.** `POST /api/stay-change/create` (backend
  `route/stayChangeRoute.ts`) is public, like `/booking-request`. It checks that
  the stay is on the calendar under the guest's phone; without that, anyone
  could ask the host to cancel a stranger's stay. It keeps one open request per
  stay (a newer one replaces the old), allows 8 per phone a day, and writes the
  request into the guest's chat thread in English. The host's inbox badge is
  the notification.
- **After sending**, the stay shows "Cancellation requested" or "Change
  requested", with **Withdraw request**. Withdrawing tells the host in the chat
  as well. A request the host declined shows a line for 14 days, pointing to
  the chat for the reason.
- **TiMag** has a **Changes** tab in the Requests screen
  (`StayChangeRequestsPanel.tsx`). It shows whether the new nights are free, and
  says so when the old stay is gone from the calendar (probably already
  handled). Marking a request done or declined changes no booking. It is
  `/api/stay-change-host`, behind the JWT gate and `requireManager`.

A stay already under way has no button. Leaving early or staying on is a
conversation, and the chat is there for it.

### Booking through TT

A guest can book by asking: "book King Oct 27 to Oct 29 for 2". The rules are
in `src/util/ttBooking.ts`, and the conversation is in `AskTT.tsx`.

- **The dates.** TT reads stays the way people write them: with a check-out
  ("to", "until", "check out"), with "through", or as "for 2 nights". It always
  states the check-out day. "Oct 10-12" reads as three nights, the same as
  everywhere else in TiBook, with a button offering the two-night reading.
- **The room.** TT uses the room the guest named, then their usual room, then
  the only room that fits the party. When several fit, it asks the guest to
  choose. Nights that don't form one stay go to the calendar, as before.
- **The rest.** TT asks one thing at a time: the party size, then a name and
  phone number. A US holiday in the stay is asked about once. Then it reads
  the whole request back, and **nothing is sent until the guest taps Send.**
  Replies to these questions (names, numbers) are never logged.
- **What is sent.** The same `createBookingRequest` the form sends. The host's
  Requests screen cannot tell the two apart.

A new guest who only asks about dates still gets **Choose** (the calendar). A
returning guest, or anyone who asked to book, gets **Book**.

**Test mode.** On the dev server, Send shows the request and does not send it.
The sheet says "Test mode" in its header. `/api` there is production. To send
to a **local** backend instead, put `VITE_TT_SEND_BOOKINGS_IN_DEV=true` in
`.env.development.local`.

"What guests say" shows only summaries the host **published** in TiMag's
**Guest reviews** screen. AirBnB has no reviews API and may not be scraped, so
the host pastes each listing's reviews there. Claude drafts the summaries in the
background (`reviewDraft.ts` on the backend), and the host edits and publishes
them. The pasted text is not kept. When nothing is published, TT says it has no
summary and logs the question as not answered. It never makes one up.

**A room's latest review.** "King's latest review", "most recent reviews" or
"what did the last guest think" gets the room's NEWEST review, summarised on
its own. With no room named, TT lists the latest for each room. The draft
writes it from the room's newest review that has a date (a stay date or a
review month), and it is published with the other summaries. TT always gives
its month and stars, which come from the review itself and not from the model,
so a guest can see how recent "latest" is. A room with no published latest
gets its overall summary, and the question is logged as not answered.

### TiBook for AI assistants

Guests have started asking AI assistants (Meta's Muse, ChatGPT, Claude) to
book for them. TiBook is built for a person tapping a calendar, so assistants
read it slowly and get it wrong. Anh-Tuan approved two changes on 2026-11-24:

- **Readable pages.** While TiBook is open, `<head>` describes the house and
  each room in schema.org terms (`src/util/tibookStructuredData.ts`). It gives
  who each room fits, its beds and amenities, the nightly price range and the
  rating, and nothing a room card would not show a stranger.
- **The connector.** `POST /api/assistant/mcp` on the backend
  (`route/assistantRoute.ts`) is an MCP server with five tools: `list_rooms`,
  `check_availability`, `house_info`, `prepare_booking_request` and
  `send_booking_request`. A guest adds it to their assistant by that address.

What the connector promises, each one pinned by `assistantConnector.test.ts`:

- **It sends a request, never a booking.** The send needs a confirmation id
  that only `prepare` hands out, together with a read-back for the guest. The
  read-back names every night, and it says that a 1am arrival belongs to the
  night before.
- **It says what TiBook shows a stranger, and no more.** Free or taken, never
  who. No door code, no check-in instructions, no street address. It never
  looks a guest up by phone, so every guest gets the public price range and
  family `$0` rates are never mentioned. The house rules and review summaries
  go through TT's scrub (`src/util/guestScrub.ts`, copied to the backend), so a
  gate code or phone number the host typed there is hidden.
- **It agrees with the calendar.** Availability is `util/houseNights.ts`, the
  same loading and `nightStatus` rule as the wish-list job, so held requests
  and per-room blocks count as taken. It checks again at send time.
- **It is capped, but not by address.** An assistant calls from its company's
  servers, so every guest using the same assistant shares an address. The
  caps are 3 sent requests per phone a day and 40 for the whole house a day,
  counted only when a request is actually sent. The only per-address cap is a
  high ceiling on calls, there to stop a runaway loop.
- **The host can tell.** A request sent this way has `source: "assistant"`,
  and its notes start "Sent by the guest's AI assistant through the TiBook
  connector."
- **It says what kind of room, in the guest's words.** Every room is a
  "Private room"; what differs is whether the bathroom is the room's own or
  shared (`roomTypeOf` / `bathroomTypeOf` in `roomFactsData.ts`). Both are in
  `list_rooms`, `check_availability` and the page's schema.org data, and a
  description sent where a room name goes ("the private room") gets the rooms
  sorted by bathroom instead of a bare "no such room". Muse, asked to "book
  the private room" in 2026-12, could not match it to anything until the
  guest said "private bathroom".
- **It reads the guest's own words for a room** (`util/assistantRoomWords.ts`
  on the backend), so one call does what took Muse several. `room` in
  `prepare_booking_request` and `room_wants` in `check_availability` take "king
  room", "private bath", "ensuite", "shared bathroom is fine", "cheapest",
  "biggest", "balcony", "bathtub", "sofa bed", "big TV". Words only **narrow**
  the rooms: one is used only when exactly one free room fits the words and
  the party, with `room_chosen_because` saying why; when several fit, the
  assistant gets them to ask the guest about. "King bed" is a bed, not the
  room King (no room has one), and "Chill with a private bath" fits nothing
  rather than booking Chill. A new feature word reads `roomFactsData`, so it
  can only find a room whose facts say it has the thing. English only:
  assistants call tools in English, and TiBook's six languages are TT's job.
- **It gives the house's today.** `today_at_the_house` (Pacific) comes back
  with every answer about dates, so an assistant on another clock works out
  "tonight" or "next Friday" from the house's day, not its own.

The room facts, price range and cancellation wording are copied into the
backend by `scripts/sync-cleaning-rule.js`, as `nightStatus` is. That is why
the facts moved from `roomFacts.ts` into `roomFactsData.ts`, which imports no
React. **Change the facts in the frontend file and run the script**, or the
drift test fails.

The backend needs `TIBOOK_HOST_ID` (the same id as `VITE_TI_BOOK_HOST_ID`) in
its `.env`. Without it, every tool tells the assistant the connector is not set
up yet.

**`/assistant` sends on to `/llms.txt`** (`src/routes/ForAssistants.tsx`), the
page that explains the connector. Nothing was ever there, and any address
without a route came up white; the others now open `/book`.

**How an assistant finds it.** Until 2026-12 nothing did: Muse, asked about
TiBook, said it had "no special access for external AI agents through API, MCP
or llms.txt", while the connector was live. `/book` was served as TiMag's shell
and the house appeared only after JavaScript ran. Now the build
(`tibook-for-agents` in `vite.config.ts`, content in `src/util/tibookForAgents.ts`)
writes:

- `/llms.txt` — the house, the rooms (every room private; which share a
  bathroom), the connector address, its tools and the booking rules.
- `/book` — `index.html` with TiBook's title, description, canonical link,
  a link to `llms.txt`, the house as schema.org data and a `<noscript>`
  summary. Same app and scripts. S3 serves the object `book` for `/book`, so no
  CloudFront change; `deploy.mjs` uploads it as HTML, uncached.
- `/robots.txt` and `/sitemap.xml`.

**The address** is `TIBOOK_ORIGIN` in `src/util/tibookSite.ts`, the one place
it is set for the frontend build and the backend (which gets the file through
`scripts/sync-cleaning-rule.js`). Today it is
`https://booktthouse.com` (since 2026-12-18); before that it was
`https://d1f5i4gx320d8t.cloudfront.net`, the link Meta's Muse was given, which
keeps working and names the domain as canonical.
`TIBOOK_PUBLIC_ORIGIN=https://<domain>` overrides it in a build or in the
backend's `.env`; a `.example` address makes the build warn. The connector
address is that origin plus `/api/assistant/mcp`; assistants accept only HTTPS
on a real domain, so the site must pass a POST to `/api/assistant/mcp` through
to the backend. A GET on the connector without `Accept: text/event-stream`
explains what it is instead of answering 405.

**Listed in the official MCP Registry** (planned 2026-12-18), so assistants
and directories that read it (Glama imports from it) find the connector without
a guest having to paste the address. The listing is `mcp-registry/server.json`
at the repo root: name `com.booktthouse/tibook`, the remote above, no street
address. The `com.booktthouse` namespace is proved by HTTP: the registry reads
`https://booktthouse.com/.well-known/mcp-registry-auth`
(`public/.well-known/mcp-registry-auth`, the public half of an Ed25519 key) when
`mcp-publisher login http --domain booktthouse.com` runs, and the private half
never goes in the repo. The registry will not follow a redirect for that file,
so the bare domain must serve it directly. A published version cannot be
changed: to change the listing, raise `version` in `server.json`, run
`mcp-publisher validate`, then log in and publish again. A new key pair means a
new `mcp-registry-auth` file, deployed before the login.

### Findable and comparable like a listing

Anh-Tuan, 2026-12-17: a guest asking their assistant for a room at TT House
found the Airbnb listing, not TiBook. The CloudFront address says nothing
about the house, `/book` is an app, and there was no page about a room for a
search engine or an assistant to find. So:

- **Room pages.** `/rooms` (every room, to compare) and `/rooms/<room>`
  (`king`, `chill`, …), server-rendered by the backend
  (`route/roomPagesRoute.ts`) from the frontend's `util/tibookRoomPage.ts`.
  Photos, beds, bathroom, amenities, the live price range, the cancellation
  terms with a real date, schema.org `HotelRoom` + `LodgingBusiness` + `Offer`
  data, and links to the connector and the API. `?lang=de|zh|ko|es|vi` for
  TiBook's languages (the address picks the language, never Accept-Language);
  `?check_in=&check_out=` answers dates from the calendar (no index, no cache).
  Served by the backend, not built at deploy, because the price and the
  cancellation days are the host's to change in TiMag. The service worker
  leaves `/rooms` alone (`navigateFallbackDenylist` in `vite.config.ts`).
- **Public API.** `/api/public/v1` (`route/publicApiRoute.ts`), JSON with an
  OpenAPI description at `/api/public/v1/openapi.json`, open to any web origin.
  It runs the connector's own actions (`runAction` and the `*Action` functions
  in `assistantRoute.ts`), so the two can never answer differently: same
  limits, same availability, same two-step booking request.
- **The deadline as a date.** `cancellationDeadlines` in
  `util/cancellationPolicy.ts` counts back from check-in the way `refundTier`
  does. The booking screen, the room pages, the connector, the API and the
  read-back all print the date and time, and what cancelling costs after it
  ("Free cancellation until 11:59 PM Pacific time on Sun, Jan 24, 2027. After
  that, cancelling by … costs 50% of the stay, and later the full price."); the
  API and connector also give `full_refund_until_time` with its offset
  (`util/stayTerms.ts`). The public pages never say a bare "flexible".
- **Why to trust the house** (Anh-Tuan, 2026-12-29). The review count,
  Superhost, the city permit with its end date, how fast a direct booking is
  confirmed, and one guest's own words: the host's sentences, in one file
  (`util/tibookTrust.ts`), on `/book` (`components/tibook/TrustBlock.tsx`,
  first under the nav in both layouts), under the heading of every room and
  guide page, in `llms.txt` and `/book`'s `<noscript>`, and in one line in the
  connector's and API's descriptions. They are typed, not counted: when the
  permit is renewed or a new count is to be said, change that file and its
  translations. The `aggregateRating` in the schema.org data IS counted, from
  the reviews on record (backend `util/reviewSummary`), as the banner is.
- `sitemap.xml` lists `/book`, `/rooms` and every room page in six languages,
  with hreflang alternates; `robots.txt` allows them and the public API.

- **Guide pages** (Anh-Tuan, 2026-12-17, "Generic discovery, part 2"). Once
  the room pages were up, a search by name found TiBook, but a cold one did
  not: "private room private bathroom Milpitas book direct", and the same in
  Chinese, put the house's own Airbnb listing first and TiBook nowhere. Five
  pages answer those guests in their words, then link to the rooms that fit
  (`util/tibookGuidePages.ts`, served by `guidePagesRouter` in the backend's
  `route/roomPagesRoute.ts`, addresses in `GUIDE_PAGES` in `tibookSite.ts`):
  - `/rooms/milpitas-private-room-private-bathroom`: the rooms with their own
    bathroom, the smart toilet, desk, parking, price, cancellation, booking
    direct. English and Chinese (`?lang=zh`), because the Chinese search was
    tested and lost. Other languages only if TiMag's visitor numbers ask.
  - `/rooms/near-great-mall-milpitas-bart`: the Great Mall, the Milpitas BART and
    VTA station, Levi's Stadium, SJC, and every room. English.
  - `/rooms/engineers-nurses-silicon-valley`: weekday and long stays, the desk, the
    kitchen, the drive to work (Kaiser Santa Clara, campuses), and the house
    rules as TiBook shows them to a stranger (TT's scrub). English.
  - `/rooms/near-samsung-cisco-nvidia-milpitas` (2026-12-29): the guest who
    searches by employer. The host's drive time for Samsung and Nvidia; Cisco
    has none until he gives one. English.
  - `/rooms/zh/milpitas-minsu` (2026-12-29): "Milpitas 民宿 · 独立卫浴 ·
    硅谷安静房间", written only in Chinese, at an address with no `?lang=`.

  `page()` in that file puts on every guide what each must have: the trust
  block, a link and a form for live dates, the cancellation deadline as a date
  and time, the booking button, and four questions (parking, kitchen,
  workspace, check-in) that are also its schema.org `FAQPage`.

  **Drive times and the laundry come only from the host.** `NEAR_THE_HOUSE`,
  `WORK_PLACES`, `TECH_COMPANIES` and `HOUSE_LAUNDRY` hold Anh-Tuan's own
  answers (2026-12-18), and a page says nothing the host hasn't: a place with
  no time is named without one, and laundry is left off while it is null.
  A guess there is a promise a guest plans a shift around.

  Every room page and the rooms page link to the guides ("Which room fits your
  stay", in the reader's language), and so do `/book` (folded under the trust
  block, and in its `<noscript>`), `llms.txt` and the sitemap. The house's schema.org address now names the
  city, Milpitas (never the street), as the Airbnb listing already does.

**CloudFront has to send `/rooms` and `/rooms*` to the backend**, as it sends
`/api/*`, or those pages are S3's 404. The guide pages live under `/rooms/`,
so those two behaviors carry them too. Add them before deploying the frontend
whose sitemap names them.

**Telling search engines** (after a deploy that adds or changes pages):

- IndexNow, for Bing and the engines that share it: `npm run indexnow` in this
  folder pings every page in `dist/sitemap.xml`; `npm run indexnow -- <url> ...`
  pings only those. It first checks that `/<INDEXNOW_KEY>.txt` (tibookSite,
  written by the build) is live, so it stops if the deploy hasn't happened.
  Changed pages only: IndexNow learns to ignore a site that pings everything
  every time, which is why deploy doesn't run it.
- Google doesn't take IndexNow. In Search Console, add a URL-prefix property
  for TiBook's address, verify it with the HTML file method (the file goes in
  `public/` and ships with a deploy), then submit `sitemap.xml` under Sitemaps.
  On the house's own domain, a Domain property replaces this (step 6 below).

**The house's own domain, booktthouse.com** (Anh-Tuan's to do; registered at
Porkbun, which is only the registrar: the site stays on CloudFront, so none of
Porkbun's hosting is needed). The domain must answer before the code that names
it is deployed, because the backend's texts to guests link to it:

1. In AWS Certificate Manager, **in us-east-1** (CloudFront only uses
   certificates from there), request a public certificate for `booktthouse.com`
   and `www.booktthouse.com`, DNS validation. It shows one CNAME per name. At
   Porkbun (Domain Management, DNS), add each as a CNAME record: the host is the
   part before `.booktthouse.com`, the answer is the value ACM shows. Wait for
   "Issued".
2. In the CloudFront distribution (`d1f5i4gx320d8t.cloudfront.net`), Settings,
   Edit: add both names under Alternate domain names and pick that certificate.
   The free plan allows one apex domain, which is this one; `www.` is under it.
3. At Porkbun, DNS: an ALIAS record for the bare domain (host left empty) with
   the answer `d1f5i4gx320d8t.cloudfront.net`, and a CNAME for `www` with the
   same answer. Delete Porkbun's own parking records for the bare domain and
   `www` first (an ALIAS or CNAME can't sit beside another record of the same
   name).
4. Open `https://booktthouse.com/book` and `https://www.booktthouse.com/rooms`:
   both should be TiBook, with a padlock.
5. Merge, then deploy the backend and the frontend (CloudFront's `/rooms`
   behaviors are already in place). The backend accepts the domain and its
   `www.` for CORS from the code (`isTibookOrigin`), so `CLIENT_ORIGIN` needs no
   change.
6. In Google Search Console, add a Domain property for `booktthouse.com`: it
   shows a TXT record; add it at Porkbun (host left empty), press Verify, then
   submit `https://booktthouse.com/sitemap.xml` under Sitemaps. Bing Webmaster
   Tools can import it from Search Console. Then `npm run indexnow`, which now
   names the new address (the key file goes with the build).

Guests who opened TiBook at the CloudFront address keep what TiBook saved on
their phone there; on the domain it is a new site to the browser, so TiBook
asks again (their number, language) and the host signs in to TiMag again.

**The other two names send TiBook's pages to the domain** (Anh-Tuan's spec,
2026-12-18). Before this, `/book` answered on booktthouse.com, `www.` and the
CloudFront address alike, so search engines saw copies and the visitor counter
met one phone as a new visitor on each name: the visitor id lives in the
browser's storage, which is kept per address. Now:

- `cloudfront/tibook-domain-redirect.js` is a CloudFront Function (viewer
  request). On `www.booktthouse.com` and `d1f5i4gx320d8t.cloudfront.net` it
  answers a GET or HEAD for `/book`, `/rooms` and everything under it,
  `/llms.txt`, `/robots.txt` and `/sitemap.xml` with a 301 to
  `https://booktthouse.com`, same path, same query. It leaves `/api/*` and every
  POST alone, so assistants holding the old connector address keep working,
  and `/`, `/mag`, `/login`, `/work` and the app's own files, because TiMag and
  TiWork are signed in and installed at the old address. `/` was TiMag there
  for years, and an old TiMag icon can still open it; CloudFront cannot see
  the sign-in, so `/` is left to the page's own move below. Its tests are
  `src/util/tibookDomainRedirect.test.ts`.
- A phone whose service worker answers `/book` from its cache never asks
  CloudFront, so `index.html`'s first script makes the same move from the page,
  except for a browser signed in to TiMag and TiBook installed as an app.
- Each visit row records the address it came in on (`site`, backend
  `util/visitSite.ts`), so the split can be read rather than guessed.

**Putting the redirect live** (Anh-Tuan's to do, in this order):

1. CloudFront, Functions, Create function: name `tibook-domain-redirect`,
   runtime `cloudfront-js-2.0`, paste the file, Save. On the Test tab, try a
   viewer request for `/book?lang=zh` with a `host` header of the CloudFront
   name (expect 301 to `https://booktthouse.com/book?lang=zh`) and one with
   `booktthouse.com` (expect the request back). Publish.
2. Deploy the backend (it accepts `site`), then the frontend (it sends it,
   and carries the page's own move).
3. In the distribution, Behaviors: edit the Default behavior and the `/rooms`
   ones; under Function associations, Viewer request, pick CloudFront
   Functions and `tibook-domain-redirect`. If one already has a viewer-request
   function, stop: a behavior takes one, so the two have to be merged first.
   Leave `/api/*` without it. Save, and wait for Deploying to finish.
4. Check: `https://d1f5i4gx320d8t.cloudfront.net/book?lang=zh` lands on
   `https://booktthouse.com/book?lang=zh`, `/rooms/king` on the same room,
   `https://booktthouse.com/api/assistant/mcp` still answers, and TiMag still
   opens at the old `/mag`.

To undo, remove the association in step 3. Browsers keep the 301 for a day
(`max-age=86400`).

Every page also names the domain as its canonical address, so search engines
count one site, not two.

The room names in `tibookForAgents.ts` are a copy (the live ones are in the
database and can be renamed). Rename a room there too.

## Tests

```bash
npm test
```

`dateText` and `cartGrouping` are the two TiBook rules with real tests, and both
exist because of bugs a guest actually hit. If a test fails, the **meaning**
changed — reword freely, but do not adjust a test to make a change pass without
understanding which case it was protecting.

## Rules that are not obvious from the code

These were each learned the hard way. The reasons are in the comments beside
them; this is the index.

0. **TiBook's login is public, so it reads nothing private.** It has no
   email or password: `/auth/tibook` gives any visitor a token that is only
   ever "TiBook". Until 2026-12-20 it signed in with a password compiled into
   the page (`VITE_TI_BOOK_PASSWORD`), and the live page held the host's own,
   which read every door code, the address and every guest's name and phone.
   Never give TiBook a password again. Behind the JWT gate it
   now reaches only the reads TiBook makes, and those come back scrubbed
   (backend `middleware/tibookScope`, `util/tibookScrub`, allowlists). The
   door code, the room codes, the check-in instructions and the address come
   only with a guest's own stay, from `/booking-request/get/guest/calendar`
   (backend `util/stayCodes`): the address on a stay that has not ended, the
   rest from three days before check-in. A new read for TiBook goes into
   `tibookReadScrubber` with its own allowlist; never read a private field
   through TiBook's token and hide it in the page.

1. **Availability must subtract per-room blocks, not just whole-day blocks.** A
   room can be blocked while the day is open. Ask `roomsFreeOn` / the helpers in
   `TiBook.tsx` rather than writing a second availability rule — two of them
   will eventually disagree, and the guest sees the disagreement.

2. **Consecutive nights are only one stay if a single room can take all of
   them.** Sep 7 with only Chill free and Sep 8 with only King free is two
   stays. Lumped together, they ask for a room free on both and the guest is
   told there is none.

3. **Show the guest what was understood before acting on it.** Typed dates are
   read back as chips they can check. The guest confirms a reading; they do not
   trust one.

4. **A night the guest already booked is not "unavailable".** It gets a tick and
   "already yours" — never a strike-through, which tells someone they cannot
   have the date they already hold.

5. **Never leave the guest work the app could do.** Full dates they asked for go
   onto the wish list as part of the same tap, disclosed on the button. If you
   find yourself writing "tap them on the calendar to…", that is the app being
   lazy.

6. **The type scale is set by `tibook-type` on the overlay root**, with a 12px
   floor. Do not set font sizes that fight it — guests read this on phones, in
   the dark, at 11pm.

7. **Colour is semantic and comes from the theme.** Guests can pick a theme;
   hardcoding `bg-blue-500` breaks it for everyone who chose otherwise.

8. **There are two LAYOUTS as well as two skins, and neither is a second
   app.** The menu offers three looks — Classic (light, stacked), Neon (dark,
   stacked) and Hero (dark, rooms-first). Skin and layout are separate axes
   underneath (`vibe` and `layout`) even though the menu sets them together,
   so a light Hero is a one-line change if it is ever wanted.

   Hero is a different ARRANGEMENT of the same screens, never a second set of
   rules. `HeroShell` computes nothing: swiping a room card sets the same
   `selectedRoomIds` the room strip has always driven, and `GuestCalendar`
   scopes availability by it exactly as before — so "is this room free" is
   answered by the one availability rule there has ever been. Dates, rates,
   holds and the wish list arrive as props from `TiBook.tsx`, and every modal
   is shared, which is why a guest can switch look mid-visit and keep their
   dates and their place in the month.

   If you find yourself computing a date, a rate or an availability inside a
   layout, stop: that belongs in `TiBook.tsx` where the other layout can see
   it too.

   One modal knows which layout it is in: `RoomGalleryModal` reads `layout`
   and wears a different CHROME in Hero — full-bleed photo, the facts on a
   rounded sheet lifted over it. The facts, the amenities and the price
   conversation are the same markup in both. That is the line: a layout may
   change how a screen is arranged, never what it says.

   A guest who has never picked a look starts in Hero, first visit or not
   (until 2026-10-17 a first visit got Classic). On EVERY visit (once per page
   load) Hero opens the host banner by itself and closes it after three seconds,
   so every guest meets the hosts; TT's nudge and the Look nudge wait until it
   closes. It was a first visit only for its first day; the host asked for
   every visit (2026-10-17).

   **Every date of the month must be reachable in both.** The calendar sits
   under the rooms on a page that scrolls, so it opens with its last weeks
   below the screen. Until the whole month is up, a swipe or wheel over the
   grid scrolls the PAGE; only then does it change month (`hasRowsBelow` in
   `util/monthPage.ts`). It used to change month at once, and a guest could
   not pick March 29 at all (2026-12-24).

9. **There are two SKINS, and neither is a second app.** A guest picks Classic
   or Neon in the nav and the choice is remembered per device, alongside the
   palette — which survives the switch rather than being replaced by it. Both
   skins are the same screens, the same flows and the same booking rules; a
   skin is only a second set of values behind the same `theme.*` tokens, so no
   component asks which one it is wearing. If you find yourself writing
   `if (vibe === "vivid")` inside a component, add a token instead.

   Neon is dark **throughout** — nav, month strip, action bar, host banner,
   room cards, the calendar grid, and every sheet and modal. It began at the
   frame only, because the ~130 greys written into the markup were picked
   against white; those became a faithful token scale instead — one token per
   grey the light skin actually distinguished — so Classic reads back byte for
   byte and only the dark column is new.

   Two things stay bright on purpose: a small status or tier **chip**, which
   carries its own dark text on its own pale fill, and the white pill in the
   action bar, which sits on the gradient rather than on a sheet.

   Watch for a pale card holding *themed* text. A `bg-amber-50` card whose body
   text comes from `surfaceText` is fine on white and unreadable the moment
   `surfaceText` goes near-white — that is what `cardWarm`, `warmFill` and the
   `alert*` family are for. And an element with **no** colour class inherits:
   the vivid root sets `color` for exactly that reason, after "Your Dates"
   turned up as a black heading on a black panel.

   Corner radius and the drifting gradient are **not** tokens — they hang off
   `.tibook-vibe-vivid` in `index.css`, which redeclares Tailwind's
   `--radius-*` steps the same way the type scale above it redeclares
   `--text-*`. One knob, every corner, no per-element edits.

## The tone

The house motto is "Your comfort. Our mission." It is a promise **to the
guest**, and TiBook is where it is kept. Wording should read as a person
talking: warm, specific, and never making someone feel stupid for what they
typed. When you have a choice between telling a guest what they cannot do and
telling them what will happen instead, pick the second.

## Before you push

```bash
npx tsc --noEmit -p tsconfig.app.json
npm test
npm run build
```

Deploys are Anh-Tuan's to run.
