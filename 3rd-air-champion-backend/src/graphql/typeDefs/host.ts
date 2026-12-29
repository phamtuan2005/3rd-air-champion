import gql from "graphql-tag";

export const hostDefs = gql`
  type AirBnBSync {
    room: ID
    link: String
  }

  type AutoSyncRun {
    at: String
    added: Int
    removed: Int
    addedKeys: [String]
    error: String
  }

  type Host {
    id: ID!
    email: String!
    password: String!
    name: String!
    rooms: [ID]
    airbnbsync: [AirBnBSync]
    lastAutoSync: AutoSyncRun
    calendar: ID
    guests: [ID]
    cohosts: [ID]
    doorCode: String
    airbnbName: String
    airbnbAddress: String
    airbnbRating: Float
    airbnbReviewCount: Int
    # True when the count and rating above are counted from the reviews on record.
    reviewsFromRecord: Boolean
    airbnbReviewsUrl: String
    airbnbProfileUrl: String
    cohostProfileUrls: [String]
    airbnbSuperhost: Boolean
    highlights: [String]
    houseRules: String
    cleaningRules: String
    cleaningPlanDays: Int
    phone: String
    contactEmail: String
    licenseNumber: String
    cancellationFullRefundDays: Int
    cancellationHalfRefundDays: Int
    venmoUsername: String
    venmoQr: String
    createdAt: String
    updatedAt: String
  }

  type Query {
    hosts: [Host]
    host(_id: String!): Host!
  }

  type Mutation {
    createHost(email: String!, name: String!, password: String!): Host!
    updateHost(
      _id: String!
      email: String
      name: String
      password: String
      airbnbsync: String
      doorCode: String
      airbnbName: String
      airbnbAddress: String
      airbnbRating: Float
      airbnbReviewCount: Int
      airbnbReviewsUrl: String
      airbnbProfileUrl: String
      cohostProfileUrls: [String]
      airbnbSuperhost: Boolean
      highlights: [String]
      houseRules: String
      cleaningRules: String
      cleaningPlanDays: Int
      phone: String
      contactEmail: String
      licenseNumber: String
      cancellationFullRefundDays: Int
      cancellationHalfRefundDays: Int
      venmoUsername: String
      venmoQr: String
    ): Host!
    deleteCohosts(_id: String!, cohostIds: [String]!): Host!
    deleteGuests(_id: String!, guestIds: [String!]!): Host!
    deleteRooms(_id: String!, roomIds: [String!]!): Host!
  }
`;