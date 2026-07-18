import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { useRotateSecret } from "@/hooks/useServices";
import type { Service, ServiceWithSecret } from "@/types/api";

export function RotateSecretDialog({
  service,
  onClose,
  onRotated,
}: {
  service: Service | null;
  onClose: () => void;
  onRotated: (service: ServiceWithSecret) => void;
}) {
  const rotate = useRotateSecret();

  if (!service) return null;

  async function handleRotate() {
    if (!service) return;
    const updated = await rotate.mutateAsync(service.id);
    onClose();
    onRotated(updated);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Rotate the secret for "${service.name}"?`}
        description="A new secret key is generated and shown once."
      >
        <div className="flex gap-3 rounded-md border border-[var(--level-warning)] bg-[var(--level-warning-bg)] p-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--level-warning)]" aria-hidden />
          <p className="text-sm text-[var(--ink)]">
            Anything signing with the current key stops being accepted immediately. Update your
            deployments before rotating.
          </p>
        </div>

        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleRotate} disabled={rotate.isPending}>
            {rotate.isPending ? "Rotating…" : "Rotate secret"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
