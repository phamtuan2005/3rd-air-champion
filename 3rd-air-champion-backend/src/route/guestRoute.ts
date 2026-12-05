import express, { Response, Request } from "express";
import { sendGraphQLRequest } from "./util/sendToGraphQL";
import { lookupAirbnbHistory } from "../util/airbnbHistory";
import Guest from "../model/guestSchema";
import { guestCreditsOf } from "../util/guestCredit";

const router = express.Router();

router.post("/create", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { name, email, phone, numberOfGuests, returning, notes } = req.body;

  let variables: {
    name: string;
    email?: string;
    phone: string;
    numberOfGuests?: number;
    returning?: boolean;
    notes?: string;
  } = { name, phone };
  if (email) variables.email = email;
  if (numberOfGuests) variables.numberOfGuests = numberOfGuests;
  if (typeof returning !== "undefined") variables.returning = returning;
  if (notes) variables.notes = notes;

  const { hostId } = req.user as any; // Extracted from token

  const query = `
    mutation CreateGuest($name: String!, $phone: String!, $host: String!, $numberOfGuests: Int, $returning: Boolean, $notes: String, $email: String) {
        createGuest(name: $name, phone: $phone, host: $host, numberOfGuests: $numberOfGuests, returning: $returning, notes: $notes, email: $email) {
            id
            phone
            alias
            numberOfGuests
            notes
            character
            name
            email
            returning
            loyaltyDiscountPerNight
            pricing {
              id
              price
              room
            }
        }
    }`;

  (variables as any).host = hostId;
  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.createGuest);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/remove", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { guestIds } = req.body;

  const { hostId } = req.user as any; // Extracted from token
  const query = `
      mutation DeleteGuests($id: String!, $guestIds: [String!]!) {
        deleteGuests(_id: $id, guestIds: $guestIds) {
            guests
        }
    }`;

  const variables = { id: hostId, guestIds };
  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.deleteGuests);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.put("/update", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, name, email, phone, numberOfGuests, returning, notes, character, loyaltyDiscountPerNight } =
    req.body;

  let variables: {
    name?: string;
    email?: string;
    phone?: string;
    numberOfGuests?: number;
    returning?: boolean;
    notes?: string;
    character?: string;
    loyaltyDiscountPerNight?: number;
  } = {};

  if (name) variables.name = name;
  if (email) variables.email = email;
  if (phone) variables.phone = phone;
  if (numberOfGuests) variables.numberOfGuests = numberOfGuests;
  if (typeof returning !== "undefined") variables.returning = returning;
  if (notes) variables.notes = notes;
  if (typeof character !== "undefined") variables.character = character;
  // 0 ends the discount, so this cannot be a truthiness check.
  if (typeof loyaltyDiscountPerNight !== "undefined")
    variables.loyaltyDiscountPerNight = loyaltyDiscountPerNight;

  (variables as any).id = id;

  const query = `
        mutation UpdateGuest($id: String!, $name: String, $email: String, $phone: String, $numberOfGuests: Int, $returning: Boolean, $notes: String, $character: String, $loyaltyDiscountPerNight: Float) {
            updateGuest(_id: $id, name: $name, email: $email, phone: $phone, numberOfGuests: $numberOfGuests, returning: $returning, notes: $notes, character: $character, loyaltyDiscountPerNight: $loyaltyDiscountPerNight) {
                host
                email
                alias
                name
                notes
                character
                character
                numberOfGuests
                phone
                returning
                loyaltyDiscountPerNight
                pricing {
                  id
                  price
                  room
                }
            }
        }`;

  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.updateGuest);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.get("/get", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const query = `
    query Guests {
        guests {
            id
            name
            alias
            notes
            character
            numberOfGuests
            phone
            returning
            loyaltyDiscountPerNight
            email
            pricing {
              id
              price
              room
            }
        }
    }`;

  sendGraphQLRequest(query)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.guests);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/get/one", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id } = req.body;

  const query = `
      query Guest ($id: String!) {
          guest (_id: $id) {
              id
              name
              alias
              notes
              character
              numberOfGuests
              phone
              returning
              loyaltyDiscountPerNight
              email
              pricing {
                id
                price
                room
              }
          }
      }`;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.guest);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/pricing", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { guest, price, room } = req.body;

  const query = `
      mutation UpdateGuestPricing($guest: String!, $room: String, $price: Float) {
        updateGuestPricing(guest: $guest, room: $room, price: $price) {
          id
          name
          alias
          notes
          character
          numberOfGuests
          phone
          returning
          loyaltyDiscountPerNight
          email
          pricing {
            id
            price
            room
          }
        }
      }`;

  sendGraphQLRequest(query, { guest, price, room })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.updateGuestPricing);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/get/host", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { host } = req.body;

  const query = `
      query GuestsHost($host: String!) {
        guestsHost(host: $host) {
          id
          name
          alias
          notes
          character
          numberOfGuests
          phone
          returning
          loyaltyDiscountPerNight
          email
          pricing {
              id
              price
              room
            }  
        }
      }`;

  sendGraphQLRequest(query, { host })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.guestsHost);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});


