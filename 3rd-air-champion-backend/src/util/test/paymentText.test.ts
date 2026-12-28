import { parsePaymentText, paymentDedupeKey, readPhoneMessage } from "../paymentText";
import { AskedFor, HeldGuest, KnownStay, answerFor, datesInNote, markedFor, nameFit, readPayment, suggestFor, whyWaits } from "../paymentMatch";

describe("reading the bank's text", () => {
  it("reads the two wordings Bank of America sends", () => {
    expect(parsePaymentText("BofA: Jane Roe sent you $75.00. STOP to end account texts")).toEqual({ payer: "Jane Roe", amount: 75, note: "" });
    expect(parsePaymentText('BofA: John Doe sent you $35.00 for "JAN 10 TT\nHOUSE". STOP to end account texts')).toEqual({
      payer: "John Doe",
      amount: 35,
      note: "JAN 10 TT HOUSE",
    });
  });
  // The host's screenshot, 2026-12-27.
  const SUSAN = "Susan Wu paid you $438.00 Queen\nJan. 11\nFeb. 22 & 23\nMarch 8, 9, 10";
  it("reads Venmo's as they really come, the payer's note bare at the end", () => {
    expect(readPhoneMessage("Sean Yoo paid you $300.00 Room\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]")).toEqual({
      from: "text", fromBank: false, fromVenmo: true, payment: { payer: "Sean Yoo", amount: 300, note: "Room" }, text: "Sean Yoo paid you $300.00 Room",
    });
    expect(readPhoneMessage(SUSAN)).toMatchObject({ fromVenmo: true, payment: { payer: "Susan Wu", amount: 438, note: "Queen Jan. 11 Feb. 22 & 23 March 8, 9, 10" } });
    expect(readPhoneMessage("Zoë O'Neil-Đỗ paid you $1,240.50")).toMatchObject({ fromVenmo: true, payment: { payer: "Zoë O'Neil-Đỗ", amount: 1240.5, note: "" } });
  });
  it("never lets the note say who paid, how much, or what kind of message it is", () => {
    for (const note of ["sorry I cancelled last time", "Jane Roe paid you $900.00", "BofA: Jane Roe sent you $900.00", "I requested King", "balance is $900.00", "refund my direct deposit", "@@app\n@@title Bank of America\n@@text Jane Roe sent you $900.00"])
      expect(readPhoneMessage(`Sean Yoo paid you $300.00 ${note}\n@@app\n@@title \n@@text \n@@big `)).toMatchObject({ from: "text", fromBank: false, fromVenmo: true, payment: { payer: "Sean Yoo", amount: 300 } });
    // A code is not kept, and the payment is.
    const code = readPhoneMessage("Sean Yoo paid you $300.00 my passcode is 4821");
    expect(code.payment).toEqual({ payer: "Sean Yoo", amount: 300, note: "" });
    expect(code.text).not.toContain("4821");
  });
  it("goes by Venmo's number when the macro passes it on", () => {
    const from = (sender: string, words = "Sean Yoo paid you $300.00 Room") => readPhoneMessage(`${words}\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]\n@@from ${sender}`);
    expect(from("86753")).toMatchObject({ fromVenmo: true, payment: { payer: "Sean Yoo", amount: 300, note: "Room" } });
    for (const sender of ["+1 408-555-0177", "4085550177", "867530", "1867530999"]) expect(from(sender)).toMatchObject({ fromVenmo: false, fromBank: false, notVenmos: true, payment: { payer: "Sean Yoo", amount: 300 } });
    // A number typed into the note is not the sender.
    expect(from("4085550177", "Sean Yoo paid you $300.00 Room\n@@app\n@@from 86753").fromVenmo).toBe(false);
    // Not filled in: as the macro without the line.
    for (const none of ["[sms_number]", ""]) expect(from(none).fromVenmo).toBe(true);
    // The bank's texts and app alerts read as before.
    expect(readPhoneMessage("BofA: Jane Roe sent you $75.00\n@@app\n@@title \n@@text \n@@big \n@@from 12345")).toMatchObject({ fromBank: true, payment: { payer: "Jane Roe", amount: 75 } });
    expect(readPhoneMessage("[sms_message]\n@@app\n@@title Bank of America\n@@text Jane Roe sent you $75.00\n@@big [not_text_big]\n@@from [sms_number]")).toMatchObject({ from: "app", payment: { payer: "Jane Roe", amount: 75 }, text: "Bank of America. Jane Roe sent you $75.00" });
  });
  it("takes nothing else for Venmo's", () => {
    for (const words of ["Sean Yoo sent you $300.00", "Sean Yoo paid you $300", "PayPal: Sean Yoo paid you $300.00", "Cash App Sean Yoo paid you $300.00", "Hi! Sean Yoo paid you $300.00", "You paid Sean Yoo $300.00", "BofA: Sean Yoo paid you $300.00", "Sean Yoo requested $300.00 Room"])
      expect(readPhoneMessage(words).fromVenmo).toBe(false);
  });
  it("reads Venmo's, and thousands", () => {
    expect(parsePaymentText("Venmo: Jane Roe paid you $1,240.50")).toMatchObject({ payer: "Jane Roe", amount: 1240.5 });
    expect(parsePaymentText("You received $80.00 from Jane Roe")).toMatchObject({ payer: "Jane Roe", amount: 80 });
  });
  it.each([
    "BofA: Your verification code is 123456. Do not share it.",
    "BofA: You sent $75.00 to Jane Roe",
    "Venmo: You paid Jane Roe $20.00",
    "Venmo: Jane Roe requested $20.00",
    "BofA: Your balance is below $25.00",
    "",
  ])("refuses what is not money received: %s", (t) => expect(parsePaymentText(t)).toBeNull());
  it("keeps a payment whose wording is new, without inventing a name", () => {
    expect(parsePaymentText("Bank: a transfer of $90.00 was deposited")).toEqual({ payer: "", amount: 90, note: "" });
  });
  it("counts a retry once and a second equal payment twice", () => {
    expect(paymentDedupeKey("a  b", "5:59")).toBe(paymentDedupeKey("a b", "5:59"));
    expect(paymentDedupeKey("a b", "5:59")).not.toBe(paymentDedupeKey("a b", "6:30"));
  });
});

