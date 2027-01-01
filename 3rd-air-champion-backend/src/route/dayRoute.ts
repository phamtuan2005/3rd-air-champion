import express, { Request, Response } from "express";
import { sendGraphQLRequest } from "./util/sendToGraphQL";
import Day from "../model/daySchema";
import Host from "../model/hostSchema";

const router = express.Router();

router.get("/get", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const query = `
        query Days {
          days {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              price
              airbnbPrice
              fees {
                label
                amount
              }
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
              duration
              description
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.days);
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
        query Day($id: String!) {
          day(_id: $id) {
            date
            guests {
              id
              email
              name
              notes
              numberOfGuests
              phone
              returning
            }
            numberOfGuests
            duration
            isAirBnB
            isBlocked
            rooms {
              id
              name
              price
            }
          }
        }`;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.day);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/get/host", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendarId } = req.body;

  const query = `
        query HostDays($calendarId: String!) {
          hostDays(calendarId: $calendarId) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
              color
            }
            bookings {
              id
              alias
              price
              airbnbPrice
              fees {
                label
                amount
              }
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
                roomCode
                color
              }
              description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
              airbnbBlocked
            }
          }
        }`;

  sendGraphQLRequest(query, { calendarId })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.hostDays);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

// When the calendar last changed, so TiMag can ask every few seconds and read
// the days again only when something moved (frontend util/calendarWatch). Any
// write to a night moves it, whoever made it: an AirBnB alert, a sync, another
// phone. The number of nights is in it for a night that was removed whole.
router.get("/stamp", async (req: any, res: any) => {
  if (!req.user) return res.status(401).json({ error: "Invalid or expired token" });
  try {
    const host: any = await Host.findById(req.user.hostId).select("calendar").lean();
    if (!host?.calendar) return res.status(404).json({ error: "Calendar not found" });
    const [last, nights] = await Promise.all([
      Day.findOne({ calendar: host.calendar }).sort({ updatedAt: -1 }).select("updatedAt").lean(),
      Day.countDocuments({ calendar: host.calendar }),
    ]);
    const at = (last as any)?.updatedAt;
    res.status(200).json({ stamp: `${nights}-${at ? new Date(at).getTime() : 0}` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/get/airbnb/count", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { guest } = req.body;

  const query = `
        query AirBnBBookingCount($guest: String!) {
          airBnBBookingCount(guest: $guest) {
            Alias
            RoomObjectId
            DistinctStartDateCount
          }
        }`;

  sendGraphQLRequest(query, { guest })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.airBnBBookingCount);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/get/guest/count", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendarId } = req.body;

  const query = `
        query GuestBookingCount($calendarId: String!) {
          guestBookingCount(calendarId: $calendarId) {
            GuestId
            DistinctStartDateCount
            FirstStayDate
          }
        }`;

  sendGraphQLRequest(query, { calendarId })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.guestBookingCount);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post(["/block", "/block/one"], async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, date } = req.body;

  const query = `
        mutation BlockDay($calendar: String!, $date: String!) {
            blockDay(calendar: $calendar, date: $date) {
                date
            }
        }`;

  sendGraphQLRequest(query, { calendar, date })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.blockDay);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post(["/unblock", "/unblock/one"], async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, date } = req.body;

  const query = `
        mutation UnblockDay($calendar: String!, $date: String!) {
          unblockDay(calendar: $calendar, date: $date) {
            date
          }
        }`;

  sendGraphQLRequest(query, { calendar, date })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.unblockDay);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/block/many", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, dates } = req.body;

  const query = `
        mutation BlockManyDays($calendar: String!, $dates: [Date!]!) {
            blockManyDays(calendar: $calendar, dates: $dates) {
                date
            }
        }`;

  sendGraphQLRequest(query, { calendar, dates })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.blockManyDays);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/unblock/many", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, dates } = req.body;

  const query = `
        mutation UnblockManyDays($calendar: String!, $dates: [String!]!) {
          unblockManyDays(calendar: $calendar, dates: $dates) {
            date
            isBlocked
          }
        }`;

  sendGraphQLRequest(query, { calendar, dates })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.unblockManyDays);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/unblock/range", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, startDate, endDate } = req.body;

  const query = `
        mutation UnblockRange($calendar: String!, $startDate: String!, $endDate: String!) {
          unblockRange(calendar: $calendar, startDate: $startDate, endDate: $endDate) {
            date
            isBlocked
          }
        }`;

  sendGraphQLRequest(query, { calendar, startDate, endDate })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.unblockRange);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/block/room", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, room, date, duration } = req.body;

  const query = `
    mutation BlockRoom($calendar: String!, $room: String!, $date: String!, $duration: Int!) {
      blockRoom(calendar: $calendar, room: $room, date: $date, duration: $duration) {
        id
        calendar
        date
        isAirBnB
        isBlocked
        blockedRooms {
          id
          name
          color
          host
          price
        }
        bookings {
          id
          alias
          price
          airbnbPrice
          fees {
            label
            amount
          }
          notes
          earlyCheckin
          earlyCheckinAt
          lateCheckout
          sofaBed
          specialRequest
          airbnbBlocked
          guest {
            id
            name
            alias
            email
            phone
            numberOfGuests
            returning
            notes
            character
            host
            pricing { id price room }
          }
          room { id host name price roomCode color }
          duration
          numberOfGuests
          startDate
          endDate
          reserved
          expectedPayDate
          bookedOn
          confirmationCode
        }
      }
    }`;

  sendGraphQLRequest(query, { calendar, room, date, duration })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.blockRoom);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/unblock/room", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, room, date, duration } = req.body;

  const query = `
    mutation UnblockRoom($calendar: String!, $room: String!, $date: String!, $duration: Int!) {
      unblockRoom(calendar: $calendar, room: $room, date: $date, duration: $duration) {
        id
        calendar
        date
        isAirBnB
        isBlocked
        blockedRooms {
          id
          name
          color
          host
          price
        }
        bookings {
          id
          alias
          price
          airbnbPrice
          fees {
            label
            amount
          }
          notes
          earlyCheckin
          earlyCheckinAt
          lateCheckout
          sofaBed
          specialRequest
          airbnbBlocked
          guest {
            id
            name
            alias
            email
            phone
            numberOfGuests
            returning
            notes
            character
            host
            pricing { id price room }
          }
          room { id host name price roomCode color }
          duration
          numberOfGuests
          startDate
          endDate
          reserved
          expectedPayDate
          bookedOn
          confirmationCode
        }
      }
    }`;

  sendGraphQLRequest(query, { calendar, room, date, duration })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.unblockRoom);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.get("/available-rooms", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { calendar, date, duration } = req.query as {
    calendar: string;
    date: string;
    duration: string;
  };

  const query = `
    query AvailableRooms($calendar: String!, $date: String!, $duration: Int!) {
      availableRooms(calendar: $calendar, date: $date, duration: $duration) {
        id
        name
        price
        roomCode
      }
    }`;

  sendGraphQLRequest(query, {
    calendar,
    date,
    duration: parseInt(duration, 10),
  })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.availableRooms);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/book/range", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  // byNight: Mon–Thu nights at the room's Mon–Thu rate (resolver bookDays). Sent
  // by a TiMag that puts the fee in the guest's text too; an older one still
  // open on a phone does not ask, and books and texts the same price it did.
  const { calendar, date, guest, isAirBnB, numberOfGuests, room, duration, reserved, byNight } =
    req.body;

  const query = `
        mutation BookDays($calendar: String!, $date: String!, $guest: String!, $isAirBnB: Boolean!, $numberOfGuests: Int!, $room: String!, $duration: Int!, $reserved: Boolean, $byNight: Boolean) {
          bookDays(calendar: $calendar, date: $date, guest: $guest, isAirBnB: $isAirBnB, numberOfGuests: $numberOfGuests, room: $room, duration: $duration, reserved: $reserved, byNight: $byNight) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              guest {
                id
                alias
                name
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
                description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, {
    calendar,
    date,
    guest,
    isAirBnB,
    numberOfGuests,
    room,
    duration,
    reserved: reserved ?? false,
    byNight: byNight === true,
  })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.bookDays);
    })
    .catch((error: any) => {
      // Surface the REAL reason under `errors` (the key the client reads) instead of
      // a swallowed generic — and log it so pm2 captures the actual cause.
      console.error("[book/range] failed:", error?.message || error);
      res.status(500).json({ errors: error?.message || "Booking failed. Please try again." });
    });
});

router.post("/update/booking/guest", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, alias, notes, earlyCheckin, earlyCheckinAt, lateCheckout, sofaBed, specialRequest, numberOfGuests, confirmationCode } = req.body;

  const variables: {
    id: string;
    alias?: string;
    notes?: string;
    earlyCheckin?: boolean;
    earlyCheckinAt?: string;
    lateCheckout?: boolean;
    sofaBed?: boolean;
    specialRequest?: string;
    numberOfGuests?: number;
    confirmationCode?: string;
  } = { id };
  // Not truthiness: "" is the host clearing a code they typed wrong.
  if (confirmationCode !== undefined) variables.confirmationCode = confirmationCode;
  if (alias) variables.alias = alias;
  if (notes) variables.notes = notes;
  if (earlyCheckin !== undefined) variables.earlyCheckin = earlyCheckin;
  if (earlyCheckinAt !== undefined) variables.earlyCheckinAt = earlyCheckinAt;
  if (lateCheckout !== undefined) variables.lateCheckout = lateCheckout;
  if (sofaBed !== undefined) variables.sofaBed = sofaBed;
  if (specialRequest !== undefined) variables.specialRequest = String(specialRequest);
  if (numberOfGuests) variables.numberOfGuests = numberOfGuests;

  const query = `
        mutation UpdateBookingGuest($id: String!, $alias: String, $notes: String, $earlyCheckin: Boolean, $earlyCheckinAt: String, $lateCheckout: Boolean, $sofaBed: Boolean, $specialRequest: String, $numberOfGuests: Int, $confirmationCode: String) {
          updateBookingGuest(_id: $id, alias: $alias, notes: $notes, earlyCheckin: $earlyCheckin, earlyCheckinAt: $earlyCheckinAt, lateCheckout: $lateCheckout, sofaBed: $sofaBed, specialRequest: $specialRequest, numberOfGuests: $numberOfGuests, confirmationCode: $confirmationCode) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
                description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.updateBookingGuest);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/booking/airbnb-price", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, airbnbPrice } = req.body;

  const query = `
        mutation UpdateBookingAirbnbPrice($id: String!, $airbnbPrice: Float!) {
          updateBookingAirbnbPrice(_id: $id, airbnbPrice: $airbnbPrice) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
                description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, airbnbPrice })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateBookingAirbnbPrice);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/booking/fees", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  // loyaltyPerNight: price the stay's nights again at this discount (resolver updateBookingFees).
  const { id, fees, loyaltyPerNight } = req.body;

  const query = `
        mutation UpdateBookingFees($id: String!, $fees: [FeeInput!]!, $loyaltyPerNight: Float) {
          updateBookingFees(_id: $id, fees: $fees, loyaltyPerNight: $loyaltyPerNight) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
                description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, fees, loyaltyPerNight: typeof loyaltyPerNight === "number" ? loyaltyPerNight : null })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateBookingFees);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/unbook/guest", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id } = req.body;

  const query = `
        mutation UnbookGuest($id: String!) {
          unbookGuest(_id: $id) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
                description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.unbookGuest);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

router.post("/update/booking/airbnb-blocked", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, blocked } = req.body;

  const query = `
        mutation MarkAirBnBBlocked($id: String!, $blocked: Boolean!) {
          markAirBnBBlocked(_id: $id, blocked: $blocked) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              airbnbBlocked
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
              description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, blocked })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.markAirBnBBlocked);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// Flip a stay's reserved (soft hold) flag; returns the updated Day docs for the stay range.
