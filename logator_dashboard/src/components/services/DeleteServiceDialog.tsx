import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/input";
import { useDeleteService } from "@/hooks/useServices";
import { formatCount } from "@/lib/format";
import type { Service } from "@/types/api";

export function DeleteServiceDialog({
  service,
  onClose,
  onDeleted,
}: {
  service: Service | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const remove = useDeleteService();

  if (!service) return null;

  const matches = confirmation === service.name;

  async function handleDelete() {
    if (!service) return;
    await remove.mutateAsync(service.id);
    setConfirmation("");
    onClose();
    onDeleted?.();
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setConfirmation("");
          onClose();
        }
      }}
    >
      <DialogContent
        title={`Delete "${service.name}"?`}
        description={`This also deletes ${formatCount(service.log_count)} log ${
          service.log_count === 1 ? "entry" : "entries"
        }. This cannot be undone.`}
      >
        <Label htmlFor="confirm">
          Type <span className="font-mono font-semibold">{service.name}</span> to confirm
        </Label>
        <Input
          id="confirm"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoFocus
          autoComplete="off"
        />

        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={!matches || remove.isPending} onClick={handleDelete}>
            {remove.isPending ? "Deleting…" : "Delete service"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
