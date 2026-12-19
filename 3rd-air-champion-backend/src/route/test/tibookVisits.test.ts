import express from "express";
import request from "supertest";
import mongoose from "mongoose";
import tibookVisitRoute from "../tibookVisitRoute";
import tibookStatsRoute from "../tibookStatsRoute";
import TiBookVisit from "../../model/tibookVisitSchema";
import Guest from "../../model/guestSchema";
import { createMockHost } from "../../model/test/util/mockHost";

// TiBook's visitor numbers: guests write them, only the host reads them.
//
// The stats half is the one that matters most. TiBook signs in and holds a
// valid token, so "behind the JWT gate" alone would hand these to any guest who
// opened devtools. If a test in the second block fails, check who can now read
// the numbers before changing it.

// Stands in for authenticateToken, which has already verified the token by the
// time a real request reaches these routes.
const signedInAs = (user: Record<string, any> | null) => {
  const app = express();
  app.use(express.json());
  app.use("/tibook-visit", tibookVisitRoute);
  app.use((req, _res, next) => {
    if (user) (req as any).user = user;
    next();
  });
  app.use("/tibook-stats", tibookStatsRoute);
  return app;
};

const guestApp = signedInAs(null);

describe("recording that someone opened TiBook", () => {
  it("records one row per device per day, however often it opens", async () => {
    const host = String((await createMockHost("visits@example.com"))._id);
    const body = { host, visitorId: "3f0c9a1e-6b1d-4c1e-9d42-1b2f3c4d5e6f", timeZone: "Europe/Paris" };
    const post = () => request(guestApp).post("/tibook-visit").set("CloudFront-Viewer-Country", "FR").send(body);

    const first = await post();
    await post();
    await post();

    expect(first.status).toBe(204);
    const rows = await TiBookVisit.find({ host });
    expect(rows).toHaveLength(1);
    expect(rows[0].continent).toBe("Europe");
    expect(rows[0].day).toBe(new Date().toISOString().slice(0, 10));
  });

  // The host, 2026-11-15: "#hits is as important as #visitors". The row above
  // is still one visitor; what it did not keep was that they opened it three
  // times.
  it("counts every open as a hit, and the host reads the total", async () => {
    const host = String((await createMockHost("hits@example.com"))._id);
    const body = { host, visitorId: "hits-device-0001", timeZone: "" };
    const post = (extra: Record<string, unknown> = {}) =>
      request(guestApp).post("/tibook-visit").send({ ...body, ...extra });

    await post();
    await post();
    await post();
    // Linking a guest and keeping a long-open page fresh both call the same
    // route, and neither is somebody opening TiBook.
    await post({ hit: false });

    const res = await request(signedInAs({ hostId: host, role: "Host" })).get("/tibook-stats?tz=UTC");
    const all = res.body.spans.find((s: any) => s.key === "all");
    expect(all.visitors).toBe(1);
    expect(all.hits).toBe(3);
  });

  it("needs no login — the visitor is a guest", async () => {
    const host = String((await createMockHost("public@example.com"))._id);
    const res = await request(guestApp)
      .post("/tibook-visit")
      .send({ host, visitorId: "abcdefgh-1234", timeZone: "" });
    expect(res.status).toBe(204);
    expect((await TiBookVisit.findOne({ host }))!.continent).toBe("Unknown");
  });

  // The whole point of the header: a phone still set to California time, on a
  // connection in Vietnam, is counted in Asia.
  it("places the visit by the connection's country over the device's time zone", async () => {
    const host = String((await createMockHost("country@example.com"))._id);
    const res = await request(guestApp)
      .post("/tibook-visit")
      .set("CloudFront-Viewer-Country", "VN")
      .send({ host, visitorId: "traveller-0001", timeZone: "America/Los_Angeles" });

    expect(res.status).toBe(204);
    const row = (await TiBookVisit.findOne({ host }))!;
    expect(row.continent).toBe("Asia");
    expect(row.country).toBe("VN");
    expect(row.timeZone).toBe("America/Los_Angeles");
  });

  // The time zone used to stand in here. Dropped (host, 2026-11-03): the chart
  // is where visitors are, and a phone's zone is a setting, not a place — the
  // host's own week in Korea counted as North America. No country, no place.
  it("does not place a visit without a usable country, whatever the time zone says", async () => {
    const host = String((await createMockHost("no-country@example.com"))._id);
    await request(guestApp)
      .post("/tibook-visit")
      .send({ host, visitorId: "no-header-0001", timeZone: "Asia/Tokyo" });
    await request(guestApp)
      .post("/tibook-visit")
      .set("CloudFront-Viewer-Country", "not a country")
      .send({ host, visitorId: "bad-header-0001", timeZone: "Europe/Paris" });

    const rows = await TiBookVisit.find({ host }).sort({ visitorId: 1 });
    expect(rows.map((r) => [r.visitorId, r.continent, r.country])).toEqual([
      ["bad-header-0001", "Unknown", ""],
      ["no-header-0001", "Unknown", ""],
    ]);
  });

  // Anh-Tuan, 2026-12-18: TiBook answered on booktthouse.com, www. and the old
  // CloudFront address, every visit landed in one list, and nothing said which
  // address. The spec's acceptance test: one visit is counted once, with the
  // address it came in on.
  it("counts one visit once and records the address it came in on", async () => {
    const host = String((await createMockHost("site@example.com"))._id);
    const res = await request(guestApp)
      .post("/tibook-visit")
      .send({ host, visitorId: "site-device-0001", timeZone: "", site: "booktthouse.com" });

    expect(res.status).toBe(204);
    const rows = await TiBookVisit.find({ host });
    expect(rows).toHaveLength(1);
    expect(rows[0].site).toBe("booktthouse.com");
    expect(Object.fromEntries(rows[0].hitHours ?? new Map())).toEqual({
      [new Date().toISOString().slice(11, 13)]: 1,
    });

    const stats = await request(signedInAs({ hostId: host, role: "Host" })).get("/tibook-stats?tz=UTC");
    const all = stats.body.spans.find((s: any) => s.key === "all");
    expect(all.visitors).toBe(1);
    expect(all.hits).toBe(1);
  });

  // A TiBook from before the page sent its address still says it: the browser
  // puts an Origin on a POST. And a later call that names no address (an
  // older tab) does not blank the one already recorded today.
  it("falls back to the Origin header, and never blanks a known address", async () => {
    const host = String((await createMockHost("site-origin@example.com"))._id);
    const body = { host, visitorId: "site-device-0002", timeZone: "" };

    await request(guestApp)
      .post("/tibook-visit")
      .set("Origin", "https://d1f5i4gx320d8t.cloudfront.net")
      .send(body);
    expect((await TiBookVisit.findOne({ host }))!.site).toBe("d1f5i4gx320d8t.cloudfront.net");

    await request(guestApp).post("/tibook-visit").send({ ...body, hit: false });
    expect((await TiBookVisit.findOne({ host }))!.site).toBe("d1f5i4gx320d8t.cloudfront.net");
  });

  it("stores nothing for an address that is not a host name", async () => {
    const host = String((await createMockHost("site-junk@example.com"))._id);
    const res = await request(guestApp)
      .post("/tibook-visit")
      .send({ host, visitorId: "site-device-0003", timeZone: "", site: "<script>alert(1)</script>" });
    expect(res.status).toBe(204);
    expect((await TiBookVisit.findOne({ host }))!.site).toBe("");
  });

  it("refuses a made-up host or a visitor id that is not an id", async () => {
    const host = String((await createMockHost("refuse@example.com"))._id);
    const nobody = String(new mongoose.Types.ObjectId());

    expect((await request(guestApp).post("/tibook-visit").send({ host: nobody, visitorId: "abcdefgh-1234" })).status).toBe(404);
    expect((await request(guestApp).post("/tibook-visit").send({ host, visitorId: "<script>alert(1)</script>" })).status).toBe(400);
    expect((await request(guestApp).post("/tibook-visit").send({ host: "not-an-id", visitorId: "abcdefgh-1234" })).status).toBe(400);
    expect(await TiBookVisit.countDocuments()).toBe(0);
  });
});

