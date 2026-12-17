"use client";

import { cn } from "cn";
import { LogOutIcon, UserRoundIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Logo } from "@/components/shared/logo";
import { routes } from "@/lib/routes";

import { isActive, NAV_ITEMS } from "./navigation";
import { SignOutButton } from "./sign-out-button";

const itemBase =
  "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-bold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-sidebar-ring/50";

export function Sidebar({
  organizationName,
  userName,
}: {
  organizationName: string;
  userName: string;
}) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-sidebar text-sidebar-foreground lg:flex">
      <div className="px-6 pt-6 pb-8">
        <Logo tone="light" />
      </div>

      <div className="mx-4 mb-6 flex items-center gap-3 rounded-lg bg-sidebar-accent px-3 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-lime text-sm font-extrabold text-brand-navy">
          {organizationName.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="text-overline text-sidebar-foreground/70">Organização</p>
          <p className="truncate text-sm font-bold text-white">{organizationName}</p>
        </div>
      </div>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-1 px-4">
        {NAV_ITEMS.filter((item) => item.desktop).map((item) => {
          const Icon = item.icon;
          if (!item.href) {
            return (
              <span
                key={item.label}
                aria-disabled="true"
                className={cn(itemBase, "cursor-default opacity-45")}
              >
                <Icon className="size-[1.125rem]" aria-hidden="true" />
                {item.label}
                <span className="ml-auto rounded-sm bg-white/8 px-1.5 py-0.5 text-[0.625rem] tracking-wide uppercase">
                  Em breve
                </span>
              </span>
            );
          }
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                itemBase,
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "hover:bg-sidebar-accent hover:text-white",
              )}
            >
              <Icon className="size-[1.125rem]" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col gap-1 border-t border-sidebar-border p-4">
        <Link
          href={routes.account}
          aria-current={isActive(pathname, routes.account) ? "page" : undefined}
          className={cn(
            itemBase,
            isActive(pathname, routes.account)
              ? "bg-sidebar-accent text-white"
              : "hover:bg-sidebar-accent hover:text-white",
          )}
        >
          <UserRoundIcon className="size-[1.125rem]" aria-hidden="true" />
          <span className="truncate">{userName}</span>
        </Link>
        <SignOutButton
          trigger={
            <button
              type="button"
              className={cn(itemBase, "w-full hover:bg-sidebar-accent hover:text-white")}
            >
              <LogOutIcon className="size-[1.125rem]" aria-hidden="true" />
              Sair
            </button>
          }
        />
      </div>
    </aside>
  );
}
