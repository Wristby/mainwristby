import { describe, expect, it } from "vitest";
import {
  buildRoadToGoalScenario,
  buildRoadToGoalSummary,
  estimateRoadToGoalFundingGapCents,
  rollingProfitGoalCentsSchema,
  type RoadToGoalExpense,
  type RoadToGoalWatch,
} from "./road-to-goal";

describe("rolling profit goal setting", () => {
  it("accepts positive integer cents within the supported range", () => {
    expect(rollingProfitGoalCentsSchema.safeParse(10_000_000).success).toBe(true);
    expect(rollingProfitGoalCentsSchema.safeParse(0).success).toBe(false);
    expect(rollingProfitGoalCentsSchema.safeParse(1.5).success).toBe(false);
    expect(rollingProfitGoalCentsSchema.safeParse(1_000_000_000_001).success).toBe(false);
  });
});

describe("estimateRoadToGoalFundingGapCents", () => {
  it("estimates the full budget and obligations when available cash is zero", () => {
    expect(estimateRoadToGoalFundingGapCents({
      inventoryBudgetCents: 250_000,
      availableBusinessCashCents: 0,
      knownNearTermObligationsCents: 40_000,
    })).toBe(290_000);
  });

  it("returns zero when available cash covers the scenario and obligations", () => {
    expect(estimateRoadToGoalFundingGapCents({
      inventoryBudgetCents: 250_000,
      availableBusinessCashCents: 300_000,
      knownNearTermObligationsCents: 40_000,
    })).toBe(0);
  });

  it("includes obligations that exceed available cash in the funding gap", () => {
    expect(estimateRoadToGoalFundingGapCents({
      inventoryBudgetCents: 250_000,
      availableBusinessCashCents: 20_000,
      knownNearTermObligationsCents: 80_000,
    })).toBe(310_000);
  });

  it("does not estimate a gap when there is no stock-budget scenario", () => {
    expect(estimateRoadToGoalFundingGapCents({
      inventoryBudgetCents: null,
      availableBusinessCashCents: 20_000,
      knownNearTermObligationsCents: 80_000,
    })).toBeNull();
  });
});

function makeWatch(overrides: Partial<RoadToGoalWatch> = {}): RoadToGoalWatch {
  return {
    id: 1,
    brand: "Rolex",
    status: "sold",
    archivedAt: null,
    soldDate: new Date("2026-05-15T10:00:00.000Z"),
    dateSold: null,
    salePrice: 600_000,
    soldPrice: null,
    purchasePrice: 500_000,
    importFee: 1_000,
    serviceFee: 1_000,
    polishFee: 0,
    watchRegister: false,
    watchRegisterFeeSnapshot: null,
    platformFees: 300,
    shippingFee: 100,
    insuranceFee: 50,
    soldPlatform: "Chrono24",
    ...overrides,
  };
}

function makeExpense(overrides: Partial<RoadToGoalExpense> = {}): RoadToGoalExpense {
  return {
    inventoryId: null,
    description: "General business cost",
    amount: 20_000,
    date: new Date("2026-04-10T12:00:00.000Z"),
    category: "rent_storage",
    ...overrides,
  };
}

describe("buildRoadToGoalSummary", () => {
  it("builds 12 Amsterdam calendar-month buckets and applies the goal divided by 12", () => {
    const summary = buildRoadToGoalSummary({
      inventory: [
        makeWatch({ soldDate: new Date("2025-12-31T23:30:00.000Z") }),
        makeWatch({ id: 2, soldDate: new Date("2026-06-01T00:30:00.000Z") }),
      ],
      expenses: [],
      goalCents: 12_000_000,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });

    expect(summary.windowStartKey).toBe("2025-07");
    expect(summary.windowEndKey).toBe("2026-06");
    expect(summary.months).toHaveLength(12);
    expect(summary.monthlyPaceCents).toBe(1_000_000);
    expect(summary.months.find((month) => month.key === "2026-01")?.salesCount).toBe(1);
    expect(summary.months.find((month) => month.key === "2026-06")?.salesCount).toBe(1);
  });

  it("counts recorded business expenses in their month, even without a sale, without double-counting synced watch fees", () => {
    const summary = buildRoadToGoalSummary({
      inventory: [
        makeWatch(),
        makeWatch({ id: 2, status: "sold", salePrice: null, soldDate: new Date("2026-04-12T10:00:00.000Z") }),
        makeWatch({ id: 3, status: "in_stock", soldDate: null, purchasePrice: 250_000 }),
        makeWatch({ id: 4, status: "sold", soldDate: null }),
      ],
      expenses: [
        makeExpense(),
        makeExpense({
          inventoryId: 1,
          description: "Service Fee - Rolex Submariner - Ref#123",
          amount: 1_000,
          date: new Date("2026-05-01T12:00:00.000Z"),
          category: "service",
        }),
        makeExpense({
          inventoryId: 1,
          description: "Extra strap",
          amount: 5_000,
          date: new Date("2026-05-02T12:00:00.000Z"),
          category: "parts",
        }),
      ],
      goalCents: 10_000_000,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });

    const april = summary.months.find((month) => month.key === "2026-04")!;
    const may = summary.months.find((month) => month.key === "2026-05")!;
    expect(april.salesCount).toBe(0);
    expect(april.missingSaleAmountCount).toBe(1);
    expect(april.businessExpensesCents).toBe(20_000);
    expect(april.profitAfterExpensesCents).toBe(-20_000);
    expect(may.grossProfitCents).toBe(100_000);
    expect(may.profitBeforeVatCents).toBe(97_550);
    expect(may.businessExpensesCents).toBe(5_000);
    expect(may.profitAfterExpensesCents).toBe(92_550);
    expect(summary.totals.undatedSoldCount).toBe(1);
    expect(summary.capital.activeInventoryCount).toBe(1);
    expect(summary.capital.activeInventoryPurchaseCapitalCents).toBe(250_000);
    expect(summary.capital.actualCashGapAvailable).toBe(false);
  });

  it("uses the legacy sale amount and preserves a recorded zero sale", () => {
    const summary = buildRoadToGoalSummary({
      inventory: [
        makeWatch({ salePrice: 0, soldPrice: 400_000 }),
        makeWatch({ id: 2, salePrice: 0, soldPrice: 0 }),
      ],
      expenses: [],
      goalCents: 10_000_000,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });

    const may = summary.months.find((month) => month.key === "2026-05")!;
    expect(may.salesCount).toBe(2);
    expect(may.revenueCents).toBe(400_000);
    expect(may.grossProfitCents).toBe(-600_000);
  });
});

