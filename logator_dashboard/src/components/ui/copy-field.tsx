import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { Button } from "./button";

export function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; the value is selectable anyway */
    }
  }

  return (
    <div>
      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">{label}</div>
      <div className="flex items-stretch gap-2">
        <code className="flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--surface-sunken)] px-3 py-2 font-mono text-xs text-[var(--ink)]">
          {value}
        </code>
        <Button variant="secondary" size="icon" onClick={copy} aria-label={`Copy ${label}`}>
          {copied ? <Check className="h-4 w-4 text-[var(--level-info)]" /> : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}
