import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@shared/routes";
import { apiJson } from "@/lib/queryClient";

export function useRoadToGoalSummary() {
  return useQuery({
    queryKey: [api.roadToGoal.summary.path],
    queryFn: ({ signal }) => apiJson(
      api.roadToGoal.summary.method,
      api.roadToGoal.summary.path,
      undefined,
      api.roadToGoal.summary.responses[200],
      { signal },
    ),
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useAnalyzeRoadToGoal() {
  return useMutation({
    mutationFn: () => apiJson(
      api.roadToGoal.analyze.method,
      api.roadToGoal.analyze.path,
      {},
      api.roadToGoal.analyze.responses[200],
    ),
  });
}
