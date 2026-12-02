import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@shared/routes";
import type { Chrono24Listing } from "@shared/schema";
import type {
  Chrono24ListingCreateInput,
  Chrono24ListingScrapeResult,
  Chrono24ListingUpdateInput,
} from "@shared/chrono24-listings";
import { apiJson, apiRequest } from "@/lib/queryClient";

const listingsKey = [api.chrono24Listings.list.path];
const alertClaimsKey = [api.chrono24Listings.claimDueAlerts.path];

export function useChrono24Listings() {
  return useQuery({
    queryKey: listingsKey,
    queryFn: ({ signal }) => apiJson(
      api.chrono24Listings.list.method,
      api.chrono24Listings.list.path,
      undefined,
      api.chrono24Listings.list.responses[200],
      { signal },
    ),
  });
}

export function useCreateChrono24Listing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Chrono24ListingCreateInput) => apiJson(
      api.chrono24Listings.create.method,
      api.chrono24Listings.create.path,
      input,
      api.chrono24Listings.create.responses[201],
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: listingsKey });
    },
  });
}

export function useScrapeChrono24Listing() {
  return useMutation({
    mutationFn: (url: string) => apiJson(
      api.chrono24Listings.scrape.method,
      api.chrono24Listings.scrape.path,
      { url },
      api.chrono24Listings.scrape.responses[200],
    ) as Promise<Chrono24ListingScrapeResult>,
  });
}

export function useUpdateChrono24Listing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Chrono24ListingUpdateInput & { id: number }) => apiJson(
      api.chrono24Listings.update.method,
      api.chrono24Listings.update.path.replace(":id", String(id)),
      input,
      api.chrono24Listings.update.responses[200],
    ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: listingsKey });
    },
  });
}

export function useDeleteChrono24Listing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) => {
      await apiRequest(
        api.chrono24Listings.delete.method,
        api.chrono24Listings.delete.path.replace(":id", String(id)),
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: listingsKey });
    },
  });
}

export function useClaimChrono24ListingAlerts() {
  return useQuery<Chrono24Listing[]>({
    queryKey: alertClaimsKey,
    queryFn: ({ signal }) => apiJson(
      api.chrono24Listings.claimDueAlerts.method,
      api.chrono24Listings.claimDueAlerts.path,
      undefined,
      api.chrono24Listings.claimDueAlerts.responses[200],
      { signal },
    ),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
}
