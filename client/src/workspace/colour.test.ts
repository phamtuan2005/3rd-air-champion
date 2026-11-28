import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, readHex, wheelPoint } from "./colour";

describe("the colour wheel's arithmetic", () => {
  it("turns the wheel's corners into the colours they show", () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe("#ff0000");
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe("#00ff00");
    expect(hsvToHex({ h: 240, s: 1, v: 1 })).toBe("#0000ff");
    expect(hsvToHex({ h: 200, s: 0, v: 1 })).toBe("#ffffff"); // the centre
    expect(hsvToHex({ h: 200, s: 1, v: 0 })).toBe("#000000"); // brightness down
  });

  // A typed hex code opens the wheel where that colour is, and choosing it
  // again must give back the code that was typed, not a near neighbour.
  it("goes from hex to the wheel and back without drifting", () => {
    for (const hex of ["#1a56db", "#f5c400", "#8d5524", "#7a7a75", "#000000", "#ffffff"] as const) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });

  it("puts red at the top and goes round clockwise", () => {
    expect(wheelPoint(0, -1)).toEqual({ h: 0, s: 1 });
    expect(wheelPoint(1, 0).h).toBeCloseTo(90);
    expect(wheelPoint(0, 1).h).toBeCloseTo(180);
    expect(wheelPoint(-1, 0).h).toBeCloseTo(270);
  });

  it("holds at the rim when a drag overshoots it", () => {
    expect(wheelPoint(3, 0).s).toBe(1);
    expect(wheelPoint(0, 0).s).toBe(0);
  });
});

describe("reading a typed hex code", () => {
  it("takes the shapes people copy colours in", () => {
    expect(readHex("#1A56DB")).toBe("#1a56db");
    expect(readHex("1a56db")).toBe("#1a56db");
    expect(readHex("  #1a56db ")).toBe("#1a56db");
    expect(readHex("#f80")).toBe("#ff8800");
  });

  it("waits while it is not a colour yet", () => {
    expect(readHex("")).toBeNull();
    expect(readHex("#1a56d")).toBeNull();
    expect(readHex("#1a56dbff")).toBeNull();
    expect(readHex("red")).toBeNull();
    expect(readHex("#gg0000")).toBeNull();
  });
});
