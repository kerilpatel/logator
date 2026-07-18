import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LOG_LEVELS } from "@/types/api";
import type { LogLevel } from "@/types/api";

export interface FilterValues {
  level: LogLevel[];
  tag: string;
  q: string;
}

export function LogFilterBar({
  value,
  onChange,
  tags,
}: {
  value: FilterValues;
  onChange: (next: FilterValues) => void;
  tags: string[];
}) {
  // Local mirror so typing stays responsive; committed on a debounce.
  const [search, setSearch] = useState(value.q);

  useEffect(() => setSearch(value.q), [value.q]);

  useEffect(() => {
    if (search === value.q) return;
    const timer = setTimeout(() => onChange({ ...value, q: search }), 300);
    return () => clearTimeout(timer);
  }, [search, value, onChange]);

  function toggleLevel(level: LogLevel) {
    const next = value.level.includes(level)
      ? value.level.filter((item) => item !== level)
      : [...value.level, level];
    onChange({ ...value, level: next });
  }

  const active = value.level.length > 0 || value.tag !== "" || value.q !== "";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-56 flex-1">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-faint)]"
          aria-hidden
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search messages"
          className="pl-8"
          aria-label="Search log messages"
        />
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Filter by level">
        {LOG_LEVELS.map((level) => {
          const selected = value.level.includes(level);
          return (
            <button
              key={level}
              type="button"
              onClick={() => toggleLevel(level)}
              aria-pressed={selected}
              className="rounded border px-2 py-1 font-mono text-[11px] font-semibold transition-colors"
              style={{
                color: selected ? "var(--accent-ink)" : "var(--ink-muted)",
                backgroundColor: selected ? "var(--accent)" : "transparent",
                borderColor: selected ? "var(--accent)" : "var(--border-strong)",
              }}
            >
              {level}
            </button>
          );
        })}
      </div>

      <select
        value={value.tag}
        onChange={(event) => onChange({ ...value, tag: event.target.value })}
        aria-label="Filter by tag"
        className="h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface-raised)] px-2 text-sm text-[var(--ink)]"
      >
        <option value="">All tags</option>
        {tags.map((tag) => (
          <option key={tag} value={tag}>
            {tag}
          </option>
        ))}
      </select>

      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({ level: [], tag: "", q: "" })}
        >
          <X className="h-4 w-4" />
          Clear
        </Button>
      ) : null}
    </div>
  );
}
