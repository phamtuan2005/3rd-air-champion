import { describe, expect, it } from "vitest";
import { AirbnbAlertRow, alertCards, alertsToHandle, feeInWords, feeTyped, missingFromStay } from "./airbnbAlertOperations";

const stay = { room: "r1", startDate: "2026-12-24", nights: 1, guest: "Sam", guests: 1 };

describe("adding a stay from an AirBnB alert", () => {
  it("asks for what the alert did not say, and nothing else", () => {
    expect(missingFromStay(stay)).toBe("");
    expect(missingFromStay({ ...stay, room: "" })).toBe("Pick the room.");
    expect(missingFromStay({ ...stay, startDate: "" })).toBe("Pick the check-in day.");
    expect(missingFromStay({ ...stay, nights: 0 })).toBe("Say how many nights.");
    // No name is no reason to leave a booked night looking free.
    expect(missingFromStay({ ...stay, guest: "" })).toBe("");
  });

  it("counts only what waits for the host", () => {
    const alerts = (["checking", "open", "adding", "done"] as const).map((state) => ({ id: state, state }) as AirbnbAlertRow);
    expect(alertsToHandle({ alerts, rooms: [] }).map((a) => a.id)).toEqual(["open"]);
  });

  it("shows a stay that can be added while it is still being checked", () => {
    const checking = { id: "c", state: "checking", canAdd: true } as AirbnbAlertRow;
    expect(alertsToHandle({ alerts: [checking], rooms: [] })).toEqual([checking]);
  });

  it("shows a stay TiMag put in as a card, without counting it as work", () => {
    const entered = { id: "e", state: "checking", canAdd: false, canFree: true } as AirbnbAlertRow;
    const list = { alerts: [entered], rooms: [] };
    expect(alertCards(list)).toEqual([entered]);
    expect(alertsToHandle(list)).toEqual([]);
  });
});

describe("what AirBnB paid for a cancellation", () => {
  it("keeps the cents, and reads an amount copied off AirBnB's page", () => {
    expect(feeTyped("73.51")).toBe(73.51);
    expect(feeTyped("$1,204.50")).toBe(1204.5);
    expect(feeTyped(" 68 ")).toBe(68);
    expect(feeTyped("68.")).toBe(68);
  });

  it("can be nothing, and is not saved until it is an amount", () => {
    expect(feeTyped("0")).toBe(0);
    for (const text of ["", "abc", "-5", "7.351", "5 or 6"]) expect(feeTyped(text)).toBeNull();
  });

  it("says where the figure is from", () => {
    expect(feeInWords({ fee: 147.02, payout: 147.02 })).toContain("$147.02 was added to your profit. It is the stay's payout");
    expect(feeInWords({ fee: 73.5, payout: 147.02 })).toBe("$73.50 counts in your profit for this.");
    expect(feeInWords({ fee: 0, payout: 147.02 })).toBe("No fee counts in your profit for this.");
    expect(feeInWords({ fee: 0, payout: 0 })).toContain("TiMag has no payout");
  });

  it("is a note to read, not work waiting", () => {
    const note = { id: "n", state: "done", hasFee: true } as AirbnbAlertRow;
    expect(alertCards({ alerts: [note], rooms: [] })).toEqual([note]);
    expect(alertsToHandle({ alerts: [note], rooms: [] })).toEqual([]);
  });
});
