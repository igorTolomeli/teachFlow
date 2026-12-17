import {
  CalendarDaysIcon,
  HouseIcon,
  UserRoundIcon,
  UsersRoundIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";

import { routes } from "@/lib/routes";

export type NavItem = {
  label: string;
  icon: LucideIcon;
  /** Null while the module is not implemented: rendered as disabled ("Em breve"). */
  href: string | null;
  mobile: boolean;
  desktop: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { label: "Início", icon: HouseIcon, href: routes.dashboard, mobile: true, desktop: true },
  { label: "Aulas", icon: CalendarDaysIcon, href: null, mobile: true, desktop: true },
  { label: "Turmas", icon: UsersRoundIcon, href: null, mobile: true, desktop: true },
  { label: "Financeiro", icon: WalletIcon, href: null, mobile: true, desktop: true },
  { label: "Conta", icon: UserRoundIcon, href: routes.account, mobile: true, desktop: false },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
