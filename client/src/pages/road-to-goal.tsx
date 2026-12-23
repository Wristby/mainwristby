import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  Info,
  Loader2,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAnalyzeRoadToGoal, useRoadToGoalSummary } from "@/hooks/use-road-to-goal";
import { useUpdateSetting } from "@/hooks/use-settings";
import { useToast } from "@/hooks/use-toast";
import {
  buildRoadToGoalScenario,
  type RoadToGoalAnalysis,
  type RoadToGoalScenarioInput,
  type RoadToGoalSummary,
} from "@shared/road-to-goal";

const MONEY = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const MONEY_PRECISE = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SALES_PER_MONTH = new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const EVIDENCE_LABELS: Record<string, string> = {
  rolling_profit: "12-month profit",
  rolling_goal: "rolling goal",
  goal_gap: "goal gap",
  monthly_pace: "monthly pace",
  monthly_trend: "monthly trend",
  sales_volume: "sales volume",
  average_profit_per_sale: "average profit per sale",
  active_inventory_capital: "capital in current stock",
  sales_needed: "sales needed",
  stock_budget_scenario: "stock budget scenario",
  brand_performance: "brand results",
  sales_platform_performance: "sales platform results",
  expense_categories: "expense categories",
  vat_estimate: "VAT estimate",
  data_quality: "data completeness",
  cash_planning_estimate: "cash planning estimate",
};

function money(cents: number, precise = false) {
  return (precise ? MONEY_PRECISE : MONEY).format(cents / 100);
}

function signedMoney(cents: number) {
  if (cents < 0) return `−${money(Math.abs(cents))}`;
  return money(cents);
}

function percent(value: number) {
  return `${value.toLocaleString("de-DE", { maximumFractionDigits: 1 })}%`;
}

function salesPerMonth(value: number | null) {
  return value == null ? "Not available" : `${SALES_PER_MONTH.format(value)} / month`;
}