describe("who can read the numbers", () => {
  const seed = async (host: string) => {
    await request(guestApp).post("/tibook-visit").set("CloudFront-Viewer-Country", "JP").send({ host, visitorId: "visitor-one-1", timeZone: "Asia/Tokyo" });
    await request(guestApp).post("/tibook-visit").set("CloudFront-Viewer-Country", "US").send({ host, visitorId: "visitor-two-2", timeZone: "America/Chicago" });
  };

  it("shows the host their own house's visitors", async () => {
    const host = String((await createMockHost("reader@example.com"))._id);
    await seed(host);

    const res = await request(signedInAs({ hostId: host, role: "Host" })).get("/tibook-stats");
    expect(res.status).toBe(200);
    const today = res.body.spans.find((s: any) => s.key === "today");
    expect(today.visitors).toBe(2);
    expect(today.continents.map((c: any) => c.continent).sort()).toEqual(["Asia", "North America"]);
  });

  it("lets a cohost read them too", async () => {
    const host = String((await createMockHost("cohost-reader@example.com"))._id);
    const res = await request(signedInAs({ hostId: host, cohostId: "c1", role: "Cohost" })).get("/tibook-stats");
    expect(res.status).toBe(200);
  });

  // The whole reason requireManager exists.
  it("refuses TiBook's own guest session, token and all", async () => {
    const host = String((await createMockHost("tibook-token@example.com"))._id);
    await seed(host);
    const res = await request(signedInAs({ hostId: host, role: "TiBook" })).get("/tibook-stats");
    expect(res.status).toBe(403);
    expect(res.body.spans).toBeUndefined();
  });

  it("refuses a request with no signed-in account", async () => {
    expect((await request(guestApp).get("/tibook-stats")).status).toBe(401);
  });

  // The house comes from the token. A hostId in the query is ignored, or any
  // signed-in account could read any other house by editing one field.
  it("reads only the house the token belongs to", async () => {
    const mine = String((await createMockHost("mine@example.com"))._id);
    const theirs = String((await createMockHost("theirs@example.com"))._id);
    await seed(theirs);

    const res = await request(signedInAs({ hostId: mine, role: "Host" })).get(`/tibook-stats?hostId=${theirs}`);
    expect(res.status).toBe(200);
    expect(res.body.spans.find((s: any) => s.key === "all").visitors).toBe(0);
  });
});

