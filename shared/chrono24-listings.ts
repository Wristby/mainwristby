import { z } from "zod";

export const MAX_CHRONO24_ALERT_DAYS = 3650;
export const DEFAULT_CHRONO24_LISTING_ALERT_DAYS = 16;
export const chrono24ListingAlertDaysSchema = z.number().int().min(1).max(MAX_CHRONO24_ALERT_DAYS);
const listingText = (max: number) => z.string().trim().max(max);

export const chrono24ListingCreateInputSchema = z.object({
  url: z.string().trim().min(1).max(2000),
  listingDate: z.string().datetime({ offset: true }).optional(),
  alertAfterDays: chrono24ListingAlertDaysSchema,
  notes: listingText(4000).optional().default(""),
});

export const chrono24ListingUpdateInputSchema = z.object({
  url: z.string().trim().min(1).max(2000).optional(),
  listingDate: z.string().datetime({ offset: true }).optional(),
  alertAfterDays: chrono24ListingAlertDaysSchema.optional(),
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

export function getChrono24ListingAgeDays(listingDate: Date | string, now = new Date()): number {
  const listingDateMs = listingDate instanceof Date ? listingDate.getTime() : new Date(listingDate).getTime();
  const elapsed = now.getTime() - listingDateMs;
  if (!Number.isFinite(elapsed) || elapsed <= 0) return 0;
  return Math.floor(elapsed / DAY_MS);
}

export function isChrono24ListingAlertDue(
  listingDate: Date | string,
  alertAfterDays: number,
  now = new Date(),
): boolean {
  const listingDateMs = listingDate instanceof Date ? listingDate.getTime() : new Date(listingDate).getTime();
  return Number.isFinite(listingDateMs)
    && Number.isInteger(alertAfterDays)
    && alertAfterDays > 0
    && now.getTime() >= listingDateMs + alertAfterDays * DAY_MS;
}