router.post("/update/booking/reserved", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, reserved } = req.body;

  const query = `
        mutation SetBookingReserved($id: String!, $reserved: Boolean!) {
          setBookingReserved(_id: $id, reserved: $reserved) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              airbnbBlocked
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
              description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, reserved })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.setBookingReserved);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// Soft-holds SOME nights of a stay by splitting it (resolver holdNights,
// util/holdSplit). Returns the stay's Day docs, as the whole-stay hold does.
router.post("/update/booking/hold-nights", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, nights } = req.body;
  if (!id || !Array.isArray(nights) || nights.length === 0)
    return res.status(400).json({ error: "Which stay, and which nights?" });

  const query = `
        mutation HoldNights($id: String!, $nights: [String!]!) {
          holdNights(_id: $id, nights: $nights) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              airbnbBlocked
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
              description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, nights })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.holdNights);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

// Record when the GUEST said they would pay for a held stay. "" clears it back
// to unasked. Returns the updated Day docs for the stay range.
router.post("/update/booking/expected-pay-date", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, expectedPayDate } = req.body;

  const query = `
        mutation UpdateBookingExpectedPayDate($id: String!, $expectedPayDate: String!) {
          updateBookingExpectedPayDate(_id: $id, expectedPayDate: $expectedPayDate) {
            id
            calendar
            date
            isAirBnB
            isBlocked
            blockedRooms {
              host
              id
              name
              price
            }
            bookings {
              id
              alias
              notes
              earlyCheckin
              earlyCheckinAt
              lateCheckout
              sofaBed
              specialRequest
              price
              airbnbPrice
              fees {
                label
                amount
              }
              airbnbBlocked
              guest {
                id
                name
                alias
                email
                phone
                numberOfGuests
                returning
                notes
                character
                host
                pricing {
                  id
                  price
                  room
                }
              }
              room {
                id
                host
                name
                price
              }
              description
              duration
              numberOfGuests
              startDate
              endDate
              reserved
              expectedPayDate
              bookedOn
              confirmationCode
            }
          }
        }`;

  sendGraphQLRequest(query, { id, expectedPayDate })
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      res.status(200).json(result.data.updateBookingExpectedPayDate);
    })
    .catch((error: any) => {
      res.status(500).json({ error: error.message });
    });
});

