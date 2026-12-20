import dotenv from "dotenv";
import axios from "axios";
import { INTERNAL_GRAPHQL_HEADER, internalGraphQLKey } from "../../util/internalGraphQL";

dotenv.config();

const GRAPHQL_ENDPOINT =
  process.env.GRAPHQL_ENDPOINT || "http://localhost:8080/graphql";

export const sendGraphQLRequest = async (
  query: string,
  variables: Record<string, any> = {},
  token?: string
) => {
  return axios
    .post(
      GRAPHQL_ENDPOINT,
      { query, variables },
      {
        headers: {
          "Content-Type": "application/json",
          // /graphql answers only this server (util/internalGraphQL).
          [INTERNAL_GRAPHQL_HEADER]: internalGraphQLKey(),
        },
      }
    )
    .then((result) => {
      return result.data;
    })
    .catch((error) => {
      throw new Error(
        error.response?.data?.errors?.[0]?.message || "GraphQL query failed"
      );
    });
};
