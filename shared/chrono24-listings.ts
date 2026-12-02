import { z } from "zod";

export const MAX_CHRONO24_ALERT_DAYS = 3650;
const listingText = (max: number) => z.string().trim().max(max);

export const chrono24ListingCreateInputSchema = z.object({
  url: z.string().trim().min(1).max(2000),
  alertAfterDays: z.number().int().min(1).max(MAX_CHRONO24_ALERT_DAYS),
  notes: listingText(4000).optional().default(""),
});

export const chrono24ListingUpdateInputSchema = z.object({
  url: z.string().trim().min(1).max(2000).optional(),
  alertAfterDays: z.number().int().min(1).max(MAX_CHRONO24_ALERT_DAYS).optional(),
  brand: listingText(200).optional(),
  model: listingText(300).optional(),
  reference: listingText(200).optional(),
  priceText: listingText(200).optional(),
  scopeOfDelivery: listingText(1000).optional(),
  notes: listingText(4000).optional(),
  boxIncluded: z.boolean().nullable().optional(),
  papersIncluded: z.boolean().nullable().optional(),
});

export type Chrono24ListingCreateInput = z.infer<typeof chrono24ListingCreateInputSchema>;
export type Chrono24ListingUpdateInput = z.infer<typeof chrono24ListingUpdateInputSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

export function getChrono24ListingAgeDays(addedAt: Date | string, now = new Date()): number {
  const addedAtMs = addedAt instanceof Date ? addedAt.getTime() : new Date(addedAt).getTime();
  const elapsed = now.getTime() - addedAtMs;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return Math.floor(elapsed / DAY_MS);
}

export function isChrono24ListingAlertDue(
  addedAt: Date | string,
  alertAfterDays: number,
  now = new Date(),
): boolean {
  const addedAtMs = addedAt instanceof Date ? addedAt.getTime() : new Date(addedAt).getTime();
  return Number.isFinite(addedAtMs)
    && Number.isInteger(alertAfterDays)
    && alertAfterDays > 0
    && now.getTime() >= addedAtMs + alertAfterDays * DAY_MS;
}
