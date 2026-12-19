import gql from "graphql-tag";

export const bookingRequestDefs = gql`
  type BookingRequest {
    id: ID!
    host: ID!
    guestName: String!
    guestPhone: String!
    date: Date!
    room: ID!
    duration: Int!
    numberOfGuests: Int!
    status: String!
    notes: String
    # "" for TiBook, "assistant" for the AI-assistant connector. Read only:
    # the server sets it, so no mutation takes it.
    source: String
    # A chat app the guest is also on: "", "whatsapp", "zalo", "wechat" or
    # "messenger"; messagingId is their WeChat ID or Messenger username.
    messagingApp: String
    messagingId: String
    createdAt: String!
    updatedAt: String!
  }

  type Query {
    bookingRequests: [BookingRequest]
    bookingRequest(_id: String!): BookingRequest!
    bookingRequestsByHost(hostId: String!): [BookingRequest]
    bookingRequestsByGuest(hostId: String!, phone: String!): [BookingRequest]
  }

  type Mutation {
    createBookingRequest(host: String!, guestName: String!, guestPhone: String!, date: Date!, room: String!, duration: Int!, numberOfGuests: Int!, notes: String, messagingApp: String, messagingId: String): BookingRequest!
    updateBookingRequest(_id: String!, status: String!): BookingRequest!
    deleteBookingRequest(_id: String!): Boolean!
  }
`;