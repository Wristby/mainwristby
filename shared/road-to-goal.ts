import { z } from "zod";
import type { Expense, InventoryItem } from "./schema";
import { getSaleAmount } from "./reporting";
import { getSoldDate } from "./sold-date";
import { calculateWatchFinancials } from "./watch-financials";

export const ROAD_TO_GOAL_TIME_ZONE = "Europe/Amsterdam";
export const DEFAULT_ROLLING_PROFIT_GOAL_CENTS = 10_000_000;
export const rollingProfitGoalCentsSchema = z.number().finite().int().min(100).max(1_000_000_000_000);
export const cashPlanningAmountCentsSchema = z.number().safe().int().min(0).max(1_000_000_000_000);

export const roadToGoalScenarioInputSchema = z.object({
  monthlySales: z.number().finite().min(0).max(1_000),
  averageProfitPerSaleAfterExpensesCents: z.number().safe().int().min(-100_000_000).max(100_000_000),
  stockTurnaroundMonths: z.number().finite().min(0).max(36),
  averagePurchasePriceCents: z.number().safe().int().min(0).max(1_000_000_000).nullable(),
  availableBusinessCashCents: cashPlanningAmountCentsSchema,
  knownNearTermObligationsCents: cashPlanningAmountCentsSchema,
});

const roadToGoalScenarioProjectionMonthSchema = z.object({
  monthKey: z.string(),
  monthOffset: z.number().int().min(1).max(12),
  projectedProfitCents: z.number().safe().int(),
  rollingProfitCents: z.number().safe().int(),
  goalReached: z.boolean(),
});

export const roadToGoalScenarioSchema = z.object({
  assumptions: roadToGoalScenarioInputSchema,
  currentRollingProfitCents: z.number().safe().int(),
  goalCents: z.number().safe().int().nonnegative(),
  projectedMonthlyProfitCents: z.number().safe().int(),
  projectedAnnualProfitCents: z.number().safe().int(),
  targetAttainmentMonth: z.number().int().min(0).max(12).nullable(),
  stockWorkingCapitalCents: z.number().safe().int().nonnegative().nullable(),
  estimatedFundingGapCents: z.number().safe().int().nonnegative().nullable(),
  projections: z.array(roadToGoalScenarioProjectionMonthSchema).length(12),
});

export function estimateRoadToGoalFundingGapCents({
  inventoryBudgetCents,
  availableBusinessCashCents,
  knownNearTermObligationsCents,
}: {
  inventoryBudgetCents: number | null;
  availableBusinessCashCents: number;
  knownNearTermObligationsCents: number;
}): number | null {
  if (inventoryBudgetCents == null) return null;
  return Math.max(
    0,
    inventoryBudgetCents + knownNearTermObligationsCents - availableBusinessCashCents,
  );
}

const roadToGoalMonthSchema = z.object({
  key: z.string(),
  label: z.string(),
  fullLabel: z.string(),
  salesCount: z.number().int().nonnegative(),
  missingSaleAmountCount: z.number().int().nonnegative(),
  revenueCents: z.number().int(),
  grossProfitCents: z.number().int(),
  profitBeforeVatCents: z.number().int(),
  businessExpensesCents: z.number().int(),
  profitAfterExpensesCents: z.number().int(),
  estimatedVatCents: z.number().int().nonnegative(),
});

const groupedPerformanceSchema = z.object({
  name: z.string(),
  salesCount: z.number().int().nonnegative(),
  grossProfitCents: z.number().int(),
  profitBeforeVatCents: z.number().int(),
});

const expenseCategorySchema = z.object({
  category: z.string(),
  count: z.number().int().nonnegative(),
  amountCents: z.number().int(),
});

