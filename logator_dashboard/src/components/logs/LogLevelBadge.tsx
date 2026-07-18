import type { LogLevel } from "@/types/api";

const STYLES: Record<LogLevel, { fg: string; bg: string }> = {
  DEBUG: { fg: "var(--level-debug)", bg: "var(--level-debug-bg)" },
  INFO: { fg: "var(--level-info)", bg: "var(--level-info-bg)" },
  WARNING: { fg: "var(--level-warning)", bg: "var(--level-warning-bg)" },
  ERROR: { fg: "var(--level-error)", bg: "var(--level-error-bg)" },
  CRITICAL: { fg: "var(--level-critical)", bg: "var(--level-critical-bg)" },
};

/**
 * Severity is ordinal, so it uses a status ramp rather than categorical hues.
 * The text label always accompanies the color -- identity never rests on hue.
 */
export function LogLevelBadge({ level }: { level: LogLevel }) {
  const style = STYLES[level] ?? STYLES.INFO;
  return (
    <span
      className="inline-flex h-5 items-center rounded px-1.5 font-mono text-[11px] font-semibold tracking-wide"
      style={{ color: style.fg, backgroundColor: style.bg }}
    >
      {level}
    </span>
  );
}
