import { WatchIntake } from "@/components/watch-intake/watch-intake";
import { useMemo, useState, useEffect } from "react";
import { calculateWatchFinancials } from "@shared/watch-financials";
import { getSoldDate } from "@shared/sold-date";
import { getSaleAmount } from "@shared/reporting";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MonthlyGoalProgress } from "@/components/monthly-goal-progress";
import { 
  DollarSign, 
  TrendingUp, 
  Percent, 
  Watch, 
  AlertTriangle, 
  Eye, 
  Plus, 
  Receipt, 
  UserPlus,
  Loader2,
  Calendar as CalendarIcon,
  Target,
  ChevronDown,
  Pencil,
  Check,
  X,
  Scale,
  ExternalLink
} from "lucide-react";
import { format, differenceInDays, startOfDay } from "date-fns";
import { Link } from "wouter";
import type { InventoryItem, DashboardStats } from "@shared/schema";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn, parsePriceInput } from "@/lib/utils";
import { QuickEstimate } from "@/components/quick-estimate";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertExpenseSchema, insertClientSchema } from "@shared/schema";
import { z } from "zod";
import { useCreateExpense } from "@/hooks/use-expenses";
import { useCreateClient } from "@/hooks/use-clients";
import { useToast } from "@/hooks/use-toast";
import { useSettings, useUpdateSetting } from "@/hooks/use-settings";
import { useAmsterdamClock } from "@/hooks/use-amsterdam-clock";
import { RecentlySold } from "@/components/recently-sold";
import { COUNTRIES } from "@/lib/countries";
import { useSales } from "@/hooks/use-sales";
import { calculateSaleAvailability } from "@shared/sale-availability";
import { SaleAvailabilityCard } from "@/components/financials/sale-availability-card";

const createExpenseFormSchema = insertExpenseSchema.extend({
  amount: z.coerce.number(),
  date: z.coerce.date(),
});

type CreateExpenseFormValues = z.infer<typeof createExpenseFormSchema>;

