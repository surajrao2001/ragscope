import { AppShell } from "@/components/layout/AppShell";
import { getSessionUser } from "@/lib/auth/getSessionUser";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Defense in depth: `middleware.ts` already redirects unauthenticated
  // requests away from this route group, so `user` should always be
  // non-null here in normal operation. Passed down for the sign-out
  // control / avatar rather than re-fetched by each child.
  const user = await getSessionUser();

  return <AppShell userEmail={user?.email ?? null}>{children}</AppShell>;
}
