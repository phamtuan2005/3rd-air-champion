import z from "zod";

export const guestUpdateZodObject = z.object({
  alias: z
    .string()
    .min(3, "Must be at least 3 characters long")
    .regex(/^[^!@#$%^&*()_+=[\]{};:"\\|,<>/?~]+$/, {
      message: "Name cannot contain a special character",
    }),
  notes: z.string().optional(),
  earlyCheckin: z.boolean().optional(),
  // "HH:mm" or "" (util/earlyCheckin).
  earlyCheckinAt: z.string().optional(),
  lateCheckout: z.boolean().optional(),
  sofaBed: z.boolean().optional(),
  specialRequest: z.string().max(300, "Keep it under 300 characters").optional(),
  numberOfGuests: z
    .number("Must be a number")
    .min(1, { message: "Must be at least 1 guest" }),
});

export type guestUpdateSchema = z.infer<typeof guestUpdateZodObject>;