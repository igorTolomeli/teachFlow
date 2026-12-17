"use client";

import { RotateCwIcon } from "lucide-react";

import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="Não foi possível carregar esta página"
      description="Verifique sua conexão e tente novamente. Se o problema continuar, entre em contato com o suporte."
      action={
        <Button variant="secondary" onClick={reset}>
          <RotateCwIcon />
          Tentar novamente
        </Button>
      }
    />
  );
}