router.put("/update", async (req: Request, res: any) => {
  if (!("user" in req))
    return res.status(401).json({ error: "Invalid or expired token" });

  const { id, isAirBnB, isBlocked, rooms, guests } = req.body;
  const variables: {
    id: string;
    isAirBnB?: boolean;
    isBlocked?: boolean;
    rooms?: string[];
    guests?: string[];
  } = { id };
  if (typeof isAirBnB !== "undefined") variables.isAirBnB = isAirBnB;
  if (typeof isBlocked !== "undefined") variables.isBlocked = isBlocked;
  if (rooms) variables.rooms = rooms;
  if (guests) variables.guests = guests;

  const query = `
        mutation UpdateDay($id: String!, $isAirBnB: Boolean, $isBlocked: Boolean, $room: String, $guest: String) {
          updateDay(_id: $id, isAirBnB: $isAirBnB, isBlocked: $isBlocked, room: $room, guest: $guest) {
            date
            guests
            isAirBnB
            isBlocked
            rooms
          }
        }`;

  sendGraphQLRequest(query, variables)
    .then((result: any) => {
      if (result.errors) {
        return res.status(400).json({ errors: result.errors[0].message });
      }
      // Send the successful login response
      res.status(200).json(result.data.updateDay);
    })
    .catch((error: any) => {
      // Handle errors from the helper function
      res.status(500).json({ error: error.message });
    });
});

export default router;
