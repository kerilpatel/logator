import { KeyRound, MoreHorizontal, Pencil, Server, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

import { CreateServiceDialog } from "@/components/services/CreateServiceDialog";
import { DeleteServiceDialog } from "@/components/services/DeleteServiceDialog";
import { RenameServiceDialog } from "@/components/services/RenameServiceDialog";
import { RotateSecretDialog } from "@/components/services/RotateSecretDialog";
import { SecretRevealDialog } from "@/components/services/SecretRevealDialog";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { useServices } from "@/hooks/useServices";
import { formatCount, formatRelative } from "@/lib/format";
import type { Service, ServiceWithSecret } from "@/types/api";

export function ServicesPage() {
  const { data: services, isPending, error } = useServices();

  const [revealed, setRevealed] = useState<ServiceWithSecret | null>(null);
  const [wasRotation, setWasRotation] = useState(false);
  const [renaming, setRenaming] = useState<Service | null>(null);
  const [deleting, setDeleting] = useState<Service | null>(null);
  const [rotating, setRotating] = useState<Service | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold">Services</h1>
          <p className="text-sm text-[var(--ink-muted)]">
            Each service has its own API key and signing secret.
          </p>
        </div>
        <CreateServiceDialog
          onCreated={(service) => {
            setWasRotation(false);
            setRevealed(service);
          }}
        />
      </div>

      {isPending ? (
        <div className="flex justify-center py-16">
          <Spinner label="Loading services" />
        </div>
      ) : error ? (
        <Card>
          <CardBody className="text-center text-sm text-[var(--level-critical)]">
            Could not load services. {error.message}
          </CardBody>
        </Card>
      ) : services && services.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {services.map((service) => (
            <li key={service.id}>
              <ServiceCard
                service={service}
                onRename={() => setRenaming(service)}
                onDelete={() => setDeleting(service)}
                onRotate={() => setRotating(service)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <CardBody className="flex flex-col items-center gap-3 py-16 text-center">
            <Server className="h-8 w-8 text-[var(--ink-faint)]" aria-hidden />
            <div>
              <p className="font-medium">No services yet</p>
              <p className="text-sm text-[var(--ink-muted)]">
                Create one to get an API key and start sending logs.
              </p>
            </div>
          </CardBody>
        </Card>
      )}

      <SecretRevealDialog
        service={revealed}
        rotated={wasRotation}
        onClose={() => setRevealed(null)}
      />
      <RenameServiceDialog service={renaming} onClose={() => setRenaming(null)} />
      <DeleteServiceDialog service={deleting} onClose={() => setDeleting(null)} />
      <RotateSecretDialog
        service={rotating}
        onClose={() => setRotating(null)}
        onRotated={(service) => {
          setWasRotation(true);
          setRevealed(service);
        }}
      />
    </div>
  );
}

function ServiceCard({
  service,
  onRename,
  onDelete,
  onRotate,
}: {
  service: Service;
  onRename: () => void;
  onDelete: () => void;
  onRotate: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <Card className="h-full transition-colors hover:border-[var(--border-strong)]">
      <CardBody className="flex h-full flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <Link to={`/services/${service.id}`} className="min-w-0 flex-1">
            <h2 className="truncate font-medium hover:text-[var(--accent)]">{service.name}</h2>
            <p className="mt-0.5 line-clamp-2 text-sm text-[var(--ink-muted)]">
              {service.description || "No description"}
            </p>
          </Link>

          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={`Actions for ${service.name}`}
              aria-expanded={menuOpen}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
            {menuOpen ? (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden
                />
                <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-md border border-[var(--border-strong)] bg-[var(--surface-raised)] py-1 shadow-lg">
                  <MenuItem
                    icon={Pencil}
                    label="Edit"
                    onClick={() => {
                      setMenuOpen(false);
                      onRename();
                    }}
                  />
                  <MenuItem
                    icon={KeyRound}
                    label="Rotate secret"
                    onClick={() => {
                      setMenuOpen(false);
                      onRotate();
                    }}
                  />
                  <MenuItem
                    icon={Trash2}
                    label="Delete"
                    destructive
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete();
                    }}
                  />
                </div>
              </>
            ) : null}
          </div>
        </div>

        <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-[var(--border)] pt-3 text-sm">
          <div>
            <dt className="text-xs text-[var(--ink-faint)]">Logs</dt>
            <dd className="tabular font-medium">{formatCount(service.log_count)}</dd>
          </div>
          <div>
            <dt className="text-xs text-[var(--ink-faint)]">Created</dt>
            <dd className="text-[var(--ink-muted)]">{formatRelative(service.created_at)}</dd>
          </div>
        </dl>
      </CardBody>
    </Card>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  destructive,
}: {
  icon: typeof Pencil;
  label: string;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--surface-sunken)] ${
        destructive ? "text-[var(--level-critical)]" : "text-[var(--ink)]"
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {label}
    </button>
  );
}
