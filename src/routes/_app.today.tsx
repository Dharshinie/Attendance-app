import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { todayISO, inr } from "@/lib/format";
import { useSite } from "@/lib/site-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { CalendarCheck, Check, X, CircleDot, Users, Search, IndianRupee, MessageCircle, CheckCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { DashboardHeader } from "@/components/dashboard-header";
import { EventsFeed } from "@/components/events-feed";

export const Route = createFileRoute("/_app/today")({
  head: () => ({ meta: [{ title: "Today — ShramikTrack" }] }),
  component: TodayPage,
});

type Status = "present" | "absent" | "half_day" | "unmarked";
type Row = {
  id: string;
  name: string;
  employee_id: string | null;
  phone: string | null;
  country_code: string;
  daily_wage: number;
  status: Status;
};

const QUICK_AMOUNTS = [200, 500, 1000, 2000];

const pageArt = {
  backgroundImage:
    "linear-gradient(120deg, color-mix(in oklch, var(--success) 16%, transparent), transparent 45%), radial-gradient(circle at 88% 18%, color-mix(in oklch, var(--primary) 18%, transparent), transparent 28%), repeating-linear-gradient(135deg, color-mix(in oklch, var(--primary) 7%, transparent) 0 1px, transparent 1px 14px)",
};

const panelArt = {
  backgroundImage:
    "linear-gradient(135deg, color-mix(in oklch, var(--card) 95%, transparent), color-mix(in oklch, var(--card) 84%, transparent)), repeating-linear-gradient(90deg, transparent 0 18px, color-mix(in oklch, var(--border) 55%, transparent) 18px 19px)",
};