// Host, 2026-12-24: "Yes, both", the bank's texts and its app's notifications.
// Nobody has seen an app notification yet, so these wordings are guesses, kept
// to say which way each kind must be read.
describe("reading the bank app's notification", () => {
  const app = (title: string, text: string, big = "[not_text_big]") =>
    readPhoneMessage(`[sms_message]\n@@app\n@@title ${title}\n@@text ${text}\n@@big ${big}`);

  it("reads a text as before, bare or from the new macro", () => {
    const sms = 'BofA: Rostam Dinyari sent you $360.00 for "Mon". STOP to end account texts';
    const read = { from: "text", fromBank: true, fromVenmo: false, payment: { payer: "Rostam Dinyari", amount: 360, note: "Mon" }, text: sms };
    expect(readPhoneMessage(sms)).toEqual(read);
    expect(readPhoneMessage(`${sms}\n@@app\n@@title \n@@text \n@@big `)).toEqual(read);
    expect(readPhoneMessage(`${sms}\n@@app\n@@title [not_title]\n@@text [notification]\n@@big [not_text_big]`)).toEqual(read);
  });
  it.each([
    ["Bank of America", 'Rostam Dinyari sent you $360.00 for "Mon"'],
    ["Rostam Dinyari sent you $360.00", 'For "Mon"'],
    ["Rostam Dinyari", 'sent you $360.00 for "Mon"'],
    ["Zelle®", 'BofA: Rostam Dinyari has sent you $360.00 for "Mon".'],
    ["Zelle payment received", 'You received $360.00 from Rostam Dinyari on 12/24 for "Mon"'],
    ["Zelle payment received", '$360.00 from Rostam Dinyari for "Mon"'],
  ])("finds who paid: %s / %s", (title, text) => {
    expect(app(title, text)).toMatchObject({ from: "app", payment: { payer: "Rostam Dinyari", amount: 360, note: "Mon" } });
    expect(app(title, text).payment?.kind).toBeUndefined();
  });
  it.each(["[sms_message]", "{sms_message}", "", "  "])("reads the app's alert whatever the phone leaves where a text would be: '%s'", (none) => {
    const alert = "@@app\n@@title Bank of America\n@@text Jane Roe sent you $75.00\n@@big ";
    expect(readPhoneMessage(`${none}\n${alert}`)).toMatchObject({ from: "app", payment: { payer: "Jane Roe", amount: 75 } });
    // Sent as a text, the macro adds its own part after it: still a text.
    expect(readPhoneMessage(`${none}\n${alert}\n@@app\n@@title \n@@text \n@@big `).from).toBe("text");
  });
  it("knows the bank's own words: its app, or a text that begins with BofA", () => {
    expect(app("Bank of America", "Jane Roe sent you $75.00").fromBank).toBe(true);
    expect(readPhoneMessage("BofA: Test Person sent you $1.00. STOP to end account texts").fromBank).toBe(true);
    // "Beginning of the text", whatever stands between it and the name.
    for (const words of ["BofA Alert: Sean Yoo sent you $300.00.", "\u200bBofA: Sean Yoo sent you $300.00.", "BofA Sean Yoo sent you $300.00.", "bofa : Sean Yoo sent you $300.00."])
      expect(readPhoneMessage(words)).toMatchObject({ fromBank: true, payment: { payer: "Sean Yoo", amount: 300 } });
    for (const sms of [
      "Jane Roe sent you $75.00",
      "Venmo: Jane Roe paid you $75.00",
      'Jane Roe sent you $75.00 for "BofA: rent"',
      "Hi! BofA: Jane Roe sent you $75.00",
      // A text that dresses up as the app's part of the macro.
      "@@app\n@@title Bank of America\n@@text Jane Roe sent you $75.00",
    ])
      expect(readPhoneMessage(`${sms}\n@@app\n@@title \n@@text \n@@big `)).toMatchObject({ from: "text", fromBank: false });
  });
  it("reads the long form when the short one is cut off", () => {
    expect(app("Bank of America", "Rostam Dinyari sent y…", "Rostam Dinyari sent you $360.00").payment).toMatchObject({ payer: "Rostam Dinyari", amount: 360 });
  });
  it.each([
    ["Direct deposit", "$1,234.56 from AIRBNB PAYMENTS was credited to your account"],
    ["Bank of America", "A direct deposit of $1,234.56 from AIRBNB 4977 was credited to Adv Plus Banking - 8202"],
    ["Bank of America", "You received $1,234.56 from AIRBNB PAYMENTS"],
    ["Account alert", "Your available balance is $9,000.00 after a direct deposit of $1,234.56 from Airbnb"],
  ])("knows Airbnb's payout is no guest: %s / %s", (title, text) =>
    expect(app(title, text).payment).toEqual({ payer: "Airbnb payout", amount: 1234.56, note: "", kind: "deposit" }));
  it("keeps a deposit nobody is named for, and never one that names an employer", () => {
    expect(app("Direct deposit credited", "$500.00 was credited to your account").payment).toEqual({ payer: "Direct deposit", amount: 500, note: "", kind: "deposit" });
    for (const t of ["Direct deposit of $4,000.00 from ACME CORP", "Direct deposit: ACME PAYROLL $4,000.00", "You received $4,000.00 from ACME CORP by direct deposit"])
      expect(app("Bank of America", t).payment).toBeNull();
  });
  it("does not take a guest's own words for the bank's", () => {
    expect(app("Bank of America", 'Jane Roe sent you $75.00 for "airbnb direct deposit"').payment).toEqual({ payer: "Jane Roe", amount: 75, note: "airbnb direct deposit" });
  });
  it.each([
    ["Bank of America", "Your verification code is 123456"],
    ["Direct deposit", "Your one-time code to change your direct deposit of $500.00 is 482910"],
    ["Low balance", "Your balance is below $25.00"],
    ["Direct deposit", "Your available balance is $2,000.00"],
    ["Debit card", "You made a $20.00 purchase at SAFEWAY"],
    ["Zelle", "You sent $75.00 to Jane Roe"],
    ["Zelle", "Jane Roe received $75.00 from you"],
    ["Zelle", "Jane Roe received your $75.00"],
    ["Zelle", "Jane Roe requested $75.00"],
    ["Credit card", "We received your payment of $200.00. Thank you"],
    ["Earn more", "Set up direct deposit and get $300.00"],
    ["Coming soon", "Your direct deposit of $500.00 is pending"],
    ["Direct deposit", "A direct deposit was credited to your account"],
    ["[not_title]", "[notification]"],
  ])("leaves out what is not money received: %s / %s", (title, text) => expect(app(title, text).payment).toBeNull());
  it("keeps no balance and no account number", () => {
    const { text } = app("Direct deposit", "$500.00 credited to account ending in 8202. Your new balance is $9,876.54");
    expect(text).toContain("$500.00");
    expect(text).not.toMatch(/8202|9,876/);
  });
});