export const roadToGoalSummarySchema = z.object({
  goalCents: z.number().int().nonnegative(),
  monthlyPaceCents: z.number().nonnegative(),
  windowStartKey: z.string(),
  windowEndKey: z.string(),
  months: z.array(roadToGoalMonthSchema).length(12),
  totals: z.object({
    salesCount: z.number().int().nonnegative(),
    missingSaleAmountCount: z.number().int().nonnegative(),
    undatedSoldCount: z.number().int().nonnegative(),
    revenueCents: z.number().int(),
    grossProfitCents: z.number().int(),
    profitBeforeVatCents: z.number().int(),
    businessExpensesCents: z.number().int(),
    profitAfterExpensesCents: z.number().int(),
    estimatedVatCents: z.number().int().nonnegative(),
  }),
  capital: z.object({
    activeInventoryCount: z.number().int().nonnegative(),
    activeInventoryPurchaseCapitalCents: z.number().int().nonnegative(),
    averagePurchasePriceCents: z.number().nonnegative().nullable(),
    averageProfitPerSaleAfterExpensesCents: z.number().nullable(),
    currentSalesPerMonth: z.number().nonnegative(),
    salesNeededPerMonthAtCurrentProfit: z.number().nonnegative().nullable(),
    additionalSalesPerMonthAtCurrentProfit: z.number().nonnegative().nullable(),
    illustrativeMonthlyStockBudgetCents: z.number().nonnegative().nullable(),
    actualCashGapAvailable: z.literal(false),
  }),
  cashPlanning: z.object({
    availableBusinessCashCents: cashPlanningAmountCentsSchema,
    knownNearTermObligationsCents: cashPlanningAmountCentsSchema,
    estimatedFundingGapCents: z.number().safe().int().nonnegative().nullable(),
  }),
  brandPerformance: z.array(groupedPerformanceSchema).max(8),
  platformPerformance: z.array(groupedPerformanceSchema).max(8),
  expensesByCategory: z.array(expenseCategorySchema).max(12),
});

const insightSchema = z.object({
  title: z.string().min(1).max(120),
  explanation: z.string().min(1).max(600),
  evidenceKeys: z.array(z.string()).max(4),
  confidence: z.enum(["high", "medium", "low"]),
});

export const roadToGoalAnalysisSchema = z.object({
  overview: z.string().min(1).max(700),
  wins: z.array(insightSchema).max(3),
  risks: z.array(insightSchema).max(3),
  recommendations: z.array(insightSchema).max(3),
});

export type RoadToGoalSummary = z.infer<typeof roadToGoalSummarySchema>;
export type RoadToGoalAnalysis = z.infer<typeof roadToGoalAnalysisSchema>;
export type RoadToGoalScenarioInput = z.infer<typeof roadToGoalScenarioInputSchema>;
export type RoadToGoalScenario = z.infer<typeof roadToGoalScenarioSchema>;

export type RoadToGoalWatch = Pick<
  InventoryItem,
  | "id"
  | "brand"
  | "status"
  | "archivedAt"
  | "soldDate"
  | "dateSold"
  | "salePrice"
  | "soldPrice"
  | "purchasePrice"
  | "importFee"
  | "serviceFee"
  | "polishFee"
  | "watchRegister"
  | "watchRegisterFeeSnapshot"
  | "platformFees"
  | "shippingFee"
  | "insuranceFee"
  | "soldPlatform"
>;

export type RoadToGoalExpense = Pick<
  Expense,
  "inventoryId" | "description" | "amount" | "date" | "category"
>;

const MIRRORED_WATCH_FEE_LABELS = [
  "Service Fee",
  "Polish Fee",
  "Platform Fees",
  "Shipping Fee",
  "Insurance Fee",
  "Import Fee",
  "Watch Register Fee",
];

