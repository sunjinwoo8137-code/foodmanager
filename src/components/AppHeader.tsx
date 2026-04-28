import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { UtensilsCrossed, LogOut, LayoutDashboard, ShieldCheck } from "lucide-react";

export function AppHeader() {
  const { profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });

  const onSignOut = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  return (
    <header className="sticky top-0 z-40 glass border-b border-border/60">
      <div className="max-w-6xl mx-auto px-5 py-3 flex items-center justify-between gap-3">
        <Link to="/dashboard" className="flex items-center gap-2 font-display font-bold">
          <span className="size-8 rounded-xl bg-gradient-primary grid place-items-center shadow-glow">
            <UtensilsCrossed className="size-4 text-primary-foreground" />
          </span>
          <span className="hidden sm:inline">Food Manager</span>
        </Link>

        <nav className="flex items-center gap-1">
          <Link
            to="/dashboard"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${path === "/dashboard" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"}`}
          >
            <LayoutDashboard className="size-4" /> Dashboard
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-colors ${path.startsWith("/admin") ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary/60"}`}
            >
              <ShieldCheck className="size-4" /> Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden md:block text-right leading-tight">
            <div className="text-sm font-semibold">{profile?.name ?? "—"}</div>
            <div className="text-xs text-muted-foreground">{profile?.roll_number}</div>
          </div>
          <Button variant="ghost" size="icon" onClick={onSignOut} aria-label="Sign out" className="rounded-xl">
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
