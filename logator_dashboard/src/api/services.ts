import { api } from "@/lib/api-client";
import type { Paginated, Service, ServiceWithSecret } from "@/types/api";

export const servicesApi = {
  list: () => api.get<Paginated<Service>>("/services/"),

  get: (id: number) => api.get<Service>(`/services/${id}/`),

  create: (payload: { name: string; description: string }) =>
    api.post<ServiceWithSecret>("/services/", payload),

  update: (id: number, payload: Partial<Pick<Service, "name" | "description">>) =>
    api.patch<Service>(`/services/${id}/`, payload),

  remove: (id: number) => api.delete<void>(`/services/${id}/`),

  rotateSecret: (id: number) =>
    api.post<ServiceWithSecret>(`/services/${id}/rotate-secret/`),
};