function TodayPage() {
  const date = todayISO();
  const qc = useQueryClient();
  const { currentSiteId, sites } = useSite();
  const [search, setSearch] = useState("");
  const [advanceFor, setAdvanceFor] = useState<Row | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["today", date, currentSiteId],
    queryFn: async (): Promise<Row[]> => {
      let q = supabase
        .from("workers")
        .select("id, name, employee_id, phone, country_code, daily_wage")
        .eq("active", true)
        .eq("archived", false)
        .order("name");
      if (currentSiteId) q = q.eq("site_id", currentSiteId);
      const { data: workers, error: we } = await q;
      if (we) throw we;
      const ids = (workers ?? []).map((w) => w.id);
      const { data: logs, error: le } = await supabase
        .from("attendance_logs")
        .select("worker_id, status")
        .eq("log_date", date)
        .in("worker_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (le) throw le;
      const map = new Map((logs ?? []).map((l) => [l.worker_id, l.status as Status]));
      return (workers ?? []).map((w) => ({
        id: w.id,
        name: w.name,
        employee_id: w.employee_id,
        phone: w.phone,
        country_code: w.country_code ?? "+91",
        daily_wage: Number(w.daily_wage),
        status: (map.get(w.id) as Status) ?? "unmarked",
      }));
    },
  });

  const currentSiteName = sites.find((s) => s.id === currentSiteId)?.name;

  const mark = useMutation({
    mutationFn: async ({ worker_id, status }: { worker_id: string; status: Status }) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("attendance_logs")
        .upsert(
          { worker_id, log_date: date, status, logged_by: u.user?.id ?? null, logged_at: new Date().toISOString() },
          { onConflict: "worker_id,log_date" }
        );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["today", date] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const markAllPresent = useMutation({
    mutationFn: async () => {
      const rows = data ?? [];
      if (!rows.length) return;
      const { data: u } = await supabase.auth.getUser();
      const now = new Date().toISOString();
      const payload = rows.map((r) => ({
        worker_id: r.id,
        log_date: date,
        status: "present" as const,
        logged_by: u.user?.id ?? null,
        logged_at: now,
      }));
      const { error } = await supabase
        .from("attendance_logs")
        .upsert(payload, { onConflict: "worker_id,log_date" });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("All workers marked Present");
      qc.invalidateQueries({ queryKey: ["today", date] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data ?? [];
    return (data ?? []).filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.employee_id ?? "").toLowerCase().includes(q) ||
        (r.phone ?? "").toLowerCase().includes(q)
    );
  }, [data, search]);

  const counts = (data ?? []).reduce(
    (acc, r) => { acc[r.status] = (acc[r.status] ?? 0) + 1; return acc; },
    {} as Record<Status, number>
  );
  const dayLabel = new Date().toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <div className="space-y-6">
      <DashboardHeader />
      <EventsFeed />
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={pageArt}
        className="rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm flex items-start justify-between gap-3 flex-wrap"
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-lg bg-success text-success-foreground grid place-items-center shadow-sm">
            <CalendarCheck className="h-6 w-6" />
          </div>
          <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground">
            Attendance log{currentSiteName ? ` · ${currentSiteName}` : " · All sites"}
          </div>
          <h1 className="text-3xl font-bold mt-1">{dayLabel}</h1>
          </div>
        </div>
        <Button
          size="lg"
          onClick={() => markAllPresent.mutate()}
          disabled={markAllPresent.isPending || (data?.length ?? 0) === 0}
          className="bg-success text-success-foreground hover:bg-success/90 shadow"
        >
          <CheckCheck className="h-4 w-4" /> Mark all Present
        </Button>
      </motion.div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Present" value={counts.present ?? 0} tone="success" delay={0} />
        <StatCard label="Half day" value={counts.half_day ?? 0} tone="warning" delay={0.04} />
        <StatCard label="Absent" value={counts.absent ?? 0} tone="destructive" delay={0.08} />
        <StatCard label="Unmarked" value={counts.unmarked ?? 0} tone="muted" delay={0.12} />
      </div>

      <div style={panelArt} className="relative rounded-xl border bg-card/80 p-2 shadow-sm">
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, employee ID, or phone…"
          className="pl-9 h-11 text-base bg-card/90"
        />
      </div>

      {isLoading ? (
        <div className="text-muted-foreground">Loading workers…</div>
      ) : (data?.length ?? 0) === 0 ? (
        <Card>
          <CardContent className="py-16 text-center space-y-2">
            <Users className="h-10 w-10 mx-auto text-muted-foreground" />
            <p className="font-medium">No active workers yet</p>
            <p className="text-sm text-muted-foreground">Add your first worker from the Workers tab.</p>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <div className="text-sm text-muted-foreground text-center py-8">No matches for "{search}".</div>
      ) : (
        <div className="space-y-2">
          {filtered.map((r, i) => (
            <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}>
            <Card className="overflow-hidden bg-card/90 transition-shadow hover:shadow-md">
              <CardContent className="p-4 flex items-center gap-4 flex-wrap">
                <div className="flex-1 min-w-[180px]">
                  <div className="font-semibold flex items-center gap-2 flex-wrap">
                    {r.name}
                    {r.employee_id && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        {r.employee_id}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{inr(r.daily_wage)} / day</div>
                </div>
                <StatusPill status={r.status} />
                <div className="flex gap-1.5 ml-auto flex-wrap">
                  <TapBtn active={r.status === "present"} tone="success"
                    onClick={() => mark.mutate({ worker_id: r.id, status: "present" })}>
                    <Check className="h-4 w-4" /> Present
                  </TapBtn>
                  <TapBtn active={r.status === "half_day"} tone="warning"
                    onClick={() => mark.mutate({ worker_id: r.id, status: "half_day" })}>
                    <CircleDot className="h-4 w-4" /> Half
                  </TapBtn>
                  <TapBtn active={r.status === "absent"} tone="destructive"
                    onClick={() => mark.mutate({ worker_id: r.id, status: "absent" })}>
                    <X className="h-4 w-4" /> Absent
                  </TapBtn>
                  <Button size="sm" variant="outline" onClick={() => setAdvanceFor(r)}>
                    <IndianRupee className="h-4 w-4" /> Advance
                  </Button>
                </div>
              </CardContent>
            </Card>
            </motion.div>
          ))}
        </div>
      )}

      <AdvanceSheet
        worker={advanceFor}
        date={date}
        onClose={() => setAdvanceFor(null)}
      />
    </div>
  );
}

function AdvanceSheet({
  worker,
  date,
  onClose,
}: {
  worker: Row | null;
  date: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState<string>("");
  const [note, setNote] = useState("");

  const reset = () => { setAmount(""); setNote(""); };

  const save = useMutation({
    mutationFn: async () => {
      if (!worker) throw new Error("No worker");
      const amt = parseFloat(amount);
      if (!amt || amt <= 0) throw new Error("Enter a positive amount.");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("advances").insert({
        worker_id: worker.id,
        amount: amt,
        note: note.trim() || null,
        given_at: date,
        created_by: u.user?.id,
      });
      if (error) throw error;
      return amt;
    },
    onSuccess: (amt) => {
      toast.success(`${inr(amt)} advance recorded for ${worker?.name}`);
      qc.invalidateQueries({ queryKey: ["advances"] });
      qc.invalidateQueries({ queryKey: ["balances"] });
      reset();
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const dispatchMessage = (channel: "wa" | "sms") => {
    if (!worker?.phone) {
      toast.error("No phone number on file for this worker.");
      return;
    }
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) {
      toast.error("Enter an amount first.");
      return;
    }
    const cc = (worker.country_code || "+91").replace(/[^\d]/g, "");
    const phone = worker.phone.replace(/[^\d]/g, "");
    const number = `${cc}${phone}`;
    const text =
      `Namaste ${worker.name}, an advance of ${inr(amt)} has been recorded on ${date}` +
      (note.trim() ? ` (${note.trim()})` : "") +
      `. — ShramikTrack`;
    const encoded = encodeURIComponent(text);
    const url =
      channel === "wa"
        ? `https://wa.me/${number}?text=${encoded}`
        : `sms:+${number}?body=${encoded}`;
    window.open(url, "_blank");
  };

  return (
    <Sheet
      open={!!worker}
      onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}
    >
      <SheetContent
        side="bottom"
        className="rounded-t-2xl max-h-[90vh] overflow-y-auto sm:max-w-md sm:mx-auto"
      >
        <SheetHeader className="text-left">
          <SheetTitle className="text-xl">
            ₹ Advance · {worker?.name}
          </SheetTitle>
          <SheetDescription>
            Deducts instantly from this month's estimated balance.
            {worker?.phone ? "" : " · No phone on file"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-5">
          <div>
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">Quick amounts</Label>
            <div className="grid grid-cols-4 gap-2 mt-2">
              {QUICK_AMOUNTS.map((v) => {
                const active = amount === String(v);
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setAmount(String(v))}
                    className={[
                      "h-14 rounded-full border text-base font-semibold tabular-nums transition-colors cursor-pointer",
                      active
                        ? "bg-primary text-primary-foreground border-primary shadow"
                        : "bg-secondary text-secondary-foreground border-border hover:bg-secondary/80",
                    ].join(" ")}
                  >
                    ₹{v}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="amt">Amount (₹)</Label>
            <Input
              id="amt"
              type="number"
              inputMode="numeric"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter custom amount"
              className="h-12 text-lg"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="adv-note">Note (optional)</Label>
            <Input
              id="adv-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. medical, ration"
            />
          </div>

          <Button
            className="w-full h-12 text-base"
            onClick={() => save.mutate()}
            disabled={save.isPending || !amount}
          >
            {save.isPending ? "Saving…" : `Record ${amount ? inr(parseFloat(amount) || 0) : "advance"}`}
          </Button>

          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-11"
              onClick={() => dispatchMessage("wa")}
              disabled={!worker?.phone || !amount}
            >
              <MessageCircle className="h-4 w-4" /> Send WhatsApp
            </Button>
            <Button
              variant="outline"
              className="h-11"
              onClick={() => dispatchMessage("sms")}
              disabled={!worker?.phone || !amount}
            >
              <MessageCircle className="h-4 w-4" /> Send SMS
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground -mt-2">
            Opens your phone's WhatsApp / SMS app with a pre-filled confirmation message.
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StatCard({ label, value, tone, delay }: { label: string; value: number; tone: "success" | "warning" | "destructive" | "muted"; delay: number }) {
  const toneClass = {
    success: "text-success bg-success/10",
    warning: "text-warning-foreground bg-warning/20",
    destructive: "text-destructive bg-destructive/10",
    muted: "text-muted-foreground bg-muted",
  }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
    <Card className="bg-card/90 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-2">
          <span className={`h-8 w-8 rounded-lg grid place-items-center shadow-sm ${toneClass}`}>
            {tone === "success" ? <Check className="h-4 w-4" /> : tone === "warning" ? <CircleDot className="h-4 w-4" /> : tone === "destructive" ? <X className="h-4 w-4" /> : <Users className="h-4 w-4" />}
          </span>
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-bold font-display tabular-nums">{value}</div>
      </CardContent>
    </Card>
    </motion.div>
  );
}

function StatusPill({ status }: { status: Status }) {
  const map: Record<Status, { label: string; cls: string }> = {
    present: { label: "Present", cls: "bg-success/15 text-success border-success/30" },
    half_day: { label: "Half day", cls: "bg-warning/15 text-warning-foreground border-warning/40" },
    absent: { label: "Absent", cls: "bg-destructive/15 text-destructive border-destructive/30" },
    unmarked: { label: "Unmarked", cls: "bg-muted text-muted-foreground border-border" },
  };
  return <Badge variant="outline" className={map[status].cls}>{map[status].label}</Badge>;
}

function TapBtn({
  children, active, tone, onClick,
}: { children: React.ReactNode; active: boolean; tone: "success" | "warning" | "destructive"; onClick: () => void }) {
  const cls = active
    ? {
        success: "bg-success text-success-foreground hover:bg-success/90",
        warning: "bg-warning text-warning-foreground hover:bg-warning/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      }[tone]
    : "bg-secondary text-secondary-foreground hover:bg-secondary/80";
  return (
    <Button size="sm" onClick={onClick} className={cls}>
      {children}
    </Button>
  );
}
