import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requireOrganizationContext } from "@/lib/auth/session";
import { routes } from "@/lib/routes";

import { ImportWizard } from "./import-wizard";

export const metadata: Metadata = { title: "Importar planilha" };

export default async function ImportPage() {
  await requireOrganizationContext();

  return (
    <>
      <PageHeader
        title="Importar planilha"
        description="Envie o Excel ou CSV que você já usa. Nada é gravado antes da sua confirmação."
      />
      <div className="mb-4">
        <Button variant="outline" asChild>
          <Link href={`${routes.importData}/modelo`}>Baixar modelo TeachFlow</Link>
        </Button>
      </div>
      <ImportWizard />
    </>
  );
}
