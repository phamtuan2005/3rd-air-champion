import { translateAllHostsReviews } from "./util/reviewTranslate";
import dotenv from "dotenv";
import cron from "node-cron";
import mongoose from "mongoose";
import { autoSyncAllHosts } from "./jobs/autoSync";
import { notifyAllWishLists } from "./jobs/wishListNotify";
import express, { Request, Response } from "express";
import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@apollo/server/express4";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import http from "http";
import path from "path";
import { resolvers } from "./graphql/resolvers";
import { typeDefs } from "./graphql/typeDefs";
import authorizationRoute from "./route/authenticationRoute";
import guestRoute from "./route/guestRoute";
import roomRoute from "./route/roomRoute";
import dayRoute from "./route/dayRoute";
import hostRoute from "./route/hostRoute";
import syncRoute from "./route/syncRoute";
import bookingRequestRoute from "./route/bookingRequestRoute";
import wishListRoute from "./route/wishListRoute";
import guestMessageRoute from "./route/guestMessageRoute";
import hostMessageRoute from "./route/hostMessageRoute";
import cleanerRoute from "./route/cleanerRoute";
import miscRoute from "./route/miscRoute";
import chargeRoute from "./route/chargeRoute";
import guestStatementRoute from "./route/guestStatementRoute";
import guestStatementHostRoute from "./route/guestStatementHostRoute";
import staffRoute from "./route/staffRoute";
import workRoute from "./route/workRoute";
import reminderRoute from "./route/reminderRoute";
import aiRoute from "./route/aiRoute";
import tibookVisitRoute from "./route/tibookVisitRoute";
import tibookStatsRoute from "./route/tibookStatsRoute";
import tibookStatsAccessRoute from "./route/tibookStatsAccessRoute";
import tibookStatsViewerRoute from "./route/tibookStatsViewerRoute";
import ttGuestRoute from "./route/ttGuestRoute";
import ttHostRoute from "./route/ttHostRoute";
import assistantRoute from "./route/assistantRoute";
import publicApiRoute from "./route/publicApiRoute";
import roomPagesRoute, { guidePagesRouter } from "./route/roomPagesRoute";
import stayChangeRoute from "./route/stayChangeRoute";
import stayChangeHostRoute from "./route/stayChangeHostRoute";
import paymentHostRoute from "./route/paymentHostRoute";
import airbnbAlertHostRoute from "./route/airbnbAlertHostRoute";
import { publicRouter as calendarExportRoute, hostRouter as calendarExportHostRoute } from "./route/calendarExportRoute";
import guestAppMessageRoute from "./route/guestAppMessageRoute";
import { phoneRouter as reminderPhoneRoute, hostRouter as reminderPhoneHostRoute } from "./route/reminderPhoneRoute";
import lastMinuteDealRoute from "./route/lastMinuteDealRoute";
import pushRoute from "./route/pushRoute";
import { authenticateToken } from "./middleware/authenticateJWT";
import cors from "cors";
import { isTibookOrigin } from "./util/tibookPublicOrigin";
import { requireInternalGraphQL } from "./util/internalGraphQL";
import { tibookScope } from "./middleware/tibookScope";

dotenv.config();

const PORT = process.env.PORT || 8080;
const MONGO_URI = process.env.MONGO_URI || "";
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

