/**
 * Every generated source string is fed to Mermaid's own parser. Chart source is
 * built by string concatenation, so a bad label or an empty dataset produces a
 * syntax error that would otherwise only surface as a blank card at runtime.
 */

import mermaid from "mermaid";
import { describe, expect, it } from "vitest";

import type { Stats } from "@/types/api";

import {
  DEFAULT_MAX_BUCKETS,
  errorsOverTimeSource,
  levelBreakdownSource,
  sanitizeLabel,
  tagBreakdownSource,
  volumeOverTimeSource,
} from "./chart-source";

mermaid.initialize({ startOnLoad: false });

const BUILDERS = {
  volume: volumeOverTimeSource,
  errors: errorsOverTimeSource,
  level: levelBreakdownSource,
  tag: tagBreakdownSource,
};

function makeStats(overrides: Partial<Stats> = {}): Stats {
  return {
    range: "24h",
    granularity: "1h",
    since: "2026-01-01T00:00:00Z",
    until: "2026-01-02T00:00:00Z",
    summary: {
      total: 6,
      errors: 2,
      first_seen: "2026-01-01T00:00:00Z",
      last_seen: "2026-01-01T02:00:00Z",
      error_rate: 0.33,
    },
    volume_over_time: [
      { bucket: "2026-01-01T00:00:00Z", DEBUG: 1, INFO: 2, WARNING: 0, ERROR: 1, CRITICAL: 0 },
      { bucket: "2026-01-01T01:00:00Z", DEBUG: 0, INFO: 1, WARNING: 0, ERROR: 0, CRITICAL: 1 },
    ],
    by_level: [
      { log_level: "INFO", count: 3 },
      { log_level: "ERROR", count: 1 },
    ],
    by_tag: [
      { log_tag: "payment", count: 4 },
      { log_tag: "db", count: 2 },
    ],
    ...overrides,
  };
}

