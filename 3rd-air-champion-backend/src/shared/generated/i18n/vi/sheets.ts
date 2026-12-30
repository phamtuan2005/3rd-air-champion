// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/i18n/vi/sheets.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

// Vietnamese for TiBook's sheets screens — see index.ts.
// Your Bookings, the wish list (popup, modal, summary), the "usual stay" card
// for returning guests, and the chat with the host.
// The guest is always "bạn"; a stay is "kỳ lưu trú", as Airbnb Vietnam writes it.
export const sheets: Record<string, string> = {
  // ── Your Bookings (MyBookingsSheet) ──────────────────────────────────────
  "Check-in instructions": "Hướng dẫn nhận phòng",
  "Could not load bookings. Please try again.": "Chưa tải được đặt phòng. Bạn thử lại nhé.",
  Room: "Phòng",
  // The event in the guest's own phone calendar (.ics).
  "Stay at {room}": "Lưu trú tại {room}",
  "{n} night at {room}": "{n} đêm tại {room}",
  "{n} nights at {room}": "{n} đêm tại {room}",
  "Staying now": "Đang lưu trú",
  "Check-in today": "Nhận phòng hôm nay",
  Pending: "Đang chờ",
  Confirmed: "Đã xác nhận",
  // Held, not paid — "Đã đặt" would read as the same thing as Đã xác nhận.
  Reserved: "Đang giữ chỗ",
  "{n} night": "{n} đêm",
  "{n} nights": "{n} đêm",
  "Tomorrow!": "Ngày mai!",
  "in {n} days": "còn {n} ngày",
  "${rate}/night": "${rate}/đêm",
  " + ${sum} fees": " + ${sum} phí",
  Fee: "Phí",
  Discount: "Giảm giá",
  "${sum} off this stay": "Giảm ${sum} cho kỳ lưu trú này",
  "Address · tap for directions": "Địa chỉ · chạm để xem đường đi",
  "Room code": "Mã phòng",
  "Your Bookings": "Đặt phòng của bạn",
  "Loading your bookings…": "Đang tải đặt phòng của bạn…",
  "Your phone number": "Số điện thoại của bạn",
  Search: "Tìm",
  "Showing bookings for": "Đặt phòng của",
  "Not you?": "Không phải bạn?",
  "We couldn't find any bookings for this number. Please double-check the number you used when booking.":
    "Chúng tôi chưa tìm thấy đặt phòng nào với số này. Bạn kiểm tra lại số đã dùng khi đặt phòng nhé.",
  "No upcoming bookings. We look forward to having you again!":
    "Bạn chưa có đặt phòng sắp tới. Rất mong được đón bạn lần nữa!",
  Upcoming: "Sắp tới",
  "Add my stays to calendar": "Thêm kỳ lưu trú vào lịch",
  "House rules": "Nội quy nhà",
  "Wish list dates": "Ngày trong danh sách yêu thích",
  "Remove {date}?": "Bỏ {date}?",
  "Please search your bookings first so we can verify your identity.":
    "Bạn tìm đặt phòng của mình trước để chúng tôi xác nhận đúng là bạn nhé.",
  "Something went wrong. Please try again.": "Có lỗi xảy ra. Bạn thử lại nhé.",
  "Yes, remove": "Bỏ",
  Keep: "Giữ lại",
  "TiBook visitor numbers": "Lượt truy cập TiBook",
  "How many people are looking, and from where": "Bao nhiêu người đang xem, và từ đâu",

  // ── Wish list (WishListModal, WishListSummarySheet, WishListDatePopup) ────
  "Please enter your phone number and name.": "Nhập số điện thoại và tên của bạn.",
  "Remove from Wish List": "Bỏ khỏi danh sách yêu thích",
  "Add to Wish List": "Thêm vào danh sách yêu thích",
  "This date is on your wish list. Tap below to remove it.":
    "Ngày này đang có trong danh sách yêu thích của bạn. Chạm bên dưới để bỏ.",
  "Sold out for now — we'll keep this date saved for you.": "Hiện đã kín — chúng tôi sẽ lưu ngày này cho bạn.",
  "looking up...": "đang tìm...",
  "✓ found": "✓ đã tìm thấy",
  edit: "sửa",
  "Your name": "Tên của bạn",
  "Save to Wish List": "Lưu vào danh sách yêu thích",
  "No dates selected.": "Chưa chọn ngày nào.",
  "My Wish List — {n} date": "Danh sách yêu thích — {n} ngày",
  "My Wish List — {n} dates": "Danh sách yêu thích — {n} ngày",
  "No dates saved yet.": "Chưa lưu ngày nào.",
  "Sent ✓": "Đã gửi ✓",
  "Sending...": "Đang gửi...",
  "Send to host →": "Gửi cho chủ nhà →",
  "That didn't go through. Please try again.": "Chưa gửi được. Bạn thử lại nhé.",
  // Thrown by TiBook.tsx and shown by WishListDatePopup.
  "Open Your Bookings with your phone number first, then try again.":
    "Bạn mở “Đặt phòng của bạn” bằng số điện thoại trước, rồi thử lại nhé.",
  "On your wish list": "Trong danh sách yêu thích",
  Close: "Đóng",
  "This night is sold out, and it's saved on your wish list. We'll let you know as soon as a room opens up.":
    "Đêm này đã kín và đã được lưu vào danh sách yêu thích của bạn. Chúng tôi sẽ báo bạn ngay khi có phòng trống.",
  "Keep waiting": "Tiếp tục chờ",
  "Removing…": "Đang bỏ…",
  "Remove from wish list": "Bỏ khỏi danh sách yêu thích",

  // ── A wished-for night is free (WishFreeCard) ────────────────────────────
  "A night you wished for is free": "Một đêm bạn mong muốn đã có phòng trống",
  "Nights you wished for are free": "Những đêm bạn mong muốn đã có phòng trống",
  "Rooms go to whoever books first. Book it puts these nights into your booking — you check it and book.":
    "Ai đặt trước sẽ được phòng trước. Nút “Đặt ngay” sẽ đưa các đêm này vào đặt phòng của bạn — bạn chỉ cần xem lại và đặt.",
  "Book it": "Đặt ngay",

  // ── Chat with the host (HostChatSheet) ───────────────────────────────────
  "Could not load your messages just now.": "Hiện chưa tải được tin nhắn của bạn.",
  // "anh ấy" for the host himself — he is the one being described, not the
  // guest, so this does not break the "bạn" rule.
  "A phone number lets him write back — please add yours.":
    "Có số điện thoại thì anh ấy mới nhắn lại được — bạn thêm số của mình nhé.",
  "That did not send. Your message is still here — try again?":
    "Chưa gửi được. Tin nhắn của bạn vẫn còn đây — thử lại nhé?",
  "Your host. He reads these himself.": "Chủ nhà của bạn. Anh ấy tự đọc tin nhắn.",
  "Ask {host} anything about the house.": "Hỏi {host} bất cứ điều gì về ngôi nhà.",
  "Parking, the kitchen, a late arrival, what a room is really like — whatever you would like to know before you book. Your message goes straight to him and his reply comes back here.":
    "Chỗ đậu xe, nhà bếp, đến muộn, phòng thực tế trông thế nào — bất cứ điều gì bạn muốn biết trước khi đặt. Tin nhắn của bạn đến thẳng chỗ anh ấy và câu trả lời sẽ hiện ở đây.",
  You: "Bạn",
  "Your host": "Chủ nhà của bạn",
  "Sending…": "Đang gửi…",
  "Read by {host}": "{host} đã xem",
  Sent: "Đã gửi",
  "{host} is typing": "{host} đang nhập",
  "Your phone": "Số điện thoại của bạn",
  "Write to {host}…": "Nhắn cho {host}…",
  Send: "Gửi",
  "Show me when {host} has read my messages": "Cho tôi biết khi {host} đã xem tin nhắn",
  "In a hurry?": "Đang vội?",
  "Call {host}": "Gọi {host}",
  or: "hoặc",
  "text his phone": "nhắn tin vào điện thoại của anh ấy",

  // ── Returning guests (UsualStayCard) ─────────────────────────────────────
  // The same keys as calendar.ts, and this file is spread after it, so these
  // win: lowercase "thứ" to sit mid-sentence ("Tuần đó, thứ Ba đã kín").
  // "Chủ nhật" is always capitalised.
  Monday: "thứ Hai",
  Tuesday: "thứ Ba",
  Wednesday: "thứ Tư",
  Thursday: "thứ Năm",
  Friday: "thứ Sáu",
  Saturday: "thứ Bảy",
  Sunday: "Chủ nhật",
  " and ": " và ",
  " every other week": " cách tuần một lần",
  " every third week": " ba tuần một lần",
  " every fourth week": " bốn tuần một lần",
  // A no-break space, as in the English: "2 đêm" never splits over a line.
  ", {n} night": ", {n} đêm",
  ", {n} nights": ", {n} đêm",
  "Tap to open · drag to move": "Chạm để mở · kéo để di chuyển",
  // Two lines on screen: "TT có {n} kỳ lưu trú" / "đã sắp sẵn cho bạn".
  "TT has {n} stay": "TT có {n} kỳ lưu trú",
  "TT has {n} stays": "TT có {n} kỳ lưu trú",
  "lined up for you": "đã sắp sẵn cho bạn",
  "Stays to book ahead": "Kỳ lưu trú nên đặt trước",
  // "Chào mừng bạn trở lại" needs no guess at the guest's age or gender.
  "Welcome back, {name}": "Chào mừng {name} trở lại",
  "Welcome back": "Chào mừng bạn trở lại",
  Minimise: "Thu nhỏ",
  "Last time you stayed {nights}": "Lần trước bạn ở {nights}",
  "Want the same again? These are open in the coming weeks:":
    "Muốn ở như lần trước không? Những ngày này còn trống trong các tuần tới:",
  "TT noted that you usually stay {nights}": "TT để ý bạn thường ở {nights}",
  "You're booked up to {date}.": "Bạn đã đặt phòng đến {date}.",
  "TT can line up the next ones for you, to {month}": "TT có thể sắp sẵn các kỳ tiếp theo cho bạn, đến {month}",
  " — {room} is already booked {taken} of the next {known} weeks on those nights":
    " — {room} đã có người đặt vào những đêm đó trong {taken}/{known} tuần tới",
  "Untick any week you won't need.": "Bỏ chọn tuần nào bạn không cần.",
  "Book {n} stay": "Đặt {n} kỳ lưu trú",
  "Book {n} stays": "Đặt {n} kỳ lưu trú",
  "Book all {n} stay": "Đặt {n} kỳ lưu trú",
  "Book all {n} stays": "Đặt cả {n} kỳ lưu trú",
  "All selected": "Đã chọn tất cả",
  "None selected": "Chưa chọn gì",
  "{k} of {n} nights selected": "Đã chọn {k}/{n} đêm",
  "{dates} in {room}": "{dates} tại {room}",
  "the room": "phòng",
  "{days} is full that week": "Tuần đó, {days} đã kín",
  "{days} are full that week": "Tuần đó, {days} đã kín",
  "Done choosing": "Xong",
  "{k} of {n} nights — change": "{k}/{n} đêm — đổi",
  "Choose nights": "Chọn đêm",
  "adds to your {days} stay": "nối thêm vào kỳ lưu trú {days} của bạn",
  " — in {room}, as {theirs} is taken that night": " — ở {room}, vì {theirs} đã có người đặt đêm đó",
  "your room": "phòng của bạn",
  "You'll check the booking before anything is sent — each stay is booked on its own.":
    "Bạn sẽ xem lại đặt phòng trước khi gửi — mỗi kỳ lưu trú được đặt riêng.",
  "Not now": "Để sau",
  Resize: "Đổi kích thước",
  "Stays TT lined up for you": "Kỳ lưu trú TT sắp sẵn cho bạn",
  "{n} stay": "{n} kỳ lưu trú",
  "{n} stays": "{n} kỳ lưu trú",
  // ── Change or cancel a stay (StayChangePanel, MyBookingsSheet) ─────────
  "Change or cancel": "Đổi hoặc hủy",
  "Change or cancel your stay from {date}": "Đổi hoặc hủy kỳ lưu trú từ {date}",
  "Change or cancel this stay": "Đổi hoặc hủy kỳ lưu trú này",
  "Change dates": "Đổi ngày",
  "Cancel stay": "Hủy kỳ lưu trú",
  "Check-out": "Trả phòng",
  "{room} is free on those nights.": "{room} còn trống những đêm đó.",
  "{room} is taken on {dates}. Send it anyway and we'll look for another room for you.": "{room} đã có người đặt vào {dates}. Bạn cứ gửi, chúng tôi sẽ tìm phòng khác cho bạn.",
  "Pick the new dates you'd like.": "Bạn chọn ngày mới muốn đổi nhé.",
  "For a stay longer than {n} nights, please message us.": "Kỳ lưu trú dài hơn {n} đêm, bạn nhắn cho chúng tôi nhé.",
  "Check-out comes after check-in.": "Ngày trả phòng phải sau ngày nhận phòng.",
  "We're happy to move your dates. For the refund, a change counts as cancelling this stay and booking the new nights.": "Chúng tôi sẵn lòng đổi ngày cho bạn. Về hoàn tiền, đổi ngày được tính là hủy kỳ lưu trú này và đặt các đêm mới.",
  "This stay: ${amount}": "Kỳ lưu trú này: ${amount}",
  "Refund: {pct}% of ${total} = ${amount}": "Hoàn tiền: {pct}% của ${total} = ${amount}",
  "New nights: {n} × ${rate} = ${amount}, as a new booking": "Các đêm mới: {n} × ${rate} = ${amount}, là một lần đặt mới",
  "You lose: ${amount}": "Bạn mất: ${amount}",
  "You lose nothing.": "Bạn không mất gì.",
  "Cancelling now, {n} days before check-in, gets you a full refund.": "Hủy bây giờ, trước ngày nhận phòng {n} ngày, bạn được hoàn tiền toàn bộ.",
  "Cancelling now, {n} days before check-in, gets you a 50% refund.": "Hủy bây giờ, trước ngày nhận phòng {n} ngày, bạn được hoàn 50%.",
  "Cancelling now, this close to check-in, has no refund under the house policy. If your plans changed for a reason, tell us below.": "Hủy sát ngày nhận phòng như thế này thì theo chính sách của nhà sẽ không được hoàn tiền. Nếu kế hoạch của bạn thay đổi vì lý do nào đó, hãy cho chúng tôi biết bên dưới.",
  "Anything we should know? (optional)": "Bạn có muốn nhắn gì thêm không? (không bắt buộc)",
  "Send cancellation request": "Gửi yêu cầu hủy",
  "Send change request": "Gửi yêu cầu đổi",
  "We'll confirm in your chat. Until then, your stay is still booked.": "Chúng tôi sẽ xác nhận trong tin nhắn. Trong lúc chờ, kỳ lưu trú của bạn vẫn được giữ.",
  "We'll confirm in your chat. Until then, your stay keeps its current dates.": "Chúng tôi sẽ xác nhận trong tin nhắn. Trong lúc chờ, kỳ lưu trú của bạn giữ nguyên ngày cũ.",
  "We couldn't find this stay under your number. Please message us and we'll sort it out.": "Chúng tôi không tìm thấy kỳ lưu trú này theo số của bạn. Bạn nhắn cho chúng tôi để mình xử lý nhé.",
  "That's a lot of changes for one day. Please message us instead.": "Hôm nay bạn đã đổi khá nhiều lần. Bạn nhắn trực tiếp cho chúng tôi nhé.",
  "Cancellation requested": "Đã gửi yêu cầu hủy",
  "Change requested: {dates}": "Đã gửi yêu cầu đổi: {dates}",
  "We'll reply in your chat. Until then, your stay is unchanged.": "Chúng tôi sẽ trả lời trong tin nhắn. Trong lúc chờ, kỳ lưu trú của bạn vẫn như cũ.",
  "Yes, withdraw it": "Có, rút lại",
  "Back": "Quay lại",
  "Withdraw request": "Rút lại yêu cầu",
  "We couldn't make your last change to this stay — the reason is in your chat.": "Lần đổi gần nhất cho kỳ lưu trú này chưa thực hiện được — lý do có trong tin nhắn.",
  // A guest's own bill for a year (YearStatementPanel).
  "Your bill by year": "Hóa đơn theo năm",
  "Loading your bill…": "Đang tải hóa đơn của bạn…",
  "We couldn't load your bill. Please try again.": "Chưa tải được hóa đơn của bạn. Bạn thử lại nhé.",
  "No stays with us in {year}.": "Năm {year} bạn chưa ở chỗ chúng tôi.",
  "{n} of {m} nights in {year}": "{n} trên {m} đêm thuộc năm {year}",
  "Held, not paid yet": "Đã giữ chỗ, chưa thanh toán",
  "Not paid yet": "Chưa thanh toán",
  "Credit used": "Tín dụng đã dùng",
  "Total for {year}": "Tổng năm {year}",
  "Still to pay": "Còn phải trả",
  "Print or save as PDF": "In hoặc lưu thành PDF",
  "Your bill for {year}": "Hóa đơn năm {year} của bạn",
  // The yearly statement sheet, shared with TiMag (util/statementSheet).
  "Bill": "Hóa đơn",
  "Short stays · Silicon Valley": "Lưu trú ngắn ngày · Silicon Valley",
  "Statement {year}": "Bảng kê năm {year}",
  "Issued {date}": "Ngày lập {date}",
  "Billed to": "Hóa đơn cho",
  "Period": "Thời gian",
  "Stays": "Kỳ lưu trú",
  "Nights": "Đêm",
  "Total": "Tổng",
  "By month": "Theo tháng",
  "Month": "Tháng",
  "Amount": "Số tiền",
  "incl. {amount} charges": "gồm {amount} phí phát sinh",
  "{amount} credit used": "đã dùng {amount} tín dụng",
  "{amount} not paid yet": "{amount} chưa thanh toán",
  "Every stay": "Từng kỳ lưu trú",
  "Dates": "Ngày",
  "Charges": "Phí phát sinh",
  "Date": "Ngày",
  "Charge": "Khoản phí",
  "Credits": "Tín dụng",
  "Credit": "Tín dụng",
  "Credits used": "Tín dụng đã dùng",
  "Paid in full": "Đã thanh toán đủ",
  "No stays or charges in {year}.": "Năm {year} không có kỳ lưu trú hay khoản phí nào.",
  "Thank you for staying with us.": "Cảm ơn bạn đã ở cùng chúng tôi.",
  // The yearly bill at the end of the year (statementSheet).
  "Credit not used yet": "Tín dụng chưa dùng",
  "As of {date}. A stay booked after this date isn't on this statement.": "Tính đến {date}. Kỳ lưu trú đặt sau ngày này không có trong bảng kê này.",
};
