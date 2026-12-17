import { CourtLines } from "@/components/shared/court-lines";
import { Logo } from "@/components/shared/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-navy p-12 text-white lg:flex lg:flex-col">
        <Logo tone="light" />
        <div className="relative z-10 mt-auto max-w-md">
          <p className="text-overline text-brand-lime">Para professores de futevôlei</p>
          <h1 className="mt-4 text-[2.5rem] leading-[1.1] font-extrabold tracking-[-0.04em]">
            Menos trabalho organizando aulas, mais tempo ensinando.
          </h1>
          <p className="mt-5 text-body text-sidebar-foreground">
            Turmas, presença e mensalidades no mesmo lugar, pensado para quem dá aula na areia.
          </p>
        </div>
        <CourtLines className="absolute top-20 -right-20 w-[32rem] text-white/12" />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="flex items-center bg-brand-navy px-5 py-4 lg:hidden">
          <Logo tone="light" />
        </header>
        <main className="flex flex-1 items-start justify-center px-5 py-10 sm:items-center sm:px-8">
          <div className="w-full max-w-[25rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