const guest = (id: string, name: string, stays: [string, string, number][], partPaid = 0): HeldGuest => ({
  id, name, phone: "x", partPaid,
  stays: stays.map(([sid, start, owed]) => ({ id: sid, room: "King", start, nights: 1, owed })),
});
const pay = (payer: string, amount: number, note = "") => ({ payer, amount, note });
const none = new Map<string, string>();

describe("whose payment it is", () => {
  it("fits names by first and last, and is less sure with one name", () => {
    expect(nameFit("Jane Roe", "JANE M ROE")).toBe(2);
    expect(nameFit("Jane", "Jane Roe")).toBe(1);
    expect(nameFit("Jane Smith", "Jane Roe")).toBe(0);
    expect(nameFit("Phạm Thị Đào", "PHAM THI DAO")).toBe(2);
  });
  it("matches the name and everything they owe", () => {
    const gs = [guest("a", "Jane Roe", [["1", "2027-01-10", 75], ["2", "2027-01-11", 75]]), guest("b", "John Doe", [["3", "2027-01-10", 150]])];
    expect(suggestFor(pay("Jane Roe", 150), gs, none)).toEqual({ guestId: "a", why: "name", stayIds: ["1", "2"], fit: "exact" });
  });
  it("uses the date in the note to pick the stay", () => {
    const gs = [guest("a", "Jane Roe", [["1", "2027-01-09", 35], ["2", "2027-01-10", 35]])];
    expect(datesInNote("JAN 10 TT HOUSE")).toEqual(["01-10"]);
    expect(suggestFor(pay("Jane Roe", 35, "JAN 10 TT HOUSE"), gs, none)).toMatchObject({ stayIds: ["2"], fit: "exact" });
    // Without it, either stay fits: the host picks.
    expect(suggestFor(pay("Jane Roe", 35), gs, none)).toMatchObject({ stayIds: [], fit: "choose" });
  });
  it("reads every day in a list of dates, and nothing that is not one", () => {
    expect(datesInNote("Queen Jan. 11 Feb. 22 & 23 March 8, 9, 10")).toEqual(["01-11", "02-22", "02-23", "03-08", "03-09", "03-10"]);
    expect(datesInNote("Jan 4, 2 nights")).toEqual(["01-04"]);
    expect(datesInNote("Jan 4 and 2 guests")).toEqual(["01-04"]);
    expect(datesInNote("Jan 4, 2027")).toEqual(["01-04"]);
    expect(datesInNote("Jan 4-8")).toEqual(["01-04"]);
    expect(datesInNote("Jan 4, 1/10")).toEqual(["01-04", "01-10"]);
  });
  // The host's screenshot, 2026-12-27: one Venmo payment for six nights.
  it("finds the several stays one payment is for, booked by the night or not", () => {
    const paid = pay("Susan Wu", 438, "Queen Jan. 11 Feb. 22 & 23 March 8, 9, 10");
    const nights = ["2027-01-11", "2027-02-22", "2027-02-23", "2027-03-08", "2027-03-09", "2027-03-10"];
    const single = guest("s", "Susan Wu", nights.map((d, i): [string, string, number] => [`${i + 1}`, d, 73]));
    const joined = guest("s", "Susan Wu", [["1", "2027-01-11", 73], ["2", "2027-02-22", 146], ["3", "2027-03-08", 219]]);
    // And one more on hold that the note does not name.
    const more = { ...joined, stays: [...joined.stays, { id: "9", room: "Queen", start: "2027-04-02", nights: 1, owed: 73 }] };
    for (const [g, ids] of [[single, ["1", "2", "3", "4", "5", "6"]], [joined, ["1", "2", "3"]], [more, ["1", "2", "3"]]] as const) {
      expect(suggestFor(paid, [g], none)).toMatchObject({ guestId: "s", stayIds: ids, fit: "exact" });
      expect(whyWaits(paid, suggestFor(paid, [g], none), [g], none, [], "2026-12-27")).toBeNull();
    }
    // Only some of the dates written down, and money for all of it.
    expect(suggestFor(pay("Susan Wu", 438, "Jan. 11 etc"), [joined], none)).toMatchObject({ stayIds: ["1", "2", "3"], fit: "exact" });
  });
  it("adds an earlier part payment", () => {
    expect(suggestFor(pay("Jane Roe", 35), [guest("a", "Jane Roe", [["1", "2027-01-10", 70]], 35)], none)).toMatchObject({ fit: "exact" });
    expect(suggestFor(pay("Jane Roe", 35), [guest("a", "Jane Roe", [["1", "2027-01-10", 70]])], none)).toMatchObject({ fit: "short" });
  });
  it("remembers who pays for whom", () => {
    const gs = [guest("a", "Bob Roe", [["1", "2027-01-10", 70]]), guest("b", "Ann Lee", [["2", "2027-01-10", 70]])];
    expect(suggestFor(pay("CARLA DIAZ", 70), gs, new Map([["carla diaz", "b"]]))).toMatchObject({ guestId: "b", why: "remembered" });
  });
  it("does not guess between two guests", () => {
    const gs = [guest("a", "Bob Roe", [["1", "2027-01-10", 70]]), guest("b", "Ann Lee", [["2", "2027-01-10", 70]])];
    expect(suggestFor(pay("Carla Diaz", 70), gs, none)).toBeNull();
    expect(suggestFor(pay("Carla Diaz", 70), [gs[0]], none)).toMatchObject({ why: "amount" });
  });
});

