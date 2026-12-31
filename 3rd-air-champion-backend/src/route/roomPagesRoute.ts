import express, { Request, Response } from "express";
import { HouseRoom, activeRooms, firstName, runAction } from "./assistantRoute";
import { MAX_NIGHTS } from "../util/assistantStay";
import { houseToday, loadHouseNights } from "../util/houseNights";
import { houseRatingFor } from "../util/reviewSummary";
import { tibookPublicOrigin } from "../util/tibookPublicOrigin";
import { GUIDE_PAGES, GuideKey, roomSlug } from "../shared/generated/util/tibookSite";
import { guideLangOf, renderGuide } from "../shared/generated/util/tibookGuidePages";
import { scrub } from "../shared/generated/util/guestScrub";
import {
  PageHouse,
  PageLang,
  PageRoom,
  StayCheck,
  Translate,
  isPageLang,
  readPageStay,
  renderNoSuchRoom,
  renderRoomPage,
  renderRoomsIndex,
} from "../shared/generated/util/tibookRoomPage";
import { DE } from "../shared/generated/i18n/de";
import { ZH } from "../shared/generated/i18n/zh";
import { KO } from "../shared/generated/i18n/ko";
import { ES } from "../shared/generated/i18n/es";
import { VI } from "../shared/generated/i18n/vi";

// TiBook's public room pages: /rooms and /rooms/<room>, as plain HTML.
//
// Why (Anh-Tuan, 2026-12-17): a guest's AI assistant asked to find a room at
// TT House found the Airbnb listing and not TiBook. TiBook is an app — a
// search engine or an assistant reading /book gets a script tag — and there
// was no page about any one room for either to find. These are those pages:
// the room's photos, facts, the live nightly price and the cancellation terms
// with a real date, in TiBook's six languages, with schema.org data an
// assistant can read without parsing the prose.
//
// Served by the backend, not prerendered into the frontend build, because
// the price and the cancellation days are the host's to change in TiMag
// and a page built at deploy time would quote last month's. The page itself is
// written in the frontend's util/tibookRoomPage (copied here by
// scripts/sync-cleaning-rule.js), next to the room cards it must agree with.
//
// CloudFront has to send /rooms* here, as it sends /api/* (TIBOOK.md, "A
// domain of its own"). Nothing on these pages is private: they say what a room
// card on TiBook says to anyone, and whether a room is free on dates — never
// who is staying, a door code, or a guest's own rate.

const router = express.Router();

const DICTS: Record<Exclude<PageLang, "en">, Record<string, string>> = { de: DE, zh: ZH, ko: KO, es: ES, vi: VI };

const fill = (s: string, vars?: Record<string, string | number>) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s;

// English when the page has no word for it, as TiBook itself does.
const translator = (lang: PageLang): Translate =>
  lang === "en" ? fill : (s, vars) => fill(DICTS[lang][s] ?? s, vars);

// The language is the address's, never the reader's Accept-Language: every
// address must show one language to everyone, or a search engine indexes
// whichever its crawler happened to get under the English address.
const langOf = (req: Request): PageLang => (isPageLang(req.query.lang) ? req.query.lang : "en");

const pageRoom = (r: HouseRoom): PageRoom => ({ name: r.name, price: r.price, peakPrice: r.peakPrice, airbnbUrl: r.airbnbUrl, photos: r.photos });

const pageHouse = async (host: any): Promise<PageHouse> => {
  const { stars, reviews } = await houseRatingFor(host);
  return {
    hostFirstName: firstName(host.name),
    fullRefundDays: host.cancellationFullRefundDays ?? null,
    halfRefundDays: host.cancellationHalfRefundDays ?? null,
    rating: stars != null && reviews != null ? { stars, reviews } : null,
  };
};

/** For each room, what the calendar says about the asked-for stay. */
const checkStays = async (host: any, rooms: HouseRoom[], asked: NonNullable<ReturnType<typeof readPageStay>>, today: string) => {
  const out = new Map<string, StayCheck>();
  if (!asked.ok) {
    for (const r of rooms) out.set(r.name, asked);
    return out;
  }
  // The rule the calendar, the connector and the public API all use: held
  // requests and per-room blocks count as taken (util/houseNights).
  const nights = await loadHouseNights(String(host._id), host.calendar, asked.nights[0], asked.checkOut, today);
  for (const r of rooms) {
    const takenNights = asked.nights.filter((n) => !nights.freeRoomsOn(n).some((f) => f.id === r.id));
    out.set(r.name, { ...asked, takenNights });
  }
  return out;
};

