import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CopyField } from "@/components/ui/copy-field";
import { Dialog, DialogClose, DialogContent, DialogFooter } from "@/components/ui/dialog";
import type { ServiceWithSecret } from "@/types/api";

interface Props {
  service: ServiceWithSecret | null;
  onClose: () => void;
  rotated?: boolean;
}

/**
 * The secret is shown here and nowhere else. It is never returned by the list
 * or detail endpoints, so if the user closes this without copying it, the only
 * recovery is rotation.
 */
export function SecretRevealDialog({ service, onClose, rotated = false }: Props) {
  if (!service) return null;

  const snippet = `from logator import LogatorClient

client = LogatorClient(
    base_url="http://localhost:8000",
    api_key="${service.api_key}",
    secret_key="${service.secret_key}",
)
client.info("hello from ${service.name}", tag="startup")`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={rotated ? "Secret key rotated" : `Service "${service.name}" created`}
        description="Copy the secret key now."
      >
        <div className="mb-4 flex gap-3 rounded-md border border-[var(--level-warning)] bg-[var(--level-warning-bg)] p-3">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-[var(--level-warning)]"
            aria-hidden
          />
          <p className="text-sm text-[var(--ink)]">
            This is the only time the secret key is shown.{" "}
            {rotated
              ? "The previous key stopped working immediately."
              : "If you lose it, you will need to rotate it."}
          </p>
        </div>

        <div className="space-y-3">
          <CopyField label="API key" value={service.api_key} />
          <CopyField label="Secret key" value={service.secret_key} />
        </div>

        <div className="mt-5">
          <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">Quick start</div>
          <pre className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--surface-sunken)] p-3 font-mono text-xs leading-relaxed text-[var(--ink)]">
            {snippet}
          </pre>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button>I have copied the secret</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
