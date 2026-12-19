import { describe, expect, it } from "vitest";
import { appNeedsId, messagingAppLink, messagingAppLabel } from "./messagingApps";

// Host, 2026-12-19: a text to an international guest often never arrives, so
// TiMag offers the confirmation in the guest's chat app. A wrong link opens a
// chat with a stranger, or with nobody, and the guest still hears nothing.
describe("messagingAppLink", () => {
  it("opens WhatsApp at the guest's number with the message filled in", () => {
    expect(messagingAppLink("whatsapp", "+49 151 12345678", "", "Hi Lan, see you!")).toBe(
      "https://wa.me/4915112345678?text=Hi%20Lan%2C%20see%20you!",
    );
  });

  it("puts a stored US number's 1 back, since phones are kept without it", () => {
    expect(messagingAppLink("whatsapp", "(408) 555-0101", "", "")).toBe("https://wa.me/14085550101");
  });

  it("opens Zalo at a Vietnamese number in its home form", () => {
    expect(messagingAppLink("zalo", "+84 90 123 4567", "", "ignored")).toBe("https://zalo.me/0901234567");
    expect(messagingAppLink("zalo", "0901234567", "", "")).toBe("https://zalo.me/0901234567");
  });

  it("opens Messenger at the username the guest gave", () => {
    expect(messagingAppLink("messenger", "4085550101", "@lan.pham", "x")).toBe("https://m.me/lan.pham");
    expect(messagingAppLink("messenger", "4085550101", "", "x")).toBe("");
  });

  it("has no link for WeChat: the host adds the guest by their ID", () => {
    expect(messagingAppLink("wechat", "+86 138 1234 5678", "lan88", "x")).toBe("");
    expect(appNeedsId("wechat")).toBe(true);
    expect(appNeedsId("zalo")).toBe(false);
  });

  it("names only the apps the form offers", () => {
    expect(messagingAppLabel("zalo")).toBe("Zalo");
    expect(messagingAppLabel("")).toBe("");
    expect(messagingAppLabel("telegram")).toBe("");
  });
});
