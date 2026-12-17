"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { isActive, NAV_ITEMS } from "./navigation";

const itemBase =
  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-bold outline-none focus-visible:bg-white/5";

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="flex h-(--bottom-nav-height) items-stretch px-1">
        {NAV_ITEMS.filter((item) => item.mobile).map((item) => {
          const Icon = item.icon;
          if (!item.href) {
            return (
              <li key={item.label} className="flex flex-1">
                <span
                  aria-disabled="true"
                  title="Em breve"
                  className={cn(itemBase, "text-sidebar-foreground/40")}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                  <span className="sr-only">(em breve)</span>
                </span>
              </li>
            );
          }
          const active = isActive(pathname, item.href);
          return (
            <li key={item.label} className="flex flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(itemBase, active ? "text-white" : "text-sidebar-foreground")}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    active && "bg-sidebar-primary text-sidebar-primary-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