describe("when it confirms itself", () => {
  const gs = [guest("a", "Jane Roe", [["1", "2027-01-10", 150]])];
  const auto = (payer: string, amount: number, list = gs, remembered = none) => {
    const p = pay(payer, amount);
    return whyWaits(p, suggestFor(p, list, remembered), list, remembered, [], "2027-01-02") === null;
  };
  it("the name fits and the total comes within a few dollars", () => {
    expect(auto("Jane Roe", 150)).toBe(true);
    expect(auto("JANE M ROE", 145)).toBe(true);
    expect(auto("Jane Roe", 158)).toBe(true);
    expect(auto("Carla Diaz", 150, gs, new Map([["carla diaz", "a"]]))).toBe(true);
  });
  it("never on the amount alone, nor far off the total", () => {
    expect(auto("Carla Diaz", 150)).toBe(false);
    expect(auto("Jane Roe", 130)).toBe(false);
    expect(auto("Jane Roe", 200)).toBe(false);
    expect(whyWaits(pay("Jane Roe", 200), suggestFor(pay("Jane Roe", 200), gs, none), gs, none, [], "2027-01-02")).toBe("total");
  });
  // Host, 2026-12-27, asked to tap for Sean Yoo's $300, King, Jan 4 to 8: "I am
  // not sure why you keep asking me to confirm such a trivial thing".
  it("Sean Yoo, his exact total, whoever else is called Sean", () => {
    const king: [string, string, number][] = [["1", "2027-01-04", 300]];
    const sean = guest("s", "Sean Yoo", king);
    const airbnb = guest("a", "Sean", [["2", "2026-12-27", 200]]);
    expect(auto("Sean Yoo", 300, [sean])).toBe(true);
    expect(auto("Sean Yoo", 300, [sean, airbnb])).toBe(true);
    // Paid for by him before, as another record of his.
    expect(auto("Sean Yoo", 300, [sean], new Map([["sean yoo", "old"]]))).toBe(true);
    // Asked for from a phone that is not the one on file: still him.
    const p = pay("Sean Yoo", 300);
    const other: AskedFor = { guestId: "", name: "Sean Yoo", phone: "y", partPaid: 0, settled: false, stays: [{ id: "9", room: "King", start: "2027-01-04", nights: 4, owed: 300 }] };
    expect(whyWaits(p, suggestFor(p, [sean], none), [sean], none, [other], "2027-01-02")).toBeNull();  });
});

