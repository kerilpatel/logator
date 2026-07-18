import type { Mermaid } from "mermaid";

/**
 * Mermaid is loaded on demand, never in the main bundle.
 *
 * The package registers every diagram type it ships, which is roughly 640 kB
 * gzipped -- more than the rest of the app combined. Only the overview renders
 * charts, so signing in should not pay for it. The dynamic import puts it in
 * its own chunk that Vite fetches the first time a chart mounts.
 */

export type ThemeMode = "light" | "dark";
export type ChartTone = "accent" | "warn" | "critical";

const PALETTE: Record<ThemeMode, Record<string, string>> = {
  light: {
    surface: "#fcfcfb",
    ink: "#23221f",
    inkMuted: "#6b6962",
    grid: "#e1e0d9",
    accent: "#2a78d6",
    warn: "#b7830f",
    critical: "#c62f2f",
  },
  dark: {
    surface: "#232322",
    ink: "#ecebe6",
    inkMuted: "#a3a19a",
    grid: "#2c2c2a",
    accent: "#3987e5",
    warn: "#d9a520",
    critical: "#e05555",
  },
};

let loader: Promise<Mermaid> | null = null;

async function load(): Promise<Mermaid> {
  // Cached, so concurrent charts share one fetch of the chunk.
  loader ??= import("mermaid").then((module) => module.default);
  return loader;
}

export function currentThemeMode(): ThemeMode {
  return (document.documentElement.dataset.theme as ThemeMode) ?? "light";
}

/**
 * Renders to an SVG string.
 *
 * `tone` picks the plot colour. Charts are single-series -- mermaid overlays
 * multiple bar series rather than stacking them -- so one colour per chart is
 * all that is needed, which also lets the errors chart read as a warning while
 * volume stays neutral.
 */
export async function renderChart(
  id: string,
  source: string,
  mode: ThemeMode,
  tone: ChartTone,
  width: number,
  height: number,
): Promise<string> {
  const mermaid = await load();
  const colors = PALETTE[mode];

  // Theme variables are baked into the SVG at render time, so a theme change
  // means re-initialising and re-rendering rather than restyling.
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    fontFamily: "ui-sans-serif, system-ui, sans-serif",
    theme: "base",
    // Rendering at the container's true pixel width means the SVG is never
    // scaled, so label sizes are exactly what they claim to be.
    xyChart: { width, height },
    themeVariables: {
      background: colors.surface,
      primaryColor: colors[tone],
      primaryTextColor: colors.ink,
      lineColor: colors.grid,
      textColor: colors.ink,
      xyChart: {
        backgroundColor: colors.surface,
        titleColor: colors.ink,
        xAxisLabelColor: colors.inkMuted,
        xAxisTitleColor: colors.inkMuted,
        xAxisTickColor: colors.grid,
        xAxisLineColor: colors.grid,
        yAxisLabelColor: colors.inkMuted,
        yAxisTitleColor: colors.inkMuted,
        yAxisTickColor: colors.grid,
        yAxisLineColor: colors.grid,
        plotColorPalette: colors[tone],
      },
    },
  });

  const { svg } = await mermaid.render(id, source);
  return svg;
}