describe("tying a visit to a guest who agreed", () => {
  const post = (body: Record<string, any>) => request(guestApp).post("/tibook-visit").send(body);

  it("stores the number the way guest records store it", async () => {
    const host = String((await createMockHost("link@example.com"))._id);
    await post({ host, visitorId: "link-device-01", timeZone: "", guestPhone: "408-555-1234" });
    expect((await TiBookVisit.findOne({ host }))!.guestPhone).toBe("(408) 555-1234");
  });

  // Anonymous page loads send no guestPhone at all. If "absent" meant "clear",
  // every reload after a guest agreed would quietly undo the link.
  it("leaves an earlier link alone when a later look says nothing about the guest", async () => {
    const host = String((await createMockHost("keep-link@example.com"))._id);
    await post({ host, visitorId: "keep-device-01", timeZone: "", guestPhone: "4085551234" });
    await post({ host, visitorId: "keep-device-01", timeZone: "" });
    expect((await TiBookVisit.findOne({ host }))!.guestPhone).toBe("(408) 555-1234");
  });

  it("unlinks the visit when the guest says Not you", async () => {
    const host = String((await createMockHost("unlink@example.com"))._id);
    await post({ host, visitorId: "unlink-device-1", timeZone: "", guestPhone: "4085551234" });
    await post({ host, visitorId: "unlink-device-1", timeZone: "", guestPhone: "" });
    expect((await TiBookVisit.findOne({ host }))!.guestPhone).toBe("");
  });

  it("still counts the visit when the number does not parse", async () => {
    const host = String((await createMockHost("bad-number@example.com"))._id);
    const res = await post({ host, visitorId: "bad-number-dev1", timeZone: "", guestPhone: "hello" });
    expect(res.status).toBe(204);
    const row = await TiBookVisit.findOne({ host });
    expect(row).not.toBeNull();
    expect(row!.guestPhone).toBe("");
  });
});

describe("naming the guests who visited", () => {
  it("names a guest from the house's own records", async () => {
    const host = String((await createMockHost("names@example.com"))._id);
    await new Guest({ name: "Mai", phone: "408-555-1234", host }).save();
    await request(guestApp)
      .post("/tibook-visit")
      .send({ host, visitorId: "names-device-01", timeZone: "", guestPhone: "4085551234" });

    // The reader asks in UTC here so the day below can be written without a
    // time zone library. Days are the READER's since 2026-11-14 -- this test
    // failed every evening in California when the route was first changed,
    // which is the bug itself: UTC had already moved on to tomorrow.
    const res = await request(signedInAs({ hostId: host, role: "Host" })).get("/tibook-stats?tz=UTC");
    const all = res.body.spans.find((s: any) => s.key === "all");
    expect(all.guests).toEqual([
      { phone: "(408) 555-1234", days: 1, lastDay: new Date().toISOString().slice(0, 10), name: "Mai" },
    ]);
  });

  // The lookup is scoped by the token's house. Unscoped, one house would see
  // the name another house keeps for the same number.
  it("does not borrow a name from another house's guest records", async () => {
    const mine = String((await createMockHost("names-mine@example.com"))._id);
    const theirs = String((await createMockHost("names-theirs@example.com"))._id);
    await new Guest({ name: "Someone Else", phone: "650-555-0001", host: theirs }).save();
    await request(guestApp)
      .post("/tibook-visit")
      .send({ host: mine, visitorId: "names-device-02", timeZone: "", guestPhone: "6505550001" });

    const res = await request(signedInAs({ hostId: mine, role: "Host" })).get("/tibook-stats");
    const all = res.body.spans.find((s: any) => s.key === "all");
    expect(all.guests).toHaveLength(1);
    expect(all.guests[0].name).toBeNull();
  });
});

