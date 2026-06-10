import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { SiteProvider } from "@/lib/site-context";

export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  const [checked, setChecked] = useState(false);
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data, error }) => {
      if (!mounted) return;
      if (error || !data.user) {
        window.location.href = "/login";
        return;
      }
      setAuthed(true);
      setChecked(true);
    });
    return () => { mounted = false; };
  }, []);

  if (!checked) {
    return (
      <div className="min-h-screen grid place-items-center text-muted-foreground">
        Loading…
      </div>
    );
  }
  if (!authed) return null;
  return (
    <SiteProvider>
      <AppShell><Outlet /></AppShell>
    </SiteProvider>
  );
}
