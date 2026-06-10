import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { Users, ClipboardCheck, Banknote, Wallet, LogOut, Calendar, Users2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { SiteSwitcher } from "@/lib/site-context";

const nav: { to: string; label: string; icon: LucideIcon }[] = [
  { to: "/today", label: "Today", icon: ClipboardCheck },
  { to: "/workers", label: "Workers", icon: Users },
  { to: "/teams", label: "Teams", icon: Users2 },
  { to: "/calendar", label: "Calendar", icon: Calendar },
  { to: "/advances", label: "Advances", icon: Wallet },
  { to: "/payroll", label: "Payroll", icon: Banknote },
];

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  const signOut = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/login" as never });
  };

  return (
    <div className="min-h-screen">
      <header className="border-b border-border/60 backdrop-blur-sm bg-background/70 sticky top-0 z-40">
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
          <Link to={"/today" as never} className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground grid place-items-center font-display font-bold">
              ST
            </div>
            <div className="leading-tight">
              <div className="font-display font-bold text-lg">ShramikTrack</div>
              <div className="text-[11px] text-muted-foreground -mt-0.5">Attendance · Payroll</div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <SiteSwitcher />
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="h-4 w-4 mr-2" /> Sign out
            </Button>
          </div>
        </div>
        <nav className="mx-auto max-w-6xl px-2 pb-2 flex gap-1 overflow-x-auto">
          {nav.map((n) => {
            const active = n.to === "/" ? path === "/" : path.startsWith(n.to);
            return (
              <Link
                key={n.to}
                to={n.to as never}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
