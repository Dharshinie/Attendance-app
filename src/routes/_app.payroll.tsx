import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { inr } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Download } from "lucide-react";

export const Route = createFileRoute("/_app/payroll")({
  head: () => ({ meta: [{ title: "Payroll — ShramikTrack" }] }),
  component: PayrollPage,
});

function monthBounds(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0);
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { start: fmt(start), end: fmt(end), label: start.toLocaleString("en-IN", { month: "long", year: "numeric" }) };
}

function PayrollPage() {
  const now = new Date();
  const defaultYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [ym, setYm] = useState(defaultYM);
  const { start, end, label } = useMemo(() => monthBounds(ym), [ym]);

  const { data, isLoading } = useQuery({
    queryKey: ["payroll", start, end],
    queryFn: async () => {
      const { data: ws } = await supabase.from("workers").select("id, name, daily_wage, active");
      const { data: logs } = await supabase
        .from("attendance_logs").select("worker_id, status").gte("log_date", start).lte("log_date", end);
      const { data: advs } = await supabase
        .from("advances").select("worker_id, amount").gte("given_at", start).lte("given_at", end);
      return (ws ?? []).map((w) => {
        const wl = (logs ?? []).filter((l) => l.worker_id === w.id);
        const present = wl.filter((l) => l.status === "present").length;
        const half = wl.filter((l) => l.status === "half_day").length;
        const absent = wl.filter((l) => l.status === "absent").length;
        const advTotal = (advs ?? []).filter((a) => a.worker_id === w.id).reduce((s, a) => s + Number(a.amount), 0);
        const wage = Number(w.daily_wage);
        const gross = present * wage + half * 0.5 * wage;
        const net = gross - advTotal;
        return { id: w.id, name: w.name, active: w.active, wage, present, half, absent, gross, advances: advTotal, net };
      }).sort((a, b) => a.name.localeCompare(b.name));
    },
  });

  const totals = (data ?? []).reduce(
    (acc, r) => { acc.gross += r.gross; acc.adv += r.advances; acc.net += r.net; return acc; },
    { gross: 0, adv: 0, net: 0 }
  );

  const exportCSV = () => {
    if (!data) return;
    const rows = [
      ["Worker", "Daily wage", "Present", "Half day", "Absent", "Gross", "Advances", "Net payable"],
      ...data.map((r) => [r.name, r.wage, r.present, r.half, r.absent, r.gross, r.advances, r.net]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `payroll-${ym}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Payroll</h1>
          <p className="text-muted-foreground text-sm">Net = Present × Wage + Half × ½ × Wage − Advances</p>
        </div>
        <div className="flex items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="ym">Month</Label>
            <Input id="ym" type="month" value={ym} onChange={(e) => setYm(e.target.value)} />
          </div>
          <Button variant="outline" onClick={exportCSV} disabled={!data?.length}>
            <Download className="h-4 w-4 mr-2" /> CSV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <SumCard label="Gross" value={totals.gross} />
        <SumCard label="Advances" value={totals.adv} />
        <SumCard label="Net payout" value={totals.net} highlight />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{label}</CardTitle>
          <CardDescription>Bank payout per worker — copy or export when ready.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {isLoading ? (
            <div className="text-muted-foreground">Loading…</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground border-b">
                <tr>
                  <th className="text-left py-2 pr-3">Worker</th>
                  <th className="text-right px-2">Wage</th>
                  <th className="text-right px-2">P</th>
                  <th className="text-right px-2">½</th>
                  <th className="text-right px-2">A</th>
                  <th className="text-right px-2">Gross</th>
                  <th className="text-right px-2">Advances</th>
                  <th className="text-right pl-2">Net</th>
                </tr>
              </thead>
              <tbody>
                {(data ?? []).map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-3 pr-3 font-medium">
                      {r.name}
                      {!r.active && <span className="ml-2 text-xs text-muted-foreground">(inactive)</span>}
                    </td>
                    <td className="text-right px-2 tabular-nums">{inr(r.wage)}</td>
                    <td className="text-right px-2 tabular-nums text-success">{r.present}</td>
                    <td className="text-right px-2 tabular-nums text-warning-foreground">{r.half}</td>
                    <td className="text-right px-2 tabular-nums text-destructive">{r.absent}</td>
                    <td className="text-right px-2 tabular-nums">{inr(r.gross)}</td>
                    <td className="text-right px-2 tabular-nums text-destructive">−{inr(r.advances)}</td>
                    <td className="text-right pl-2 tabular-nums font-bold">{inr(r.net)}</td>
                  </tr>
                ))}
                {(data?.length ?? 0) === 0 && (
                  <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">No data for this month.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SumCard({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <Card className={highlight ? "border-primary/40 bg-primary/5" : ""}>
      <CardHeader className="pb-2 px-3 md:px-6">
        <CardTitle className="text-[10px] md:text-xs uppercase tracking-wider text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="px-3 md:px-6">
        <div className={`text-lg sm:text-2xl md:text-3xl font-bold font-display tabular-nums break-all ${highlight ? "text-primary" : ""}`}>
          {inr(value)}
        </div>
      </CardContent>
    </Card>
  );
}
