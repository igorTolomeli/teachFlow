"use client";

import { LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/auth-client";
import { routes } from "@/lib/routes";

/** Confirms, revokes the session on the server and returns to the sign-in page. */
export function SignOutButton({ trigger }: { trigger: React.ReactNode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    const { error } = await authClient.signOut();
    if (error) {
      setPending(false);
      toast.error("Não foi possível sair. Tente novamente.");
      return;
    }
    router.replace(routes.signIn);
    router.refresh();
  }

  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sair da sua conta?</DialogTitle>
          <DialogDescription>
            Você precisará entrar novamente com seu e-mail e senha neste dispositivo.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={pending}>
              Cancelar
            </Button>
          </DialogClose>
          <Button variant="secondary" onClick={signOut} disabled={pending}>
            {pending ? <Spinner /> : <LogOutIcon />}
            Sair
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
