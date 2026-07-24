import { z } from "zod";

/**
 * The API error shape returned by every Next.js API route on failure,
 * consumed consistently by the frontend (blueprint section 21: Error Handling).
 */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
  }),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;
