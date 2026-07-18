import { useEffect, useId, useMemo, useRef, useState } from "react";

import { currentThemeMode, renderChart } from "@/lib/mermaid";
import type { ChartTone, ThemeMode } from "@/lib/mermaid";

/** Rough width one x-axis label needs before neighbours start colliding. */
const LABEL_PITCH_PX = 62;
/** Left gutter mermaid reserves for the y-axis title, ticks, and labels. */
const Y_AXIS_GUTTER_PX = 96;

interface Props {
  /**
   * Builds the mermaid source for a given label budget.
   *
   * A callback rather than a string because the number of labels that fit
   * depends on the rendered width, which only this component knows.
   */
  build: (maxLabels: number) => string;
  tone?: ChartTone;
  height?: number;
  /** Described to screen readers, which cannot read the rendered SVG. */
  summary: string;
}

export function MermaidChart({ build, tone = "accent", height = 320, summary }: Props) {
  const container = useRef<HTMLDivElement>(null);
  // Mermaid requires a unique id and reuses stale definitions without one.
  const rawId = useId();
  const id = `mmd${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;

  const [error, setError] = useState(false);
  const [mode, setMode] = useState<ThemeMode>(currentThemeMode);
  const [width, setWidth] = useState(0);

  // Track the container's real width so the chart is rendered 1:1 rather than
  // emitted at mermaid's fixed 700px and then stretched or letterboxed.
  useEffect(() => {
    const element = container.current;
    if (!element) return;

    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      // Ignore sub-pixel jitter, which would otherwise re-render constantly.
      setWidth((current) => (Math.abs(current - next) > 8 ? next : current));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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

  const maxLabels = Math.max(4, Math.floor((width - Y_AXIS_GUTTER_PX) / LABEL_PITCH_PX));
  const source = useMemo(
    () => (width > 0 ? build(maxLabels) : ""),
    [build, maxLabels, width],
  );

  useEffect(() => {
    if (!source || width <= 0) return;
    let active = true;

    renderChart(id, source, mode, tone, width, height)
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
  }, [source, id, mode, tone, width, height]);

  return (
    <figure>
      <div
        ref={container}
        role="img"
        aria-label={summary}
        style={{ minHeight: height }}
        /*
         * Mermaid writes an inline `style="max-width: <n>px"` onto the SVG,
         * which beats any utility class, so it is overridden explicitly.
         */
        className="w-full [&_svg]:!max-w-full [&_svg]:h-auto [&_svg]:w-full"
      />
      {error ? (
        <p className="py-6 text-center text-sm text-[var(--level-critical)]">
          Could not render this chart.
        </p>
      ) : null}
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