describe("generated sources are valid mermaid", () => {
  for (const [name, build] of Object.entries(BUILDERS)) {
    it(`${name}: typical data parses`, async () => {
      await expect(mermaid.parse(build(makeStats()))).resolves.toBeTruthy();
    });
  }

  it("an all-zero series still parses", async () => {
    const stats = makeStats({
      volume_over_time: [
        { bucket: "2026-01-01T00:00:00Z", DEBUG: 0, INFO: 0, WARNING: 0, ERROR: 0, CRITICAL: 0 },
      ],
      by_level: [],
      summary: { ...makeStats().summary, total: 0, errors: 0 },
    });

    // A zero-height axis would collapse the plot, so the max floors at 1.
    await expect(mermaid.parse(volumeOverTimeSource(stats))).resolves.toBeTruthy();
    await expect(mermaid.parse(levelBreakdownSource(stats))).resolves.toBeTruthy();
    await expect(mermaid.parse(errorsOverTimeSource(stats))).resolves.toBeTruthy();
  });

  it("hostile tag labels cannot break out of the quoted string", async () => {
    const stats = makeStats({
      by_tag: [
        { log_tag: 'quote"injection', count: 5 },
        { log_tag: "brackets[]", count: 4 },
        { log_tag: "back\\slash", count: 3 },
        { log_tag: "new\nline", count: 2 },
      ],
    });

    const source = tagBreakdownSource(stats);
    await expect(mermaid.parse(source)).resolves.toBeTruthy();
    // Exactly the quotes we emitted as delimiters, none smuggled in by a label.
    expect((source.match(/"/g) ?? []).length).toBe(8 + 4); // 4 labels + title + axis titles
  });

  it("an empty tag list yields no chart rather than invalid source", () => {
    expect(tagBreakdownSource(makeStats({ by_tag: [] }))).toBe("");
  });

  it("a long window is downsampled without losing any counts", async () => {
    const buckets = Array.from({ length: 720 }, (_, index) => ({
      bucket: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
      DEBUG: 0,
      INFO: 2,
      WARNING: 0,
      ERROR: 1,
      CRITICAL: 0,
    }));
    const source = volumeOverTimeSource(makeStats({ volume_over_time: buckets }));

    await expect(mermaid.parse(source)).resolves.toBeTruthy();

    // Mermaid draws every label it is handed, and rejects an empty one, so
    // buckets are merged rather than having their labels blanked.
    const values = source.match(/bar \[([^\]]+)\]/)?.[1].split(",").map(Number) ?? [];
    expect(values.length).toBeLessThanOrEqual(DEFAULT_MAX_BUCKETS);
    // Merging sums, so the total must survive the reduction exactly.
    expect(values.reduce((a, b) => a + b, 0)).toBe(720 * 3);
  });

  it("no axis label is ever empty, which mermaid rejects", () => {
    const buckets = Array.from({ length: 200 }, (_, index) => ({
      bucket: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
      DEBUG: 0,
      INFO: 1,
      WARNING: 0,
      ERROR: 0,
      CRITICAL: 0,
    }));
    const source = volumeOverTimeSource(makeStats({ volume_over_time: buckets }));

    expect(source).not.toContain('""');
  });
});

describe("levelBreakdownSource", () => {
  it("keeps severity order rather than sorting by count", () => {
    const source = levelBreakdownSource(makeStats());
    expect(source).toContain('["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]');
  });

  it("shows zero for levels absent from the response", () => {
    const stats = makeStats({ by_level: [{ log_level: "ERROR", count: 5 }] });
    expect(levelBreakdownSource(stats)).toContain("bar [0, 0, 0, 5, 0]");
  });
});

describe("errorsOverTimeSource", () => {
  it("sums ERROR and CRITICAL per bucket", () => {
    expect(errorsOverTimeSource(makeStats())).toContain("line [1, 1]");
  });
});

describe("sanitizeLabel", () => {
  it("strips mermaid delimiters", () => {
    expect(sanitizeLabel('a"b[c]d')).toBe("abcd");
  });

  it("collapses whitespace and control characters", () => {
    expect(sanitizeLabel("a\n\tb   c")).toBe("a b c");
  });

  it("truncates with an ellipsis", () => {
    expect(sanitizeLabel("averyveryverylongtagname", 10)).toBe("averyvery…");
  });

  it("never returns an empty string", () => {
    expect(sanitizeLabel("   ")).toBe("-");
  });
});

describe("label budget", () => {
  const wideStats = (): Stats =>
    makeStats({
      volume_over_time: Array.from({ length: 169 }, (_, index) => ({
        bucket: new Date(Date.UTC(2026, 0, 1, index)).toISOString(),
        DEBUG: 0,
        INFO: 1,
        WARNING: 0,
        ERROR: 1,
        CRITICAL: 0,
      })),
    });

  it.each([4, 6, 12, 20, 32])("never exceeds a budget of %i labels", (budget) => {
    const source = volumeOverTimeSource(wideStats(), budget);
    const labels = source.match(/x-axis \[([^\]]+)\]/)?.[1].split(",") ?? [];

    // Mermaid has no collision handling and draws every label it is given, so
    // the budget is the only thing standing between us and an unreadable axis.
    expect(labels.length).toBeLessThanOrEqual(budget);
    expect(labels.length).toBeGreaterThan(0);
  });

  it("preserves the grand total at every budget", () => {
    for (const budget of [4, 7, 13, 25]) {
      const source = volumeOverTimeSource(wideStats(), budget);
      const values = source.match(/bar \[([^\]]+)\]/)?.[1].split(",").map(Number) ?? [];
      expect(values.reduce((a, b) => a + b, 0)).toBe(169 * 2);
    }
  });

  it("tag chart truncates to the largest tags rather than merging them", () => {
    const stats = makeStats({
      by_tag: [
        { log_tag: "a", count: 90 },
        { log_tag: "b", count: 50 },
        { log_tag: "c", count: 10 },
        { log_tag: "d", count: 5 },
      ],
    });
    const source = tagBreakdownSource(stats, 3);

    expect(source).toContain('["a", "b", "c"]');
    expect(source).toContain("bar [90, 50, 10]");
  });
});
