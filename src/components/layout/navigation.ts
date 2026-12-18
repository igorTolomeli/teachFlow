import {
  CalendarDaysIcon,
  ContactRoundIcon,
  HouseIcon,
  LayersIcon,
  UserRoundIcon,
  UsersRoundIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";

import { routes } from "@/lib/routes";

export type NavItemId =
  "inicio" | "aulas" | "turmas" | "alunos" | "cadastros" | "financeiro" | "conta";

export type NavItem = {
  id: NavItemId;
  label: string;
  icon: LucideIcon;
  /** Null while the module is not implemented: rendered as disabled ("Em breve"). */
  href: string | null;
  /** Preferred on a future mobile shortcut bar. The bar is not shown. */
  mobile: boolean;
  desktop: boolean;
};

/** Upper bound kept for a future mobile shortcut bar. */
export const MOBILE_NAV_MAX_SHORTCUTS = 4;

/**
 * Single source of modules for the desktop sidebar, the mobile bottom bar and
 * the mobile drawer. Permissions, when they differ by role, belong here.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    id: "inicio",
    label: "Início",
    icon: HouseIcon,
    href: routes.dashboard,
    mobile: true,
    desktop: true,
  },
  {
    id: "aulas",
    label: "Aulas",
    icon: CalendarDaysIcon,
    href: routes.lessons,
    mobile: true,
    desktop: true,
  },
  {
    id: "turmas",
    label: "Turmas",
    icon: UsersRoundIcon,
    href: routes.classes,
    mobile: true,
    desktop: true,
  },
  {
    id: "alunos",
    label: "Alunos",
    icon: ContactRoundIcon,
    href: routes.students,
    mobile: true,
    desktop: true,
  },
  {
    id: "cadastros",
    label: "Cadastros",
    icon: LayersIcon,
    href: routes.catalog,
    mobile: false,
    desktop: true,
  },
  {
    id: "financeiro",
    label: "Financeiro",
    icon: WalletIcon,
    href: routes.finance,
    mobile: false,
    desktop: true,
  },
  {
    id: "conta",
    label: "Conta",
    icon: UserRoundIcon,
    href: routes.account,
    mobile: false,
    desktop: false,
  },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Modules the signed-in user may open. All current modules are available to every member. */
export function authorizedNavItems(): NavItem[] {
  return NAV_ITEMS.filter((item) => item.href);
}

export function defaultMobileNavIds(): NavItemId[] {
  return NAV_ITEMS.filter((item) => item.mobile && item.href)
    .map((item) => item.id)
    .slice(0, MOBILE_NAV_MAX_SHORTCUTS);
}

export function navItemById(id: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.id === id);
}
