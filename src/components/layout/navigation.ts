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

export type NavItem = {
  label: string;
  icon: LucideIcon;
  /** Null while the module is not implemented: rendered as disabled ("Em breve"). */
  href: string | null;
  mobile: boolean;
  desktop: boolean;
};

/**
 * The bottom bar keeps five tabs. Cadastros (modalidades, serviços e locais)
 * is reached on mobile from the Conta page and from the empty states.
 */
export const NAV_ITEMS: NavItem[] = [
  { label: "Início", icon: HouseIcon, href: routes.dashboard, mobile: true, desktop: true },
  { label: "Aulas", icon: CalendarDaysIcon, href: routes.lessons, mobile: true, desktop: true },
  { label: "Turmas", icon: UsersRoundIcon, href: routes.classes, mobile: true, desktop: true },
  { label: "Alunos", icon: ContactRoundIcon, href: routes.students, mobile: true, desktop: true },
  { label: "Cadastros", icon: LayersIcon, href: routes.catalog, mobile: false, desktop: true },
  { label: "Financeiro", icon: WalletIcon, href: null, mobile: false, desktop: true },
  { label: "Conta", icon: UserRoundIcon, href: routes.account, mobile: true, desktop: false },
];

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
