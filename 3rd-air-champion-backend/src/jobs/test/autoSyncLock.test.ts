import Host from "../../model/hostSchema";
import { createMockHost } from "../../model/test/util/mockHost";

// Two syncs of one house at once could each book the same new night
// (2026-12-23, when a text from AirBnB started syncing too).
let release: () => void = () => {};
let started = 0;
jest.mock("../airbnbSync", () => ({
  runAirbnbSync: jest.fn(async () => {
    started += 1;
    await new Promise<void>((r) => (release = r));
    return { changes: { added: 0, removed: 0, addedKeys: [] } };
  }),
}));
jest.mock("../../model/roomSchema", () => ({
  __esModule: true,
  default: { find: () => ({ select: () => ({ lean: async () => [{ _id: "64b000000000000000000009" }] }) }) },
}));

import { syncHostById } from "../autoSync";

it("runs one sync per house at a time", async () => {
  const host: any = await createMockHost(`lock-${Date.now()}@example.com`);
  await Host.updateOne(
    { _id: host._id },
    { $set: { airbnbGuestId: host._id, calendar: host._id, airbnbsync: [{ room: "64b000000000000000000009", link: "https://example.com/a.ics" }] } },
  );
  const first = syncHostById(String(host._id));
  while (started === 0) await new Promise((r) => setTimeout(r, 5));
  expect(await syncHostById(String(host._id))).toBe(false);
  release();
  expect(await first).toBe(true);
  expect(started).toBe(1);
});
