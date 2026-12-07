import { Dumbbell, Footprints, Gauge, List, Sun } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { KeyExpiryBanner } from "@/components/key-expiry-banner";
import { UnitsToggle } from "@/components/units-toggle";
import { cn } from "@/lib/utils";

const VIEWS = [
  { to: "/", label: "Today", icon: Sun },
  { to: "/running", label: "Running", icon: Footprints },
  { to: "/load", label: "Load", icon: Gauge },
  { to: "/strength", label: "Strength", icon: Dumbbell },
  { to: "/activities", label: "Activities", icon: List },
] as const;

/** Mobile first: views in a bottom tab bar on the phone, a top bar from `md` up. */
export function Layout() {
  return (
    <div className="mx-auto flex min-h-svh max-w-5xl flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3">
        <span className="text-lg font-semibold">Coach</span>
        <nav
          aria-label="Views"
          className="fixed inset-x-0 bottom-0 z-10 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:pb-0"
        >
          {VIEWS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex flex-1 flex-col items-center gap-0.5 px-3 py-2 text-xs text-muted-foreground md:flex-row md:gap-1.5 md:text-sm",
                  isActive && "font-medium text-foreground",
                )
              }
            >
              <Icon className="size-5 md:size-4" aria-hidden />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <UnitsToggle />
      </header>
      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-24 md:pb-8">
        <KeyExpiryBanner />
        <Outlet />
      </main>
    </div>
  );
}
