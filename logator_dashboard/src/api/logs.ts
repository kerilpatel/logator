import { api } from "@/lib/api-client";
import type { LogEntry, LogFilters, Paginated, Stats, StatsRange, TailResponse } from "@/types/api";

export const logsApi = {
  list: (serviceId: number, filters: LogFilters = {}) =>
    api.get<Paginated<LogEntry>>(`/services/${serviceId}/logs/`, {
      params: {
        level: filters.level?.length ? filters.level : undefined,
        tag: filters.tag,
        start: filters.start,
        end: filters.end,
        q: filters.q,
        page: filters.page,
        page_size: filters.page_size,
      },
    }),

  tail: (serviceId: number, afterId: number, limit = 200) =>
    api.get<TailResponse>(`/services/${serviceId}/logs/tail/`, {
      params: { after_id: afterId, limit },
    }),

  stats: (serviceId: number, range: StatsRange) =>
    api.get<Stats>(`/services/${serviceId}/stats/`, { params: { range } }),
};