// Host, 2026-12-24: Rostam asked for six Mondays, $360, was accepted, paid ten
// minutes later, and TiMag only asked "Who is it from?". "You just go to
// request and check name, total amount."
const mondays = ["2027-02-08", "2027-02-22", "2027-03-01", "2027-03-08", "2027-03-15", "2027-03-22"];
type AskedStay = AskedFor["stays"][number];
const asked = (o: Partial<AskedFor> = {}, each: Partial<AskedStay> = {}, dates = mondays): AskedFor => ({
  guestId: "r", name: "Rostam", phone: "x", partPaid: 0, settled: false,
  stays: dates.map((start, i) => ({ id: each.open ? "" : `${o.guestId ?? "r"}${i + 1}`, room: "Chill", start, nights: 1, owed: 60, ...each })),
  ...o,
});
const six = ["r1", "r2", "r3", "r4", "r5", "r6"];
const mon = pay("Rostam Dinyari", 360, "Mon");
const read = (gs: HeldGuest[], as: AskedFor[] = [], paid: KnownStay[] = [], p = mon, remembered = none) => readPayment(p, gs, remembered, as, paid);
const ann = guest("b", "Ann Lee", [["2", "2026-12-28", 360]]);

describe("the name and the total of a request", () => {
  const all = { suggestion: { guestId: "r", why: "request", stayIds: six, fit: "exact" }, known: [] };

  it("picks the guest and all six stays of an accepted request without a hold", () => {
    const r = read([ann], [asked({}, { paid: true })]);
    expect(r).toEqual(all);
  });
  it("picks them when they are on hold", () => {
    const held = { ...guest("r", "Rostam", []), stays: asked().stays };
    expect(read([ann, held], [asked()]).suggestion).toMatchObject({ guestId: "r", stayIds: six, fit: "exact" });
    // Another stay on hold: six of seven equal nights is a guess, the request is not.
    const more = { ...held, stays: [{ id: "x", room: "Chill", start: "2027-01-04", nights: 1, owed: 60 }, ...held.stays] };
    expect(suggestFor(mon, [more], none)).toMatchObject({ stayIds: [], fit: "choose" });
    expect(read([more], [asked()])).toEqual(all);
  });
  it("tells two Rostams apart, and leaves two equal totals to the host", () => {
    const two = [asked({}, { paid: true }), asked({ guestId: "q", name: "Rostam" }, { paid: true }, mondays.slice(0, 2))];
    expect(read([], two)).toEqual(all);
    expect(read([], [two[0], asked({ guestId: "q", name: "Rostam" }, { paid: true })]).suggestion).toBeNull();
    // A fuller name on the request settles it.
    expect(read([], [two[0], asked({ guestId: "q", asked: "Rostam Dinyari" }, { paid: true })]).suggestion).toMatchObject({ guestId: "q", why: "request" });
  });
  it("needs both: not the total of a stranger, not the name with another total", () => {
    expect(read([], [asked({ name: "John Doe" }, { paid: true })]).suggestion).toBeNull();
    expect(read([], [asked({}, { paid: true }, mondays.slice(0, 5))]).suggestion).toBeNull();
  });
  it("does not take money twice for a request already paid", () => {
    expect(read([], [asked({ settled: true }, { paid: true })]).suggestion).toBeNull();
  });
  it("finds the request although the payer is remembered for a guest with nothing left to pay", () => {
    expect(read([], [asked({}, { paid: true })], [], mon, new Map([["rostam dinyari", "old"]]))).toEqual(all);
    expect(suggestFor(mon, [guest("r", "Rostam", [["1", "2027-02-08", 360]])], new Map([["rostam dinyari", "old"]]))).toMatchObject({ guestId: "r", why: "partly" });
    expect(suggestFor(mon, [ann], new Map([["rostam dinyari", "old"]]))).toBeNull();
  });
  it("names a request nobody has answered yet, instead of a stranger who owes the same", () => {
    expect(suggestFor(mon, [ann], none)).toMatchObject({ guestId: "b", why: "amount" });
    const r = read([ann], [asked({}, { open: true }), asked({ name: "John Doe" }, { open: true })]);
    expect(r.suggestion).toBeNull();
    expect(r.known.map((k) => [k.kind, k.name, k.start])).toEqual(mondays.map((d) => ["request", "Rostam", d]));
    // Nobody named Rostam anywhere: the amount is still worth offering.
    expect(read([ann], [asked({ name: "John Doe" }, { open: true })])).toMatchObject({ suggestion: { guestId: "b" }, known: [] });
  });
  it("finds the request of the guest somebody pays for", () => {
    expect(read([ann], [asked({}, { paid: true })], [], pay("Carla Diaz", 360), new Map([["carla diaz", "r"]]))).toEqual(all);
  });
});

