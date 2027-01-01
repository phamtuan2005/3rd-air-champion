import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PayPopup from "../components/tibook/PayPopup";
import ReservedHoldsPopup from "../components/tibook/ReservedHoldsPopup";
import { TiBookLanguageProvider } from "../contexts/TiBookLanguageContext";
import { TiBookThemeProvider } from "../contexts/TiBookThemeContext";
import { canPay, cleanVenmoUsername, payLines, payNote, payPageUrl, venmoPayUrl } from "./payWays";

const URL_ = "https://booktthouse.com/book?pay";
const ALL = { zellePhone: "4085550100", zelleName: "Anh-Tuan Pham", venmoUsername: "TT-House", venmoQr: "/uploads/rooms/venmo/qr-1.png" };

describe("the ways to pay, in a text", () => {
  it("names Zelle and Venmo, with the link that shows the QR code", () => {
    expect(payLines(ALL, URL_)).toBe(
      ["Two ways to pay:", "* Zelle to (408) 555-0100 (Anh-Tuan Pham)", `* Venmo to @TT-House, QR code here: ${URL_}`].join("\n"),
    );
    expect(payLines({ ...ALL, venmoUsername: "" }, URL_)).toContain(`* Venmo, QR code here: ${URL_}`);
  });

  // A guest sent looking for a code that is not there writes to ask, which is
  // the text this was meant to save.
  it("never promises a Venmo or a QR code the host has not set up", () => {
    expect(payLines({ zellePhone: "4085550100" }, URL_)).toBe("How to pay:\n* Zelle to (408) 555-0100");
    expect(payLines({ ...ALL, venmoQr: "" }, URL_)).not.toContain("QR");
    expect(payLines({}, URL_)).toBe("");
    expect(canPay({})).toBe(false);
    expect(canPay(null)).toBe(false);
  });

  it("opens TiBook on the ways to pay", () => {
    expect(payPageUrl("https://booktthouse.com/")).toBe(URL_);
  });
});

describe("the host's Venmo name", () => {
  it("is read however it is pasted", () => {
    for (const typed of ["TT-House", "@TT-House", " @TT-House ", "venmo.com/TT-House", "https://venmo.com/u/TT-House", "https://www.venmo.com/TT-House?txn=pay"])
      expect(cleanVenmoUsername(typed)).toBe("TT-House");
  });

  it("is nothing rather than a guess", () => {
    for (const typed of ["", "TT House", "tt@example.com", "https://venmo.com/code?user_id=123", "https://evil.example/TT-House", "venmo.com.evil.example/TT-House"])
      expect(cleanVenmoUsername(typed)).toBe("");
  });
});

describe("what goes with the payment", () => {
  it("writes the check-in dates the way TiMag reads them", () => {
    expect(payNote(["2027-01-10"])).toBe("TT House Jan 10");
    expect(payNote(["2027-02-02T00:00:00.000Z", "2027-01-10", "2027-01-10"])).toBe("TT House Jan 10, Feb 2");
  });

  it("leaves a long run of dates out", () => {
    expect(payNote(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"])).toBe("TT House");
  });

  it("fills in Venmo with the amount and a note without plus signs", () => {
    expect(venmoPayUrl("TT-House", 145, "TT House Jan 10")).toBe("https://venmo.com/TT-House?txn=pay&amount=145.00&note=TT%20House%20Jan%2010");
    expect(venmoPayUrl("TT-House", null, "TT House")).not.toContain("amount");
  });
});

describe("TiBook's Pay button", () => {
  const show = (el: ReturnType<typeof createElement>) =>
    renderToString(createElement(TiBookLanguageProvider, null, createElement(TiBookThemeProvider, null, el))).replace(/<!-- -->/g, "");
  const pay = (ways: Parameters<typeof PayPopup>[0]["ways"], total: number | null = 145) =>
    show(createElement(PayPopup, { ways, total, checkIns: ["2027-01-10"], hostName: "Anh-Tuan Pham", onClose: () => {} }));

  it("shows Zelle and Venmo at once, with the amount", () => {
    const html = pay(ALL);
    for (const words of ["Pay $145", "Zelle", "(408) 555-0100", "Venmo", "@TT-House", "Open Venmo", "/uploads/rooms/venmo/qr-1.png", "TT House Jan 10"]) expect(html).toContain(words);
  });

  it("shows only what is set up, and still opens without an amount", () => {
    const html = pay({ zellePhone: "4085550100" }, null);
    expect(html).toContain("(408) 555-0100");
    expect(html).not.toContain("Venmo");
    expect(html).not.toContain("$");
  });

  const hold = { roomName: "King", checkIn: new Date(2027, 0, 10), checkOut: new Date(2027, 0, 12), nights: 2, nightly: 80 };
  const held = (more: object, nightly = 80) =>
    show(createElement(ReservedHoldsPopup, { holds: [{ ...hold, nightly }], hostName: "Anh-Tuan Pham", hostPhone: "4085550100", onClose: () => {}, ...more }));

  it("is on the held bookings, at the total the server asks for", () => {
    const html = held({ onPay: () => {}, toPay: 140, credit: 20 });
    expect(html).toContain(">Pay</button>");
    expect(html).toContain("$140");
    expect(html).toContain("−$20");
  });

  // $205 over three nights: no whole rate, and the stay still adds up to it.
  it("lists a stay at exactly what it was booked for", () => {
    const html = show(createElement(ReservedHoldsPopup, { holds: [{ ...hold, nights: 3, nightly: 205 / 3 }], toPay: 205, onClose: () => {} }));
    expect(html.match(/\$205</g)).toHaveLength(2);
  });

  it("is not shown to family on $0, nor where there is no way to pay", () => {
    expect(held({ onPay: () => {} }, 0)).not.toContain(">Pay</button>");
    expect(held({})).not.toContain(">Pay</button>");
    expect(held({})).toContain("Message Anh-Tuan to pay");
  });
});
