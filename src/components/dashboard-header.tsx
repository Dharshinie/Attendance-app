import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Sun, Sunrise, Sunset, Moon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

function greetingFor(h: number) {
  if (h < 5) return { text: "Good night", Icon: Moon };
  if (h < 12) return { text: "Good morning", Icon: Sunrise };
  if (h < 17) return { text: "Good afternoon", Icon: Sun };
  if (h < 21) return { text: "Good evening", Icon: Sunset };
  return { text: "Good night", Icon: Moon };
}

export function DashboardHeader() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const { data: profile } = useQuery({
    queryKey: ["me-profile"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const { data } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", u.user.id)
        .maybeSingle();
      return { name: data?.full_name ?? u.user.email ?? "Supervisor" };
    },
  });

  const { text, Icon } = greetingFor(now.getHours());
  const firstName = (profile?.name ?? "").split(" ")[0] || "there";
  const time = now.toLocaleTimeString("en-IN", {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true,
  });
  const date = now.toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-primary via-primary/90 to-primary/70 text-primary-foreground p-5 md:p-6 shadow-lg"
    >
      <motion.div
        className="absolute -top-12 -right-12 h-44 w-44 rounded-full bg-accent/30 blur-2xl"
        animate={{ scale: [1, 1.15, 1], opacity: [0.5, 0.75, 0.5] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
      />
      <div className="relative flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <motion.div
            className="h-12 w-12 rounded-full bg-white/15 backdrop-blur grid place-items-center shrink-0"
            whileHover={{ rotate: 12, scale: 1.05 }}
            transition={{ type: "spring", stiffness: 300 }}
          >
            <Icon className="h-6 w-6" />
          </motion.div>
          <div className="min-w-0">
            <div className="text-xs uppercase tracking-wider opacity-80">{text}</div>
            <div className="text-2xl md:text-3xl font-bold font-display truncate">
              {text === "Good night" ? "Hi" : "Hi"}, {firstName} 👋
            </div>
            <div className="text-sm opacity-85 truncate">{date}</div>
          </div>
        </div>
        <motion.div
          className="text-right"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          <div className="text-3xl md:text-4xl font-bold font-display tabular-nums">
            {time}
          </div>
          <div className="text-[11px] uppercase tracking-wider opacity-80">Local time</div>
        </motion.div>
      </div>
    </motion.div>
  );
}
