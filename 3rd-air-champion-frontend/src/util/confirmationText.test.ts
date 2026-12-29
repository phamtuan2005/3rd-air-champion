import { describe, expect, it } from "vitest";
import { confirmationForBookings, monthsOf } from "./confirmationText";

// The confirmation as the server writes it, with no browser around: the dates
// are read off the stored yyyy-MM-dd itself, never through a time zone, so a
// server in UTC and the host's browser in California name the same days.
describe("the booking confirmation, outside the browser", () => {
  const now = new Date(2026, 11, 17);

  it("names the nights from the stored day and adds the year only when it differs", () => {
    const text = confirmationForBookings(
      "Lan",
      [{ startDate: "2026-12-31", duration: 2, roomName: "King", pricePerNight: 80 }],
      { now, lead: "Your bookings", sender: "Anh-Tuan Pham" },
    );
    expect(text).toContain("Your bookings for December are now as follows:");
    expect(text).toContain("* Thu to Sat morning, Dec 31 - Jan 2, 2027 morning, 2 nights, King, $80 * 2 = $160");
    expect(text).toContain("To pay = $160");
    expect(text.trimEnd().endsWith('TT House — "Your comfort. Our mission." is our promise to you.')).toBe(true);
    expect(text).toContain("Best,\nAnh-Tuan");
  });

  it("puts a deal and a loyalty discount where TiMag does", () => {
    const text = confirmationForBookings(
      "Mai",
      [
        {
          startDate: "2026-12-18T00:00:00.000Z",
          duration: 3,
          roomName: "Queen",
          pricePerNight: 60,
          fees: [
            { label: "Last-minute deal", amount: -5 },
            { label: "Loyalty discount", amount: -10 },
          ],
        },
      ],
      { now, creditUsed: 20, cancellationFullRefundDays: 7, cancellationHalfRefundDays: 3 },
    );
    expect(text).toContain("* Last-minute deal: -$5");
    expect(text).toContain("Total price = $175");
    expect(text).toContain("Loyalty discount = -$10");
    expect(text).toContain("Your credit = -$20");
    expect(text).toContain("To pay = $145");
  });

  // Host, 2026-12-29: "proactive give the guest the info about the payment method".
  describe("how to pay", () => {
    const pay = { zellePhone: "4085550100", zelleName: "Anh-Tuan Pham", venmoUsername: "TT-House", venmoQr: "/uploads/rooms/venmo/qr.png", url: "https://booktthouse.com/book?pay" };
    const stay = [{ startDate: "2027-01-10", duration: 2, roomName: "King", pricePerNight: 80 }];

    it("comes right under what is owed, before the cancellation terms", () => {
      const text = confirmationForBookings("Lan", stay, { now, pay, cancellationFullRefundDays: 7, cancellationHalfRefundDays: 3 });
      expect(text).toContain(
        "To pay = $160\n\nTwo ways to pay:\n* Zelle to (408) 555-0100 (Anh-Tuan Pham)\n* Venmo to @TT-House, QR code here: https://booktthouse.com/book?pay\n\n",
      );
      expect(text.indexOf("Two ways to pay")).toBeLessThan(text.indexOf("Full refund"));
    });

    it("is left out once it is paid, and for family on $0", () => {
      expect(confirmationForBookings("Lan", stay, { now, pay, totalPaidAmount: 160 })).not.toContain("ways to pay");
      expect(confirmationForBookings("Lan", [{ ...stay[0], pricePerNight: 0 }], { now, pay })).not.toContain("ways to pay");
    });
  });

  it("lists each month once, in order", () => {
    expect(monthsOf(["2027-01-03", "2026-12-20", "2026-12-28"]).map((d) => [d.getFullYear(), d.getMonth()])).toEqual([
      [2026, 11],
      [2027, 0],
    ]);
  });
});
