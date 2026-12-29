import express, { Request, Response } from "express";
import { sendGraphQLRequest } from "./util/sendToGraphQL";
import { isManager } from "../middleware/requireManager";

const router = express.Router();

// A host's own record and nobody else's (2026-12-20). Every route here takes the
// host from the body, and the only check in front of them was "is the token
// real?" — so any account's token read any host's door code, or changed it.
// The host and cohosts reach their own house. TiBook's login, which reads the
// house it books for rather than its own account, gets /get/one only, scrubbed
// of the codes (middleware/tibookScope).
router.use((req: Request, res: any, next) => {
  const user = (req as any).user;
  if (!isManager(user)) return next();
  const id = req.body?.id;
  if (id !== undefined && String(id) !== String(user.hostId))
    return res.status(401).json({ error: "This is another house's record" });
  return next();
});

router.post("/get", async (req: Request, res: any) => {
    const query = `
              query Hosts {
                hosts {
                  id
                  name
                  }
              }
      `;
  
    sendGraphQLRequest(query)
      .then((result: any) => {
        if (result.errors) {
          return res.status(400).json({ errors: result.errors[0].message });
        }
        // Send the successful login response
        res.status(200).json(result.data.hosts);
      })
      .catch((error: any) => {
        // Handle errors from the helper function
        res.status(500).json({ error: error.message });
      });
});

router.post("/get/one", async (req: Request, res: any) => {
  const { id } = req.body;

  const query = `
            query Host($id: String!) {
                host(_id: $id) {
                    guests
                    email
                    rooms
                    airbnbsync {
                      room
                      link
                    }
                    lastAutoSync {
                      at
                      added
                      removed
                      addedKeys
                      error
                    }
                    name
                    cohosts
                    calendar
                    doorCode
                    airbnbName
                    airbnbAddress
                    airbnbRating
                    airbnbReviewCount
        reviewsFromRecord
                    reviewsFromRecord
                    airbnbReviewsUrl
                    airbnbProfileUrl
                    cohostProfileUrls
                    airbnbSuperhost
                    highlights
                    houseRules
                    cleaningRules
                    cleaningPlanDays
                    phone
                    contactEmail
                    licenseNumber
                    cancellationFullRefundDays
                    cancellationHalfRefundDays
                    venmoUsername
                    venmoQr
                }
            }
    `;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.host);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/one", async (req: Request, res: any) => {
  const { id } = req.body;

  const query = `
            query Host($id: String!) {
                host(_id: $id) {
                    guests
                    email
                    rooms
                    airbnbsync {
                      room
                      link
                    }
                    name
                    cohosts
                    calendar
                }
            }
    `;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.host);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/sync", async (req: Request, res: any) => {
  const { id, airbnbsync } = req.body;

  const query = `
            mutation UpdateHost($id: String!, $airbnbsync: String) {
              updateHost(_id: $id, airbnbsync: $airbnbsync) {
                airbnbsync {
                  link
                  room
                }
              }
            }`;

  sendGraphQLRequest(query, { id, airbnbsync })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.updateHost);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.put("/update/doorcode", async (req: Request, res: any) => {
  const { id, doorCode } = req.body;

  const query = `
            mutation UpdateHost($id: String!, $doorCode: String) {
              updateHost(_id: $id, doorCode: $doorCode) {
                doorCode
              }
            }`;

  sendGraphQLRequest(query, { id, doorCode })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateHost);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});


// How far ahead the cleaning Plan tab shows, for every phone that opens it.
// Its own route, like the door code, because it is tapped from the Plan tab
// one day at a time and must not drag the whole AirBnB-info form with it.
// Clamped here as well as in the app: a stray value would otherwise empty the
// tab or walk the whole calendar on every phone at once.
router.put("/update/cleanplandays", async (req: Request, res: any) => {
  const { id, cleaningPlanDays } = req.body;
  const n = Number(cleaningPlanDays);
  if (!Number.isInteger(n) || n < 1 || n > 30) {
    return res.status(400).json({ errors: "cleaningPlanDays must be a whole number from 1 to 30" });
  }

  const query = `
            mutation UpdateHost($id: String!, $cleaningPlanDays: Int) {
              updateHost(_id: $id, cleaningPlanDays: $cleaningPlanDays) {
                cleaningPlanDays
              }
            }`;

  sendGraphQLRequest(query, { id, cleaningPlanDays: n })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateHost);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.put('/update/airbnbinfo', async (req: Request, res: any) => {
  const { id, doorCode, airbnbName, airbnbAddress, airbnbRating, airbnbReviewCount, airbnbReviewsUrl, airbnbProfileUrl, cohostProfileUrls, airbnbSuperhost, highlights, houseRules, cleaningRules, phone, contactEmail, licenseNumber, cancellationFullRefundDays, cancellationHalfRefundDays, venmoUsername, venmoQr } = req.body;

  const query = `
    mutation UpdateHost($id: String!, $doorCode: String, $airbnbName: String, $airbnbAddress: String, $airbnbRating: Float, $airbnbReviewCount: Int, $airbnbReviewsUrl: String, $airbnbProfileUrl: String, $cohostProfileUrls: [String], $airbnbSuperhost: Boolean, $highlights: [String], $houseRules: String, $cleaningRules: String, $phone: String, $contactEmail: String, $licenseNumber: String, $cancellationFullRefundDays: Int, $cancellationHalfRefundDays: Int, $venmoUsername: String, $venmoQr: String) {
      updateHost(_id: $id, doorCode: $doorCode, airbnbName: $airbnbName, airbnbAddress: $airbnbAddress, airbnbRating: $airbnbRating, airbnbReviewCount: $airbnbReviewCount, airbnbReviewsUrl: $airbnbReviewsUrl, airbnbProfileUrl: $airbnbProfileUrl, cohostProfileUrls: $cohostProfileUrls, airbnbSuperhost: $airbnbSuperhost, highlights: $highlights, houseRules: $houseRules, cleaningRules: $cleaningRules, phone: $phone, contactEmail: $contactEmail, licenseNumber: $licenseNumber, cancellationFullRefundDays: $cancellationFullRefundDays, cancellationHalfRefundDays: $cancellationHalfRefundDays, venmoUsername: $venmoUsername, venmoQr: $venmoQr) {
        doorCode
        airbnbName
        airbnbAddress
        airbnbRating
        airbnbReviewCount
        reviewsFromRecord
        airbnbReviewsUrl
        airbnbProfileUrl
        cohostProfileUrls
        airbnbSuperhost
        highlights
        houseRules
        cleaningRules
        phone
        contactEmail
        licenseNumber
        cancellationFullRefundDays
        cancellationHalfRefundDays
        venmoUsername
        venmoQr
      }
    }`;

  sendGraphQLRequest(query, { id, doorCode, airbnbName, airbnbAddress, airbnbRating, airbnbReviewCount, airbnbReviewsUrl, airbnbProfileUrl, cohostProfileUrls, airbnbSuperhost, highlights, houseRules, cleaningRules, phone, contactEmail, licenseNumber, cancellationFullRefundDays, cancellationHalfRefundDays, venmoUsername, venmoQr })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateHost);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

export default router;