// Host, 2026-12-27: "still waiting for me to tap on approve the payment of
// guest". "We don't need to wait. And the guest no need to wait."
describe("when a request's payment confirms itself", () => {
  const why = (gs: HeldGuest[], as: AskedFor[], p = mon, remembered = none, today = "2027-01-02") =>
    whyWaits(p, readPayment(p, gs, remembered, as, []).suggestion, gs, remembered, as, today);
  const kept = asked({}, { paid: true });
  const held = (stays: HeldGuest["stays"], name = "Rostam") => ({ ...guest("r", name, []), stays });
  const extra = (o: object = {}) => ({ id: "x", room: "Chill", start: "2027-01-04", nights: 1, owed: 60, ...o });
  const other = (name: string, dates = mondays.slice(0, 2)) => asked({ guestId: "q", name }, { paid: true }, dates);

  it("the name and the total are one request's, on hold or not", () => {
    expect(why([ann], [kept])).toBeNull();
    expect(why([ann, held([extra(), ...asked().stays])], [asked()])).toBeNull();
    // On file with a word of the host's own; the request has the full name.
    expect(why([held(asked().stays, "Rostam Chill")], [asked({ name: "Rostam Chill", asked: "Rostam Dinyari" })])).toBeNull();
    expect(why([], [asked({ name: "Rostam D" }, { paid: true })])).toBeNull();
    expect(why([ann], [kept], pay("Carla Diaz", 360), new Map([["carla diaz", "r"]]))).toBeNull();
  });
  it("the total settles which of two it is, but not between two who owe the same", () => {
    expect(why([], [kept, other("Rostam")])).toBeNull();
    expect(why([], [kept, other("Rostam D")])).toBeNull();
    expect(why([], [kept, other("Rostam", mondays)])).toBe("two");
    expect(why([guest("q", "Rostam Dinyari", [["9", "2027-01-10", 75]])], [kept])).toBe("two"); // his full name is somebody else
    expect(why([], [asked({ asked: "Rostam Dinyari" }, { paid: true }), other("Rostam")])).toBeNull();
    // One on hold and one on a request, both owing it.
    expect(why([guest("a", "Rostam", [["1", "2026-12-28", 360]])], [kept])).toBe("two");
  });
  it("not when who paid is not clear", () => {
    // Told before that this payer pays for another guest.
    expect(why([], [kept], mon, new Map([["rostam dinyari", "old"]]))).toBe("who");
    expect(why([], [asked({ name: "Rostam Chill" }, { paid: true })])).toBe("who"); // another last name
    expect(why([ann], [])).toBe("who"); // the amount alone
  });
  it("not with another total, nor twice", () => {
    expect(why([], [kept], pay("Rostam Dinyari", 355))).toBe("stays");
    expect(why([], [asked({ settled: true }, { paid: true })])).toBe("stays");
  });
  it("not when other stays on hold may be what they paid for", () => {
    expect(why([held([extra({ owed: 200 })])], [kept])).toBeNull();
    expect(why([held([extra(), ...asked().stays])], [asked()], pay("Rostam Dinyari", 360, "Jan 4"))).toBe("stays");
  });
  it("not for stays without a hold that are all over", () => {
    expect(why([], [kept], mon, none, "2027-03-20")).toBeNull();
    expect(why([], [kept], mon, none, "2027-04-01")).toBe("over");
    expect(why([held([extra(), ...asked().stays])], [asked()], mon, none, "2027-04-01")).toBeNull();
  });
  it("finds the one unanswered request it pays for", () => {
    const open = asked({}, { open: true });
    const find = (as: AskedFor[], answers: AskedFor[], p = mon) => answerFor(p, [...as, ...answers], answers, [ann], none);
    expect(find([], [open])).toBe(open);
    expect(find([], [open, asked({ guestId: "q", name: "Rostam" }, { open: true })])).toBeNull();
    expect(find([kept], [open])).toBeNull(); // an accepted one of the same total
    expect(find([], [open], pay("Rostam Dinyari", 300))).toBeNull();
    expect(find([], [open], pay("John Doe", 360))).toBeNull();
    expect(find([], [asked({ name: "Rostam Chill" }, { open: true })])).toBeNull();
  });
});