const corsOptions = {
  origin: (origin: any, callback: any) => {
    // Allow requests with no origin (e.g., server-to-server requests or curl)
    if (
      !origin ||
      CLIENT_ORIGIN.includes(origin) ||
      isTibookOrigin(origin) ||
      origin === `http://localhost:${PORT}`
    ) {
      callback(null, true);
    } else {
      callback(new Error(`${origin}: Not allowed by CORS`));
    }
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"], // Allowed HTTP methods
  allowedHeaders: ["Content-Type", "Authorization"], // Allowed headers
  credentials: true, // Allow cookies and credentials
};

const startServer = async () => {
  try {
    // Database Connection
    await mongoose
      .connect(MONGO_URI)
      .then(() => {
        console.log("MongoDB connected");
      })
      .catch((error) => {
        console.log(`Error: ${error}`);
      });

    // Initialize Express
    const app = express();
    const httpServer = http.createServer(app);

    // Initialize Apollo Server
    const server = new ApolloServer({
      typeDefs,
      resolvers,
      plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
      // Log the REAL error (message + stack) for every GraphQL failure so pm2
      // captures resolver errors that otherwise only surface (possibly masked)
      // in the client response. Client-facing shape is unchanged.
      formatError: (formattedError, error) => {
        console.error(
          "[GraphQL error]",
          formattedError.message,
          (error as any)?.stack || (error as any)?.originalError?.stack || "",
        );
        return formattedError;
      },
    });

    await server.start();

    app.use(express.json({ limit: "2mb" })); // JSON bodies; headroom for small avatar data URLs
    // TiBook for anyone's AI assistant and for search engines (Anh-Tuan,
    // 2026-12-17): the public room pages and the public JSON API. Before
    // cors() on purpose: cors() turns away every web origin but TiBook's own,
    // and these must answer a browser-based agent on any site. They hold
    // nothing private; see route/publicApiRoute and route/roomPagesRoute.
    app.use("/api/public/v1", publicApiRoute);
    // The guide pages first: they live under /rooms/ (util/tibookSite), and
    // the room pages' /rooms/:slug would otherwise answer "no such room".
    app.use(guidePagesRouter);
    app.use("/rooms", roomPagesRoute);
    app.use(cors(corsOptions));
    // Use Apollo Server Middleware. Only this server's own REST routes may
    // query it: it has no sign-in of its own (util/internalGraphQL).
    app.use(
      "/graphql",
      cors<cors.CorsRequest>(corsOptions),
      requireInternalGraphQL,
      expressMiddleware(server) as any
    );

    // Landing route
    app.get("/", (req: Request, res: Response) => {
      res.status(200).json({ message: "Hello World!" });
    });

    const apiRouter = express.Router();

    // Static uploads
    apiRouter.use("/uploads", express.static(path.join(__dirname, "../uploads")));

    // Public routes
    apiRouter.use("/auth", authorizationRoute);
    apiRouter.use("/booking-request", bookingRequestRoute);
    apiRouter.use("/wish-list", wishListRoute);
    // TiBook: a guest writing to the host. Public for the same reason the
    // booking request above it is — asking a question cannot require a login.
    // The host half of the conversation is /inbox, below the gate.
    apiRouter.use("/message", guestMessageRoute);
    // TiBook: counting that a guest opened it. Public for the same reason —
    // the guest has no login. Reading the counts is /tibook-stats, below.
    apiRouter.use("/tibook-visit", tibookVisitRoute);
    // TiBook: a guest the host chose reading the visitor numbers, with the code
    // TiMag gave them. Public because the guest has no login; the code is the
    // proof, and what comes back has every guest identity taken out.
    apiRouter.use("/tibook-stats-viewer", tibookStatsViewerRoute);
    // TiBook's TT: logging what a guest asked it, and reading the review
    // summaries the host published. Public — the guest has no login. Reading
    // the questions and drafting summaries is /tt-host, below the gate.
    apiRouter.use("/tt", ttGuestRoute);
    // TiWork: staff have no TiMag login, so these sit outside the JWT gate and
    // prove identity per request with phone + access code.
    apiRouter.use("/work", workRoute);
    // TiBook for AI assistants: the MCP connector a guest's assistant (Muse,
    // ChatGPT, Claude) books through. Public for the same reason as
    // /booking-request — the guest has no login. It only ever sends a REQUEST;
    // see route/assistantRoute for what it can and cannot say.
    apiRouter.use("/assistant", assistantRoute);
    // TiBook: a guest asking to move or cancel a stay they have. Public for the
    // same reason as /booking-request; the stay must be on the calendar under
    // the guest's phone. Answering it is /stay-change-host, below the gate.
    apiRouter.use("/stay-change", stayChangeRoute);
    // The host's own phone texting tomorrow's guests their reminder. Public
    // because an automation app has no login; its key is the proof — see
    // route/reminderPhoneRoute. Turning it on is /reminder-phone-host, below.
    apiRouter.use("/reminder-phone", reminderPhoneRoute);
    // The calendars AirBnB imports to block nights taken outside it. Public
    // because AirBnB has no login; the secret in the address is the proof
    // (route/calendarExportRoute). The addresses themselves: below the gate.
    apiRouter.use("/calendar-export", calendarExportRoute);
    // TiBook: a guest reading their own year — stays, charges, the total.
    // Public for the same reason as /booking-request/get/guest/calendar, which
    // already answers a phone number with the same stays. The host's side is
    // /guest-statement-host, below.
    apiRouter.use("/guest-statement", guestStatementRoute);

    // Authenticate all paths from now on
    apiRouter.use(authenticateToken as any);
    // The host and cohosts past this point, and TiBook's own login only for
    // the few reads TiBook makes, with the codes and guests taken out
    // (middleware/tibookScope).
    apiRouter.use(tibookScope as any);

    // Protected Routes
    apiRouter.use("/host", hostRoute);
    apiRouter.use("/guest", guestRoute);
    apiRouter.use("/room", roomRoute);
    apiRouter.use("/day", dayRoute);
    apiRouter.use("/airbnb", syncRoute);
    apiRouter.use("/cleaner", cleanerRoute);
    apiRouter.use("/misc", miscRoute);
    apiRouter.use("/charge", chargeRoute);
    apiRouter.use("/guest-statement-host", guestStatementHostRoute);
    apiRouter.use("/staff", staffRoute);
    apiRouter.use("/reminder", reminderRoute);
    apiRouter.use("/ai", aiRoute);
    apiRouter.use("/inbox", hostMessageRoute);
    apiRouter.use("/tibook-stats", tibookStatsRoute);
    apiRouter.use("/tibook-stats-access", tibookStatsAccessRoute);
    apiRouter.use("/tt-host", ttHostRoute);
    apiRouter.use("/stay-change-host", stayChangeHostRoute);
    apiRouter.use("/guest-app-message", guestAppMessageRoute);
    // Payments received, read from the bank's texts by the host's phone.
    apiRouter.use("/payment-host", paymentHostRoute);
    // What AirBnB's alerts to the host's phone came to (util/airbnbAlerts).
    apiRouter.use("/airbnb-alert-host", airbnbAlertHostRoute);
    // The addresses of those calendars, for TiMag's Block AirBnB window.
    apiRouter.use("/calendar-export-host", calendarExportHostRoute);
    apiRouter.use("/reminder-phone-host", reminderPhoneHostRoute);
    apiRouter.use("/last-minute-deal", lastMinuteDealRoute);
    // Phone alerts for new booking requests (util/pushAlert).
    apiRouter.use("/push", pushRoute);

    app.use("/api", apiRouter);

    // Run AirBnB sync every 30 minutes
    cron.schedule("*/30 * * * *", () => {
      console.log("[AutoSync] Running scheduled AirBnB sync...");
      autoSyncAllHosts().catch((err) =>
        console.error("[AutoSync] Unhandled error:", err.message)
      );
    });
    console.log("[AutoSync] AirBnB sync scheduled every 30 minutes.");

    // One run shortly after boot, on top of the schedule.
    //
    // The cron only starts counting from startup, so every deploy or crash left
    // up to 30 minutes with nothing syncing — invisibly. On 2026-08-10 the
    // backend restarted four times while chasing a booking that had not
    // arrived, which is exactly when that blind window costs the most.
    //
    // It also makes a deploy self-verifying: the run stamps host.lastAutoSync,
    // so the app reports within the minute instead of leaving the host watching
    // a grey "waiting for the first run" card for half an hour.
    //
    // Delayed rather than immediate so a crash-looping process cannot hammer
    // AirBnB's feeds on every restart, and so Mongo is connected first.
    setTimeout(() => {
      console.log("[AutoSync] Startup sync (closing the gap since last run)...");
      autoSyncAllHosts().catch((err) =>
        console.error("[AutoSync] Startup sync error:", err.message)
      );
    }, 60_000);

    // Tell wish-list guests when their night opens up (jobs/wishListNotify).
    // At :15 and :45, between AirBnB syncs, so it reads a calendar the sync has
    // finished writing rather than one it is halfway through.
    cron.schedule("15,45 * * * *", () => {
      notifyAllWishLists().catch((err) =>
        console.error("[WishList] Unhandled error:", err.message)
      );
    });

    // Review texts already on record, into TiBook's other languages — only
    // the ones with no translation yet, so a restart costs nothing once done.
    translateAllHostsReviews().catch((err) =>
      console.error("[ReviewTranslate] Unhandled error:", err.message)
    );

    console.log(`Express server ready at http://localhost:${PORT}/`);

    // Start the HTTP Server
    httpServer.listen(PORT, () => {
      console.log(`🚀 Server ready at http://localhost:${PORT}/graphql`);
    });
  } catch (error) {
    console.error("Server startup error:", error);
  }
};

// Call the async function to start the server
startServer();
