import { LayersIcon, LogOutIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { SignOutButton } from "@/components/layout/sign-out-button";
import { DetailList, DetailRow } from "@/components/shared/detail-list";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { routes } from "@/lib/routes";
import { ROLE_LABELS, timeZoneLabel } from "@/modules/organizations/organization.labels";

export const metadata: Metadata = { title: "Conta" };

export default async function AccountPage() {
  const { session, context } = await requireOrganizationContext();

  return (
    <>
      <PageHeader title="Conta" description="Seus dados de acesso e da organização." />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Perfil</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Nome">{session.user.name}</DetailRow>
            <DetailRow label="E-mail">{session.user.email}</DetailRow>
          </DetailList>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Organização</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Nome">{context.organization.name}</DetailRow>
            <DetailRow label="Fuso horário">
              {timeZoneLabel(context.organization.timezone)}
            </DetailRow>
            <DetailRow label="Seu papel">
              <Badge variant="highlight">{ROLE_LABELS[context.role]}</Badge>
            </DetailRow>
          </DetailList>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Cadastros</CardTitle>
            <CardDescription>
              Modalidades, serviços e locais usados em turmas, aulas e na agenda.
            </CardDescription>
          </CardHeader>
          <Button variant="outline" className="w-full sm:w-auto sm:self-start" asChild>
            <Link href={routes.catalog}>
              <LayersIcon />
              Gerenciar cadastros
            </Link>
          </Button>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Financeiro</CardTitle>
            <CardDescription>
              Cobranças, pagamentos, saldos e histórico de cada aluno.
            </CardDescription>
          </CardHeader>
          <Button variant="outline" className="w-full sm:w-auto sm:self-start" asChild>
            <Link href={routes.finance}>
              <WalletIcon />
              Abrir financeiro
            </Link>
          </Button>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sessão</CardTitle>
            <CardDescription>
              Ao sair, sua sessão é encerrada no servidor e este dispositivo perde o acesso.
            </CardDescription>
          </CardHeader>
          <SignOutButton
            trigger={
              <Button variant="outline" className="w-full sm:w-auto sm:self-start">
                <LogOutIcon />
                Sair da conta
              </Button>
            }
          />
        </Card>
      </div>
    </>
  );
}