router.post("/get/by-phone", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { host, phone } = req.body;

  const query = `
    query GuestsHost($host: String!) {
      guestsHost(host: $host) {
        id
        name
        phone
        pricing {
          id
          price
          room
        }
      }
    }`;

  sendGraphQLRequest(query, { host })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      const guests = result.data.guestsHost;
      const match = guests.find((g: any) => g.phone === phone) ?? null;
      res.status(200).json(match);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// A TiBook requester's earlier stays through AirBnB, matched on first name and
// the phone's last four digits (util/airbnbHistory). Shown on the request in
// TiMag, so a guest coming back from AirBnB is not greeted as a stranger.
router.get("/airbnb-history", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });
  const { hostId } = req.user as any;
  const name = String(req.query.name ?? "").trim();
  const phone = String(req.query.phone ?? "").trim();
  if (!name || !phone) return res.status(200).json([]);
  try {
    res.status(200).json(await lookupAirbnbHistory(String(hostId), name, phone));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// A guest's credits — money the house owes them, kept on the guest as a list
// (util/guestCredit). The guest editor reads them, gives one, edits one, marks
// one used or not, and removes one entered by mistake.
const ownGuest = async (req: Request, id: unknown) => {
  const { hostId } = (req as any).user ?? {};
  if (!hostId || typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  return Guest.findOne({ _id: id, host: hostId }).select("_id name").lean();
};

const isId = (v: unknown) => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const dollars = (v: unknown) => {
  const n = Math.round(Number(v) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n <= 10000 ? n : null;
};
// yyyy-MM-dd of today. UTC day, like every stored date in this app.
const today = () => new Date().toISOString().slice(0, 10);

router.get("/credit/:id", async (req: Request, res: any) => {
  try {
    if (!(await ownGuest(req, req.params.id))) return res.status(404).json({ error: "Guest not found" });
    res.status(200).json(await guestCreditsOf(req.params.id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Give a credit: a new entry, not yet used.
router.post("/credit", async (req: Request, res: any) => {
  const { id, amount, note } = req.body ?? {};
  try {
    const guest: any = await ownGuest(req, id);
    if (!guest) return res.status(404).json({ error: "Guest not found" });
    if (guest.name === "AirBnB")
      return res.status(400).json({ error: "Give credit to the guest by name, not to AirBnB." });
    const value = dollars(amount);
    if (value == null) return res.status(400).json({ error: "Enter an amount in dollars." });
    await Guest.updateOne(
      { _id: id },
      {
        $push: {
          credits: { amount: value, note: String(note ?? "").trim().slice(0, 200), givenOn: today(), used: false, usedOn: "" },
        },
      },
    );
    res.status(200).json(await guestCreditsOf(id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Change one credit: fix its amount or reason, or mark it used / not used.
router.patch("/credit", async (req: Request, res: any) => {
  const { id, creditId, amount, note, used } = req.body ?? {};
  try {
    if (!(await ownGuest(req, id))) return res.status(404).json({ error: "Guest not found" });
    if (!isId(creditId)) return res.status(400).json({ error: "Which credit?" });
    const set: Record<string, unknown> = {};
    if (amount !== undefined) {
      const value = dollars(amount);
      if (value == null) return res.status(400).json({ error: "Enter an amount in dollars." });
      set["credits.$.amount"] = value;
    }
    if (note !== undefined) set["credits.$.note"] = String(note).trim().slice(0, 200);
    if (used !== undefined) {
      set["credits.$.used"] = !!used;
      set["credits.$.usedOn"] = used ? today() : "";
    }
    const result = await Guest.updateOne({ _id: id, "credits._id": creditId }, { $set: set });
    if (result.matchedCount === 0) return res.status(404).json({ error: "Credit not found" });
    res.status(200).json(await guestCreditsOf(id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Remove one credit — entered by mistake. A credit that was USED is marked
// used instead, so the record of it stays.
router.delete("/credit/:id/:creditId", async (req: Request, res: any) => {
  const { id, creditId } = req.params;
  try {
    if (!(await ownGuest(req, id))) return res.status(404).json({ error: "Guest not found" });
    if (!isId(creditId)) return res.status(400).json({ error: "Which credit?" });
    await Guest.updateOne({ _id: id }, { $pull: { credits: { _id: creditId } } });
    res.status(200).json(await guestCreditsOf(id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