function monthParts(date: Date): { year: number; month: number } | null {
  if (!Number.isFinite(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ROAD_TO_GOAL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return Number.isInteger(year) && month >= 1 && month <= 12 ? { year, month } : null;
}

function monthKey(date: Date): string | null {
  const parts = monthParts(date);
  return parts ? `${parts.year}-${String(parts.month).padStart(2, "0")}` : null;
}

function getTrailingMonthKeys(now: Date): string[] {
  const current = monthParts(now);
  if (!current) return [];
  const currentIndex = current.year * 12 + current.month - 1;
  return Array.from({ length: 12 }, (_, index) => {
    const value = currentIndex - (11 - index);
    const year = Math.floor(value / 12);
    const month = (value % 12) + 1;
    return `${year}-${String(month).padStart(2, "0")}`;
  });
}

function nextMonthKey(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

function formatMonth(key: string, options: Intl.DateTimeFormatOptions): string {
  const [year, month] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: ROAD_TO_GOAL_TIME_ZONE,
    ...options,
  }).format(new Date(Date.UTC(year, month - 1, 15, 12)));
}

function isMirroredWatchFee(expense: RoadToGoalExpense): boolean {
  if (expense.inventoryId == null) return false;
  const description = expense.description.trim().toLocaleLowerCase("en");
  return MIRRORED_WATCH_FEE_LABELS.some((label) =>
    description.startsWith(label.toLocaleLowerCase("en")),
  );
}

function asFiniteCents(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
}

function emptyMonth(key: string) {
  return {
    key,
    label: formatMonth(key, { month: "short" }),
    fullLabel: formatMonth(key, { month: "long", year: "numeric" }),
    salesCount: 0,
    missingSaleAmountCount: 0,
    revenueCents: 0,
    grossProfitCents: 0,
    profitBeforeVatCents: 0,
    businessExpensesCents: 0,
    profitAfterExpensesCents: 0,
    estimatedVatCents: 0,
  };
}

export function buildRoadToGoalSummary({
  inventory,
  expenses,
  goalCents,
  vatRatePercent,
  defaultWatchRegisterFeeCents,
  availableBusinessCashCents = 0,
  knownNearTermObligationsCents = 0,
  now = new Date(),
}: {
  inventory: readonly RoadToGoalWatch[];
  expenses: readonly RoadToGoalExpense[];
  goalCents: number;
  vatRatePercent: number;
  defaultWatchRegisterFeeCents: number;
  availableBusinessCashCents?: number;
  knownNearTermObligationsCents?: number;
  now?: Date;
}): RoadToGoalSummary {
  const monthKeys = getTrailingMonthKeys(now);
  if (monthKeys.length !== 12) {
    throw new Error("A valid date is required to build the rolling profit summary.");
  }
  const monthKeySet = new Set(monthKeys);
  const monthsByKey = new Map(monthKeys.map((key) => [key, emptyMonth(key)]));
  const brandTotals = new Map<string, { salesCount: number; grossProfitCents: number; profitBeforeVatCents: number }>();
  const platformTotals = new Map<string, { salesCount: number; grossProfitCents: number; profitBeforeVatCents: number }>();
  const expenseTotals = new Map<string, { count: number; amountCents: number }>();
  let undatedSoldCount = 0;

  for (const watch of inventory) {
    if (watch.status !== "sold") continue;
    const soldDate = getSoldDate(watch);
    if (!soldDate) {
      undatedSoldCount += 1;
      continue;
    }
    const key = monthKey(soldDate);
    if (!key || !monthKeySet.has(key)) continue;
    const month = monthsByKey.get(key)!;
    const saleAmount = getSaleAmount(watch);
    if (saleAmount == null || !Number.isFinite(saleAmount)) {
      month.missingSaleAmountCount += 1;
      continue;
    }

    const purchasePriceCents = asFiniteCents(watch.purchasePrice);
    const financials = calculateWatchFinancials(
      watch,
      saleAmount,
      Number.isFinite(vatRatePercent) ? Math.max(0, vatRatePercent) : 0,
      asFiniteCents(watch.watchRegisterFeeSnapshot ?? defaultWatchRegisterFeeCents),
      true,
    );
    const grossProfitCents = Math.round(saleAmount) - purchasePriceCents;
    month.salesCount += 1;
    month.revenueCents += Math.round(saleAmount);
    month.grossProfitCents += grossProfitCents;
    month.profitBeforeVatCents += financials.profitCents;
    month.estimatedVatCents += financials.vatAmountCents;

    const brand = watch.brand.trim() || "Not recorded";
    const platform = watch.soldPlatform?.trim() || "Not recorded";
    for (const [map, name] of [[brandTotals, brand], [platformTotals, platform]] as const) {
      const group = map.get(name) ?? { salesCount: 0, grossProfitCents: 0, profitBeforeVatCents: 0 };
      group.salesCount += 1;
      group.grossProfitCents += grossProfitCents;
      group.profitBeforeVatCents += financials.profitCents;
      map.set(name, group);
    }
  }

  for (const expense of expenses) {
    if (!Number.isFinite(expense.amount) || isMirroredWatchFee(expense)) continue;
    const date = expense.date instanceof Date ? expense.date : new Date(expense.date);
    const key = monthKey(date);
    if (!key || !monthKeySet.has(key)) continue;
    const amountCents = Math.round(expense.amount);
    const month = monthsByKey.get(key)!;
    month.businessExpensesCents += amountCents;
    const category = expense.category || "other";
    const group = expenseTotals.get(category) ?? { count: 0, amountCents: 0 };
    group.count += 1;
    group.amountCents += amountCents;
    expenseTotals.set(category, group);
  }

  const months = Array.from(monthsByKey.values()).map((month) => ({
    ...month,
    profitAfterExpensesCents: month.profitBeforeVatCents - month.businessExpensesCents,
  }));
  const totals = months.reduce(
    (total, month) => ({
      salesCount: total.salesCount + month.salesCount,
      missingSaleAmountCount: total.missingSaleAmountCount + month.missingSaleAmountCount,
      revenueCents: total.revenueCents + month.revenueCents,
      grossProfitCents: total.grossProfitCents + month.grossProfitCents,
      profitBeforeVatCents: total.profitBeforeVatCents + month.profitBeforeVatCents,
      businessExpensesCents: total.businessExpensesCents + month.businessExpensesCents,
      profitAfterExpensesCents: total.profitAfterExpensesCents + month.profitAfterExpensesCents,
      estimatedVatCents: total.estimatedVatCents + month.estimatedVatCents,
    }),
    {
      salesCount: 0,
      missingSaleAmountCount: 0,
      revenueCents: 0,
      grossProfitCents: 0,
      profitBeforeVatCents: 0,
      businessExpensesCents: 0,
      profitAfterExpensesCents: 0,
      estimatedVatCents: 0,
    },
  );

  const activeInventory = inventory.filter((watch) => watch.status !== "sold" && watch.archivedAt == null);
  const activeInventoryPurchaseCapitalCents = activeInventory.reduce(
    (total, watch) => total + Math.max(0, asFiniteCents(watch.purchasePrice)),
    0,
  );
  const soldWatches = inventory.filter((watch) => {
    if (watch.status !== "sold") return false;
    const soldDate = getSoldDate(watch);
    const key = soldDate ? monthKey(soldDate) : null;
    return !!key && monthKeySet.has(key) && getSaleAmount(watch) != null;
  });
  const averagePurchasePriceCents = soldWatches.length
    ? soldWatches.reduce((total, watch) => total + asFiniteCents(watch.purchasePrice), 0) / soldWatches.length
    : null;
  const averageProfitPerSaleAfterExpensesCents = totals.salesCount
    ? totals.profitAfterExpensesCents / totals.salesCount
    : null;
  const monthlyPaceCents = Math.max(0, goalCents) / 12;
  const salesNeededPerMonthAtCurrentProfit = averageProfitPerSaleAfterExpensesCents != null
      && averageProfitPerSaleAfterExpensesCents > 0
    ? monthlyPaceCents / averageProfitPerSaleAfterExpensesCents
    : null;
  const currentSalesPerMonth = totals.salesCount / 12;
  const illustrativeMonthlyStockBudgetCents = salesNeededPerMonthAtCurrentProfit == null || averagePurchasePriceCents == null
    ? null
    : Math.max(0, Math.round(salesNeededPerMonthAtCurrentProfit * averagePurchasePriceCents));
  const safeAvailableBusinessCashCents = cashPlanningAmountCentsSchema.parse(availableBusinessCashCents);
  const safeKnownNearTermObligationsCents = cashPlanningAmountCentsSchema.parse(knownNearTermObligationsCents);

  const toGroups = (groups: typeof brandTotals) => Array.from(groups, ([name, values]) => ({ name, ...values }))
    .sort((a, b) => b.profitBeforeVatCents - a.profitBeforeVatCents || b.salesCount - a.salesCount)
    .slice(0, 8);

  return roadToGoalSummarySchema.parse({
    goalCents: Math.max(0, Math.round(goalCents)),
    monthlyPaceCents,
    windowStartKey: monthKeys[0],
    windowEndKey: monthKeys[11],
    months: months.map((month) => roadToGoalMonthSchema.parse(month)),
    totals: {
      ...totals,
      undatedSoldCount,
    },
    capital: {
      activeInventoryCount: activeInventory.length,
      activeInventoryPurchaseCapitalCents,
      averagePurchasePriceCents,
      averageProfitPerSaleAfterExpensesCents,
      currentSalesPerMonth,
      salesNeededPerMonthAtCurrentProfit,
      additionalSalesPerMonthAtCurrentProfit: salesNeededPerMonthAtCurrentProfit == null
        ? null
        : Math.max(0, salesNeededPerMonthAtCurrentProfit - currentSalesPerMonth),
      illustrativeMonthlyStockBudgetCents,
      actualCashGapAvailable: false,
    },
    cashPlanning: {
      availableBusinessCashCents: safeAvailableBusinessCashCents,
      knownNearTermObligationsCents: safeKnownNearTermObligationsCents,
      estimatedFundingGapCents: estimateRoadToGoalFundingGapCents({
        inventoryBudgetCents: illustrativeMonthlyStockBudgetCents,
        availableBusinessCashCents: safeAvailableBusinessCashCents,
        knownNearTermObligationsCents: safeKnownNearTermObligationsCents,
      }),
    },
    brandPerformance: toGroups(brandTotals),
    platformPerformance: toGroups(platformTotals),
    expensesByCategory: Array.from(expenseTotals, ([category, values]) => ({ category, ...values }))
      .sort((a, b) => b.amountCents - a.amountCents)
      .slice(0, 12),
  });
}

/**
 * Models the next twelve rolling-window positions without changing actual
 * inventory, expense, or cash-planning records.
 */
export function buildRoadToGoalScenario(
  summary: RoadToGoalSummary,
  input: RoadToGoalScenarioInput,
): RoadToGoalScenario {
  const assumptions = roadToGoalScenarioInputSchema.parse(input);
  const projectedMonthlyProfitCents = Math.round(
    assumptions.monthlySales * assumptions.averageProfitPerSaleAfterExpensesCents,
  );
  const projectedAnnualProfitCents = projectedMonthlyProfitCents * 12;
  const rollingWindow = summary.months.map((month) => month.profitAfterExpensesCents);
  const currentRollingProfitCents = rollingWindow.reduce((total, month) => total + month, 0);
  let targetAttainmentMonth: number | null = currentRollingProfitCents >= summary.goalCents ? 0 : null;
  let monthKey = nextMonthKey(summary.windowEndKey);
  const projections = Array.from({ length: 12 }, (_, index) => {
    rollingWindow.shift();
    rollingWindow.push(projectedMonthlyProfitCents);
    const rollingProfitCents = rollingWindow.reduce((total, month) => total + month, 0);
    const goalReached = rollingProfitCents >= summary.goalCents;
    const monthOffset = index + 1;
    if (targetAttainmentMonth == null && goalReached) {
      targetAttainmentMonth = monthOffset;
    }
    const projection = {
      monthKey,
      monthOffset,
      projectedProfitCents: projectedMonthlyProfitCents,
      rollingProfitCents,
      goalReached,
    };
    monthKey = nextMonthKey(monthKey);
    return projection;
  });

  const stockWorkingCapitalCents = assumptions.averagePurchasePriceCents == null
    ? null
    : Math.max(0, Math.round(
      assumptions.monthlySales
        * assumptions.averagePurchasePriceCents
        * assumptions.stockTurnaroundMonths,
    ));

  return roadToGoalScenarioSchema.parse({
    assumptions,
    currentRollingProfitCents,
    goalCents: summary.goalCents,
    projectedMonthlyProfitCents,
    projectedAnnualProfitCents,
    targetAttainmentMonth,
    stockWorkingCapitalCents,
    estimatedFundingGapCents: estimateRoadToGoalFundingGapCents({
      inventoryBudgetCents: stockWorkingCapitalCents,
      availableBusinessCashCents: assumptions.availableBusinessCashCents,
      knownNearTermObligationsCents: assumptions.knownNearTermObligationsCents,
    }),
    projections,
  });
}
