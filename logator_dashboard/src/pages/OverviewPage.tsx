import { Server } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { MermaidChart } from "@/components/charts/MermaidChart";
import {
  errorsOverTimeSource,
  levelBreakdownSource,
  tagBreakdownSource,
  volumeOverTimeSource,
} from "@/components/charts/chart-source";
import { StatTile } from "@/components/charts/StatTile";
import { LogLevelBadge } from "@/components/logs/LogLevelBadge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useStats } from "@/hooks/useLogs";
import { useServices } from "@/hooks/useServices";
import { formatCount, formatPercent, formatRelative } from "@/lib/format";
import { STATS_RANGES } from "@/types/api";
import type { StatsRange } from "@/types/api";

export function OverviewPage() {
  const { data: services, isPending } = useServices();
  const [serviceId, setServiceId] = useState<number>();
  const [range, setRange] = useState<StatsRange>("24h");

  // Land on the busiest service rather than an arbitrary one.
  useEffect(() => {
    if (serviceId === undefined && services && services.length > 0) {
      const busiest = [...services].sort((a, b) => b.log_count - a.log_count)[0];
      setServiceId(busiest.id);
    }
  }, [services, serviceId]);

  const { data: stats, isPending: statsPending } = useStats(serviceId ?? NaN, range, true);

  // Above the early returns: hooks must run in the same order every render.
  // Each builder takes the label budget its chart can fit, which only the
  // chart knows, so these stay callbacks rather than finished strings.
  const charts = useMemo(
    () =>
      stats
        ? {
            volume: (max: number) => volumeOverTimeSource(stats, max),
            errors: (max: number) => errorsOverTimeSource(stats, max),
            level: () => levelBreakdownSource(stats),
            tag: (max: number) => tagBreakdownSource(stats, max),
          }
        : null,
    [stats],
  );

  if (isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading" />
      </div>
    );
  }

  if (!services || services.length === 0) {
    return (
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-16 text-center">
          <Server className="h-8 w-8 text-[var(--ink-faint)]" aria-hidden />
          <div>
            <p className="font-medium">Nothing to show yet</p>
            <p className="text-sm text-[var(--ink-muted)]">
              Create a service and send some logs to populate this page.
            </p>
          </div>
          <Button asChild className="mt-2">
            <Link to="/services">Go to services</Link>
          </Button>
        </CardBody>
      </Card>
    );
  }

  const summary = stats?.summary;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">Overview</h1>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={serviceId ?? ""}
            onChange={(event) => setServiceId(Number(event.target.value))}
            aria-label="Service"
            className="h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface-raised)] px-2 text-sm"
          >
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1" role="group" aria-label="Time range">
            {STATS_RANGES.map((option) => (
              <Button
                key={option}
                size="sm"
                variant={range === option ? "primary" : "secondary"}
                onClick={() => setRange(option)}
              >
                {option}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Total logs"
          value={summary ? formatCount(summary.total) : "—"}
          hint={`in the last ${range}`}
        />
        <StatTile
          label="Errors"
          value={summary ? formatCount(summary.errors) : "—"}
          hint="ERROR and CRITICAL"
          tone={summary && summary.errors > 0 ? "warning" : "neutral"}
        />
        <StatTile
          label="Error rate"
          value={summary ? formatPercent(summary.error_rate) : "—"}
          tone={summary && summary.error_rate > 0.1 ? "critical" : "neutral"}
        />
        <StatTile
          label="Last log"
          value={summary ? formatRelative(summary.last_seen) : "—"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Volume over time</CardTitle>
          </CardHeader>
          <CardBody>
            {statsPending || !charts ? (
              <Spinner label="Loading" />
            ) : (
              <MermaidChart
                build={charts.volume}
                height={300}
                summary={`Log volume per ${stats?.granularity} over the last ${range}, totalling ${formatCount(summary?.total ?? 0)} logs.`}
              />
            )}
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Errors over time</CardTitle>
          </CardHeader>
          <CardBody>
            {statsPending || !charts ? (
              <Spinner label="Loading" />
            ) : (
              <MermaidChart
                build={charts.errors}
                tone="critical"
                height={260}
                summary={`Errors and criticals over the last ${range}, ${formatCount(summary?.errors ?? 0)} in total.`}
              />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>By level</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            {statsPending || !charts ? (
              <Spinner label="Loading" />
            ) : (
              <>
                <MermaidChart
                  build={charts.level}
                  height={240}
                  summary="Log count by severity level, ordered from debug to critical."
                />
                {/* The chart is single-series and therefore monochrome; this
                    list carries the severity colours and exact counts. */}
                <BreakdownList
                  rows={(stats?.by_level ?? []).map((row) => ({
                    key: row.log_level,
                    label: <LogLevelBadge level={row.log_level} />,
                    count: row.count,
                  }))}
                  total={summary?.total ?? 0}
                />
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>By tag</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            {statsPending || !charts ? (
              <Spinner label="Loading" />
            ) : (
              <>
                <MermaidChart
                  build={charts.tag}
                  height={240}
                  summary="Log count by tag, highest first."
                />
                <BreakdownList
                  rows={(stats?.by_tag ?? []).map((row) => ({
                    key: row.log_tag,
                    label: <span className="text-sm">{row.log_tag}</span>,
                    count: row.count,
                  }))}
                  total={(stats?.by_tag ?? []).reduce((sum, row) => sum + row.count, 0)}
                />
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {serviceId ? (
        <div>
          <Button asChild variant="secondary">
            <Link to={`/services/${serviceId}`}>View logs</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Horizontal bars: proportion stays readable and the ordering is preserved. */
function BreakdownList({
  rows,
  total,
}: {
  rows: { key: string; label: React.ReactNode; count: number }[];
  total: number;
}) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No data in range</p>;
  }

  return (
    <ul className="space-y-2">
      {rows.map((row) => {
        const share = total > 0 ? row.count / total : 0;
        return (
          <li key={row.key} className="flex items-center gap-3">
            <div className="w-24 shrink-0">{row.label}</div>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-sunken)]">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }}
              />
            </div>
            <span className="tabular w-20 shrink-0 text-right text-sm text-[var(--ink-muted)]">
              {formatCount(row.count)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
