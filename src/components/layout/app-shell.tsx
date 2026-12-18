import { LogoMark } from "@/components/shared/logo";

import { MobileDrawer, MobileMenuButton, MobileNavProvider } from "./mobile-nav";
import { Sidebar } from "./sidebar";

export function AppShell({
  organizationName,
  userName,
  children,
}: {
  organizationName: string;
  userName: string;
  children: React.ReactNode;
}) {
  return (
    <MobileNavProvider>
      <div className="min-h-dvh">
        <Sidebar organizationName={organizationName} userName={userName} />

        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-background/90 px-5 backdrop-blur-md lg:hidden">
          <MobileMenuButton />
          <LogoMark className="size-7" />
          <p className="min-w-0 truncate text-sm font-extrabold">{organizationName}</p>
        </header>

        <main className="pb-12 lg:pl-64">
          <div className="mx-auto w-full max-w-5xl px-5 pt-6 sm:px-8 lg:pt-10">{children}</div>
        </main>

        <MobileDrawer organizationName={organizationName} userName={userName} />
      </div>
    </MobileNavProvider>
  );
}
