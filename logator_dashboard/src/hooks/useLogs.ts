import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { logsApi } from "@/api/logs";
import type { LogEntry, LogFilters, StatsRange } from "@/types/api";

const TAIL_INTERVAL_MS = 2000;
const TAIL_BUFFER_LIMIT = 1000;

export function useLogs(serviceId: number, filters: LogFilters) {
  return useQuery({
    queryKey: ["logs", serviceId, filters],
    queryFn: () => logsApi.list(serviceId, filters),
    enabled: Number.isFinite(serviceId),
    placeholderData: (previous) => previous,
  });
}

export function useStats(serviceId: number, range: StatsRange, refetch = false) {
  return useQuery({
    queryKey: ["stats", serviceId, range],
    queryFn: () => logsApi.stats(serviceId, range),
    enabled: Number.isFinite(serviceId),
    refetchInterval: refetch ? 15_000 : false,
  });
}

/**
 * Polls the tail endpoint on an id cursor.
 *
 * Polling rather than SSE: SQLite has no LISTEN/NOTIFY, so a stream would poll
 * the database internally anyway while also holding a worker per viewer.
 */
export function useLogTail(serviceId: number, enabled: boolean) {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const cursor = useRef(0);
  const [error, setError] = useState<string>();

  const reset = useCallback(() => {
    cursor.current = 0;
    setEntries([]);
  }, []);

  useEffect(() => {
    reset();
  }, [serviceId, reset]);

  useEffect(() => {
    if (!enabled || !Number.isFinite(serviceId)) return;

    let active = true;
    let timer: number | undefined;

    async function poll() {
      // A hidden tab has no viewer; stop hitting the API until it returns.
      if (document.hidden) {
        timer = window.setTimeout(poll, TAIL_INTERVAL_MS);
        return;
      }
      try {
        const response = await logsApi.tail(serviceId, cursor.current);
        if (!active) return;
        setError(undefined);
        if (response.results.length > 0) {
          cursor.current = response.last_id;
          setEntries((current) =>
            [...current, ...response.results].slice(-TAIL_BUFFER_LIMIT),
          );
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Tail failed");
      } finally {
        if (active) timer = window.setTimeout(poll, TAIL_INTERVAL_MS);
      }
    }

    poll();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [serviceId, enabled]);

  return { entries, error, reset };
}
