import express, { Request, Response } from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { sendGraphQLRequest } from "./util/sendToGraphQL";

dotenv.config();

const router = express.Router();
const SECRET_TOKEN =
  process.env.SECRET_TOKEN ||
  "509ea5f1fd64b855c9c372453b8f114593d1aabdb02653e880b4432f661d0eaee73bc06d631064b0ec8c0ecb4b77656b4fa0390dc0805812c365a7f15891efa1";

// Refresh tokens are signed with a DIFFERENT secret so an access token can
// never be replayed as a refresh token (or the reverse) even if one leaks.
const REFRESH_SECRET_TOKEN =
  process.env.REFRESH_SECRET_TOKEN || `${SECRET_TOKEN}:refresh`;

const ACCESS_TOKEN_TTL = "1h";
const REFRESH_TOKEN_TTL = "60d";

// Only the account claims. A decoded token still carries iat/exp, and jwt.sign
// throws if either is present in the payload — so re-issuing from a verified
// token must go through this rather than spreading the decoded object.
const accountClaims = (payload: Record<string, any>) => ({
  cohostId: payload.cohostId,
  cohostName: payload.cohostName,
  hostId: payload.hostId,
  role: payload.role,
});

// Helper to generate JWT
const generateToken = (payload: Record<string, any>) => {
  return jwt.sign(accountClaims(payload), SECRET_TOKEN, {
    expiresIn: ACCESS_TOKEN_TTL,
  });
};

// `typ` marks this as a refresh token — belt and braces alongside the separate
// secret, so /refresh cannot be driven by anything but a real refresh token.
const generateRefreshToken = (payload: Record<string, any>) => {
  return jwt.sign(
    { ...accountClaims(payload), typ: "refresh" },
    REFRESH_SECRET_TOKEN,
    { expiresIn: REFRESH_TOKEN_TTL },
  );
};

// Login Route
router.post("/login", async (req: Request, res: Response) => {
  const { email, password } = req.body;

  const query = `
        query Login($email: String!, $password: String!) {
            login(email: $email, password: $password) {
                cohostId
                cohostName
                hostId
                role
            }
        }`;

  sendGraphQLRequest(query, { email, password })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      const account = result.data.login;
      const token = generateToken(account);
      const refreshToken = generateRefreshToken(account);

      // Send the successful login response
      res.status(200).json({ account, token, refreshToken });
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

// TiBook's pass: no email, no password (2026-12-20).
//
// TiBook used to sign in with an account whose email and password were compiled
// into its public page. The page that went out held the HOST's own, so every
// visitor's browser carried the login to TiMag, and the server, seeing a host,
// scrubbed nothing. A page anyone can open cannot keep a secret, so TiBook no
// longer has one: it asks, and gets a token that is only ever "TiBook" and only
// ever reaches the scrubbed reads (middleware/tibookScope).
//
// Thirty days, not the hour TiMag's has: guests leave TiBook open for days, and
// the token opens nothing that this route does not hand to anyone who asks.
router.post("/tibook", (req: Request, res: Response) => {
  const host = req.body?.host;
  if (typeof host !== "string" || !/^[a-f0-9]{24}$/i.test(host)) {
    res.status(400).json({ error: "Which house?" });
    return;
  }
  const token = jwt.sign(accountClaims({ hostId: host, role: "TiBook" }), SECRET_TOKEN, { expiresIn: "30d" });
  res.status(200).json({ token });
});

// Register route
//
// Closed to strangers (2026-12-20). It answered anyone:
//   - with `host`, it made a cohost of that house and handed back a cohost's
//     token — the whole of TiMag, door code included — to whoever knew the
//     host's id, which TiBook's public bundle carries (VITE_TI_BOOK_HOST_ID);
//   - without, it made a new host, whose real token then read other houses
//     through every route that took the house from the body.
// A cohost is now added only by that house's own host, signed in. A new host
// account only while ALLOW_HOST_SIGNUP=on is set in the server's .env — the
// house has its host, and TiMag has no one else to sign up.
const hostSignupOpen = () => process.env.ALLOW_HOST_SIGNUP === "on";

const signedInHostOf = (req: Request): string | null => {
  const token = String(req.headers.authorization ?? "").split(" ")[1];
  if (!token) return null;
  try {
    const user: any = jwt.verify(token, SECRET_TOKEN);
    return String(user?.role ?? "").toLowerCase() === "host" && user?.hostId ? String(user.hostId) : null;
  } catch (error) {
    return null;
  }
};

router.post("/register", async (req: Request, res: Response) => {
  const { email, password, name, host } = req.body;

  if (host ? signedInHostOf(req) !== String(host) : !hostSignupOpen()) {
    res.status(400).json({
      errors: host
        ? "Only this house's host can add a cohost, signed in to TiMag."
        : "New TiMag accounts are closed. Sign in with your account.",
    });
    return;
  }

  let query = ``;
  let variables: Record<string, any> = { email, password, name };

  // Regist cohost
  if (host) {
    query = `
            mutation RegisterCohost($host: String!, $email: String!, $password: String!, $name: String!) {
                registerCohost(host: $host, email: $email, password: $password, name: $name) {
                    cohostId
                    hostId
                    role
                }
            }
        `;
    variables.host = host;
  } else {
    query = `
            mutation RegisterHost($email: String!, $password: String!, $name: String!) {
                registerHost(email: $email, password: $password, name: $name) {
                    cohostId
                    hostId
                    role
                }
            }
        `;
  }

  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      const account = host
        ? result.data.registerCohost
        : result.data.registerHost;
      const token = generateToken(account);
      const refreshToken = generateRefreshToken(account);

      // Send the successful login response
      res.status(200).json({ account, token, refreshToken });
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

// Refresh Route — trade a valid refresh token for a fresh access token.
//
// Public by necessity: it is called precisely when the access token has expired,
// so it cannot sit behind authenticateToken. Mounted under /auth, which the
// server registers before the JWT middleware.
//
// Returns 401 — distinct from the 403 an expired ACCESS token produces — so the
// client can tell "your session is genuinely over" apart from "that request
// just needs a retry", and never loops trying to refresh a refresh.
router.post("/refresh", async (req: Request, res: Response) => {
  const { refreshToken } = req.body ?? {};

  if (!refreshToken) {
    res.status(400).json({ error: "Refresh token missing" });
    return;
  }

  jwt.verify(refreshToken, REFRESH_SECRET_TOKEN, (err: any, decoded: any) => {
    if (err || !decoded || decoded.typ !== "refresh") {
      res.status(401).json({ error: "Invalid or expired refresh token" });
      return;
    }

    const account = accountClaims(decoded);
    // Rotate: every refresh hands back a new refresh token, so a stolen one has
    // a bounded life rather than lasting the full TTL.
    res.status(200).json({
      account,
      token: generateToken(account),
      refreshToken: generateRefreshToken(account),
    });
  });
});

export default router;
