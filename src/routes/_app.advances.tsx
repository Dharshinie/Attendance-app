import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { inr, monthRange, todayISO } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/advances")({
  head: () => ({ meta: [{ title: "Advances — ShramikTrack" }] }),
  component: AdvancesPage,
});

function AdvancesPage() {
  const qc = useQueryClient();
  const { start, end, label } = monthRange();
  const [workerId, setWorkerId] = useState<string>("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayISO());

  const { data: workers } = useQuery({
    queryKey: ["workers", "active"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workers").select("id, name, daily_wage").eq("active", true).order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: advances, isLoading } = useQuery({
    queryKey: ["advances", start, end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("advances")
        .select("id, amount, note, given_at, worker_id, workers(name)")
        .gte("given_at", start).lte("given_at", end)
        .order("given_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  // Estimated current-month balance per worker
  const { data: balances } = useQuery({
    queryKey: ["balances", start, end],
    queryFn: async () => {
      const { data: ws } = await supabase.from("workers").select("id, name, daily_wage").eq("active", true);
      const { data: logs } = await supabase
        .from("attendance_logs").select("worker_id, status").gte("log_date", start).lte("log_date", end);
      const { data: advs } = await supabase
        .from("advances").select("worker_id, amount").gte("given_at", start).lte("given_at", end);
      const out = (ws ?? []).map((w) => {
        const wl = (logs ?? []).filter((l) => l.worker_id === w.id);
        const present = wl.filter((l) => l.status === "present").length;
        const half = wl.filter((l) => l.status === "half_day").length;
        const advTotal = (advs ?? []).filter((a) => a.worker_id === w.id).reduce((s, a) => s + Number(a.amount), 0);
        const earned = present * Number(w.daily_wage) + half * 0.5 * Number(w.daily_wage);
        return { id: w.id, name: w.name, balance: earned - advTotal };
      });
      return out;
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const amt = parseFloat(amount);
      if (!workerId || !amt || amt <= 0) throw new Error("Pick a worker and enter a positive amount.");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("advances").insert({
        worker_id: workerId, amount: amt, note: note.trim() || null, given_at: date, created_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Advance recorded");
      setAmount(""); setNote("");
      qc.invalidateQueries({ queryKey: ["advances"] });
      qc.invalidateQueries({ queryKey: ["balances"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("advances").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["advances"] });
      qc.invalidateQueries({ queryKey: ["balances"] });
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Advances</h1>
        <p className="text-muted-foreground text-sm">Deducted live from estimated {label} balance.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Log an advance</CardTitle>
          <CardDescription>Amount is deducted instantly from the worker's running balance.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
            className="grid grid-cols-1 md:grid-cols-[1fr_140px_140px_1fr_auto] gap-3 items-end"
          >
            <div className="space-y-1.5">
              <Label>Worker</Label>
              <Select value={workerId} onValueChange={setWorkerId}>
                <SelectTrigger><SelectValue placeholder="Select worker" /></SelectTrigger>
                <SelectContent>
                  {(workers ?? []).map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="amt">Amount (₹)</Label>
              <Input id="amt" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date">Date</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="note">Note</Label>
              <Input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />
            </div>
            <Button type="submit" disabled={add.isPending}>Record</Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Estimated balance — {label}</CardTitle>
            <CardDescription>Earned to date minus advances taken.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {(balances ?? []).length === 0 && <div className="text-sm text-muted-foreground">No active workers.</div>}
            {(balances ?? []).map((b) => (
              <div key={b.id} className="flex justify-between items-center p-2.5 rounded-md bg-muted/40">
                <span className="font-medium">{b.name}</span>
                <span className={`font-semibold tabular-nums ${b.balance < 0 ? "text-destructive" : "text-foreground"}`}>
                  {inr(b.balance)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Advances this month</CardTitle>
            <CardDescription>{label}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <div className="text-muted-foreground">Loading…</div>
            ) : (advances?.length ?? 0) === 0 ? (
              <div className="text-sm text-muted-foreground">No advances yet.</div>
            ) : advances!.map((a) => {
              const w = a.workers as unknown as { name: string } | null;
              return (
                <div key={a.id} className="flex items-center gap-2 p-2.5 rounded-md border">
                  <div className="flex-1">
                    <div className="font-medium">{w?.name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {a.given_at}{a.note ? ` · ${a.note}` : ""}
                    </div>
                  </div>
                  <div className="font-semibold tabular-nums">{inr(Number(a.amount))}</div>
                  <Button variant="ghost" size="icon" onClick={() => del.mutate(a.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