const page = async (req: Request, res: Response, slug: string | null): Promise<void> => {
  const lang = langOf(req);
  const result = await runAction(req.ip ?? "", async (host) => {
    const today = houseToday();
    const rooms = await activeRooms(String(host._id));
    const house = await pageHouse(host);
    const text = { lang, t: translator(lang), today, maxNights: MAX_NIGHTS };
    const origin = tibookPublicOrigin();
    const asked = readPageStay(req.query.check_in, req.query.check_out, today, MAX_NIGHTS);
    const stays = asked ? await checkStays(host, rooms, asked, today) : null;

    if (slug === null) {
      const html = renderRoomsIndex({
        origin,
        house,
        rooms: rooms.map(pageRoom),
        stays: asked?.ok ? stays : null,
        problem: asked && !asked.ok ? asked : null,
        text,
      });
      return { ok: true as const, value: { status: 200, html } };
    }
    const room = rooms.find((r) => roomSlug(r.name) === slug.toLowerCase());
    if (!room)
      return { ok: true as const, value: { status: 404, html: renderNoSuchRoom(origin, rooms.map(pageRoom), house, text) } };
    const html = renderRoomPage({
      origin,
      room: pageRoom(room),
      house,
      rooms: rooms.map(pageRoom),
      stay: stays?.get(room.name) ?? null,
      text,
    });
    return { ok: true as const, value: { status: 200, html } };
  });

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!result.ok) {
    res.setHeader("Cache-Control", "no-store");
    res
      .status(result.status)
      .send(`<!doctype html><meta charset="utf-8"><title>TiBook</title><p>${result.error.replace(/[<>&]/g, "")}</p>`);
    return;
  }
  const { status, html } = result.value as { status: number; html: string };
  // A dated page is a live answer about the calendar; an undated one changes
  // only when the host changes a price or the policy, so a few minutes is fine.
  res.setHeader("Cache-Control", req.query.check_in || req.query.check_out ? "no-store" : "public, max-age=300");
  res.status(status).send(html);
};

router.get("/", async (req: Request, res: Response) => {
  await page(req, res, null);
});
router.get("/:slug", async (req: Request, res: Response) => {
  await page(req, res, String(req.params.slug));
});

// The guide pages (Anh-Tuan, 2026-12-17, "Generic discovery, part 2"), at the
// addresses in GUIDE_PAGES (util/tibookSite), each answering one guest who
// searched without knowing TT House's name, then pointing to the rooms that
// fit. Why and what each says: the frontend's util/tibookGuidePages.
//
// Under /rooms/ because CloudFront's /rooms* behavior already brings them
// here; the house's plan allows no more behaviors (util/tibookSite). Mounted
// before the room pages in server.ts, whose /:slug would claim them.
export const guidePagesRouter = express.Router();

const guidePage = async (req: Request, res: Response, key: GuideKey): Promise<void> => {
  // Only the languages the page is written in; ?lang=de on an English-only
  // page gets the English page, whose canonical link names the English address.
  const lang = guideLangOf(key, langOf(req));
  const result = await runAction(req.ip ?? "", async (host) => {
    const rooms = await activeRooms(String(host._id));
    const html = renderGuide(key, {
      origin: tibookPublicOrigin(),
      house: await pageHouse(host),
      rooms: rooms.map(pageRoom),
      text: { lang, t: translator(lang), today: houseToday(), maxNights: MAX_NIGHTS },
      // Through TT's scrub, exactly as the connector's house_info hands them
      // out, so a gate code or phone number typed into the rules stays hidden.
      houseRules: scrub(String(host.houseRules ?? "").trim()) || null,
    });
    return { ok: true as const, value: html };
  });
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!result.ok) {
    res.setHeader("Cache-Control", "no-store");
    res
      .status(result.status)
      .send(`<!doctype html><meta charset="utf-8"><title>TiBook</title><p>${result.error.replace(/[<>&]/g, "")}</p>`);
    return;
  }
  // Changes only when the host changes a price, the policy or the rules.
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(result.value as string);
};

for (const g of GUIDE_PAGES) {
  guidePagesRouter.get(g.path, async (req: Request, res: Response) => {
    await guidePage(req, res, g.key);
  });
}

export default router;
