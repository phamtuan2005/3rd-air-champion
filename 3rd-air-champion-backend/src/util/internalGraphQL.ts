import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { SECRET_TOKEN } from "../middleware/authenticateJWT";

// /graphql is for this server's own REST routes and nobody else (2026-12-20).
//
// Every REST route reaches the database by POSTing a GraphQL query to
// GRAPHQL_ENDPOINT (route/util/sendToGraphQL), and /graphql was mounted with no
// login in front of it, so the same queries answered anyone who sent them: the
// host record with its door code and password hash, every guest's name and
// phone, and mutations that rewrite the door code or the host's email and
// password. TiMag and TiBook never call /graphql themselves; only this process
// does. So /graphql now asks for a key only this process knows, and the REST
// routes, which check the sign-in, stay the only way in.
//
// The key is derived from the JWT secret rather than made up at boot: pm2 can
// run several copies of the server, and a query sent to localhost:8080 may be
// answered by a copy that is not the one that sent it. Every copy reads the
// same SECRET_TOKEN, so every copy derives the same key. GRAPHQL_INTERNAL_KEY
// overrides it, for a /graphql that runs somewhere else.

export const INTERNAL_GRAPHQL_HEADER = "x-timag-internal";

//
// Without SECRET_TOKEN in the .env, the JWT secret is the fallback written in
// middleware/authenticateJWT, which anyone can read in the repository, so a
// key derived from it would be anyone's. Then each copy of the server makes up
// its own key instead, and a query from this machine itself (loopback, not
// forwarded by a proxy) is let through too, so copies still answer each other.
const secretIsSet = () => !!process.env.SECRET_TOKEN;
const ownKey = crypto.randomBytes(32).toString("hex");

export const internalGraphQLKey = (): string =>
  process.env.GRAPHQL_INTERNAL_KEY ||
  (secretIsSet()
    ? crypto.createHmac("sha256", SECRET_TOKEN).update("timag-internal-graphql").digest("hex")
    : ownKey);

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const fromThisMachine = (req: Request) =>
  LOOPBACK.has(String(req.socket?.remoteAddress ?? "")) && !req.get("x-forwarded-for") && !req.get("via");

const sameKey = (given: string, expected: string): boolean => {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** In front of /graphql: only a request carrying this server's own key gets through. */
export const requireInternalGraphQL = (req: Request, res: Response, next: NextFunction) => {
  const given = req.get(INTERNAL_GRAPHQL_HEADER) ?? "";
  if (given && sameKey(given, internalGraphQLKey())) return next();
  if (!process.env.GRAPHQL_INTERNAL_KEY && !secretIsSet() && fromThisMachine(req)) return next();
  // 401 for the reason authenticateJWT gives: CloudFront turns a 403 into a
  // page of HTML with a 200.
  return res.status(401).json({ error: "Not available" });
};
