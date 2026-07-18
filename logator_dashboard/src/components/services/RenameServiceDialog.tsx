import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { useUpdateService } from "@/hooks/useServices";
import { ApiError } from "@/lib/api-client";
import type { Service } from "@/types/api";

export function RenameServiceDialog({
  service,
  onClose,
}: {
  service: Service | null;
  onClose: () => void;
}) {
  const [error, setError] = useState<ApiError>();
  const update = useUpdateService(service?.id ?? 0);

  if (!service) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(undefined);
    try {
      await update.mutateAsync({
        name: String(data.get("name")),
        description: String(data.get("description") ?? ""),
      });
      onClose();
    } catch (err) {
      if (err instanceof ApiError) setError(err);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="Edit service">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="rename">Name</Label>
            <Input id="rename" name="name" defaultValue={service.name} required autoFocus />
            <FieldError>{error?.fieldError("name")}</FieldError>
          </div>
          <div>
            <Label htmlFor="redescribe">Description</Label>
            <Textarea id="redescribe" name="description" defaultValue={service.description} />
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
