import { format, formatDistanceToNowStrict, isValid, parseISO } from "date-fns";

export function formatTimestamp(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "yyyy-MM-dd HH:mm:ss") : iso;
}

export function formatTime(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "HH:mm:ss") : iso;
}

export function formatRelative(iso: string | null): string {
  if (!iso) return "never";
  const date = parseISO(iso);
  if (!isValid(date)) return iso;
  return `${formatDistanceToNowStrict(date)} ago`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat().format(value);
}

export function formatPercent(ratio: number): string {
  return `${(ratio * 100).toFixed(ratio < 0.01 && ratio > 0 ? 2 : 1)}%`;
}
