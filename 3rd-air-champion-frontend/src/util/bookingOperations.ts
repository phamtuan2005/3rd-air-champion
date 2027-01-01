import axios from "axios";
const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

export const getAvailableRooms = async (
  request: {
    calendar: string;
    date: string;
    duration: number;
  },
  token: string
) => {
  const params = new URLSearchParams({
    calendar: request.calendar,
    date: request.date,
    duration: String(request.duration),
  });
  return axios
    .get(`${BACKEND_ENDPOINT}/day/available-rooms?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then(
      (result) =>
        result.data as {
          id: string;
          name: string;
          price: number;
          roomCode: string;
          color?: string;
        }[]
    )
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

export const postBooking = async (
  request: {
    calendar: string;
    date: string;
    guest: string;
    isAirBnB: boolean;
    numberOfGuests: number;
    room: string;
    duration: number;
    reserved?: boolean;
    /** Each night at its own price, as TiBook books it (util/nightPrice). */
    byNight?: boolean;
  },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/book/range`, request, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateBookingGuest = async (
  request: {
    id: string;
    notes?: string;
    earlyCheckin?: boolean;
    earlyCheckinAt?: string;
    lateCheckout?: boolean;
    sofaBed?: boolean;
    specialRequest?: string;
    numberOfGuests?: number;
    alias?: string;
    confirmationCode?: string;
  },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/guest`, request, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateBookingAirbnbPrice = async (
  request: {
    id: string;
    airbnbPrice: number;
  },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/airbnb-price`, request, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateBookingFees = async (
  request: {
    id: string;
    fees: { label: string; amount: number }[];
    /** Prices the nights again at this discount (0 for none); `fees` is then only the rest. */
    loyaltyPerNight?: number;
  },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/fees`, request, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

// When the guest said they would pay. "" clears it back to unasked.
export const updateBookingExpectedPayDate = async (
  request: { id: string; expectedPayDate: string },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/expected-pay-date`, request, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

export const markAirBnBBlocked = async (
  request: { id: string; blocked: boolean },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/airbnb-blocked`, request, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

// Soft-hold SOME nights of a stay (yyyy-MM-dd): the server splits it so those
// nights are a held stay of their own. Resolves with the stay's Day docs.
export const holdBookingNights = async (request: { id: string; nights: string[] }, token: string) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/hold-nights`, request, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then((result) => result.data)
    .catch((err) => {
      const d = err.response?.data;
      if (d?.errors || d?.error) throw d.errors ?? d.error;
      throw "An unexpected error occurred. Please try again.";
    });
};

// Flip a stay's reserved (soft hold) flag; resolves with the updated Day docs.
export const updateBookingReserved = async (
  request: { id: string; reserved: boolean },
  token: string
) => {
  return axios
    .post(`${BACKEND_ENDPOINT}/day/update/booking/reserved`, request, {
      headers: { Authorization: `Bearer ${token}` },
    })
    .then((result) => result.data)
    .catch((err) => {
      if (err.response && err.response.data && err.response.data.errors) {
        throw err.response.data.errors;
      }
      throw "An unexpected error occurred. Please try again.";
    });
};

export const updateUnbookGuest = async (id: string, token: string) => {
  return axios
    .post(
      `${BACKEND_ENDPOINT}/day/update/unbook/guest`,
      { id },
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
      // Default error message if no backend message is available
      throw "An unexpected error occurred. Please try again.";
    });
};