export default function Dashboard() {
  const [isAddWatchOpen, setIsAddWatchOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isAddClientOpen, setIsAddClientOpen] = useState(false);
  const { settings } = useSettings();
  const updateSettingMutation = useUpdateSetting();
  const monthlyGoal = settings.monthly_profit_goal;
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [goalInputValue, setGoalInputValue] = useState("");
  const [kpiView, setKpiView] = useState<"month" | "ytd">("month");
  const [offerPrice, setOfferPrice] = useState<string>("");
  const [demandPrice, setDemandPrice] = useState<string>("");
  const { toast } = useToast();
  const EXPENSE_CATEGORIES = settings.expense_categories;

  const createExpenseMutation = useCreateExpense();
  const createClientMutation = useCreateClient();

  const expenseForm = useForm<CreateExpenseFormValues>({
    resolver: zodResolver(createExpenseFormSchema),
    defaultValues: {
      description: "",
      amount: 0,
      category: "other",
      date: new Date(),
      isRecurring: false,
    }
  });

  const clientForm = useForm({
    resolver: zodResolver(insertClientSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      socialHandle: "",
      website: "",
      addressLine1: "",
      addressLine2: "",
      city: "",
      state: "",
      postalCode: "",
      country: "",
      type: "client",
      notes: "",
      isVip: false,
    }
  });

  const onExpenseSubmit = (data: CreateExpenseFormValues) => {
    const submitData = {
      ...data,
      amount: Math.round(data.amount * 100),
      date: data.date instanceof Date ? data.date : (data.date ? new Date(data.date) : new Date()),
    };
    createExpenseMutation.mutate(submitData, {
      onSuccess: () => {
        setIsAddExpenseOpen(false);
        expenseForm.reset();
        toast({ title: "Success", description: "Expense added" });
      },
      onError: (err) => {
        toast({ title: "Error", description: err.message, variant: "destructive" });
      },
    });
  };

  const onClientSubmit = (data: any) => {
    createClientMutation.mutate(data, {
      onSuccess: () => {
        setIsAddClientOpen(false);
        clientForm.reset();
        toast({ title: "Success", description: "Client added" });
      }
    });
  };
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/dashboard/stats"],
  });

  const { data: inventory, isLoading: inventoryLoading, isError: inventoryError } = useQuery<InventoryItem[]>({
    queryKey: ["/api/inventory"],
  });
  const { data: sales, isLoading: salesLoading, isError: salesError } = useSales();

  const isLoading = statsLoading || inventoryLoading;

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val / 100);
  };

  const today = useAmsterdamClock();
  const formattedDate = format(today, "EEEE, MMMM d, yyyy");
  const saleAvailability = useMemo(
    () => calculateSaleAvailability(sales ?? [], today),
    [sales, today],
  );

  // Active inventory is used for stock value and listing-based aging.
  const activeInventory = inventory?.filter(
    (item) => item.status !== "sold"
  ) || [];

  const agingListedInventory = activeInventory
    .filter((item) => item.status === "in_stock" && item.dateListed)
    .map((item) => ({
      ...item,
      daysHeld: differenceInDays(today, startOfDay(new Date(item.dateListed!))),
    }))
    .filter((item) => item.daysHeld > settings.aging_threshold_days)
    .sort((a, b) => b.daysHeld - a.daysHeld);

  // Inventory status counts
  const statusCounts = {
    incoming: inventory?.filter((i) => i.status === "incoming").length || 0,
    received: inventory?.filter((i) => i.status === "received").length || 0,
    inService: inventory?.filter((i) => i.status === "servicing").length || 0,
    listed: inventory?.filter((i) => i.status === "in_stock").length || 0,
    sold: inventory?.filter((i) => i.status === "sold").length || 0,
  };

  // Recent additions (last 5 items by purchase date)
  const recentAdditions = [...(inventory || [])]
    .sort((a, b) => {
      const dateA = a.purchaseDate ? new Date(a.purchaseDate).getTime() : 0;
      const dateB = b.purchaseDate ? new Date(b.purchaseDate).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 5);

  const soldInventory = inventory?.filter((item) => item.status === "sold") || [];

  const calcProfit = (item: InventoryItem) => {
    return calculateWatchFinancials(item, getSaleAmount(item) ?? 0, 0, settings.watch_register_fee, true).profitCents;
  };

  const calcMargin = (item: InventoryItem) => {
    return calculateWatchFinancials(item, getSaleAmount(item) ?? 0, 0, settings.watch_register_fee, true).marginPercent;
  };

  const { currentMonthProfit, ytdProfit, monthMargin, ytdMargin, monthSoldCount, ytdSoldCount } = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const filterByDateRange = (start: Date, end: Date) =>
      soldInventory.filter(item => {
        const d = getSoldDate(item);
        if (!d) return false;
        return d >= start && d <= end;
      });

    const monthSales = filterByDateRange(startOfMonth, endOfMonth);
    const ytdSales = filterByDateRange(startOfYear, endOfMonth);

    const sumProfit = (items: InventoryItem[]) =>
      items.reduce((sum, item) => sum + calcProfit(item), 0);

    const avgMargin = (items: InventoryItem[]) => {
      if (items.length === 0) return 0;
      return items.reduce((sum, item) => sum + calcMargin(item), 0) / items.length;
    };

    return {
      currentMonthProfit: sumProfit(monthSales),
      ytdProfit: sumProfit(ytdSales),
      monthMargin: avgMargin(monthSales),
      ytdMargin: avgMargin(ytdSales),
      monthSoldCount: monthSales.length,
      ytdSoldCount: ytdSales.length,
    };
  }, [soldInventory, settings.watch_register_fee]);

  const displayedProfit = kpiView === "month" ? currentMonthProfit : ytdProfit;
  const displayedMargin = kpiView === "month" ? monthMargin : ytdMargin;
  const displayedSoldCount = kpiView === "month" ? monthSoldCount : ytdSoldCount;

  const goalProgress = monthlyGoal > 0 ? Math.min((currentMonthProfit / monthlyGoal) * 100, 100) : 0;

  const handleGoalEdit = () => {
    setGoalInputValue((monthlyGoal / 100).toString());
    setIsEditingGoal(true);
  };

  const handleGoalSave = () => {
    const newGoal = Math.round(parseFloat(goalInputValue || "0") * 100);
    if (newGoal > 0) {
      updateSettingMutation.mutate({ key: "monthly_profit_goal", value: newGoal });
      toast({ title: "Goal Updated", description: `Monthly goal set to €${(newGoal / 100).toLocaleString()}` });
    }
    setIsEditingGoal(false);
  };

  const handleGoalCancel = () => {
    setIsEditingGoal(false);
  };
  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64 bg-slate-200" />
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-28 bg-slate-200 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 bg-slate-200 rounded-xl" />
      </div>
    );
  }

  const dashSections = settings.dashboard_sections as Record<string, { order: number; visible: boolean }>;
  const isSectionVisible = (key: string) => dashSections?.[key]?.visible !== false;
  const showQuickActions = isSectionVisible("quick_actions");
  const showMonthlyGoal = isSectionVisible("monthly_profit_goal");
  const getOrder = (key: string) => dashSections?.[key]?.order ?? 99;

  return (
    <div className="wm-dashboard flex flex-col gap-6">
      {/* Header - always first */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-slate-500 mt-1">{formattedDate}</p>
        </div>
        <div className="flex items-center gap-2" data-testid="kpi-view-toggle">
          <span className={cn("text-sm font-medium", kpiView === "month" ? "text-slate-900" : "text-slate-400")}>This Month</span>
          <Switch
            checked={kpiView === "ytd"}
            onCheckedChange={(checked) => setKpiView(checked ? "ytd" : "month")}
            data-testid="toggle-kpi-view"
          />
          <span className={cn("text-sm font-medium", kpiView === "ytd" ? "text-slate-900" : "text-slate-400")}>YTD</span>
        </div>
      </div>
      {isSectionVisible("kpi_cards") && <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-emerald-600 border-emerald-500 relative overflow-hidden">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-medium text-emerald-50/90">Capital Deployed</p>
                <p className="text-3xl font-bold text-white mt-1 tabular-nums">
                  {formatCurrency(activeInventory.reduce((sum, item) => sum + item.purchasePrice, 0))}
                </p>
              </div>
              <div className="p-2 bg-white/20 rounded-full">
                <DollarSign className="h-5 w-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="h-10">
                  <p className="text-sm font-medium text-slate-500">
                    Net Profit{" "}
                    <span className="text-xs text-slate-400">({kpiView === "month" ? "This Month" : "YTD"})</span>
                  </p>
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                  {formatCurrency(displayedProfit)}
                </p>
              </div>
              <div className="p-2 bg-emerald-50 rounded-full">
                <TrendingUp className="h-5 w-5 text-emerald-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-white border-slate-200">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="h-10">
                  <p className="text-sm font-medium text-slate-500">
                    Average Margin{" "}
                    <span className="text-xs text-slate-400">({kpiView === "month" ? "This Month" : "YTD"})</span>
                  </p>
                </div>
                <p className="text-3xl font-bold text-slate-900 mt-1 tabular-nums">
                  {displayedMargin.toFixed(1)}%
                </p>
              </div>
              <div className="p-2 bg-blue-50 rounded-full">
                <Percent className="h-5 w-5 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-emerald-600 border-emerald-500">
          <CardContent className="pt-5 pb-5">
            <div className="flex items-start justify-between">
              <div>
                <div className="h-10">
                  <p className="text-sm font-medium text-emerald-50/90">
                    Average Profit per Watch{" "}
                    <span className="text-xs text-emerald-50/75">({kpiView === "month" ? "This Month" : "YTD"})</span>
                  </p>
                </div>
                <p className="text-3xl font-bold text-white mt-1 tabular-nums">
                  {formatCurrency(displayedSoldCount > 0 ? displayedProfit / displayedSoldCount : 0)}
                </p>
              </div>
              <div className="p-2 bg-white/20 rounded-full">
                <DollarSign className="h-5 w-5 text-white" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>}
      {(showQuickActions || showMonthlyGoal) && (
        <div className={cn(
          "grid grid-cols-1 items-stretch gap-4",
          showQuickActions && showMonthlyGoal && "md:grid-cols-[1.35fr_0.65fr]",
        )}>
          {showMonthlyGoal && (
            <Card className="h-full bg-white border-slate-200 shadow-sm">
              <CardContent className="p-5 pt-5 sm:p-6 sm:pt-6">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
                      <Target className="h-4 w-4 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="text-base font-semibold text-slate-900">Monthly Goal</CardTitle>
                      <p className="text-sm text-slate-500">{format(new Date(), "MMMM yyyy")}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {isEditingGoal ? (
                      <>
                        <span className="text-sm text-slate-500">€</span>
                        <Input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          value={goalInputValue}
                          onChange={(e) => setGoalInputValue(e.target.value.replace(/[^0-9]/g, ""))}
                          className="h-9 w-24 bg-white border-slate-200 text-right"
                          autoFocus
                          aria-label="Monthly profit goal in euros"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleGoalSave();
                            if (e.key === "Escape") handleGoalCancel();
                          }}
                        />
                        <Button size="icon" variant="ghost" onClick={handleGoalSave} className="h-9 w-9" aria-label="Save goal">
                          <Check className="h-4 w-4 text-emerald-600" />
                        </Button>
                        <Button size="icon" variant="ghost" onClick={handleGoalCancel} className="h-9 w-9" aria-label="Cancel goal edit">
                          <X className="h-4 w-4 text-slate-400" />
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="text-right">
                          <p className="whitespace-nowrap text-lg font-bold tabular-nums text-slate-900">
                            {formatCurrency(currentMonthProfit)} <span className="font-normal text-slate-400">/</span> {formatCurrency(monthlyGoal)}
                          </p>
                          <p className="text-xs font-medium text-slate-500">
                            {monthSoldCount} {monthSoldCount === 1 ? "watch" : "watches"} sold
                          </p>
                        </div>
                        <Button size="icon" variant="ghost" onClick={handleGoalEdit} className="h-9 w-9" aria-label="Edit monthly goal">
                          <Pencil className="h-3.5 w-3.5 text-slate-400" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="relative pt-5">
                  <MonthlyGoalProgress value={goalProgress} />
                  <div
                    className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
                    style={{ left: `${Math.max(5, Math.min(95, goalProgress))}%` }}
                  >
                    <div className="mb-1 whitespace-nowrap rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
                      {formatCurrency(currentMonthProfit)}
                    </div>
                    <div className="h-5 w-0.5 bg-slate-900/20" />
                  </div>
                  <div className="mt-3 flex justify-between gap-3 text-xs font-medium text-slate-500">
                    <span>{goalProgress.toFixed(0)}% of goal</span>
                    {currentMonthProfit >= monthlyGoal ? (
                      <span className="font-medium text-emerald-600">Fuck Yeah!</span>
                    ) : (
                      <span>{formatCurrency(monthlyGoal - currentMonthProfit)} to go</span>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          {showQuickActions && (
            <Card className="h-full border-emerald-100 bg-emerald-50 shadow-sm">
              <CardContent className="flex h-full flex-col p-5 pt-5 sm:p-6 sm:pt-6">
                <div className="mb-4">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">Create</p>
                  <CardTitle className="mt-1 text-lg font-semibold text-slate-900">Quick Actions</CardTitle>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      className="h-12 w-full justify-between rounded-xl bg-primary px-4 text-left text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10">
                          <Plus className="h-4 w-4" />
                        </span>
                        Choose an action
                      </span>
                      <ChevronDown className="h-4 w-4 opacity-80" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-64 rounded-xl p-1.5">
                    <DropdownMenuItem className="min-h-11 cursor-pointer gap-3 rounded-lg px-3 text-sm font-semibold" onSelect={() => setIsAddWatchOpen(true)}>
                      <Plus className="h-4 w-4 text-emerald-600" />
                      Add Watch
                    </DropdownMenuItem>
                    <DropdownMenuItem className="min-h-11 cursor-pointer gap-3 rounded-lg px-3 text-sm font-semibold" onSelect={() => setIsAddExpenseOpen(true)}>
                      <Receipt className="h-4 w-4 text-red-600" />
                      Add Expense
                    </DropdownMenuItem>
                    <DropdownMenuItem className="min-h-11 cursor-pointer gap-3 rounded-lg px-3 text-sm font-semibold" onSelect={() => setIsAddClientOpen(true)}>
                      <UserPlus className="h-4 w-4 text-blue-600" />
                      Add Client
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <p className="mt-auto pt-3 text-xs leading-5 text-slate-500">Add a watch, expense, or client.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}
      {(salesLoading || salesError || saleAvailability.totalSaleCount > 0) && <SaleAvailabilityCard
        summary={saleAvailability}
        isLoading={salesLoading}
        isError={salesError}
        formatCurrency={formatCurrency}
        compact
        headerLink={{ href: "/financials", label: "View more" }}
      />}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
        {/* Left column: stacked sections */}
        <div className="flex flex-col gap-6">
          {isSectionVisible("inventory_status") && (
            <Card className="bg-white border-slate-200">
              <CardHeader className="pb-4">
                <CardTitle className="text-slate-900 text-lg">Inventory Status</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <Link href="/inventory?status=incoming">
                  <div className="flex flex-col p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                    <span className="text-xs text-slate-500 uppercase font-semibold">Incoming</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{statusCounts.incoming}</span>
                  </div>
                </Link>
                <Link href="/inventory?status=received">
                  <div className="flex flex-col p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                    <span className="text-xs text-slate-500 uppercase font-semibold">NEED TO LIST</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{statusCounts.received}</span>
                  </div>
                </Link>
                <Link href="/inventory?status=servicing">
                  <div className="flex flex-col p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                    <span className="text-xs text-slate-500 uppercase font-semibold">In Service</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{statusCounts.inService}</span>
                  </div>
                </Link>
                <Link href="/inventory?status=in_stock">
                  <div className="flex flex-col p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                    <span className="text-xs text-slate-500 uppercase font-semibold">Listed</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{statusCounts.listed}</span>
                  </div>
                </Link>
                <Link href="/inventory?status=sold">
                  <div className="flex flex-col p-3 bg-slate-50 border border-slate-100 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer">
                    <span className="text-xs text-slate-500 uppercase font-semibold">Sold</span>
                    <span className="text-2xl font-bold text-slate-900 tabular-nums">{statusCounts.sold}</span>
                  </div>
                </Link>
              </CardContent>
            </Card>
          )}
          {isSectionVisible("recently_sold") && soldInventory.length > 0 && (
            <RecentlySold watches={soldInventory} now={today} calcProfit={calcProfit} formatCurrency={formatCurrency} />
          )}
          {isSectionVisible("aging_listed_inventory") && agingListedInventory.length > 0 && (
            <Card className="bg-white border-slate-200">
              <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  <div>
                    <CardTitle className="text-slate-900 text-lg">Aging Listed Inventory</CardTitle>
                  </div>
                </div>
                <Badge variant="secondary" className="bg-amber-100 text-amber-700 border-amber-200">
                  {agingListedInventory.length} watches
                </Badge>
              </CardHeader>
              <CardContent className="space-y-2">
                {agingListedInventory.slice(0, 5).map((item) => (
                    <Link key={item.id} href={`/inventory/${item.id}`}>
                      <div className="flex items-center justify-between p-3 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer transition-colors">
                        <div className="flex items-center gap-3">
                          <Watch className="h-5 w-5 text-slate-400" />
                          <div>
                            <p className="font-medium text-slate-900 text-sm">{item.brand} {item.model}</p>
                            <p className="text-xs text-slate-500">{formatCurrency(item.purchasePrice)}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-semibold text-amber-600">{item.daysHeld} days</p>
                        </div>
                      </div>
                    </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
        {/* Right column: pricing tools */}
        <div className="flex flex-col gap-6">
          {isSectionVisible("quick_estimate") && <QuickEstimate />}
          <Card className="bg-white border-slate-200">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-bold flex items-center gap-2 text-slate-900">
                <Scale className="w-5 h-5 text-blue-600" />
                Meet in the Middle
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-slate-500 uppercase">Their Offer</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400">€</span>
                    <Input 
                      placeholder="0"
                      value={offerPrice}
                      onChange={(e) => setOfferPrice(e.target.value)}
                      className="pl-7 bg-white border-slate-200 text-slate-900"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-slate-500 uppercase">Your Demand</Label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-slate-400">€</span>
                    <Input 
                      placeholder="0"
                      value={demandPrice}
                      onChange={(e) => setDemandPrice(e.target.value)}
                      className="pl-7 bg-white border-slate-200 text-slate-900"
                    />
                  </div>
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 text-center">
                <p className="text-xs text-blue-600 font-semibold uppercase mb-1">Middle Point</p>
                <p className="text-3xl font-bold text-blue-700 tabular-nums">
                  €{(() => {
                    const offer = parseFloat(offerPrice || "0");
                    const demand = parseFloat(demandPrice || "0");
                    if (offer === 0 && demand === 0) return "0";
                    const middle = (offer + demand) / 2;
                    return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(middle);
                  })()}
                </p>
              </div>
            </CardContent>
          </Card>
          </div>
      </div>
      {isSectionVisible("recent_additions") && recentAdditions.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Recent Additions</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {recentAdditions.map((item) => (
              <Link key={item.id} href={`/inventory/${item.id}`}>
                <Card className="min-w-[160px] bg-white border-slate-200 cursor-pointer hover-elevate transition-colors">
                  <CardContent className="p-3">
                    <p className="font-medium text-slate-900 text-sm truncate">{item.brand}</p>
                    <p className="text-xs text-slate-500 truncate">{item.model}</p>
                    <Badge variant="secondary" className="mt-2 text-[10px]">
                      {item.status.replace("_", " ")}
                    </Badge>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      )}
      <WatchIntake open={isAddWatchOpen} onOpenChange={setIsAddWatchOpen} />
      {/* Add Expense Dialog - Full Form */}
      <Dialog open={isAddExpenseOpen} onOpenChange={setIsAddExpenseOpen}>
        <DialogContent className="max-w-md bg-white border-slate-200 text-slate-900">
          <DialogHeader><DialogTitle>Add New Expense</DialogTitle></DialogHeader>
          <form onSubmit={expenseForm.handleSubmit(onExpenseSubmit)} className="space-y-4 mt-4">
            <div className="space-y-2">
              <Label>Description</Label>
              <Input {...expenseForm.register("description")} className="bg-white border-slate-200" placeholder="Monthly subscription..." data-testid="input-description" />
            </div>
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input 
                type="text" 
                {...expenseForm.register("amount", { setValueAs: parsePriceInput })}
                onBlur={(e) => {
                  const val = parsePriceInput(e.target.value);
                  expenseForm.setValue("amount", parseFloat(val.toFixed(2)));
                }}
                className="bg-white border-slate-200" 
                placeholder="10,00" 
                data-testid="input-amount" 
              />
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={expenseForm.watch("category") as string} onValueChange={(val) => expenseForm.setValue("category", val as any)}>
                <SelectTrigger className="bg-white border-slate-200" data-testid="select-category-form">
                  <SelectValue placeholder="Select Category" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900">
                  {EXPENSE_CATEGORIES.map(cat => (
                    <SelectItem key={cat.value} value={cat.value}>{cat.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Date</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal bg-white border-slate-200",
                      !expenseForm.watch("date") && "text-muted-foreground"
                    )}
                    data-testid="button-date-picker"
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {expenseForm.watch("date") ? format(new Date(expenseForm.watch("date") as Date), "PPP") : <span>Pick a date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 bg-white border-slate-200">
                  <Calendar
                    mode="single"
                    selected={expenseForm.watch("date") ? new Date(expenseForm.watch("date") as Date) : undefined}
                    onSelect={(date) => expenseForm.setValue("date", date || new Date())}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Link to Watch (Optional)</Label>
              <Select
                value={expenseForm.watch("inventoryId")?.toString() || "none"}
                onValueChange={(val) => expenseForm.setValue("inventoryId", val === "none" ? null : parseInt(val))}
              >
                <SelectTrigger className="bg-white border-slate-200" data-testid="select-watch-expense">
                  <SelectValue placeholder="No watch linked" />
                </SelectTrigger>
                <SelectContent className="bg-white border-slate-200 text-slate-900 max-h-60">
                  <SelectItem value="none">No watch linked</SelectItem>
                  {inventory?.filter((w: any) => w.status !== "sold").map((w: any) => (
                    <SelectItem key={w.id} value={w.id.toString()}>
                      #{w.id} — {w.brand} {w.model} — {w.referenceNumber}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox id="dash-isRecurring" checked={expenseForm.watch("isRecurring")} onCheckedChange={(checked) => expenseForm.setValue("isRecurring", !!checked)} />
              <Label htmlFor="dash-isRecurring" className="cursor-pointer">Recurring Expense</Label>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <Button type="button" variant="outline" onClick={() => setIsAddExpenseOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createExpenseMutation.isPending} className="bg-emerald-600 hover:bg-emerald-500 text-white" data-testid="button-submit-expense">
                {createExpenseMutation.isPending ? "Adding..." : "Add Expense"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      {/* Add Client Dialog - Full Form */}
      <Dialog open={isAddClientOpen} onOpenChange={setIsAddClientOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto bg-white border-slate-200 text-slate-900 sm:max-w-[680px]">
          <DialogHeader><DialogTitle>Add New Client</DialogTitle></DialogHeader>
          <form onSubmit={clientForm.handleSubmit(onClientSubmit)} className="space-y-4 mt-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input {...clientForm.register("name")} className="bg-white border-slate-200" placeholder="John Doe" />
              </div>
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={clientForm.watch("type") as string} onValueChange={(val) => clientForm.setValue("type", val as any)}>
                  <SelectTrigger className="bg-white border-slate-200"><SelectValue /></SelectTrigger>
                  <SelectContent className="bg-white border-slate-200 text-slate-900">
                    <SelectItem value="client">Client</SelectItem>
                    <SelectItem value="dealer">Dealer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Email</Label>
                <Input {...clientForm.register("email")} className="bg-white border-slate-200" placeholder="john@example.com" />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input {...clientForm.register("phone")} className="bg-white border-slate-200" placeholder="+1 (555) 000-0000" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Social Media Handle</Label>
              <Input {...clientForm.register("socialHandle")} className="bg-white border-slate-200" placeholder="@username" />
            </div>
            <div className="space-y-2">
              <Label>Website</Label>
              <Input {...clientForm.register("website")} className="bg-white border-slate-200" placeholder="https://example.com" />
            </div>
            <div className="space-y-2">
              <Label>Address line 1</Label>
              <Input {...clientForm.register("addressLine1")} className="bg-white border-slate-200" autoComplete="address-line1" />
            </div>
            <div className="space-y-2">
              <Label>Address line 2</Label>
              <Input {...clientForm.register("addressLine2")} className="bg-white border-slate-200" autoComplete="address-line2" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>City</Label>
                <Input {...clientForm.register("city")} className="bg-white border-slate-200" autoComplete="address-level2" />
              </div>
              <div className="space-y-2">
                <Label>State / Province</Label>
                <Input {...clientForm.register("state")} className="bg-white border-slate-200" autoComplete="address-level1" />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Postal code</Label>
                <Input {...clientForm.register("postalCode")} className="bg-white border-slate-200" autoComplete="postal-code" />
              </div>
              <div className="space-y-2">
                <Label>Country</Label>
                <Select value={clientForm.watch("country") as string || "none"} onValueChange={(val) => clientForm.setValue("country", val === "none" ? "" : val)}>
                  <SelectTrigger className="bg-white border-slate-200"><SelectValue placeholder="Select Country" /></SelectTrigger>
                  <SelectContent className="max-h-[200px] bg-white border-slate-200 text-slate-900">
                    <SelectItem value="none">None</SelectItem>
                    {COUNTRIES.map(country => <SelectItem key={country} value={country}>{country}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Textarea {...clientForm.register("notes")} className="bg-white border-slate-200" placeholder="Special requirements or preferences..." />
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox id="dash-isVip" checked={clientForm.watch("isVip")} onCheckedChange={(checked) => clientForm.setValue("isVip", !!checked)} />
              <Label htmlFor="dash-isVip" className="cursor-pointer">VIP Client</Label>
            </div>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
              <Button type="button" variant="outline" onClick={() => setIsAddClientOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createClientMutation.isPending} className="bg-emerald-600 hover:bg-emerald-500 text-white">
                {createClientMutation.isPending ? "Adding..." : "Add Client"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
