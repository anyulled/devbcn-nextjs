import { z } from "zod";

export const jobOfferSchema = z.object({
  title: z.string().min(3, "Title is too short").max(255, "Title is too long"),
  location: z.string().max(255, "Location is too long").optional(),
  url: z.string().pipe(z.string().url("Invalid URL")).optional().or(z.literal("")),
  text: z.string().min(10, "Description is too short").max(5000, "Description cannot exceed 5000 characters"),
});

export type JobOfferValues = z.infer<typeof jobOfferSchema>;
