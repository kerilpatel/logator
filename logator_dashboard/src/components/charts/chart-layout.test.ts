/**
 * Layout regressions mermaid will not catch for you.
 *
 * Mermaid derives its y-tick count from the axis range and never adjusts for
 * chart height, and it has no collision handling on either axis -- it draws
 * every label it is handed, overlapping or not. So both axes have to be sized
 * correctly before rendering, and these tests are what hold that in place.
 */

import mermaid from "mermaid";
import { describe, expect, it } from "vitest";

import type { Stats } from "@/types/api";

import { levelBreakdownSource, volumeOverTimeSource } from "./chart-source";

/** Axis labels render at font-size 14, so anything tighter than this collides. */
const MIN_TICK_GAP_PX = 16;

/** Heights OverviewPage actually uses. */
const HEIGHTS = [300, 320];

function statsWithPeak(peak: number): Stats {
  return {
    range: "24h",
    granularity: "1h",
    since: "2026-01-01T00:00:00Z",
    until: "2026-01-02T00:00:00Z",
    summary: { total: peak, errors: 0, first_seen: null, last_seen: null, error_rate: 0 },
    volume_over_time: [],
    by_level: [
      { log_level: "DEBUG", count: Math.floor(peak / 4) },
      { log_level: "INFO", count: peak },
      { log_level: "WARNING", count: Math.floor(peak / 3) },
      { log_level: "ERROR", count: Math.floor(peak / 5) },
      { log_level: "CRITICAL", count: 1 },
    ],
    by_tag: [],
  };
}

/** Tick label positions live in transform="translate(x, y)", not x/y attributes. */
function yTickGaps(svg: string): number[] {
  const ys = [
    ...svg.matchAll(
      /<text[^>]*transform="translate\(([\d.]+), ([\d.]+)\)[^"]*"[^>]*>([^<]*)<\/text>/g,
    ),
  ]
    .filter((match) => /^\d+$/.test(match[3].trim()) && Number(match[1]) < 60)
    .map((match) => Number(match[2]))
    .sort((a, b) => a - b);

  return ys.slice(1).map((y, index) => y - ys[index]);
}

describe("y-axis labels do not collide", () => {
  // Spans a single-digit peak through a busy service.
  const peaks = [4, 45, 105, 206, 379, 1337, 6666, 20000];

  for (const height of HEIGHTS) {
    it.each(peaks)(`peak %i at height ${height}px`, async (peak) => {
      mermaid.initialize({ startOnLoad: false, xyChart: { width: 420, height } });
      const source = levelBreakdownSource(statsWithPeak(peak));
      const { svg } = await mermaid.render(`lvl${peak}h${height}`, source);

      const gaps = yTickGaps(svg);
      expect(gaps.length).toBeGreaterThan(0);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(MIN_TICK_GAP_PX);
    });
  }
});

describe("axis headroom stays tight", () => {
  it.each([45, 105, 206, 379, 1337, 20000])(
    "peak %i gets less than 25% headroom",
    (peak) => {
      const source = levelBreakdownSource(statsWithPeak(peak));
      const max = Number(source.match(/0 --> (\d+)/)?.[1]);

      // An inflated max both stunts the bars and multiplies the tick count:
      // a peak of 206 rounded to 300 produced 16 ticks where 230 produces 12.
      expect(max).toBeGreaterThanOrEqual(peak);
      expect(max).toBeLessThan(peak * 1.25);
    },
  );
});

describe("x-axis labels do not collide", () => {
  const LABEL_PITCH_PX = 62;
  const Y_AXIS_GUTTER_PX = 96;

  it.each([420, 640, 900, 1180])("width %ipx keeps labels apart", (width) => {
    const budget = Math.max(4, Math.floor((width - Y_AXIS_GUTTER_PX) / LABEL_PITCH_PX));
    const stats: Stats = {
      ...statsWithPeak(100),
      volume_over_time: Array.from({ length: 169 }, (_, index) => ({
        bucket: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
        DEBUG: 0,
        INFO: 1,
        WARNING: 0,
        ERROR: 0,
        CRITICAL: 0,
      })),
    };

    const source = volumeOverTimeSource(stats, budget);
    const labels = source.match(/x-axis \[([^\]]+)\]/)?.[1].split(",") ?? [];
    const pitch = (width - Y_AXIS_GUTTER_PX) / labels.length;

    // "18:30" at font-size 14 is roughly 40px wide.
    expect(pitch).toBeGreaterThanOrEqual(45);
  });
});
