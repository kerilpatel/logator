import { useEffect, useId, useRef, useState } from "react";

import { currentThemeMode, renderChart } from "@/lib/mermaid";
import type { ChartTone, ThemeMode } from "@/lib/mermaid";

interface Props {
  source: string;
  tone?: ChartTone;
  /** Described to screen readers, which cannot read the rendered SVG. */
  summary: string;
  className?: string;
}

export function MermaidChart({ source, tone = "accent", summary, className }: Props) {
  const container = useRef<HTMLDivElement>(null);
  // Mermaid requires a unique id and reuses stale definitions without one.
  const rawId = useId();
  const id = `mmd${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<ThemeMode>(currentThemeMode);

  // The theme toggle stamps data-theme on <html>; colours are baked into the
  // SVG at render time, so the chart must be rebuilt when it changes.
  useEffect(() => {
    const observer = new MutationObserver(() => setMode(currentThemeMode()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!source) return;
    let active = true;

    renderChart(id, source, mode, tone)
      .then((svg) => {
        if (!active || !container.current) return;
        container.current.innerHTML = svg;
        setError(false);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [source, id, mode, tone]);

  if (!source) {
    return <p className="py-10 text-center text-sm text-[var(--ink-muted)]">No data in range</p>;
  }

  if (error) {
    return (
      <p className="py-10 text-center text-sm text-[var(--level-critical)]">
        Could not render this chart.
      </p>
    );
  }

  return (
    <figure className={className}>
      {/* Mermaid emits a fixed-width SVG; scroll it rather than the page. */}
      <div
        ref={container}
        role="img"
        aria-label={summary}
        className="min-h-40 overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
      />
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
