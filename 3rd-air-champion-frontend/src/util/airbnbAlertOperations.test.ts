import { describe, expect, it } from "vitest";
import { AirbnbAlertRow, alertsToHandle, missingFromStay } from "./airbnbAlertOperations";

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
});
