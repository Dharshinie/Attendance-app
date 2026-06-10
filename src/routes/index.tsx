import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  component: Splash,
});

function Splash() {
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      navigate({ to: (data.session ? "/today" : "/login") as never, replace: true });
    });
  }, [navigate]);
  return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
}
