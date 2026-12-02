import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { getChrono24ListingAgeDays } from "@shared/chrono24-listings";
import { ToastAction } from "@/components/ui/toast";
import { useToast } from "@/hooks/use-toast";
import { useClaimChrono24ListingAlerts } from "@/hooks/use-chrono24-listings";

const shownChrono24AlertIds = new Set<number>();

export function Chrono24ListingAgeAlerts() {
  const { data: dueListings = [] } = useClaimChrono24ListingAlerts();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (dueListings.length > 0) {
      void queryClient.invalidateQueries({ queryKey: [api.chrono24Listings.list.path] });
    }
    for (const listing of dueListings) {
      if (shownChrono24AlertIds.has(listing.id)) continue;
      shownChrono24AlertIds.add(listing.id);

      const watchName = [listing.brand, listing.model, listing.reference]
        .filter(Boolean)
        .join(" ") || "A Chrono24 listing";
      const ageDays = getChrono24ListingAgeDays(listing.listingDate);
      toast({
        title: "Chrono24 listing age reminder",
        description: `${watchName} has been listed for ${ageDays} days; its ${listing.alertAfterDays}-day reminder is due.`,
        action: (
          <ToastAction altText="Open listing tracker" onClick={() => navigate("/chrono24-listings")}>
            View tracker
          </ToastAction>
        ),
      });
    }
  }, [dueListings, navigate, queryClient, toast]);

  return null;
}
