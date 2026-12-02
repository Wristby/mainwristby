import { useMemo, useState, type FormEvent } from "react";
import { useEffect } from "react";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowUpRight,
  Bell,
  Check,
  CircleHelp,
  Clock3,
  ExternalLink,
  Link2,
  LoaderCircle,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Watch,
  X,
} from "lucide-react";
import type { Chrono24Listing } from "@shared/schema";
import type { Chrono24ListingScrapeResult } from "@shared/chrono24-listings";
import { chrono24ListingScrapeResultSchema } from "@shared/chrono24-listings";
import {
  useChrono24Listings,
  useCreateChrono24Listing,
  useDeleteChrono24Listing,
  useScrapeChrono24Listing,
  useUpdateChrono24Listing,
} from "@/hooks/use-chrono24-listings";
import { calculateChrono24MaxBuyPriceCents } from "@shared/chrono24-listings";
import { useSettings } from "@/hooks/use-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type ListingForm = {
  url: string;
  listingDate: string;
  alertAfterDays: string;
  brand: string;
  model: string;
  reference: string;
  priceText: string;
  expectedResalePrice: string;
  scopeOfDelivery: string;
  notes: string;
  boxIncluded: string;
  papersIncluded: string;
};

function dateInputValue(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localDateInputToIso(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    date.getFullYear() !== Number(year)
    || date.getMonth() !== Number(month) - 1
    || date.getDate() !== Number(day)
  ) return null;
  return date.toISOString();
}

const emptyForm = (defaultAlertDays: number): ListingForm => ({
  url: "",
  listingDate: dateInputValue(new Date()),
  alertAfterDays: String(defaultAlertDays),
  brand: "",
  model: "",
  reference: "",
  priceText: "",
  expectedResalePrice: "",
  scopeOfDelivery: "",
  notes: "",
  boxIncluded: "",
  papersIncluded: "",
});

function listingForm(listing: Chrono24Listing): ListingForm {
  return {
    url: listing.url,
    listingDate: dateValue(listing.listingDate)
      ? dateInputValue(dateValue(listing.listingDate)!)
      : dateInputValue(new Date()),
    alertAfterDays: String(listing.alertAfterDays),
    brand: listing.brand ?? "",
    model: listing.model ?? "",
    reference: listing.reference ?? "",
    priceText: listing.priceText ?? "",
    expectedResalePrice: listing.expectedResalePriceCents == null
      ? ""
      : (listing.expectedResalePriceCents / 100).toFixed(2),
    scopeOfDelivery: listing.scopeOfDelivery ?? "",
    notes: listing.notes ?? "",
    boxIncluded: listing.boxIncluded === null ? "" : String(listing.boxIncluded),
    papersIncluded: listing.papersIncluded === null ? "" : String(listing.papersIncluded),
  };
}

function dateValue(value: Date | string) {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getAgeDays(listingDate: Date | string, now: Date) {
  const start = dateValue(listingDate);
  return start ? Math.max(0, Math.floor((now.getTime() - start.getTime()) / 86_400_000)) : 0;
}

function formatDate(value: Date | string | null) {
  if (!value) return "—";
  const date = dateValue(value);
  return date
    ? new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date)
    : "Date unavailable";
}

function errorMessage(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return "Something went wrong. Please try again.";
}

function parseEuroPriceCents(value: string): number | null {
  if (!value.trim()) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const cents = Math.round(amount * 100);
  return cents <= 2_147_483_647 ? cents : null;
}

function formatEuroCents(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function formatPercent(value: number): string {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(value);
}

function isValidChrono24ListingUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:"
      && ["chrono24.com", "www.chrono24.com"].includes(url.hostname.toLowerCase())
      && /--id\d+\.htm$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function isChrono24MessageOrigin(origin: string) {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === "chrono24.com" || host.endsWith(".chrono24.com");
  } catch {
    return false;
  }
}

function requestBrowserListingScrape(
  listingUrl: string,
  timeoutMs = 15_000,
): Promise<Chrono24ListingScrapeResult | null> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const targetUrl = new URL(listingUrl);
    targetUrl.hash = new URLSearchParams({ wristby_import: requestId }).toString();

    let listingWindow: WindowProxy | null = null;
    let timeoutId: number | undefined;
    const finish = (result: Chrono24ListingScrapeResult | null) => {
      window.removeEventListener("message", handleMessage);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      resolve(result);
    };
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (!isChrono24MessageOrigin(event.origin) || event.source !== listingWindow) return;
      if (!event.data || typeof event.data !== "object") return;

      const message = event.data as {
        source?: unknown;
        type?: unknown;
        requestId?: unknown;
        result?: unknown;
      };
      if (
        message.source !== "wristby-sniper"
        || message.type !== "chrono24-listing-import"
        || message.requestId !== requestId
      ) return;

      const parsed = chrono24ListingScrapeResultSchema.safeParse(message.result);
      if (parsed.success && parsed.data.scrapeStatus !== "failed") {
        try {
          listingWindow?.close();
        } catch {
          // Keep the captured result even if the browser blocks closing the tab.
        }
      }
      finish(parsed.success ? parsed.data : null);
    };

    window.addEventListener("message", handleMessage);
    listingWindow = window.open(targetUrl.toString(), "_blank");
    if (!listingWindow) {
      finish(null);
      return;
    }
    timeoutId = window.setTimeout(() => finish(null), timeoutMs);
  });
}

