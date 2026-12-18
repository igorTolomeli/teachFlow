import {
  BanIcon,
  DumbbellIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  TagIcon,
  UploadIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ActiveStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatCents } from "@/lib/money";
import { routes } from "@/lib/routes";
import { SERVICE_FORMAT_LABELS } from "@/modules/catalog/catalog.labels";
import { listLocations, listModalities, listServices } from "@/modules/catalog/catalog.service";

import {
  saveLocationAction,
  saveModalityAction,
  saveServiceAction,
  setLocationStatusAction,
  setModalityStatusAction,
  setServiceStatusAction,
} from "./actions";
import { LocationDialog, ModalityDialog, ServiceDialog, StatusDialog } from "./catalog-dialogs";

export const metadata: Metadata = { title: "Cadastros" };

function Row({
  title,
  meta,
  status,
  actions,
}: {
  title: string;
  meta: string;
  status: "ACTIVE" | "INACTIVE";
  actions: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-bold">
          <span className={status === "INACTIVE" ? "text-muted-foreground" : undefined}>
            {title}
          </span>
          <ActiveStatusBadge status={status} />
        </p>
        <p className="mt-0.5 text-caption text-muted-foreground">{meta}</p>
      </div>
      <div className="flex shrink-0 gap-2">{actions}</div>
    </li>
  );
}

function EditButton() {
  return (
    <Button variant="outline" size="icon-sm" aria-label="Editar">
      <PencilIcon />
    </Button>
  );
}

function StatusButton({ active }: { active: boolean }) {
  return (
    <Button
      variant={active ? "ghost" : "outline"}
      size="icon-sm"
      aria-label={active ? "Desativar" : "Reativar"}
    >
      {active ? <BanIcon /> : <RotateCcwIcon />}
    </Button>
  );
}

