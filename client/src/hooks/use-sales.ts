import { api } from "@shared/routes";
import type { InventorySaleWithReturns } from "@shared/sales-lifecycle";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { buildUrl } from "@shared/routes";
import { apiJson } from "@/lib/queryClient";

export const salesQueryKey = [api.sales.list.path] as const;

export function useSales() {
  return useQuery<InventorySaleWithReturns[]>({
    queryKey: [...salesQueryKey],
  });
}

export function useManuallyClearSaleProceeds() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (saleId: number) => {
      const url = buildUrl(api.sales.clearProceeds.path, { saleId });
      return apiJson(
        api.sales.clearProceeds.method,
        url,
        undefined,
        api.sales.clearProceeds.responses[200],
      );
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [...salesQueryKey] });
    },
  });
}

export function useWatchSales(inventoryId: number | undefined) {
  const path = inventoryId
    ? api.sales.forWatch.path.replace(":id", String(inventoryId))
    : null;
  return useQuery<InventorySaleWithReturns[]>({
    queryKey: path ? [path] : ["/api/inventory/unselected/sales"],
    enabled: Boolean(path),
    meta: { errorTone: "neutral" },
  });
}

export const returnStatusLabels: Record<string, string> = {
  requested: "Requested",
  approved: "Approved",
  in_transit: "In transit",
  received: "Received for inspection",
  inspected: "Inspected",
  completed: "Completed",
  cancelled: "Cancelled",
  declined: "Declined",
};

export const returnNextActionLabels: Record<string, string> = {
  relist: "Ready to relist",
  service: "Send for service",
  hold: "Hold for now",
};