function StatCard({
  title,
  amount,
  detail,
  icon: Icon,
  tone = "green",
}: {
  title: string;
  amount: string;
  detail: string;
  icon: typeof CircleDollarSign;
  tone?: "green" | "blue" | "amber";
}) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700",
    blue: "bg-sky-50 text-sky-700",
    amber: "bg-amber-50 text-amber-700",
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="flex h-full items-start gap-3 p-5">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{amount}</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function InsightList({
  title,
  items,
  tone,
}: {
  title: string;
  items: RoadToGoalAnalysis["wins"];
  tone: "green" | "amber" | "blue";
}) {
  if (items.length === 0) return null;

  const styles = {
    green: "border-emerald-100 bg-emerald-50/60",
    amber: "border-amber-100 bg-amber-50/60",
    blue: "border-sky-100 bg-sky-50/60",
  };

  return (
    <section className={`rounded-xl border p-4 ${styles[tone]}`}>
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <ul className="mt-3 space-y-3">
        {items.map((item, index) => (
          <li key={`${item.title}-${index}`} className="border-t border-slate-200/70 pt-3 first:border-0 first:pt-0">
            <p className="text-sm font-semibold text-slate-800">{item.title}</p>
            <p className="mt-1 text-sm leading-6 text-slate-600">{item.explanation}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {item.confidence === "high" ? "Strong evidence" : item.confidence === "medium" ? "Some evidence" : "Limited evidence"}
              </span>
              {item.evidenceKeys.map((key) => (
                <span key={key} className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] text-slate-500">
                  {EVIDENCE_LABELS[key] ?? key}
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GoalProgressCard({ summary }: { summary: RoadToGoalSummary }) {
  const actual = summary.totals.profitAfterExpensesCents;
  const progress = summary.goalCents > 0 ? (actual / summary.goalCents) * 100 : 0;
  const progressWidth = Math.max(0, Math.min(100, progress));
  const gap = summary.goalCents - actual;
  const { capital } = summary;
  const additionalSalesDetail = capital.additionalSalesPerMonthAtCurrentProfit == null
    ? "A positive average profit per sale is needed to estimate this."
    : capital.additionalSalesPerMonthAtCurrentProfit > 0
      ? `Need ${SALES_PER_MONTH.format(capital.additionalSalesPerMonthAtCurrentProfit)} more each month.`
      : "Current volume meets the required sales pace.";

  return (
    <Card className="road-to-goal-hero overflow-hidden border-emerald-900/10 text-white shadow-md">
      <CardContent className="p-6 sm:p-7">
        <div>
          <div className="flex items-center gap-2 text-emerald-100">
            <Target className="h-4 w-4" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em]">Rolling 12-month goal</p>
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl" data-testid="road-to-goal-title">
            Road to {money(summary.goalCents)}
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-100">
            Your goal is measured after recorded business expenses and before the separate VAT estimate.
          </p>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-[minmax(160px,0.7fr)_minmax(0,2fr)]">
          <div className="flex flex-col justify-center rounded-xl border border-white/20 bg-white/10 px-4 py-4">
            <p className="text-xs font-semibold text-emerald-100">Monthly pace</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{money(summary.monthlyPaceCents, true)}</p>
            <p className="mt-1 text-xs text-emerald-100">Goal divided by 12</p>
          </div>

          <section
            className="rounded-xl border border-white/20 bg-black/10 p-4 sm:p-5"
            aria-labelledby="road-to-goal-sales-pace"
          >
            <h3 id="road-to-goal-sales-pace" className="text-xs font-semibold uppercase tracking-[0.12em] text-emerald-100">
              Pace to goal
            </h3>
            <div className="mt-3 grid gap-2 lg:grid-cols-3">
              <div className="min-w-0 rounded-lg border border-white/15 bg-white/10 p-3">
                <p className="text-xs font-medium leading-5 text-emerald-100">Average profit per sale</p>
                <p className="mt-2 text-lg font-bold leading-tight tabular-nums text-white">
                  {capital.averageProfitPerSaleAfterExpensesCents == null
                    ? "Not available"
                    : money(capital.averageProfitPerSaleAfterExpensesCents, true)}
                </p>
                <p className="mt-1 text-xs leading-5 text-emerald-50">After recorded expenses</p>
              </div>
              <div className="min-w-0 rounded-lg border border-white/15 bg-white/10 p-3">
                <p className="text-xs font-medium leading-5 text-emerald-100">Sales needed per month</p>
                <p className="mt-2 text-lg font-bold leading-tight tabular-nums text-white">
                  {salesPerMonth(capital.salesNeededPerMonthAtCurrentProfit)}
                </p>
                <p className="mt-1 text-xs leading-5 text-emerald-50">At the average profit per sale</p>
              </div>
              <div className="min-w-0 rounded-lg border border-white/15 bg-white/10 p-3">
                <p className="text-xs font-medium leading-5 text-emerald-100">Current sales per month</p>
                <p className="mt-2 text-lg font-bold leading-tight tabular-nums text-white">
                  {salesPerMonth(capital.currentSalesPerMonth)}
                </p>
                <p className="mt-1 text-xs leading-5 text-emerald-50">{additionalSalesDetail}</p>
              </div>
            </div>
          </section>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-emerald-100">Profit after expenses</p>
                <p className="mt-1 text-3xl font-bold tabular-nums">{money(actual, true)}</p>
              </div>
              <p className="text-sm font-semibold text-white">{percent(progress)} of goal</p>
            </div>
            <div
              className="mt-3 h-3 overflow-hidden rounded-full bg-black/20"
              role="progressbar"
              aria-label="Progress toward rolling 12-month profit goal"
              aria-valuenow={progressWidth}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full rounded-full bg-[#b7e4c7] transition-all" style={{ width: `${progressWidth}%` }} />
            </div>
          </div>
          <div className="sm:min-w-40 sm:text-right">
            <p className="text-xs font-medium text-emerald-100">{gap >= 0 ? "Still to goal" : "Above goal"}</p>
            <p className="mt-1 text-xl font-bold tabular-nums">{money(Math.abs(gap), true)}</p>
        </div>
        </div>
      </CardContent>
    </Card>
  );
}

function ProfitChart({ summary }: { summary: RoadToGoalSummary }) {
  const data = summary.months.map((month) => ({
    ...month,
    grossProfit: month.grossProfitCents,
    profitBeforeVat: month.profitBeforeVatCents,
    profitAfterExpenses: month.profitAfterExpensesCents,
  }));

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Month-by-month profit</h2>
            <p className="mt-1 text-sm text-slate-500">
              The dashed line marks the monthly pace for your rolling goal. The current month may be partial.
            </p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-medium text-slate-600" aria-label="Chart legend">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" />Gross profit</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-sky-600" />Profit before VAT</span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />After expenses</span>
          </div>
        </div>

        <div
          className="mt-5 h-[310px] w-full"
          role="img"
          aria-label="Line chart of gross profit, profit before VAT, and profit after recorded business expenses across the last twelve calendar months. A dashed line shows the monthly goal pace."
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 12, right: 18, left: 4, bottom: 4 }} accessibilityLayer>
              <CartesianGrid stroke="#e8edf0" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                minTickGap={8}
              />
              <YAxis
                tickFormatter={(value) => MONEY.format(Number(value) / 100)}
                tick={{ fontSize: 10, fill: "#64748b" }}
                axisLine={false}
                tickLine={false}
                width={70}
              />
              <Tooltip
                labelFormatter={(label) => data.find((month) => month.label === label)?.fullLabel ?? label}
                formatter={(value, name) => [
                  money(Number(value), true),
                  name === "grossProfit" ? "Gross profit" : name === "profitBeforeVat" ? "Profit before VAT" : name === "profitAfterExpenses" ? "After expenses" : String(name),
                ]}
                contentStyle={{ border: "1px solid #dce5e2", borderRadius: 12, boxShadow: "0 8px 28px rgba(15,23,42,.12)" }}
              />
              <ReferenceLine
                y={summary.monthlyPaceCents}
                stroke="#1b8060"
                strokeDasharray="6 5"
                label={{
                  value: `Pace ${money(summary.monthlyPaceCents)}`,
                  position: "insideTopRight",
                  fill: "#1b8060",
                  fontSize: 11,
                }}
              />
              <Line type="monotone" dataKey="grossProfit" name="grossProfit" stroke="#94a3b8" strokeWidth={2} dot={{ r: 2.5 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="profitBeforeVat" name="profitBeforeVat" stroke="#0284c7" strokeWidth={2.5} dot={{ r: 2.5 }} activeDot={{ r: 5 }} />
              <Line type="monotone" dataKey="profitAfterExpenses" name="profitAfterExpenses" stroke="#059669" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <details className="group mt-4 rounded-xl border border-slate-200 bg-slate-50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-700">
            View monthly figures
            <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full min-w-[700px] text-left text-sm">
              <caption className="sr-only">Monthly gross profit, profit before VAT, business expenses, and profit after expenses</caption>
              <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-3">Month</th>
                  <th scope="col" className="px-4 py-3 text-right">Sales</th>
                  <th scope="col" className="px-4 py-3 text-right">Gross profit</th>
                  <th scope="col" className="px-4 py-3 text-right">Profit before VAT</th>
                  <th scope="col" className="px-4 py-3 text-right">Business expenses</th>
                  <th scope="col" className="px-4 py-3 text-right">After expenses</th>
                </tr>
              </thead>
              <tbody>
                {summary.months.map((month) => (
                  <tr key={month.key} className="border-t border-slate-200">
                    <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">{month.fullLabel}</th>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{month.salesCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{money(month.grossProfitCents, true)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{money(month.profitBeforeVatCents, true)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{money(month.businessExpensesCents, true)}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-800">{money(month.profitAfterExpensesCents, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

function CapitalCard({ summary }: { summary: RoadToGoalSummary }) {
  const { capital, totals } = summary;
  const updateSetting = useUpdateSetting();
  const { toast } = useToast();
  const [availableCashInput, setAvailableCashInput] = useState(
    (summary.cashPlanning.availableBusinessCashCents / 100).toFixed(2),
  );
  const [obligationsInput, setObligationsInput] = useState(
    (summary.cashPlanning.knownNearTermObligationsCents / 100).toFixed(2),
  );
  useEffect(() => {
    setAvailableCashInput((summary.cashPlanning.availableBusinessCashCents / 100).toFixed(2));
    setObligationsInput((summary.cashPlanning.knownNearTermObligationsCents / 100).toFixed(2));
  }, [
    summary.cashPlanning.availableBusinessCashCents,
    summary.cashPlanning.knownNearTermObligationsCents,
  ]);
  const positiveAverage = capital.averageProfitPerSaleAfterExpensesCents != null
    && capital.averageProfitPerSaleAfterExpensesCents > 0;
  const saveCashPlanningAmount = (
    key: "road_to_goal_available_business_cash_cents" | "road_to_goal_known_near_term_obligations_cents",
    rawValue: string,
  ) => {
    const amount = Number(rawValue);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000_000) {
      toast({
        title: "Check the amount",
        description: "Enter an amount from €0 to €10,000,000,000.",
        variant: "destructive",
      });
      return;
    }
    updateSetting.mutate({ key, value: Math.round(amount * 100) }, {
      onSuccess: () => toast({ title: "Saved", description: "Cash planning figure updated." }),
      onError: (error) => toast({ title: "Could not save", description: error.message, variant: "destructive" }),
    });
  };

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-emerald-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Sales pace & working capital</h2>
        </div>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          A planning estimate based on your recent sales and current stock—not a cash-flow forecast.
        </p>
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sales pace now</dt>
            <dd className="mt-1 text-xl font-bold text-slate-900">{capital.currentSalesPerMonth.toFixed(1)} / month</dd>
            <p className="mt-1 text-xs text-slate-500">{totals.salesCount} recorded sales in the 12-month view</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sales needed at recent profit</dt>
            <dd className="mt-1 text-xl font-bold text-slate-900">
              {capital.salesNeededPerMonthAtCurrentProfit == null
                ? "Not available"
                : `${capital.salesNeededPerMonthAtCurrentProfit.toFixed(1)} / month`}
            </dd>
            <p className="mt-1 text-xs text-slate-500">
              {positiveAverage
                ? `Average after-expense profit per sale: ${money(capital.averageProfitPerSaleAfterExpensesCents!, true)}`
                : "Needs a positive profit-per-sale baseline."}
              {capital.additionalSalesPerMonthAtCurrentProfit != null && capital.additionalSalesPerMonthAtCurrentProfit > 0
                ? ` About ${capital.additionalSalesPerMonthAtCurrentProfit.toFixed(1)} more than your current pace.`
                : ""}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50/70 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Purchase cost in current stock</dt>
            <dd className="mt-1 text-xl font-bold text-emerald-900">{money(capital.activeInventoryPurchaseCapitalCents, true)}</dd>
            <p className="mt-1 text-xs text-emerald-800">{capital.activeInventoryCount} unsold watches</p>
          </div>
          <div className="rounded-xl bg-amber-50/80 p-4">
            <dt className="text-xs font-semibold uppercase tracking-wide text-amber-900">Illustrative monthly stock budget</dt>
            <dd className="mt-1 text-xl font-bold text-amber-950">
              {capital.illustrativeMonthlyStockBudgetCents == null
                ? "Not available"
                : money(capital.illustrativeMonthlyStockBudgetCents, true)}
            </dd>
            <p className="mt-1 text-xs leading-5 text-amber-900">
              {capital.averagePurchasePriceCents == null
                ? "Needs recorded purchase prices; it is not an estimate of extra cash required."
                : `Uses an average buy cost of ${money(capital.averagePurchasePriceCents, true)}; it is not an estimate of extra cash required.`}
            </p>
          </div>
        </dl>
        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Cash planning inputs</h3>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                User-entered amounts. Update them when your available cash or near-term commitments change.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
              Your figures
            </span>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                saveCashPlanningAmount("road_to_goal_available_business_cash_cents", availableCashInput);
              }}
            >
              <Label htmlFor="road-to-goal-available-cash">Available business cash (€)</Label>
              <div className="flex gap-2">
                <Input
                  id="road-to-goal-available-cash"
                  data-testid="input-road-to-goal-available-cash"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="10000000000"
                  step="0.01"
                  required
                  value={availableCashInput}
                  onChange={(event) => setAvailableCashInput(event.target.value)}
                  className="min-w-0"
                />
                <Button type="submit" variant="outline" disabled={updateSetting.isPending}>
                  Save
                </Button>
              </div>
            </form>
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                saveCashPlanningAmount("road_to_goal_known_near_term_obligations_cents", obligationsInput);
              }}
            >
              <Label htmlFor="road-to-goal-obligations">Known near-term obligations (€)</Label>
              <div className="flex gap-2">
                <Input
                  id="road-to-goal-obligations"
                  data-testid="input-road-to-goal-obligations"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="10000000000"
                  step="0.01"
                  required
                  value={obligationsInput}
                  onChange={(event) => setObligationsInput(event.target.value)}
                  className="min-w-0"
                />
                <Button type="submit" variant="outline" disabled={updateSetting.isPending}>
                  Save
                </Button>
              </div>
            </form>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4" data-testid="road-to-goal-funding-estimate">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">Estimated funding gap</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-950">
                {summary.cashPlanning.estimatedFundingGapCents == null
                  ? "Not available"
                  : money(summary.cashPlanning.estimatedFundingGapCents, true)}
              </p>
            </div>
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
              Calculated estimate
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-emerald-950">
            {summary.cashPlanning.estimatedFundingGapCents == null
              ? "A gap estimate needs a one-month stock-budget scenario from recorded sales and purchase prices."
              : summary.cashPlanning.estimatedFundingGapCents === 0
                ? "Entered cash covers this one-month stock-budget scenario and the entered obligations."
                : "Estimate = one-month stock budget + entered obligations − entered available cash, with a minimum of €0."}
          </p>
          <p className="mt-2 text-xs leading-5 text-emerald-900">
            Planning estimate only—not a verified bank balance, cash-flow forecast, or financial advice.
          </p>
        </div>
        <div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-950">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            The monthly stock budget is illustrative and assumes the recent sales pace continues. Entered obligations may not include every upcoming cost.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function AnalysisCard() {
  const analysis = useAnalyzeRoadToGoal();
  const report = analysis.data;

  return (
    <Card className="border-slate-200 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">AI business review</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                Get a review of the recorded sales, costs, brands, and selling platforms. The analysis uses aggregated figures only.
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={() => analysis.mutate()}
            disabled={analysis.isPending}
            className="bg-emerald-700 text-white hover:bg-emerald-800"
            data-testid="button-road-to-goal-analyze"
          >
            {analysis.isPending
              ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Reviewing</>
              : <><Sparkles className="mr-2 h-4 w-4" aria-hidden="true" /> {report ? "Refresh analysis" : "Analyze performance"}</>}
          </Button>
        </div>
        {analysis.isError && (
          <div className="mt-4 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{(analysis.error as Error).message || "AI analysis is unavailable. Your figures and graph still work."}</p>
          </div>
        )}
        {!report && !analysis.isPending && !analysis.isError && (
          <p className="mt-4 rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
            AI analysis runs only when you ask for it. Recommendations are suggestions, not changes to your records.
          </p>
        )}
        {report && (
          <div className="mt-5 space-y-4" aria-live="polite">
            <div className="rounded-xl border border-violet-100 bg-violet-50/50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-violet-800">Overview</p>
              <p className="mt-2 text-sm leading-6 text-slate-700">{report.overview}</p>
            </div>
            <div className="grid gap-3 lg:grid-cols-3">
              <InsightList title="What is working" items={report.wins} tone="green" />
              <InsightList title="Risks to watch" items={report.risks} tone="amber" />
              <InsightList title="Suggested next steps" items={report.recommendations} tone="blue" />
            </div>
            <p className="text-xs leading-5 text-slate-500">
              AI findings rely on the records shown above. Small samples and missing data can change the picture; this is not financial or tax advice.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ScenarioComparison({ summary }: { summary: RoadToGoalSummary }) {
  const [monthlySales, setMonthlySales] = useState(summary.capital.currentSalesPerMonth.toFixed(1));
  const [profitPerSale, setProfitPerSale] = useState(
    summary.capital.averageProfitPerSaleAfterExpensesCents == null
      ? ""
      : (summary.capital.averageProfitPerSaleAfterExpensesCents / 100).toFixed(2),
  );
  const [turnaroundMonths, setTurnaroundMonths] = useState("2");
  const [averagePurchasePrice, setAveragePurchasePrice] = useState(
    summary.capital.averagePurchasePriceCents == null
      ? ""
      : (summary.capital.averagePurchasePriceCents / 100).toFixed(2),
  );
  const [availableCash, setAvailableCash] = useState(
    (summary.cashPlanning.availableBusinessCashCents / 100).toFixed(2),
  );
  const [obligations, setObligations] = useState(
    (summary.cashPlanning.knownNearTermObligationsCents / 100).toFixed(2),
  );

  const boundedNumber = (raw: string, fallback: number, min: number, max: number) => {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? Math.max(min, Math.min(max, parsed)) : fallback;
  };
  const eurosToCents = (
    raw: string,
    fallback: number,
    maxEuros = 10_000_000_000,
    allowNegative = false,
  ) => {
    const min = allowNegative ? -maxEuros : 0;
    const amount = boundedNumber(raw, fallback / 100, min, maxEuros);
    return Math.round(amount * 100);
  };
  const input: RoadToGoalScenarioInput = {
    monthlySales: boundedNumber(monthlySales, summary.capital.currentSalesPerMonth, 0, 10_000),
    averageProfitPerSaleAfterExpensesCents: eurosToCents(
      profitPerSale,
      summary.capital.averageProfitPerSaleAfterExpensesCents ?? 0,
      1_000_000,
      true,
    ),
    stockTurnaroundMonths: boundedNumber(turnaroundMonths, 2, 0, 36),
    averagePurchasePriceCents: averagePurchasePrice.trim()
      ? eurosToCents(averagePurchasePrice, summary.capital.averagePurchasePriceCents ?? 0, 10_000_000)
      : null,
    availableBusinessCashCents: eurosToCents(availableCash, summary.cashPlanning.availableBusinessCashCents),
    knownNearTermObligationsCents: eurosToCents(obligations, summary.cashPlanning.knownNearTermObligationsCents),
  };
  const scenario = buildRoadToGoalScenario(summary, input);
  const projectedProgress = scenario.goalCents > 0
    ? (scenario.projections[11].rollingProfitCents / scenario.goalCents) * 100
    : 0;
  const attainmentLabel = scenario.targetAttainmentMonth === 0
    ? "Already at goal"
    : scenario.targetAttainmentMonth == null
      ? "Not reached in 12 months"
      : `Month ${scenario.targetAttainmentMonth}`;
  const chartData = scenario.projections.map((point) => ({
    ...point,
    monthLabel: new Intl.DateTimeFormat("en-GB", { month: "short" }).format(
      new Date(`${point.monthKey}-15T12:00:00Z`),
    ),
  }));
  const fieldClass = "mt-1";

  return (
    <Card className="overflow-hidden border-[#cbd9d3] bg-[#f7faf8] shadow-sm" data-testid="road-to-goal-scenario">
      <CardContent className="p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-800">Planning sandbox · not recorded</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">Compare a possible pace</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Adjust the assumptions to see how a steady monthly result could change your rolling twelve-month profit.
              These values stay in this view and never change your inventory, expenses, or saved cash figures.
            </p>
          </div>
          <span className="rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900">
            Forecast · next 12 months
          </span>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <section aria-labelledby="scenario-inputs-heading" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              <h3 id="scenario-inputs-heading" className="text-sm font-bold text-slate-900">Scenario assumptions</h3>
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">Starting points use your recent records where available. Change any value to test a different plan.</p>
            <div className="mt-4 grid gap-x-4 gap-y-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="scenario-monthly-sales">Sales per month</Label>
                <Input id="scenario-monthly-sales" className={fieldClass} type="number" inputMode="decimal" min="0" max="1000" step="0.1" value={monthlySales} onChange={(event) => setMonthlySales(event.target.value)} />
              </div>
              <div>
                <Label htmlFor="scenario-profit-sale">Average after-expense profit per sale (€)</Label>
                <Input id="scenario-profit-sale" className={fieldClass} type="number" inputMode="decimal" min="-1000000" max="1000000" step="0.01" value={profitPerSale} onChange={(event) => setProfitPerSale(event.target.value)} />
              </div>
              <div>
                <Label htmlFor="scenario-turnaround">Stock turnaround (months)</Label>
                <Input id="scenario-turnaround" className={fieldClass} type="number" inputMode="decimal" min="0" max="36" step="0.5" value={turnaroundMonths} onChange={(event) => setTurnaroundMonths(event.target.value)} />
              </div>
              <div>
                <Label htmlFor="scenario-purchase-price">Average purchase price (€)</Label>
                <Input id="scenario-purchase-price" className={fieldClass} type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="Not available" value={averagePurchasePrice} onChange={(event) => setAveragePurchasePrice(event.target.value)} aria-describedby="scenario-purchase-hint" />
                <p id="scenario-purchase-hint" className="mt-1 text-[11px] leading-4 text-slate-500">Leave blank if no recorded average is available.</p>
              </div>
              <div>
                <Label htmlFor="scenario-cash">Available business cash (€)</Label>
                <Input id="scenario-cash" className={fieldClass} type="number" inputMode="decimal" min="0" max="10000000000" step="0.01" value={availableCash} onChange={(event) => setAvailableCash(event.target.value)} />
              </div>
              <div>
                <Label htmlFor="scenario-obligations">Near-term obligations (€)</Label>
                <Input id="scenario-obligations" className={fieldClass} type="number" inputMode="decimal" min="0" max="10000000000" step="0.01" value={obligations} onChange={(event) => setObligations(event.target.value)} />
              </div>
            </div>
            <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-950">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              Projection holds this sales and profit pace constant. It is a planning illustration, not a cash-flow forecast or financial advice.
            </p>
          </section>

          <section aria-labelledby="scenario-results-heading" className="min-w-0">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#103d32] p-4 text-white">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-100">Current actual rolling profit</p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{money(scenario.currentRollingProfitCents, true)}</p>
                <p className="mt-1 text-xs text-emerald-100">Recorded history · latest 12 months</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Projected rolling profit · month 12</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{money(scenario.projections[11].rollingProfitCents, true)}</p>
                <p className="mt-1 text-xs text-slate-600">{percent(projectedProgress)} of {money(scenario.goalCents)} goal</p>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Projected monthly profit</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">{money(scenario.projectedMonthlyProfitCents, true)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Goal attainment</p>
                <p className="mt-1 text-lg font-bold text-slate-900">{attainmentLabel}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Estimated funding gap</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-slate-900">
                  {scenario.estimatedFundingGapCents == null ? "Not available" : money(scenario.estimatedFundingGapCents, true)}
                </p>
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 id="scenario-results-heading" className="text-sm font-bold text-slate-900">Rolling result against goal</h3>
                  <p className="mt-1 text-xs text-slate-500">The actual 12-month total is shown above; every point below is a forward projection.</p>
                </div>
                <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"><span className="h-0.5 w-5 bg-emerald-700" />Projected rolling profit</span>
              </div>
              <div className="mt-3 h-[250px] w-full" role="img" aria-label={`Projected rolling profit for the next twelve months compared with the ${money(scenario.goalCents)} goal.`}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 2 }} accessibilityLayer>
                    <CartesianGrid stroke="#e8edf0" vertical={false} />
                    <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} minTickGap={8} />
                    <YAxis tickFormatter={(value) => MONEY.format(Number(value) / 100)} tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} width={68} />
                    <Tooltip
                      labelFormatter={(label) => String(label)}
                      formatter={(value) => [money(Number(value), true), "Projected rolling profit"]}
                      contentStyle={{ border: "1px solid #dce5e2", borderRadius: 12, boxShadow: "0 8px 28px rgba(15,23,42,.12)" }}
                    />
                    <ReferenceLine y={scenario.goalCents} stroke="#b7791f" strokeDasharray="5 4" label={{ value: "Goal", position: "insideTopRight", fill: "#8a5b13", fontSize: 11 }} />
                    <Line type="monotone" dataKey="rollingProfitCents" name="Projected rolling profit" stroke="#167253" strokeWidth={3} dot={{ r: 3, fill: "#167253" }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                <span><span className="font-semibold text-slate-900">Stock working capital:</span> {scenario.stockWorkingCapitalCents == null ? "Not available" : money(scenario.stockWorkingCapitalCents, true)}</span>
                <span><span className="font-semibold text-slate-900">Annualized at this pace:</span> {money(scenario.projectedAnnualProfitCents, true)}</span>
              </div>
              <details className="group mt-4 rounded-lg border border-slate-200 bg-[#f8faf9]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-sm font-semibold text-slate-700">
                  View the 12-month projection
                  <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="overflow-x-auto border-t border-slate-200">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <caption className="sr-only">Forecast monthly profit and projected rolling profit compared with the goal</caption>
                    <thead className="bg-white text-[11px] uppercase tracking-wide text-slate-500">
                      <tr><th scope="col" className="px-3 py-2.5">Forecast month</th><th scope="col" className="px-3 py-2.5 text-right">Monthly profit</th><th scope="col" className="px-3 py-2.5 text-right">Rolling result</th><th scope="col" className="px-3 py-2.5 text-right">Goal</th></tr>
                    </thead>
                    <tbody>
                      {scenario.projections.map((point) => (
                        <tr key={point.monthKey} className="border-t border-slate-200">
                          <th scope="row" className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-700">{point.monthKey}</th>
                          <td className="px-3 py-2.5 text-right tabular-nums text-slate-600">{money(point.projectedProfitCents, true)}</td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">{money(point.rollingProfitCents, true)}</td>
                          <td className={`px-3 py-2.5 text-right font-medium ${point.goalReached ? "text-emerald-800" : "text-amber-800"}`}>{point.goalReached ? "Reached" : "Below"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

export default function RoadToGoal() {
  const summaryQuery = useRoadToGoalSummary();
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);
  const summary = summaryQuery.data;

  const refresh = async () => {
    await summaryQuery.refetch();
    setRefreshedAt(new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Amsterdam",
    }).format(new Date()));
  };

  if (summaryQuery.isLoading && !summary) {
    return (
      <div className="flex min-h-[45vh] items-center justify-center gap-3 text-slate-500" role="status">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-700" aria-hidden="true" />
        Loading your profit dashboard…
      </div>
    );
  }

  if (summaryQuery.isError && !summary) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
        <AlertTriangle className="mx-auto h-8 w-8 text-red-600" aria-hidden="true" />
        <h1 className="mt-3 text-xl font-bold text-slate-900">Could not load the Road to Goal figures</h1>
        <p className="mt-2 text-sm text-slate-600">{(summaryQuery.error as Error).message}</p>
        <Button className="mt-4" onClick={() => summaryQuery.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (!summary) return null;

  const dataQualityIssues = summary.totals.missingSaleAmountCount + summary.totals.undatedSoldCount;
  const progressDifference = summary.totals.profitAfterExpensesCents - summary.monthlyPaceCents;

  return (
    <main className="space-y-6 pb-8" data-testid="road-to-goal-page">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-700">Performance plan</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Road to {money(summary.goalCents)}
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
            Follow your rolling twelve-month profit, see what each sale contributes, and compare your current sales pace with the goal.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {refreshedAt && <span className="hidden text-xs text-slate-400 sm:inline">Updated {refreshedAt}</span>}
          <Button variant="outline" onClick={refresh} disabled={summaryQuery.isFetching} data-testid="button-road-to-goal-refresh">
            <RefreshCw className={`mr-2 h-4 w-4 ${summaryQuery.isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </header>

      {summaryQuery.isError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
          Could not refresh saved figures. The values below may be out of date.
        </div>
      )}

      <GoalProgressCard summary={summary} />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Rolling twelve-month profit measures">
        <StatCard
          title="Gross profit"
          amount={money(summary.totals.grossProfitCents, true)}
          detail="Sale revenue minus purchase price"
          icon={CircleDollarSign}
          tone="blue"
        />
        <StatCard
          title="Profit before VAT"
          amount={money(summary.totals.profitBeforeVatCents, true)}
          detail="After recorded watch-level costs"
          icon={TrendingUp}
          tone="green"
        />
        <StatCard
          title="Business expenses"
          amount={money(summary.totals.businessExpensesCents, true)}
          detail="Recorded in this period; mirrored watch fees excluded"
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          title="Estimated VAT"
          amount={money(summary.totals.estimatedVatCents, true)}
          detail="Separate reference estimate; not a tax determination"
          icon={Info}
          tone="amber"
        />
      </section>

      {dataQualityIssues > 0 && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-950" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            {summary.totals.missingSaleAmountCount > 0
              ? `${summary.totals.missingSaleAmountCount} current Sold record${summary.totals.missingSaleAmountCount === 1 ? " has" : "s have"} a sale date but no sale amount in this period and are excluded from profit. `
              : ""}
            {summary.totals.undatedSoldCount > 0
              ? `${summary.totals.undatedSoldCount} current Sold record${summary.totals.undatedSoldCount === 1 ? " has" : "s have"} no sale date and cannot be placed in a month.`
              : ""}
          </p>
        </div>
      )}

      <ProfitChart summary={summary} />

      <ScenarioComparison summary={summary} />

      <section className="grid gap-4 xl:grid-cols-2" aria-label="Sales pace and analysis">
        <CapitalCard summary={summary} />
        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-5 w-5 text-sky-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">Your monthly pace</h2>
            </div>
              <p className="mt-1 text-sm leading-6 text-slate-500">
              The goal works out to {money(summary.monthlyPaceCents, true)} after expenses each month. Your latest month is compared against that full-month pace; the current month may be partial.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current month to date</p>
                <p className="mt-1 text-xl font-bold text-slate-900">{summary.months[11].fullLabel}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-700">
                  {money(summary.months[11].profitAfterExpensesCents, true)}
                </p>
              </div>
              <div className={`rounded-xl p-4 ${progressDifference >= 0 ? "bg-emerald-50" : "bg-amber-50"}`}>
                <p className={`text-xs font-semibold uppercase tracking-wide ${progressDifference >= 0 ? "text-emerald-800" : "text-amber-800"}`}>
                  {progressDifference >= 0 ? "Above monthly pace" : "Below monthly pace"}
                </p>
                <p className={`mt-1 inline-flex items-center gap-1 text-xl font-bold tabular-nums ${progressDifference >= 0 ? "text-emerald-900" : "text-amber-950"}`}>
                  {progressDifference >= 0
                    ? <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
                    : <ArrowDownRight className="h-5 w-5" aria-hidden="true" />}
                  {money(Math.abs(progressDifference), true)}
                </p>
                <p className="mt-1 text-xs text-slate-600">Compared with the goal pace</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              <span>
                Figures use current Sold watches with valid sale dates. Business expenses are counted in their recorded month, even when there were no sales.
              </span>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              Expenses already mirrored from a watch’s own fees are excluded here to avoid counting those costs twice.
            </p>
            <div className="mt-4">
              <Link href="/admin" className="text-sm font-semibold text-emerald-800 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-950">
                Change the rolling goal in Admin
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>

      <AnalysisCard />
    </main>
  );
}
