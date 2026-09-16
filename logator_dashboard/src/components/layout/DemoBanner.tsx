import { Info } from "lucide-react";

import { DEMO_MODE } from "@/lib/demo";

/**
 * The deployed demo runs SQLite on the container's own disk, and Container Apps
 * scales to zero when idle, so anything written here disappears on the next
 * cold start. Silently losing a user's logs would be worse than saying so.
 */
export function DemoBanner() {
  if (!DEMO_MODE) return null;

  return (
    <div className="border-b border-[var(--border)] bg-[var(--level-info-bg)] px-4 py-2 sm:px-6">
      <p className="mx-auto flex max-w-7xl items-start gap-2 text-sm text-[var(--ink)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--level-info)]" aria-hidden />
        <span>
          Demo deployment — the database is rebuilt from seed data whenever the API
          wakes from idle, so anything you create here is temporary. The first request
          after a quiet period may take a few seconds.
        </span>
      </p>
    </div>
  );
}
