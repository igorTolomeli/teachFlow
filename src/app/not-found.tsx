import Link from "next/link";

import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { routes } from "@/lib/routes";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5 text-center">
      <Logo />
      <div className="flex flex-col gap-2">
        <p className="text-metric text-foreground/20">404</p>
        <h1 className="text-title">Página não encontrada</h1>
        <p className="text-muted-foreground">
          O endereço pode estar incorreto ou a página não existe.
        </p>
      </div>
      <Button asChild variant="secondary">
        <Link href={routes.dashboard}>Voltar ao início</Link>
      </Button>
    </main>
  );
}