function DetailField({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold tracking-wide text-[#66766d]">{label}</span>
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        className="border-[#d8e2dc] bg-[#fffefa] text-[#243a31] placeholder:text-[#98a39b]"
      />
    </label>
  );
}

function InclusionField({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold tracking-wide text-[#66766d]">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="h-11 w-full rounded-md border border-[#d8e2dc] bg-[#fffefa] px-3 text-sm text-[#243a31]"
      >
        <option value="">Unknown / not stated</option>
        <option value="true">Included</option>
        <option value="false">Not included</option>
      </select>
    </label>
  );
}

function InclusionValue({ value }: { value: boolean | null }) {
  if (value === null) return <span className="text-[#89958d]">Not stated</span>;
  return value
    ? <span className="inline-flex items-center gap-1.5 text-[#27644e]"><Check className="h-3.5 w-3.5" /> Included</span>
    : <span className="inline-flex items-center gap-1.5 text-[#7d7169]"><X className="h-3.5 w-3.5" /> Not included</span>;
}

function ScrapeNotice({ listing }: { listing: Chrono24Listing }) {
  if (listing.scrapeStatus === "manual") {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e7dc] bg-[#eef5ef] px-2.5 py-1 text-xs font-medium text-[#326c54]">
        <Check className="h-3.5 w-3.5" /> Details adjusted manually
      </div>
    );
  }
  if (listing.scrapeStatus === "success") {
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#d8e7dc] bg-[#eef5ef] px-2.5 py-1 text-xs font-medium text-[#326c54]">
        <Check className="h-3.5 w-3.5" /> Details captured
      </div>
    );
  }
  const partial = listing.scrapeStatus === "partial";
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${partial ? "border-[#eadfca] bg-[#faf5e9]" : "border-[#ebd8d2] bg-[#fbf1ed]"}`}>
      <div className={`flex items-center gap-2 text-xs font-semibold ${partial ? "text-[#896b32]" : "text-[#995b4f]"}`}>
        <AlertCircle className="h-4 w-4 shrink-0" />
        {partial ? "Some listing details need review" : "Listing details could not be captured"}
      </div>
      <p className="mt-1 text-xs leading-5 text-[#786f68]">
        {listing.scrapeError || "You can enter or correct every extracted value manually."}
      </p>
      <p className="mt-1 text-[11px] font-medium text-[#8a796b]">Reference only — correct the details before negotiating.</p>
    </div>
  );
}

function ListingEditor({
  open,
  onOpenChange,
  listing,
  defaultAlertDays,
  defaultMarginPercent,
  chrono24CommissionPercent,
  createMutation,
  updateMutation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listing: Chrono24Listing | null;
  defaultAlertDays: number;
  defaultMarginPercent: number;
  chrono24CommissionPercent: number;
  createMutation: ReturnType<typeof useCreateChrono24Listing>;
  updateMutation: ReturnType<typeof useUpdateChrono24Listing>;
}) {
  const [form, setForm] = useState<ListingForm>(() => emptyForm(defaultAlertDays));
  const [formError, setFormError] = useState("");
  const [scrapeAttempt, setScrapeAttempt] = useState<Pick<Chrono24ListingScrapeResult, "scrapeStatus" | "scrapeError"> | null>(null);
  const [scrapeFeedback, setScrapeFeedback] = useState<{ kind: "success" | "warning" | "error"; message: string } | null>(null);
  const [manualDetailsEdited, setManualDetailsEdited] = useState(false);
  const [isBrowserScraping, setIsBrowserScraping] = useState(false);
  const scrapeMutation = useScrapeChrono24Listing();
  const isEditing = !!listing;
  const urlChanged = !!listing && form.url.trim() !== listing.url;
  const notes = form.notes ?? "";
  const expectedResalePriceCents = parseEuroPriceCents(form.expectedResalePrice);
  const maxBuyPriceCents = calculateChrono24MaxBuyPriceCents(
    expectedResalePriceCents,
    defaultMarginPercent,
    chrono24CommissionPercent,
  );
  const isSaving = createMutation.isPending || updateMutation.isPending;
  const isScraping = isBrowserScraping || scrapeMutation.isPending;

  useEffect(() => {
    setForm(listing ? listingForm(listing) : emptyForm(defaultAlertDays));
    setFormError("");
    setScrapeAttempt(null);
    setScrapeFeedback(null);
    setManualDetailsEdited(false);
  }, [listing, open]);

  const update = <K extends keyof ListingForm>(key: K, value: ListingForm[K]) => {
    const urlChangedAfterScrape = key === "url"
      && !listing
      && !!scrapeAttempt
      && String(value).trim() !== form.url.trim();
    if (urlChangedAfterScrape) {
      setScrapeAttempt(null);
      setScrapeFeedback(null);
      setManualDetailsEdited(false);
    }
    if (["brand", "model", "reference", "priceText", "scopeOfDelivery", "boxIncluded", "papersIncluded"].includes(key)) {
      setManualDetailsEdited(true);
    }
    setForm((previous) => {
      const next = { ...previous, [key]: value };
      if (key === "url" && listing && String(value).trim() !== listing.url) {
        next.listingDate = dateInputValue(new Date());
        next.expectedResalePrice = "";
      }
      if (urlChangedAfterScrape) {
        next.brand = "";
        next.model = "";
        next.reference = "";
        next.priceText = "";
        next.expectedResalePrice = "";
        next.scopeOfDelivery = "";
        next.boxIncluded = "";
        next.papersIncluded = "";
      }
      return next;
    });
    setFormError("");
    if (urlChangedAfterScrape) setScrapeFeedback(null);
  };

  const fetchDetails = async () => {
    const url = form.url.trim();
    if (!isValidChrono24ListingUrl(url)) {
      setFormError("Enter a valid public Chrono24 listing URL first.");
      return;
    }

    setFormError("");
    setScrapeFeedback(null);
    setIsBrowserScraping(true);
    try {
      setScrapeFeedback({
        kind: "warning",
        message: "Opening the listing in a new tab. The browser extension will send the details back here.",
      });
      let result = await requestBrowserListingScrape(url);
      if (!result) {
        setScrapeFeedback({
          kind: "warning",
          message: "The browser extension did not respond. Trying the standard listing fetch instead.",
        });
        result = await scrapeMutation.mutateAsync(url);
      }
      const currentDetails = {
        brand: form.brand.trim(),
        model: form.model.trim(),
        reference: form.reference.trim(),
        priceText: form.priceText.trim(),
        scopeOfDelivery: form.scopeOfDelivery.trim(),
        boxIncluded: form.boxIncluded,
        papersIncluded: form.papersIncluded,
      };
      const fetchedDetails = {
        brand: result.brand,
        model: result.model,
        reference: result.reference,
        priceText: result.priceText,
        scopeOfDelivery: result.scopeOfDelivery,
        boxIncluded: result.boxIncluded === null ? "" : String(result.boxIncluded),
        papersIncluded: result.papersIncluded === null ? "" : String(result.papersIncluded),
      };
      const mergedDetails = Object.fromEntries(
        Object.entries(fetchedDetails).map(([key, fetchedValue]) => {
          const currentValue = currentDetails[key as keyof typeof currentDetails];
          return [key, currentValue && currentValue !== "" ? currentValue : fetchedValue];
        }),
      ) as Pick<ListingForm, "brand" | "model" | "reference" | "priceText" | "scopeOfDelivery" | "boxIncluded" | "papersIncluded">;
      const retainedManualValues = Object.keys(fetchedDetails).some((key) => {
        const field = key as keyof typeof currentDetails;
        const currentValue = currentDetails[field];
        return currentValue !== "" && currentValue !== fetchedDetails[field];
      });

      setForm((previous) => ({ ...previous, ...mergedDetails }));
      setScrapeAttempt({ scrapeStatus: result.scrapeStatus, scrapeError: result.scrapeError });
      setManualDetailsEdited(manualDetailsEdited || retainedManualValues);
      setScrapeFeedback({
        kind: result.scrapeStatus === "success" ? "success" : result.scrapeStatus === "partial" ? "warning" : "error",
        message: result.scrapeStatus === "success"
          ? "Details fetched. Review and correct them before saving."
          : result.scrapeError || "Some details need manual review. You can still enter them yourself.",
      });
    } catch (error) {
      const message = errorMessage(error);
      setScrapeAttempt({ scrapeStatus: "failed", scrapeError: message });
      setScrapeFeedback({ kind: "error", message });
    } finally {
      setIsBrowserScraping(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const url = form.url.trim();
    const listingDate = localDateInputToIso(form.listingDate);
    const alertAfterDays = Number(form.alertAfterDays);
    const expectedResalePriceCents = parseEuroPriceCents(form.expectedResalePrice);
    if (!isValidChrono24ListingUrl(url)) {
      setFormError("Use a public HTTPS Chrono24 listing URL.");
      return;
    }
    if (!listingDate) {
      setFormError("Choose the date this listing went live.");
      return;
    }
    if (!Number.isInteger(alertAfterDays) || alertAfterDays < 1 || alertAfterDays > 3650) {
      setFormError("Choose an alert threshold between 1 and 3,650 days.");
      return;
    }
    if (form.expectedResalePrice.trim() && expectedResalePriceCents === null) {
      setFormError("Enter an expected resale price greater than €0, or leave it blank.");
      return;
    }
    try {
      if (listing) {
        await updateMutation.mutateAsync({
          id: listing.id,
          url,
          listingDate,
          alertAfterDays,
          brand: form.brand.trim(),
          model: form.model.trim(),
          reference: form.reference.trim(),
          priceText: form.priceText.trim(),
          expectedResalePriceCents,
          scopeOfDelivery: form.scopeOfDelivery.trim(),
          notes: notes.trim(),
          boxIncluded: form.boxIncluded === "" ? null : form.boxIncluded === "true",
          papersIncluded: form.papersIncluded === "" ? null : form.papersIncluded === "true",
        });
      } else {
        const details = {
          brand: form.brand.trim(),
          model: form.model.trim(),
          reference: form.reference.trim(),
          priceText: form.priceText.trim(),
          expectedResalePriceCents,
          scopeOfDelivery: form.scopeOfDelivery.trim(),
          boxIncluded: form.boxIncluded === "" ? null : form.boxIncluded === "true",
          papersIncluded: form.papersIncluded === "" ? null : form.papersIncluded === "true",
        };
        const manualOnlyDetails = {
          ...(details.brand ? { brand: details.brand } : {}),
          ...(details.model ? { model: details.model } : {}),
          ...(details.reference ? { reference: details.reference } : {}),
          ...(details.priceText ? { priceText: details.priceText } : {}),
          ...(details.expectedResalePriceCents !== null
            ? { expectedResalePriceCents: details.expectedResalePriceCents }
            : {}),
          ...(details.scopeOfDelivery ? { scopeOfDelivery: details.scopeOfDelivery } : {}),
          ...(form.boxIncluded !== "" ? { boxIncluded: details.boxIncluded } : {}),
          ...(form.papersIncluded !== "" ? { papersIncluded: details.papersIncluded } : {}),
        };
        await createMutation.mutateAsync({
          url,
          listingDate,
          alertAfterDays,
          notes: notes.trim(),
          ...(scrapeAttempt ? details : manualOnlyDetails),
          manualDetailsEdited,
          ...(scrapeAttempt ? { scrapeAttempt } : {}),
        });
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-[#d8e2dc] bg-[#fbfcf8] sm:max-w-2xl">
        <DialogHeader className="pr-7 text-left">
          <div className="mb-1 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[.16em] text-[#987b4c]">
            <Link2 className="h-3.5 w-3.5" /> Negotiation reference
          </div>
          <DialogTitle className="text-xl text-[#173c32]">{isEditing ? "Edit listing reference" : "Track a Chrono24 listing"}</DialogTitle>
          <DialogDescription className="max-w-xl leading-5 text-[#718077]">
            {isEditing
              ? "Review captured information and correct any value from the public listing."
              : "Choose when the listing first went live. Set an alert threshold for this listing only."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <section className="space-y-3 rounded-xl border border-[#e1e8e1] bg-[#f5f7f2] p-4">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <div className="space-y-2">
                <DetailField label="Chrono24 listing URL" value={form.url} onChange={(value) => update("url", value)} placeholder="https://www.chrono24.com/…" maxLength={2000} disabled={isScraping} />
                {!isEditing && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={fetchDetails}
                      disabled={!form.url.trim() || isScraping || isSaving}
                      className="border-[#bfd3c7] text-[#245444] hover:bg-[#eef5ef]"
                    >
                      {isScraping ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                      {isScraping ? "Fetching details…" : "Fetch details"}
                    </Button>
                    <p className="text-xs leading-5 text-[#849087]">
                      Opens the listing visibly; the extension fills these fields here.
                    </p>
                    {scrapeFeedback && (
                      <p
                        role="status"
                        className={`text-xs leading-5 ${
                          scrapeFeedback.kind === "success"
                            ? "text-[#326c54]"
                            : scrapeFeedback.kind === "warning"
                              ? "text-[#896b32]"
                              : "text-[#995b4f]"
                        }`}
                      >
                        {scrapeFeedback.message}
                      </p>
                    )}
                  </>
                )}
              </div>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold tracking-wide text-[#66766d]">Alert after</span>
                <div className="relative">
                  <Input type="number" min={1} max={3650} step={1} required value={form.alertAfterDays} onChange={(event) => update("alertAfterDays", event.target.value)} className="border-[#d8e2dc] bg-[#fffefa] pr-14 font-mono text-[#243a31]" />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#7c8980]">days</span>
                </div>
              </label>
            </div>
            <label className="block max-w-xs space-y-1.5">
              <span className="text-xs font-semibold tracking-wide text-[#66766d]">Listing date</span>
              <Input
                type="date"
                required
                max={dateInputValue(new Date())}
                value={form.listingDate}
                onChange={(event) => update("listingDate", event.target.value)}
                className="border-[#d8e2dc] bg-[#fffefa] text-[#243a31]"
              />
            </label>
            <p className="flex items-start gap-2 text-xs leading-5 text-[#79877e]"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a17e43]" />Age and alert timing start from this date. Choose an earlier date if the listing was already live.</p>
          {urlChanged && <p className="rounded-lg border border-[#eadfca] bg-[#faf5e9] px-3 py-2.5 text-xs leading-5 text-[#896b32]">Changing the URL resets the listing date, captured details, and resale estimate. Choose an earlier date if needed.</p>}
          </section>

          <div className="flex items-center gap-2 border-b border-[#e5ebe5] pb-2 text-xs font-semibold uppercase tracking-[.13em] text-[#718077]">
            <Watch className="h-4 w-4 text-[#a17e43]" /> {isEditing ? "Extracted details · editable" : "Listing details · editable"}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <DetailField label="Brand" value={form.brand} onChange={(value) => update("brand", value)} maxLength={200} disabled={isScraping} />
            <DetailField label="Model" value={form.model} onChange={(value) => update("model", value)} maxLength={300} disabled={isScraping} />
            <DetailField label="Reference" value={form.reference} onChange={(value) => update("reference", value)} maxLength={200} disabled={isScraping} />
            <DetailField label="Price as listed" value={form.priceText} onChange={(value) => update("priceText", value)} placeholder="Keep currency and wording as shown" maxLength={200} disabled={isScraping} />
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold tracking-wide text-[#66766d]">Expected resale price (€)</span>
              <Input
                type="number"
                min="0.01"
                max="21474836.47"
                step="0.01"
                value={form.expectedResalePrice}
                onChange={(event) => update("expectedResalePrice", event.target.value)}
                disabled={isScraping}
                placeholder="Your resale estimate"
                className="border-[#d8e2dc] bg-[#fffefa] text-[#243a31]"
              />
            </label>
          </div>
          <div className="rounded-xl border border-[#d9e6db] bg-[#f1f6f0] px-4 py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-[.1em] text-[#6b7e70]">
                Max buy · {formatPercent(defaultMarginPercent)}% margin
              </span>
              <span className="font-mono text-lg font-semibold text-[#1e5140]">
                {maxBuyPriceCents !== null
                  ? formatEuroCents(maxBuyPriceCents)
                  : expectedResalePriceCents !== null
                    ? "No available buy price"
                    : "Add resale estimate"}
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-[#718077]">
              After the configured {formatPercent(chrono24CommissionPercent)}% Chrono24 fee; excludes service, shipping, registration, and VAT.
            </p>
          </div>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold tracking-wide text-[#66766d]">Scope of delivery</span>
            <textarea
              value={form.scopeOfDelivery}
              onChange={(event) => update("scopeOfDelivery", event.target.value)}
              disabled={isScraping}
              rows={3}
              maxLength={1000}
              placeholder="Exact seller wording or other included items"
              className="w-full resize-y rounded-md border border-[#d8e2dc] bg-[#fffefa] px-3 py-2.5 text-sm text-[#243a31] placeholder:text-[#98a39b]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <InclusionField label="Box included" value={form.boxIncluded} onChange={(value) => update("boxIncluded", value)} disabled={isScraping} />
            <InclusionField label="Papers included" value={form.papersIncluded} onChange={(value) => update("papersIncluded", value)} disabled={isScraping} />
          </div>
          <p className="flex items-start gap-2 rounded-lg bg-[#f4f5ef] px-3 py-2.5 text-xs leading-5 text-[#7a857c]">
            <CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#9a804c]" />
            Unknown, included, and not included are stored separately for box and papers.
          </p>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold tracking-wide text-[#66766d]">Notes</span>
            <textarea
              value={notes}
              onChange={(event) => update("notes", event.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="Negotiation notes, seller details, or questions to follow up on"
              className="w-full resize-y rounded-md border border-[#d8e2dc] bg-[#fffefa] px-3 py-2.5 text-sm text-[#243a31] placeholder:text-[#98a39b]"
            />
            <span className="block text-right text-[11px] text-[#89958d]">{notes.length}/4,000</span>
          </label>
          {formError && <p role="alert" className="flex items-start gap-2 rounded-lg border border-[#ebd8d2] bg-[#fbf1ed] px-3 py-2.5 text-sm text-[#995b4f]"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{formError}</p>}
          <DialogFooter className="gap-2 border-t border-[#e5ebe5] pt-4 sm:justify-between">
            <span className="hidden items-center gap-1.5 text-xs text-[#8a958d] sm:flex"><ShieldCheck className="h-3.5 w-3.5" /> Separate from inventory accounting</span>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>Cancel</Button>
              <Button type="submit" disabled={isSaving || isScraping} className="bg-[#173c32] text-white hover:bg-[#245444]">
                {isSaving && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {isSaving ? "Saving…" : isEditing ? "Save changes" : "Start tracking"}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Chrono24ListingsPage() {
  const listingsQuery = useChrono24Listings();
  const { settings, isLoading: settingsLoading } = useSettings();
  const createMutation = useCreateChrono24Listing();
  const updateMutation = useUpdateChrono24Listing();
  const deleteMutation = useDeleteChrono24Listing();
  const [now, setNow] = useState(() => new Date());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Chrono24Listing | null>(null);
  const [deleting, setDeleting] = useState<Chrono24Listing | null>(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"threshold" | "age" | "recent">("threshold");
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const listings = listingsQuery.data ?? [];
  const filteredListings = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    const matches = listings.filter((listing) => !term || [
      listing.brand, listing.model, listing.reference, listing.priceText, listing.url,
    ].some((value) => value?.toLocaleLowerCase().includes(term)));
    return [...matches].sort((a, b) => {
      if (sortBy === "age") return getAgeDays(b.listingDate, now) - getAgeDays(a.listingDate, now);
      if (sortBy === "recent") return (dateValue(b.addedAt)?.getTime() ?? 0) - (dateValue(a.addedAt)?.getTime() ?? 0);
      const dueA = a.alertAfterDays - getAgeDays(a.listingDate, now);
      const dueB = b.alertAfterDays - getAgeDays(b.listingDate, now);
      return dueA - dueB;
    });
  }, [listings, now, search, sortBy]);

  const dueCount = listings.filter((listing) => getAgeDays(listing.listingDate, now) >= listing.alertAfterDays).length;
  const alertedCount = listings.filter((listing) => !!listing.alertedAt).length;
  const attentionCount = listings.filter((listing) => listing.scrapeStatus !== "success").length;

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };
  const openEdit = (listing: Chrono24Listing) => {
    setEditing(listing);
    setEditorOpen(true);
  };
  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteError("");
    try {
      await deleteMutation.mutateAsync(deleting.id);
      setDeleting(null);
    } catch (error) {
      setDeleteError(errorMessage(error));
    }
  };

  if (listingsQuery.isLoading) {
    return (
      <div className="space-y-6 pb-8" aria-label="Loading Chrono24 listing references">
        <div className="space-y-3"><div className="h-3 w-40 animate-pulse rounded bg-[#e0e8df]" /><div className="h-9 w-72 animate-pulse rounded-lg bg-[#e0e8df]" /><div className="h-4 w-[min(90%,520px)] animate-pulse rounded bg-[#e7ece5]" /></div>
        <div className="grid gap-3 sm:grid-cols-3">{[1, 2, 3].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl border border-[#dce5dd] bg-[#fbfcf8]" />)}</div>
        <div className="h-64 animate-pulse rounded-2xl border border-[#dce5dd] bg-[#fbfcf8]" />
      </div>
    );
  }

  if (listingsQuery.isError) {
    return (
      <section className="rounded-2xl border border-[#e5d7cf] bg-[#fffaf6] p-7 sm:p-9" role="alert">
        <AlertCircle className="mb-4 h-6 w-6 text-[#a65c4b]" />
        <h1 className="text-2xl font-semibold text-[#173c32]">Listing references could not load</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-[#68786f]">Your tracked marketplace references are unchanged. Check the connection and try again.</p>
        <Button type="button" onClick={() => void listingsQuery.refetch()} className="mt-5 bg-[#173c32] text-white hover:bg-[#245444]">Try again</Button>
      </section>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.18em] text-[#79877d]">
            <span className="h-px w-6 bg-[#c89b52]" /> Purchase research
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-[#173c32]">Chrono24 listing tracker</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68786f]">
            Keep public listings close at hand for negotiation. Each reference has its own age threshold and stays outside inventory accounting.
          </p>
        </div>
        <Button type="button" onClick={openCreate} disabled={settingsLoading} className="shrink-0 bg-[#173c32] text-white hover:bg-[#245444]">
          <Plus className="h-4 w-4" /> Track a listing
        </Button>
      </header>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Listing tracker summary">
        <div className="rounded-xl border border-[#dce5dd] bg-[#fbfcf8] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[.12em] text-[#7b897f]">Tracked references</span><Link2 className="h-4 w-4 text-[#a27e43]" /></div>
          <div className="mt-2 font-mono text-3xl font-semibold tracking-tight text-[#183d33]">{listings.length}</div>
          <p className="mt-1 text-xs text-[#7a887f]">Saved marketplace URLs</p>
        </div>
        <div className="rounded-xl border border-[#dce5dd] bg-[#fbfcf8] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[.12em] text-[#7b897f]">Threshold reached</span><Clock3 className="h-4 w-4 text-[#a27e43]" /></div>
          <div className="mt-2 flex items-baseline gap-2"><span className={`font-mono text-3xl font-semibold tracking-tight ${dueCount ? "text-[#9b6542]" : "text-[#183d33]"}`}>{dueCount}</span><span className="text-xs text-[#7a887f]">of {listings.length} references</span></div>
          <p className="mt-1 text-xs text-[#7a887f]">Age threshold reached</p>
        </div>
        <div className="rounded-xl border border-[#dce5dd] bg-[#fbfcf8] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[.12em] text-[#7b897f]">Capture needs review</span><AlertCircle className="h-4 w-4 text-[#a27e43]" /></div>
          <div className="mt-2 flex items-baseline gap-2"><span className="font-mono text-3xl font-semibold tracking-tight text-[#183d33]">{attentionCount}</span><span className="text-xs text-[#7a887f]">{alertedCount} alert{alertedCount === 1 ? "" : "s"} shown</span></div>
          <p className="mt-1 text-xs text-[#7a887f]">Partial or failed detail capture</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#dce5dd] bg-[#fbfcf8] shadow-[0_3px_12px_rgba(24,50,40,.04)]">
        <div className="flex flex-col gap-4 border-b border-[#e5ebe5] px-4 py-4 sm:px-6 sm:py-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[#183d33]">Saved listing references</h2>
            <p className="mt-1 text-sm text-[#75847a]">Age and alerts use the listing date you choose.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative min-w-0 sm:min-w-56">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849188]" />
              <input aria-label="Search listings" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Brand, model, reference…" className="h-11 w-full rounded-lg border border-[#d8e2dc] bg-[#fffefa] py-2.5 pl-9 pr-3 text-sm text-[#233a31] outline-none focus:border-[#799b88] focus:ring-2 focus:ring-[#dce9de]" />
            </label>
            <label className="relative">
              <span className="sr-only">Sort listings</span>
              <ArrowDownUp aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#849188]" />
              <select aria-label="Sort listings" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="h-11 w-full appearance-none rounded-lg border border-[#d8e2dc] bg-[#fffefa] py-2.5 pl-9 pr-8 text-sm text-[#31483d] sm:w-48">
                <option value="threshold">Threshold first</option>
                <option value="age">Oldest added</option>
                <option value="recent">Recently added</option>
              </select>
            </label>
          </div>
        </div>

        {listings.length === 0 ? (
          <div className="px-6 py-14 text-center sm:py-16">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#dbe5dc] bg-[#f0f4ef] text-[#4e7863]"><Watch className="h-6 w-6" /></div>
            <h3 className="mt-4 font-semibold text-[#294238]">No listing references yet</h3>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#718077]">Save a public Chrono24 URL and the date it first went live to track its age and keep asking details ready for a conversation.</p>
            <Button type="button" onClick={openCreate} disabled={settingsLoading} className="mt-5 bg-[#173c32] text-white hover:bg-[#245444]"><Plus className="h-4 w-4" /> Track your first listing</Button>
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Search className="mx-auto h-6 w-6 text-[#a4b1a6]" />
            <h3 className="mt-3 font-semibold text-[#294238]">No matching references</h3>
            <p className="mt-1 text-sm text-[#718077]">Try a different brand, model, reference, price, or URL.</p>
            <Button type="button" variant="outline" onClick={() => setSearch("")} className="mt-4 border-[#d8e2dc] text-[#315747]">Clear search</Button>
          </div>
        ) : (
          <div className="divide-y divide-[#e8ede7]">
            {filteredListings.map((listing) => {
              const ageDays = getAgeDays(listing.listingDate, now);
              const remaining = listing.alertAfterDays - ageDays;
              const isDue = remaining <= 0;
              const maxBuyPriceCents = calculateChrono24MaxBuyPriceCents(
                listing.expectedResalePriceCents,
                settings.default_margin_rate,
                settings.chrono24_commission,
              );
              const itemTitle = [listing.brand, listing.model].filter(Boolean).join(" ") || "Unidentified watch";
              return (
                <article key={listing.id} className="px-4 py-5 sm:px-6">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[.13em] text-[#7b897f]">{listing.brand || "Brand not captured"}</span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${isDue ? "border-[#ead5c9] bg-[#fbf0e9] text-[#9a6147]" : "border-[#d9e5dc] bg-[#f0f5ef] text-[#55725f]"}`}>
                          {isDue ? <Bell className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
                          {isDue ? `${Math.abs(remaining)}d overdue` : `${remaining}d to alert`}
                        </span>
                        {listing.alertedAt && <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e7e0] bg-[#f5f6f2] px-2.5 py-1 text-xs text-[#6e7d73]"><Check className="h-3.5 w-3.5" /> Alert shown</span>}
                      </div>
                      <h3 className="mt-2 text-lg font-semibold tracking-tight text-[#213d32]">{itemTitle}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7b887f]">
                        {listing.reference && <span className="font-mono">Ref. {listing.reference}</span>}
                        {listing.reference && <span className="hidden h-1 w-1 rounded-full bg-[#a9b4aa] sm:block" />}
                        <span>Listing date {formatDate(listing.listingDate)}</span>
                        <span className="hidden h-1 w-1 rounded-full bg-[#a9b4aa] sm:block" />
                        <span>Tracked {formatDate(listing.addedAt)}</span>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                        <div className="rounded-lg border border-[#e6ebe4] bg-[#f7f8f4] px-3 py-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Tracked age</div>
                          <div className="mt-1 font-mono text-sm font-semibold text-[#294238]">{ageDays} <span className="font-sans text-xs font-normal text-[#77857c]">days</span></div>
                        </div>
                        <div className="rounded-lg border border-[#e6ebe4] bg-[#f7f8f4] px-3 py-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Alert threshold</div>
                          <div className="mt-1 font-mono text-sm font-semibold text-[#294238]">{listing.alertAfterDays} <span className="font-sans text-xs font-normal text-[#77857c]">days</span></div>
                        </div>
                        <div className="rounded-lg border border-[#e6ebe4] bg-[#f7f8f4] px-3 py-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Price as listed</div>
                          <div className="mt-1 truncate text-sm font-semibold text-[#294238]" title={listing.priceText || "Not captured"}>{listing.priceText || <span className="font-normal text-[#89958d]">Not captured</span>}</div>
                        </div>
                        <div className="rounded-lg border border-[#e6ebe4] bg-[#f7f8f4] px-3 py-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Alert delivery</div>
                          <div className="mt-1 text-sm font-semibold text-[#294238]">{listing.alertedAt ? `Shown ${formatDate(listing.alertedAt)}` : isDue ? "Due · not yet shown" : "Not shown"}</div>
                        </div>
                        <div className="rounded-lg border border-[#d9e6db] bg-[#f1f6f0] px-3 py-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-[.1em] text-[#6b7e70]">
                            Max buy · {formatPercent(settings.default_margin_rate)}%
                          </div>
                          <div className="mt-1 truncate text-sm font-semibold text-[#1e5140]">
                            {maxBuyPriceCents !== null ? formatEuroCents(maxBuyPriceCents) : "Add resale estimate"}
                          </div>
                          <div className="mt-1 truncate text-[10px] text-[#77857c]">
                            {listing.expectedResalePriceCents != null
                              ? `From ${formatEuroCents(listing.expectedResalePriceCents)} resale`
                              : `After ${formatPercent(settings.chrono24_commission)}% Chrono24 fee`}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 grid gap-3 rounded-xl border border-[#e6ebe4] bg-[#fdfdf9] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Public listing</div>
                          <a href={listing.url} target="_blank" rel="noreferrer" className="mt-1 flex min-w-0 items-center gap-1.5 text-sm text-[#527465] hover:text-[#173c32]">
                            <span className="truncate">{listing.url}</span><ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                        </div>
                        <a href={listing.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#d6e1d8] bg-[#f4f7f2] px-3 text-xs font-semibold text-[#315747] hover:bg-[#eaf1e9]">
                          Open listing <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1.5fr)_minmax(230px,1fr)]">
                        <div className="rounded-xl border border-[#e6ebe4] bg-[#fdfdf9] p-3">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Scope of delivery</div>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[#586a60]">{listing.scopeOfDelivery || <span className="text-[#89958d]">Not captured</span>}</p>
                          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#edf0eb] pt-2.5 text-xs">
                            <div className="flex gap-1.5"><span className="font-medium text-[#77857c]">Box</span><InclusionValue value={listing.boxIncluded} /></div>
                            <div className="flex gap-1.5"><span className="font-medium text-[#77857c]">Papers</span><InclusionValue value={listing.papersIncluded} /></div>
                          </div>
                        </div>
                        <div className="flex flex-col justify-between gap-3">
                          <ScrapeNotice listing={listing} />
                          <div className="flex flex-wrap gap-2">
                            <Button type="button" variant="outline" onClick={() => openEdit(listing)} className="border-[#d7e1d8] bg-[#fbfcf8] text-[#315747]">
                              Edit details
                            </Button>
                            <Button type="button" variant="ghost" onClick={() => { setDeleting(listing); setDeleteError(""); }} className="text-[#8d655b] hover:bg-[#fbf1ed] hover:text-[#9a5145]" aria-label={`Delete ${itemTitle} listing reference`}>
                              <Trash2 className="h-4 w-4" /> Delete
                            </Button>
                          </div>
                        </div>
                      </div>
                      {listing.notes && (
                        <div className="mt-3 rounded-xl border border-[#e6ebe4] bg-[#fdfdf9] p-3">
                          <div className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#849087]">Notes</div>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-[#586a60]">{listing.notes}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {listings.length > 0 && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5ebe5] bg-[#f7f8f4] px-4 py-3 text-xs text-[#7a887f] sm:px-6"><span>{filteredListings.length} of {listings.length} references</span><span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#66816f]" /> Negotiation research only · not inventory</span></div>}
      </section>

      {createMutation.isError && !editorOpen && (
        <div role="alert" className="flex items-start justify-between gap-4 rounded-xl border border-[#ebd8d2] bg-[#fbf1ed] p-4 text-sm text-[#995b4f]">
          <span className="flex items-start gap-2"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />The new reference could not be saved. Open the form and try again.</span>
          <Button type="button" variant="outline" onClick={openCreate} className="min-h-9 shrink-0 border-[#e7cec5] text-[#8d584d]">Review</Button>
        </div>
      )}
      {(updateMutation.isError || deleteMutation.isError) && !editorOpen && !deleteError && (
        <div role="alert" className="rounded-xl border border-[#ebd8d2] bg-[#fbf1ed] p-4 text-sm text-[#995b4f]">The last change could not be saved. Your listing remains available; try the action again.</div>
      )}

      <ListingEditor
        open={editorOpen}
        onOpenChange={(open) => { setEditorOpen(open); if (!open) setEditing(null); }}
        listing={editing}
        defaultAlertDays={settings.chrono24_listing_default_alert_days}
        defaultMarginPercent={settings.default_margin_rate}
        chrono24CommissionPercent={settings.chrono24_commission}
        createMutation={createMutation}
        updateMutation={updateMutation}
      />
      <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open && !deleteMutation.isPending) { setDeleting(null); setDeleteError(""); } }}>
        <AlertDialogContent className="border-[#d8e2dc] bg-[#fbfcf8]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-[#173c32]">Delete this listing reference?</AlertDialogTitle>
            <AlertDialogDescription className="leading-6 text-[#718077]">
              This removes the saved URL and captured listing details from the tracker. It does not affect inventory.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p role="alert" className="rounded-lg border border-[#ebd8d2] bg-[#fbf1ed] px-3 py-2.5 text-sm text-[#995b4f]">{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending} className="border-[#d8e2dc] text-[#53675b]">Keep reference</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMutation.isPending}
              onClick={(event) => { event.preventDefault(); void confirmDelete(); }}
              className="bg-[#9a5145] text-white hover:bg-[#85473e]"
            >
              {deleteMutation.isPending && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {deleteMutation.isPending ? "Deleting…" : "Delete reference"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
