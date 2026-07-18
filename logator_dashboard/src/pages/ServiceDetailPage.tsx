import { ArrowLeft, Radio } from "lucide-react";
import { useCallback, useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { LogFilterBar } from "@/components/logs/LogFilterBar";
import type { FilterValues } from "@/components/logs/LogFilterBar";
import { LogTable } from "@/components/logs/LogTable";
import { Pagination } from "@/components/logs/Pagination";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useLogs, useLogTail, useStats } from "@/hooks/useLogs";
import { useService } from "@/hooks/useServices";
import { formatCount } from "@/lib/format";
import type { LogLevel } from "@/types/api";

const PAGE_SIZE = 50;

export function ServiceDetailPage() {
  const { serviceId } = useParams();
  const id = Number(serviceId);
  // Filters live in the URL so a filtered view is shareable and survives reload.
  const [params, setParams] = useSearchParams();

  const tailing = params.get("tail") === "1";
  const page = Math.max(1, Number(params.get("page") ?? 1));

  const filters: FilterValues = useMemo(
    () => ({
      level: (params.get("level")?.split(",").filter(Boolean) ?? []) as LogLevel[],
      tag: params.get("tag") ?? "",
      q: params.get("q") ?? "",
    }),
    [params],
  );

  const { data: service, isPending: servicePending } = useService(id);
  const { data: stats } = useStats(id, "7d");
  const { data: logs, isPending: logsPending } = useLogs(id, {
    level: filters.level,
    tag: filters.tag || undefined,
    q: filters.q || undefined,
    page,
    page_size: PAGE_SIZE,
  });
  const tail = useLogTail(id, tailing);

  const updateFilters = useCallback(
    (next: FilterValues) => {
      const updated = new URLSearchParams(params);
      if (next.level.length) updated.set("level", next.level.join(","));
      else updated.delete("level");
      if (next.tag) updated.set("tag", next.tag);
      else updated.delete("tag");
      if (next.q) updated.set("q", next.q);
      else updated.delete("q");
      // A filter change invalidates the current page offset.
      updated.delete("page");
      setParams(updated, { replace: true });
    },
    [params, setParams],
  );

  function setPage(next: number) {
    const updated = new URLSearchParams(params);
    updated.set("page", String(next));
    setParams(updated);
  }

  function toggleTail() {
    const updated = new URLSearchParams(params);
    if (tailing) updated.delete("tail");
    else updated.set("tail", "1");
    setParams(updated, { replace: true });
  }

  const knownTags = useMemo(
    () => (stats?.by_tag ?? []).map((t) => t.log_tag).filter((t) => t !== "Other"),
    [stats],
  );

  if (servicePending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading service" />
      </div>
    );
  }

  if (!service) {
    return (
      <Card>
        <CardBody className="py-16 text-center">
          <p className="font-medium">Service not found</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            It may have been deleted, or it belongs to another account.
          </p>
          <Button asChild variant="secondary" className="mt-4">
            <Link to="/services">Back to services</Link>
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Link
          to="/services"
          className="inline-flex items-center gap-1 text-sm text-[var(--ink-muted)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Services
        </Link>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">{service.name}</h1>
            <p className="text-sm text-[var(--ink-muted)]">
              {formatCount(service.log_count)} logs
              {service.description ? ` · ${service.description}` : ""}
            </p>
          </div>
          <Button variant={tailing ? "primary" : "secondary"} onClick={toggleTail}>
            <Radio className={`h-4 w-4 ${tailing ? "animate-pulse" : ""}`} aria-hidden />
            {tailing ? "Live tail on" : "Live tail"}
          </Button>
        </div>
      </div>

      {tailing ? (
        <Card>
          <CardBody className="border-b border-[var(--border)] py-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm text-[var(--ink-muted)]">
                Polling every 2s · {tail.entries.length} received
                {tail.error ? ` · ${tail.error}` : ""}
              </p>
              <Button variant="ghost" size="sm" onClick={tail.reset}>
                Clear
              </Button>
            </div>
          </CardBody>
          <LogTable
            logs={[...tail.entries].reverse()}
            emptyHint="Waiting for new logs. Send one to see it appear here."
          />
        </Card>
      ) : (
        <>
          <LogFilterBar value={filters} onChange={updateFilters} tags={knownTags} />
          <Card>
            <LogTable logs={logs?.results ?? []} loading={logsPending} />
            <Pagination
              page={page}
              pageSize={PAGE_SIZE}
              total={logs?.count ?? 0}
              onChange={setPage}
            />
          </Card>
        </>
      )}
    </div>
  );
}