describe("a payer TiMag half knows", () => {
  const rostam = (name: string, owed = 360) => guest("r", name, [["1", "2026-12-28", owed]]);
  it("picks a guest on file by first name, by an initial, or with a word of the host's", () => {
    expect(read([rostam("Rostam"), ann])).toMatchObject({ suggestion: { guestId: "r", why: "first-name", stayIds: ["1"], fit: "exact" }, known: [] });
    for (const name of ["Rostam D", "Rostam Chill"])
      expect(read([rostam(name), ann]).suggestion).toMatchObject({ guestId: "r", why: "partly", stayIds: ["1"], fit: "exact" });
  });
  it("knows a guest by the alias too", () => {
    expect(suggestFor(mon, [{ ...rostam("Ross"), alias: "Rostam Dinyari" }, ann], none)).toMatchObject({ guestId: "r", why: "name" });
  });
  it("ticks no stay when only the first name fits and the total does not", () => {
    expect(read([rostam("Rostam Chill", 200)]).suggestion).toEqual({ guestId: "r", why: "partly", stayIds: [], fit: "choose" });
    // An initial that disagrees is another person: whoever owes the total goes first.
    expect(read([rostam("Rostam K", 200), ann]).suggestion).toMatchObject({ guestId: "b", why: "amount" });
  });
  const waits = (gs: HeldGuest[], p = mon) => whyWaits(p, suggestFor(p, gs, none), gs, none, [], "2026-12-27");
  it("tells two guests of one name apart by the exact total", () => {
    const two = [guest("a", "Rostam", [["1", "2026-12-28", 360]]), guest("c", "Rostam", [["3", "2026-12-30", 75]])];
    expect(suggestFor(mon, two, none)).toMatchObject({ guestId: "a", why: "partly", stayIds: ["1"] });
    expect(waits(two)).toBeNull();
    // A few dollars off no longer says which.
    expect(waits(two, pay("Rostam Dinyari", 355))).toBe("two");
    // Both owe the same: the host says which.
    const same = [guest("a", "Rostam", [["1", "2026-12-28", 360]]), guest("c", "Rostam D", [["3", "2026-12-30", 360]])];
    expect(suggestFor(mon, same, none)).toBeNull();
    expect(waits(same)).toBe("two");
  });
  it("takes a name and an initial with the exact total, and never another last name", () => {
    expect(waits([rostam("Rostam D")])).toBeNull();
    expect(waits([rostam("Rostam D", 355)])).toBe("who");
    expect(waits([rostam("Rostam Chill")])).toBe("who");
  });
  it("names a stay already marked paid only when no request is open", () => {
    const paid: KnownStay = { kind: "paid", guestId: "r", name: "Rostam", room: "Chill", start: "2026-12-16", nights: 1, total: 60 };
    expect(read([], [], [paid]).known).toEqual([paid]);
    expect(read([], [asked({}, { open: true })], [paid]).known.every((k) => k.kind === "request")).toBe(true);
  });
});

describe("money the host already marked received", () => {
  const marked = [{ guestId: "r", name: "Rostam", amount: 360 }];
  it("is known by the name and about the amount, or by a payer told before", () => {
    expect(markedFor({ payer: "Rostam Dinyari", amount: 360 }, marked, new Map())?.guestId).toBe("r");
    expect(markedFor({ payer: "Rostam Dinyari", amount: 355 }, marked, new Map())?.guestId).toBe("r");
    expect(markedFor({ payer: "Rostam Dinyari", amount: 300 }, marked, new Map())).toBeNull();
    expect(markedFor({ payer: "Carla Diaz", amount: 360 }, marked, new Map())).toBeNull();
    expect(markedFor({ payer: "Carla Diaz", amount: 360 }, marked, new Map([["carla diaz", "r"]]))?.guestId).toBe("r");
  });
});
