import { Activity, LayoutDashboard, LogOut, Server } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";

import { useAuth } from "@/auth/useAuth";
import { DemoBanner } from "@/components/layout/DemoBanner";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/services", label: "Services", icon: Server, end: false },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <DemoBanner />
      <header className="sticky top-0 z-30 flex h-14 items-center gap-6 border-b border-[var(--border)] bg-[var(--surface-raised)] px-4 sm:px-6">
        <NavLink to="/" className="flex items-center gap-2 font-semibold">
          <Activity className="h-5 w-5 text-[var(--accent)]" aria-hidden />
          Logator
        </NavLink>

        <nav className="flex items-center gap-1" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "inline-flex h-8 items-center gap-2 rounded-md px-3 text-sm transition-colors",
                  isActive
                    ? "bg-[var(--surface-sunken)] font-medium text-[var(--ink)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]",
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-sm text-[var(--ink-muted)] sm:inline">{user?.username}</span>
          <ThemeToggle />
          <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
