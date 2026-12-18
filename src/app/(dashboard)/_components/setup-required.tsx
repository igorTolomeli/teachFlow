import { LayersIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

/** Shown instead of a scheduling form while the catalog lacks services or locations. */
export function SetupRequired({ services, locations }: { services: number; locations: number }) {
  const missing = [services === 0 && "um serviço ativo", locations === 0 && "um local ativo"]
    .filter(Boolean)
    .join(" e ");
  return (
    <EmptyState
      icon={LayersIcon}
      title="Complete os cadastros primeiro"
      description={`Para agendar, cadastre pelo menos ${missing}.`}
      action={
        <Button asChild>
          <Link href={routes.catalog}>Ir para cadastros</Link>
        </Button>
      }
    />
  );
}
