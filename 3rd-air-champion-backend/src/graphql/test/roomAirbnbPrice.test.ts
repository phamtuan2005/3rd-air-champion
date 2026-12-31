import { roomResolvers } from "../resolvers/room";
import Room from "../../model/roomSchema";
import { createMockHost } from "../../model/test/util/mockHost";

// The price AirBnB shows, typed in TiMag's Rates about once a day, sets the
// room's own rate less AirBnB's 15% (host, 2026-12-31: "Becsause AirBnB charge
// me 15% for hsoting fee"). Everything a new guest is charged reads that rate,
// so a wrong number here is a wrong price on TiBook and in the booking.

const updateRoom = (args: any) => (roomResolvers.Mutation.updateRoom as any)(null, args);

const makeRoom = async (email: string, price = 70) => {
  const host: any = await createMockHost(email);
  return await new Room({ host: host._id, name: "Example", price }).save();
};

describe("a room's AirBnB price", () => {
  it("sets the room's rate 15% under it, to the whole dollar, and says when", async () => {
    const room: any = await makeRoom("airbnb-price-set@example.com");
    const before = Date.now();
    const updated: any = await updateRoom({ _id: String(room._id), airbnbPrice: 88 });
    expect(updated.airbnbPrice).toBe(88);
    expect(updated.price).toBe(75); // 88 × 0.85 = 74.80
    expect(new Date(updated.airbnbPriceAt).getTime()).toBeGreaterThanOrEqual(before);
    expect(roomResolvers.Room.airbnbPriceAt(updated)).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("wins over a rate sent with it", async () => {
    const room: any = await makeRoom("airbnb-price-wins@example.com");
    const updated: any = await updateRoom({ _id: String(room._id), price: 50, airbnbPrice: 100 });
    expect(updated.price).toBe(85);
  });

  it("leaves the rate where it was when cleared", async () => {
    const room: any = await makeRoom("airbnb-price-clear@example.com");
    await updateRoom({ _id: String(room._id), airbnbPrice: 100 });
    const cleared: any = await updateRoom({ _id: String(room._id), airbnbPrice: null });
    expect(cleared.airbnbPrice).toBeNull();
    expect(cleared.airbnbPriceAt).toBeNull();
    expect(cleared.price).toBe(85);
  });

  it("changes nothing when it is not sent", async () => {
    const room: any = await makeRoom("airbnb-price-absent@example.com", 64);
    const updated: any = await updateRoom({ _id: String(room._id), name: "Renamed" });
    expect(updated.price).toBe(64);
    expect(updated.airbnbPrice).toBeNull();
  });

  it.each([0, -5, 2001, NaN])("refuses %p and keeps the rate", async (bad) => {
    const room: any = await makeRoom(`airbnb-price-bad-${String(bad)}@example.com`, 66);
    await expect(updateRoom({ _id: String(room._id), airbnbPrice: bad })).rejects.toThrow();
    const fresh: any = await Room.findById(room._id).lean();
    expect(fresh.price).toBe(66);
    expect(fresh.airbnbPrice ?? null).toBeNull();
  });
});

// A pasted AirBnB range is two prices (host, 2026-12-31: "Monday, Tue, Wed,
// Thurs peak, Friday, Sat, Sun low"): the low end is the room's rate, Fri–Sun,
// the high end its rate on Mon–Thu nights.
describe("a room's AirBnB range", () => {
  it("sets the quiet rate from the low end and the busy-night rate from the high end", async () => {
    const room: any = await makeRoom("airbnb-range-set@example.com");
    const updated: any = await updateRoom({ _id: String(room._id), airbnbPrice: 99, airbnbPeakPrice: 106 });
    expect(updated.airbnbPrice).toBe(99);
    expect(updated.airbnbPeakPrice).toBe(106);
    expect(updated.price).toBe(84); // 99 × 0.85 = 84.15
    expect(updated.peakPrice).toBe(90); // 106 × 0.85 = 90.10
  });

  it("reads the two prices either way round", async () => {
    const room: any = await makeRoom("airbnb-range-swap@example.com");
    const updated: any = await updateRoom({ _id: String(room._id), airbnbPrice: 106, airbnbPeakPrice: 99 });
    expect(updated.price).toBe(84);
    expect(updated.peakPrice).toBe(90);
  });

  it("drops the busy-night rate for one price, a cleared price, or a rate set by hand", async () => {
    const room: any = await makeRoom("airbnb-range-drop@example.com");
    const id = String(room._id);
    await updateRoom({ _id: id, airbnbPrice: 99, airbnbPeakPrice: 106 });
    expect(((await updateRoom({ _id: id, airbnbPrice: 100 })) as any).peakPrice).toBeNull();
    await updateRoom({ _id: id, airbnbPrice: 99, airbnbPeakPrice: 106 });
    expect(((await updateRoom({ _id: id, airbnbPrice: null })) as any).peakPrice).toBeNull();
    await updateRoom({ _id: id, airbnbPrice: 99, airbnbPeakPrice: 106 });
    const byHand: any = await updateRoom({ _id: id, price: 70 });
    expect(byHand.price).toBe(70);
    expect(byHand.peakPrice).toBeNull();
  });

  it("refuses a high end that is not a price", async () => {
    const room: any = await makeRoom("airbnb-range-bad@example.com", 66);
    await expect(updateRoom({ _id: String(room._id), airbnbPrice: 99, airbnbPeakPrice: 5000 })).rejects.toThrow();
    const fresh: any = await Room.findById(room._id).lean();
    expect(fresh.price).toBe(66);
  });
});
