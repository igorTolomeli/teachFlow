import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { requireSession } from "@/lib/auth/session";
import { routes } from "@/lib/routes";
import { resolveOrganizationContext } from "@/modules/organizations/organization.service";

import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Configurar organização" };

export default async function OnboardingPage() {
  const session = await requireSession();
  if (await resolveOrganizationContext(session.user.id)) redirect(routes.dashboard);

  const firstName = session.user.name.split(" ")[0];

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-6 pb-12 sm:items-center sm:px-8">
        <div className="w-full max-w-[26rem] rounded-xl border border-border bg-card p-6 sm:p-8">
          <div className="mb-8 flex flex-col gap-2">
            <p className="text-overline text-highlight">Etapa 2 de 2</p>
            <h1 className="text-title">Olá, {firstName}! Vamos configurar sua organização</h1>
            <p className="text-muted-foreground">
              Ela reúne suas turmas, alunos e aulas. Os dados ficam visíveis apenas para quem faz
              parte dela.
            </p>
          </div>
          <OnboardingForm />
        </div>
      </main>
    </div>
  );
}