export default async function CatalogPage() {
  const { context } = await requireOrganizationContext();
  const [modalities, services, locations] = await Promise.all([
    listModalities(context),
    listServices(context),
    listLocations(context),
  ]);
  const activeModalities = modalities.filter((modality) => modality.status === "ACTIVE");

  return (
    <>
      <PageHeader
        title="Cadastros"
        description="Modalidades, serviços e locais usados em turmas, aulas e na agenda."
      />
      <div className="-mt-4 mb-6">
        <Button variant="outline" asChild>
          <Link href={routes.importData}>
            <UploadIcon />
            Importar planilha
          </Link>
        </Button>
      </div>

      <div className="flex flex-col gap-4">
        <Card id="modalidades">
          <CardHeader>
            <CardTitle>Modalidades</CardTitle>
            <CardDescription>As atividades esportivas que você ensina.</CardDescription>
            <CardAction>
              <ModalityDialog
                action={saveModalityAction.bind(null, null)}
                trigger={
                  <Button size="sm">
                    <PlusIcon />
                    Nova
                  </Button>
                }
              />
            </CardAction>
          </CardHeader>
          {modalities.length === 0 ? (
            <EmptyState
              icon={DumbbellIcon}
              title="Nenhuma modalidade cadastrada"
              description="Comece cadastrando a modalidade que você ensina, por exemplo Futevôlei."
            />
          ) : (
            <ul className="divide-y divide-border">
              {modalities.map((modality) => {
                const active = modality.status === "ACTIVE";
                return (
                  <Row
                    key={modality.id}
                    title={modality.name}
                    status={modality.status}
                    meta={
                      modality.activeServices === 1
                        ? "1 serviço ativo"
                        : `${modality.activeServices} serviços ativos`
                    }
                    actions={
                      <>
                        <ModalityDialog
                          modality={modality}
                          action={saveModalityAction.bind(null, modality.id)}
                          trigger={<EditButton />}
                        />
                        <StatusDialog
                          activate={!active}
                          action={setModalityStatusAction.bind(
                            null,
                            modality.id,
                            active ? "INACTIVE" : "ACTIVE",
                          )}
                          title={
                            active ? `Desativar ${modality.name}?` : `Reativar ${modality.name}?`
                          }
                          description={
                            active
                              ? "Ela deixa de aparecer em novos serviços. O histórico é mantido."
                              : "Ela volta a ficar disponível para novos serviços."
                          }
                          trigger={<StatusButton active={active} />}
                        />
                      </>
                    }
                  />
                );
              })}
            </ul>
          )}
        </Card>

        <Card id="servicos">
          <CardHeader>
            <CardTitle>Serviços</CardTitle>
            <CardDescription>
              O que você oferece: formato, duração, capacidade e valor.
            </CardDescription>
            <CardAction>
              {activeModalities.length > 0 && (
                <ServiceDialog
                  modalities={activeModalities}
                  action={saveServiceAction.bind(null, null)}
                  trigger={
                    <Button size="sm">
                      <PlusIcon />
                      Novo
                    </Button>
                  }
                />
              )}
            </CardAction>
          </CardHeader>
          {services.length === 0 ? (
            <EmptyState
              icon={TagIcon}
              title="Nenhum serviço cadastrado"
              description={
                activeModalities.length > 0
                  ? "Cadastre serviços como Aula individual ou Aula coletiva."
                  : "Cadastre uma modalidade antes de criar serviços."
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {services.map((service) => {
                const active = service.status === "ACTIVE";
                const capacity =
                  service.format === "GROUP" ? ` · até ${service.capacity} alunos` : "";
                const modalityOptions = activeModalities.some(
                  (modality) => modality.id === service.modalityId,
                )
                  ? activeModalities
                  : [...activeModalities, service.modality];
                return (
                  <Row
                    key={service.id}
                    title={service.name}
                    status={service.status}
                    meta={`${service.modality.name} · ${SERVICE_FORMAT_LABELS[service.format]} · ${service.durationMinutes} min${capacity} · ${formatCents(service.priceCents)}`}
                    actions={
                      <>
                        <ServiceDialog
                          service={service}
                          modalities={modalityOptions}
                          action={saveServiceAction.bind(null, service.id)}
                          trigger={<EditButton />}
                        />
                        <StatusDialog
                          activate={!active}
                          action={setServiceStatusAction.bind(
                            null,
                            service.id,
                            active ? "INACTIVE" : "ACTIVE",
                          )}
                          title={
                            active ? `Desativar ${service.name}?` : `Reativar ${service.name}?`
                          }
                          description={
                            active
                              ? "Ele deixa de aparecer para novas aulas e turmas. Aulas existentes são mantidas."
                              : "Ele volta a ficar disponível para novas aulas e turmas."
                          }
                          trigger={<StatusButton active={active} />}
                        />
                      </>
                    }
                  />
                );
              })}
            </ul>
          )}
        </Card>

        <Card id="locais">
          <CardHeader>
            <CardTitle>Locais</CardTitle>
            <CardDescription>Arenas, quadras, clubes e outros lugares de aula.</CardDescription>
            <CardAction>
              <LocationDialog
                action={saveLocationAction.bind(null, null)}
                trigger={
                  <Button size="sm">
                    <PlusIcon />
                    Novo
                  </Button>
                }
              />
            </CardAction>
          </CardHeader>
          {locations.length === 0 ? (
            <EmptyState
              icon={MapPinIcon}
              title="Nenhum local cadastrado"
              description="Cadastre onde suas aulas acontecem. O endereço é opcional."
            />
          ) : (
            <ul className="divide-y divide-border">
              {locations.map((location) => {
                const active = location.status === "ACTIVE";
                return (
                  <Row
                    key={location.id}
                    title={location.name}
                    status={location.status}
                    meta={
                      [
                        location.address,
                        location.allowsConcurrentLessons ? "Aulas simultâneas" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Sem endereço"
                    }
                    actions={
                      <>
                        <LocationDialog
                          location={location}
                          action={saveLocationAction.bind(null, location.id)}
                          trigger={<EditButton />}
                        />
                        <StatusDialog
                          activate={!active}
                          action={setLocationStatusAction.bind(
                            null,
                            location.id,
                            active ? "INACTIVE" : "ACTIVE",
                          )}
                          title={
                            active ? `Desativar ${location.name}?` : `Reativar ${location.name}?`
                          }
                          description={
                            active
                              ? "Ele deixa de aparecer para novas aulas. Aulas existentes são mantidas."
                              : "Ele volta a ficar disponível para novas aulas."
                          }
                          trigger={<StatusButton active={active} />}
                        />
                      </>
                    }
                  />
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {activeModalities.length === 0 && modalities.length > 0 && (
        <p className="mt-4 text-caption text-muted-foreground">
          <Badge variant="warning">Atenção</Badge> Todas as modalidades estão inativas.
        </p>
      )}
    </>
  );
}
