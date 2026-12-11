import { describe, expect, it } from "vitest";
import { othersInRoomOn } from "./cleaningTasks";
import { dayType } from "./types/dayType";
import { bookingType } from "./types/bookingType";

// A second stay in the same room on the same night is hidden on the calendar
// and, for reminders, means the door code could go to a leftover booking
// (the intern's test guest "Mos" in Cute, Dec 11 2026).

const NIGHT = "2026-12-11";
const stay = (id: string, roomId: string, guest: string) =>
  ({ id, room: { id: roomId, name: roomId }, guest: { id: guest, name: guest } }) as unknown as bookingType;
const map = (bookings: bookingType[]) =>
  new Map<string, dayType>([[NIGHT, { bookings, blockedRooms: [], isBlocked: false } as unknown as dayType]]);

describe("othersInRoomOn", () => {
  it("finds the other stay in the same room that night", () => {
    const mos = stay("1", "Cute", "Mos");
    const alberto = stay("2", "Cute", "Alberto");
    const m = map([mos, alberto, stay("3", "Cozy", "Florence")]);
    expect(othersInRoomOn(m, NIGHT, mos)).toEqual([alberto]);
    expect(othersInRoomOn(m, NIGHT, alberto)).toEqual([mos]);
  });

  it("finds nothing for a room with one stay, or a night with no record", () => {
    const f = stay("3", "Cozy", "Florence");
    expect(othersInRoomOn(map([f, stay("2", "Cute", "Alberto")]), NIGHT, f)).toEqual([]);
    expect(othersInRoomOn(new Map(), NIGHT, f)).toEqual([]);
  });

  it("does not count the same booking twice when it arrives as a copy", () => {
    const f = stay("3", "Cozy", "Florence");
    expect(othersInRoomOn(map([{ ...f } as bookingType]), NIGHT, f)).toEqual([]);
  });
});
