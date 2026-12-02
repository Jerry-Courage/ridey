import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getCurrentAccountUser } from "@/services/account-api";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (typeof window === "undefined") return;
    const user = await getCurrentAccountUser();
    if (!user) throw redirect({ to: "/auth" });
    const path = window.location.pathname;
    if (
      user.is_driver &&
      (path.includes("wallet") || path.includes("saved-places") || path.includes("schedule"))
    ) {
      throw redirect({ to: "/driver" });
    }
    if (!user.is_driver && path.includes("vehicle")) {
      throw redirect({ to: "/" });
    }
  },
  component: Outlet,
});
