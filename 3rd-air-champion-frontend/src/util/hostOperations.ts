import axios from "axios";
import { jwtDecode, JwtPayload } from "jwt-decode";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

export const getHosts = async (token: string) => {
  return axios
    .post(
      `${BACKEND_ENDPOINT}/host/get`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    )
    .then((result) => {return result.data;})
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};

export const fetchHost = async (id: string, token: string) => {
  return axios
    .post(
      `${BACKEND_ENDPOINT}/host/get/one`,
      { id }, // Payload
      {
        headers: {
          // Correctly place headers here
          Authorization: `Bearer ${token}`,
        },
      }
    )
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateSync = async (
  id: string,
  airbnbsync: string,
  token: string
) => {
  return axios
    .post(
      `${BACKEND_ENDPOINT}/host/update/sync`,
      { id, airbnbsync }, // Payload
      {
        headers: {
          // Correctly place headers here
          Authorization: `Bearer ${token}`,
        },
      }
    )
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateDoorCode = async (
  id: string,
  doorCode: string,
  token: string
) => {
  return axios
    .put(
      `${BACKEND_ENDPOINT}/host/update/doorcode`,
      { id, doorCode },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    )
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

// The cleaning Plan's window, saved with the host so every phone shows the
// same stretch. See MainView's planDays for why it is not per device.
export const updateCleanPlanDays = async (
  id: string,
  cleaningPlanDays: number,
  token: string
) => {
  return axios
    .put(
      `${BACKEND_ENDPOINT}/host/update/cleanplandays`,
      { id, cleaningPlanDays },
      { headers: { Authorization: `Bearer ${token}` } }
    )
    .then((result) => result.data)
    .catch((err) => {
      if (err.response?.data?.errors) throw err.response.data.errors;
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateAirBnBInfo = async (
  id: string,
  data: { doorCode: string; airbnbName: string; airbnbAddress: string; airbnbRating?: number; airbnbReviewCount?: number; airbnbReviewsUrl?: string; airbnbProfileUrl?: string; cohostProfileUrls?: string[]; airbnbSuperhost?: boolean; highlights?: string[]; houseRules: string; cleaningRules?: string; phone: string; contactEmail: string; licenseNumber: string; cancellationFullRefundDays?: number; cancellationHalfRefundDays?: number; venmoUsername?: string; venmoQr?: string },
  token: string
) => {
  return axios
    .put(
      `${BACKEND_ENDPOINT}/host/update/airbnbinfo`,
      { id, ...data },
      { headers: { Authorization: `Bearer ${token}` } }
    )
    .then((result) => result.data)
    .catch((err) => {
      if (err.response?.data?.errors) throw err.response.data.errors;
      throw 'An unexpected error occurred. Please try again.';
    });
};
export const getHost = () => {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Invalid or expired token");

  const payload = jwtDecode<JwtPayload>(token);
  if ("hostId" in payload) return payload.hostId;
  else throw new Error("Invalid account");
};

export const getCohostName = (): string | null => {
  const token = localStorage.getItem("token");
  if (!token) return null;
  const payload = jwtDecode<JwtPayload & { cohostName?: string }>(token);
  return payload.cohostName ?? null;
};