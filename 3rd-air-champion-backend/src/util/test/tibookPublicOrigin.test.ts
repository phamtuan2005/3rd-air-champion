import { isTibookOrigin } from "../tibookPublicOrigin";

// CORS lets TiBook's own address through from the code, so a moved address
// can't leave guests' bookings refused for want of an .env line.
describe("isTibookOrigin", () => {
  afterEach(() => {
    delete process.env.TIBOOK_PUBLIC_ORIGIN;
  });

  it("accepts the address and its www. name", () => {
    process.env.TIBOOK_PUBLIC_ORIGIN = "https://booktthouse.com";
    expect(isTibookOrigin("https://booktthouse.com")).toBe(true);
    expect(isTibookOrigin("https://www.booktthouse.com")).toBe(true);
  });

  it("refuses look-alikes, other schemes and nonsense", () => {
    process.env.TIBOOK_PUBLIC_ORIGIN = "https://booktthouse.com";
    for (const o of [
      "http://booktthouse.com",
      "https://booktthouse.com.evil.test",
      "https://evilbooktthouse.com",
      "https://sub.booktthouse.com",
      "https://booktthouse.com:8443",
      "null",
      "",
    ]) {
      expect(isTibookOrigin(o)).toBe(false);
    }
  });
});
