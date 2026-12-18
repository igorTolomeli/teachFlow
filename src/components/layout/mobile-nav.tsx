"use client";

import { cn } from "cn";
import { MenuIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { authorizedNavItems, isActive } from "./navigation";

type MobileNavContextValue = {
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
};

const MobileNavContext = createContext<MobileNavContextValue | null>(null);

function useMobileNav() {
  const value = useContext(MobileNavContext);
  if (!value) throw new Error("MobileNavProvider ausente.");
  return value;
}

export function MobileNavProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);

  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  const value = useMemo<MobileNavContextValue>(() => ({ menuOpen, setMenuOpen }), [menuOpen]);

  return <MobileNavContext.Provider value={value}>{children}</MobileNavContext.Provider>;
}

export function MobileMenuButton() {
  const { setMenuOpen } = useMobileNav();
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="-ml-2"
      aria-label="Abrir menu"
      onClick={() => setMenuOpen(true)}
    >
      <MenuIcon />
    </Button>
  );
}

export function MobileDrawer({
  organizationName,
  userName,
}: {
  organizationName: string;
  userName: string;
}) {
  const pathname = usePathname();
  const { menuOpen, setMenuOpen } = useMobileNav();
  const items = authorizedNavItems();

  return (
    <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
      <DialogContent placement="start" showCloseButton={false} className="lg:hidden">
        <DialogHeader className="relative border-b border-sidebar-border px-5 py-4 pr-14">
          <DialogTitle className="text-white">Menu</DialogTitle>
          <DialogDescription className="text-sidebar-foreground">
            {organizationName} · {userName}
          </DialogDescription>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 right-3 text-sidebar-foreground hover:bg-sidebar-accent hover:text-white"
            >
              <XIcon />
              <span className="sr-only">Fechar</span>
            </Button>
          </DialogClose>
        </DialogHeader>
        <nav aria-label="Módulos" className="flex flex-1 flex-col gap-1 px-3 py-3">
          {items.map((item) => {
            const Icon = item.icon;
            if (!item.href) {
              return (
                <span
                  key={item.id}
                  aria-disabled="true"
                  className="flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold opacity-45"
                >
                  <Icon className="size-[1.125rem]" aria-hidden="true" />
                  {item.label}
                  <span className="ml-auto text-[0.625rem] tracking-wide uppercase">Em breve</span>
                </span>
              );
            }
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/50",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-white",
                )}
                onClick={() => setMenuOpen(false)}
              >
                <Icon className="size-[1.125rem]" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </DialogContent>
    </Dialog>
  );
}
