import { FileSearch } from "lucide-react";

import { Spinner } from "@/components/ui/spinner";
import { formatTimestamp } from "@/lib/format";
import type { LogEntry } from "@/types/api";

import { LogLevelBadge } from "./LogLevelBadge";

export function LogTable({
  logs,
  loading,
  emptyHint,
}: {
  logs: LogEntry[];
  loading?: boolean;
  emptyHint?: string;
}) {
  if (loading && logs.length === 0) {
    return (
      <div className="flex justify-center py-16">
        <Spinner label="Loading logs" />
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <FileSearch className="h-8 w-8 text-[var(--ink-faint)]" aria-hidden />
        <div>
          <p className="font-medium">No logs match</p>
          <p className="text-sm text-[var(--ink-muted)]">
            {emptyHint ?? "Try widening the time range or clearing filters."}
          </p>
        </div>
      </div>
    );
  }

  return (
    // Wide content scrolls inside its own container so the page never scrolls sideways.
    <div className="overflow-x-auto">
      <table className="w-full min-w-[46rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--ink-faint)]">
            <th className="px-3 py-2 font-medium">Timestamp</th>
            <th className="px-3 py-2 font-medium">Level</th>
            <th className="px-3 py-2 font-medium">Tag</th>
            <th className="px-3 py-2 font-medium">Message</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr
              key={log.id}
              className="border-b border-[var(--border)] align-top last:border-0 hover:bg-[var(--surface-sunken)]"
            >
              <td className="tabular whitespace-nowrap px-3 py-2 font-mono text-xs text-[var(--ink-muted)]">
                {formatTimestamp(log.timestamp)}
              </td>
              <td className="px-3 py-2">
                <LogLevelBadge level={log.log_level} />
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-xs text-[var(--ink-muted)]">
                {log.log_tag || "—"}
              </td>
              <td className="px-3 py-2 font-mono text-xs leading-relaxed break-words">
                {log.message}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
