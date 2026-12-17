import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/lib/auth/session";
import { routes, safeRedirectPath } from "@/lib/routes";

import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage({ searchParams }: PageProps<"/entrar">) {
  const { next } = await searchParams;
  const nextPath = safeRedirectPath(typeof next === "string" ? next : undefined);

  if (await getCurrentSession()) redirect(nextPath);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-title">Bem-vindo de volta</h1>
        <p className="text-muted-foreground">Entre para acompanhar suas turmas e aulas.</p>
      </div>
      <SignInForm next={nextPath} />
      <p className="text-center text-caption text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link href={routes.signUp} className="font-bold text-info hover:underline">
          Criar conta
        </Link>
      </p>
    </div>
  );
}
