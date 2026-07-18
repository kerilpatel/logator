import type { ReactNode } from "react";

import { Card, CardBody } from "@/components/ui/card";

export function StatTile({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "neutral" | "warning" | "critical";
}) {
  const color =
    tone === "critical"
      ? "var(--level-critical)"
      : tone === "warning"
        ? "var(--level-warning)"
        : "var(--ink)";

  return (
    <Card>
      <CardBody>
        <p className="text-xs font-medium text-[var(--ink-faint)]">{label}</p>
        <p className="tabular mt-1 text-2xl font-semibold" style={{ color }}>
          {value}
        </p>
        {hint ? <p className="mt-1 text-xs text-[var(--ink-muted)]">{hint}</p> : null}
      </CardBody>
    </Card>
  );
}
