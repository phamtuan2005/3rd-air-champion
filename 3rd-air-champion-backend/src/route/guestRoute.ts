import express, { Response, Request } from "express";
import { sendGraphQLRequest } from "./util/sendToGraphQL";
import { lookupAirbnbHistory } from "../util/airbnbHistory";
import Guest from "../model/guestSchema";
import { applyGuestCredit, guestCreditSummary } from "../util/guestCredit";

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

// A guest's credit — money the house owes them, taken off their next stays by
// itself (util/guestCredit). Read for the booking window; given from it.
const ownGuest = async (req: Request, id: unknown) => {
  const { hostId } = (req as any).user ?? {};
  if (!hostId || typeof id !== "string" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  return Guest.findOne({ _id: id, host: hostId }).select("_id name").lean();
};

router.get("/credit/:id", async (req: Request, res: any) => {
  try {
    if (!(await ownGuest(req, req.params.id))) return res.status(404).json({ error: "Guest not found" });
    res.status(200).json(await guestCreditSummary(req.params.id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Give credit: ADDS to what was given before, and puts it straight onto the
// guest's next stay if they have one. A negative amount takes credit back —
// but never below what their stays already use, or a stay would be showing
// money off that nobody gave.
router.post("/credit", async (req: Request, res: any) => {
  const { id, amount, note } = req.body ?? {};
  try {
    const guest: any = await ownGuest(req, id);
    if (!guest) return res.status(404).json({ error: "Guest not found" });
    if (guest.name === "AirBnB")
      return res.status(400).json({ error: "Give credit to the guest by name, not to AirBnB." });
    const add = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(add) || add === 0 || Math.abs(add) > 10000)
      return res.status(400).json({ error: "Enter an amount in dollars." });
    const before = await guestCreditSummary(id);
    const granted = Math.round(((before?.granted ?? 0) + add) * 100) / 100;
    if (granted < (before?.used ?? 0))
      return res.status(400).json({ error: `Their stays already use $${before?.used} of it.` });
    await Guest.updateOne(
      { _id: id },
      {
        $set: {
          creditGranted: granted,
          ...(typeof note === "string" && note.trim() ? { creditNote: note.trim().slice(0, 200) } : {}),
        },
      },
    );
    await applyGuestCredit(id);
    res.status(200).json(await guestCreditSummary(id));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
