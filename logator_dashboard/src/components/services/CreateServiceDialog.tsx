import { Plus } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { FieldError, Input, Label, Textarea } from "@/components/ui/input";
import { useCreateService } from "@/hooks/useServices";
import { ApiError } from "@/lib/api-client";
import type { ServiceWithSecret } from "@/types/api";

export function CreateServiceDialog({
  onCreated,
}: {
  onCreated: (service: ServiceWithSecret) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ApiError>();
  const create = useCreateService();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(undefined);
    try {
      const service = await create.mutateAsync({
        name: String(data.get("name")),
        description: String(data.get("description") ?? ""),
      });
      setOpen(false);
      onCreated(service);
    } catch (err) {
      if (err instanceof ApiError) setError(err);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(undefined);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          New service
        </Button>
      </DialogTrigger>

      <DialogContent
        title="Create a service"
        description="A service groups logs from one application and gets its own signing keys."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" placeholder="checkout-api" required autoFocus />
            <FieldError>{error?.fieldError("name")}</FieldError>
          </div>
          <div>
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              name="description"
              placeholder="What this service does (optional)"
            />
            <FieldError>{error?.fieldError("description")}</FieldError>
          </div>
          <FieldError>{error?.fieldError("detail")}</FieldError>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create service"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
