import { AppShell } from "@/components/layout/app-shell";
import { requireOrganizationContext } from "@/lib/auth/session";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { session, context } = await requireOrganizationContext();

  return (
    <AppShell organizationName={context.organization.name} userName={session.user.name}>
      {children}
    </AppShell>
  );
}
