import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { servicesApi } from "@/api/services";
import { ApiError } from "@/lib/api-client";
import type { Service } from "@/types/api";

export const servicesKey = ["services"] as const;

export function useServices() {
  return useQuery({
    queryKey: servicesKey,
    queryFn: () => servicesApi.list(),
    select: (page) => page.results,
  });
}

export function useService(id: number) {
  return useQuery({
    queryKey: [...servicesKey, id],
    queryFn: () => servicesApi.get(id),
    enabled: Number.isFinite(id),
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: servicesApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: servicesKey }),
    onError: (error) => toast.error(errorMessage(error, "Could not create the service")),
  });
}

export function useUpdateService(id: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<Pick<Service, "name" | "description">>) =>
      servicesApi.update(id, payload),
    onSuccess: (updated) => {
      queryClient.setQueryData([...servicesKey, id], updated);
      queryClient.invalidateQueries({ queryKey: servicesKey });
      toast.success("Service updated");
    },
    onError: (error) => toast.error(errorMessage(error, "Could not update the service")),
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => servicesApi.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: servicesKey });
      toast.success("Service deleted");
    },
    onError: (error) => toast.error(errorMessage(error, "Could not delete the service")),
  });
}

export function useRotateSecret() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => servicesApi.rotateSecret(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: servicesKey }),
    onError: (error) => toast.error(errorMessage(error, "Could not rotate the secret")),
  });
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}
