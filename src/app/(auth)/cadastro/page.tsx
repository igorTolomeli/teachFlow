import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth/session";
import { routes } from "@/lib/routes";

import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = { title: "Criar conta" };

export default async function SignUpPage() {
  if (await getCurrentSession()) redirect(routes.dashboard);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <p className="text-overline text-highlight">Etapa 1 de 2</p>
        <h1 className="text-title">Crie sua conta</h1>
        <p className="text-muted-foreground">
          Em seguida você configura sua organização e já começa a usar.
        </p>
      </div>
      <SignUpForm />
      <p className="text-center text-caption text-muted-foreground">
        Já tem conta?{" "}
        <Link href={routes.signIn} className="font-bold text-info hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