describe("buildRoadToGoalScenario", () => {
  function makeSummary(goalCents = 1_200_000) {
    return buildRoadToGoalSummary({
      inventory: [],
      expenses: [],
      goalCents,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });
  }

  const defaultScenario = {
    monthlySales: 2,
    averageProfitPerSaleAfterExpensesCents: 50_000,
    stockTurnaroundMonths: 3,
    averagePurchasePriceCents: 80_000,
    availableBusinessCashCents: 200_000,
    knownNearTermObligationsCents: 20_000,
  };

  it("projects scenario profit into the rolling window as actual months roll out", () => {
    const summary = buildRoadToGoalSummary({
      inventory: [
        makeWatch({ soldDate: new Date("2025-07-15T10:00:00.000Z") }),
        makeWatch({ id: 2, soldDate: new Date("2026-06-15T10:00:00.000Z") }),
      ],
      expenses: [],
      goalCents: 1_200_000,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });

    const scenario = buildRoadToGoalScenario(summary, defaultScenario);

    expect(scenario.projections).toHaveLength(12);
    expect(scenario.projections[0]).toMatchObject({
      monthKey: "2026-07",
      monthOffset: 1,
      projectedProfitCents: 100_000,
      rollingProfitCents: 197_550,
    });
    expect(scenario.projections[11]).toMatchObject({
      monthKey: "2027-06",
      rollingProfitCents: 1_200_000,
      goalReached: true,
    });
    expect(scenario.targetAttainmentMonth).toBe(12);
    expect(scenario.projectedAnnualProfitCents).toBe(1_200_000);
  });

  it("counts an exact goal match as attained and includes the current actual result", () => {
    const summary = buildRoadToGoalSummary({
      inventory: [makeWatch({ salePrice: 1_702_450 })],
      expenses: [],
      goalCents: 1_200_000,
      vatRatePercent: 21,
      defaultWatchRegisterFeeCents: 600,
      now: new Date("2026-06-15T10:00:00.000Z"),
    });
    const scenario = buildRoadToGoalScenario(summary, {
      ...defaultScenario,
      monthlySales: 0,
      averageProfitPerSaleAfterExpensesCents: 0,
    });

    expect(scenario.targetAttainmentMonth).toBe(0);
    expect(scenario.projections[0].goalReached).toBe(true);
  });

  it("does not mark the goal reached when the projected rolling result stays below it", () => {
    const scenario = buildRoadToGoalScenario(makeSummary(), {
      ...defaultScenario,
      monthlySales: 1,
      averageProfitPerSaleAfterExpensesCents: 1_000,
    });

    expect(scenario.targetAttainmentMonth).toBeNull();
    expect(scenario.projections.every((month) => !month.goalReached)).toBe(true);
  });

  it("estimates working capital from monthly sales and turnaround without saving records", () => {
    const scenario = buildRoadToGoalScenario(makeSummary(), defaultScenario);

    expect(scenario.stockWorkingCapitalCents).toBe(480_000);
    expect(scenario.estimatedFundingGapCents).toBe(300_000);
    expect(scenario.assumptions).toEqual(defaultScenario);
  });

  it("leaves working capital unavailable when there is no purchase-cost baseline", () => {
    const scenario = buildRoadToGoalScenario(makeSummary(), {
      ...defaultScenario,
      averagePurchasePriceCents: null,
    });

    expect(scenario.stockWorkingCapitalCents).toBeNull();
    expect(scenario.estimatedFundingGapCents).toBeNull();
  });
});
