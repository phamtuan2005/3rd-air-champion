import { parsePaymentText, paymentDedupeKey } from "../paymentText";
import { HeldGuest, confirmsItself, datesInNote, nameFit, suggestFor } from "../paymentMatch";

describe("reading the bank's text", () => {
  it("reads the two wordings Bank of America sends", () => {
    expect(parsePaymentText("BofA: Jane Roe sent you $75.00. STOP to end account texts")).toEqual({ payer: "Jane Roe", amount: 75, note: "" });
    expect(parsePaymentText('BofA: John Doe sent you $35.00 for "JAN 10 TT\nHOUSE". STOP to end account texts')).toEqual({
      payer: "John Doe",
      amount: 35,
      note: "JAN 10 TT HOUSE",
    });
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
    return confirmsItself(p, suggestFor(p, list, remembered), list);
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
    expect(confirmsItself(pay("Jane Roe", 150), null, gs)).toBe(false);
  });
});
