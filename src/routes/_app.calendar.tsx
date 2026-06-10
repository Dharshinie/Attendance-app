import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock3,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  Landmark,
  Megaphone,
  PartyPopper,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/calendar")({
  head: () => ({ meta: [{ title: "Calendar — ShramikTrack" }] }),
  component: CalendarPage,
});

type Holiday = {
  id: string;
  name: string;
  holiday_date: string;
  type: "gov" | "pvt";
  notes: string | null;
};
type Event = { id: string; title: string; event_date: string | null };
type Status = "present" | "absent" | "half_day" | "unmarked";
type AttendanceReportRow = {
  id: string;
  name: string;
  employee_id: string | null;
  active: boolean;
  present: number;
  half_day: number;
  absent: number;
  unmarked: number;
  daily: Record<string, Status>;
};

const heroBackground = {
  backgroundImage:
    "linear-gradient(120deg, color-mix(in oklch, var(--primary) 16%, transparent), transparent 44%), radial-gradient(circle at 88% 18%, color-mix(in oklch, var(--accent) 22%, transparent), transparent 26%), repeating-linear-gradient(135deg, color-mix(in oklch, var(--primary) 7%, transparent) 0 1px, transparent 1px 14px)",
};

const calendarBackground = {
  backgroundImage:
    "linear-gradient(180deg, color-mix(in oklch, var(--card) 95%, transparent), color-mix(in oklch, var(--card) 90%, transparent)), repeating-linear-gradient(0deg, color-mix(in oklch, var(--primary) 6%, transparent) 0 1px, transparent 1px 44px), repeating-linear-gradient(90deg, color-mix(in oklch, var(--accent) 7%, transparent) 0 1px, transparent 1px 44px)",
};

const reportBackground = {
  backgroundImage:
    "linear-gradient(135deg, color-mix(in oklch, var(--primary) 10%, transparent), transparent 48%), radial-gradient(circle at 8% 10%, color-mix(in oklch, var(--success) 14%, transparent), transparent 28%), repeating-linear-gradient(90deg, transparent 0 18px, color-mix(in oklch, var(--border) 45%, transparent) 18px 19px)",
};

const holidaysBackground = {
  backgroundImage:
    "linear-gradient(135deg, color-mix(in oklch, var(--accent) 12%, transparent), transparent 52%), radial-gradient(circle at 94% 20%, color-mix(in oklch, var(--primary) 12%, transparent), transparent 24%), repeating-linear-gradient(45deg, transparent 0 18px, color-mix(in oklch, var(--accent) 10%, transparent) 18px 19px)",
};

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function downloadBlob(content: string, type: string, filename: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CalendarPage() {
  const qc = useQueryClient();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d; });

  const monthStart = useMemo(() => { const d = new Date(cursor); d.setDate(1); return d; }, [cursor]);
  const monthEnd = useMemo(() => { const d = new Date(cursor); d.setMonth(d.getMonth() + 1, 0); return d; }, [cursor]);

  const { data: holidays } = useQuery({
    queryKey: ["holidays", iso(monthStart), iso(monthEnd)],
    queryFn: async (): Promise<Holiday[]> => {
      const { data, error } = await supabase
        .from("holidays")
        .select("id, name, holiday_date, type, notes")
        .gte("holiday_date", iso(monthStart))
        .lte("holiday_date", iso(monthEnd))
        .order("holiday_date");
      if (error) throw error;
      return (data ?? []) as Holiday[];
    },
  });

  const { data: events } = useQuery({
    queryKey: ["events-cal", iso(monthStart), iso(monthEnd)],
    queryFn: async (): Promise<Event[]> => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, event_date")
        .not("event_date", "is", null)
        .gte("event_date", iso(monthStart))
        .lte("event_date", iso(monthEnd));
      if (error) throw error;
      return data ?? [];
    },
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("holidays").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["holidays"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  // Build grid
  const startDow = monthStart.getDay();
  const totalDays = monthEnd.getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= totalDays; d++) cells.push(new Date(cursor.getFullYear(), cursor.getMonth(), d));
  while (cells.length % 7 !== 0) cells.push(null);

  const reportDays = useMemo(() => {
    const days: string[] = [];
    for (let d = 1; d <= totalDays; d++) {
      days.push(iso(new Date(cursor.getFullYear(), cursor.getMonth(), d)));
    }
    return days;
  }, [cursor, totalDays]);

  const { data: attendanceReport, isLoading: reportLoading } = useQuery({
    queryKey: ["attendance-report", iso(monthStart), iso(monthEnd)],
    queryFn: async (): Promise<AttendanceReportRow[]> => {
      const { data: workers, error: we } = await supabase
        .from("workers")
        .select("id, name, employee_id, active")
        .order("name");
      if (we) throw we;

      const ids = (workers ?? []).map((w) => w.id);
      const { data: logs, error: le } = await supabase
        .from("attendance_logs")
        .select("worker_id, log_date, status")
        .gte("log_date", iso(monthStart))
        .lte("log_date", iso(monthEnd))
        .in("worker_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
      if (le) throw le;

      return (workers ?? []).map((w) => {
        const daily: Record<string, Status> = {};
        reportDays.forEach((day) => { daily[day] = "unmarked"; });
        (logs ?? [])
          .filter((l) => l.worker_id === w.id)
          .forEach((l) => { daily[l.log_date] = l.status as Status; });
        const counts = Object.values(daily).reduce(
          (acc, status) => {
            acc[status] += 1;
            return acc;
          },
          { present: 0, half_day: 0, absent: 0, unmarked: 0 } as Record<Status, number>
        );
        return {
          id: w.id,
          name: w.name,
          employee_id: w.employee_id,
          active: w.active,
          present: counts.present,
          half_day: counts.half_day,
          absent: counts.absent,
          unmarked: counts.unmarked,
          daily,
        };
      });
    },
  });

  const todayStr = iso(new Date());
  const monthLabel = cursor.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const goPrev = () => { const d = new Date(cursor); d.setMonth(d.getMonth() - 1); setCursor(d); };
  const goNext = () => { const d = new Date(cursor); d.setMonth(d.getMonth() + 1); setCursor(d); };
  const goToday = () => { const d = new Date(); d.setDate(1); setCursor(d); };

  const sortedHolidays = (holidays ?? []).slice().sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));
  const reportTotals = (attendanceReport ?? []).reduce(
    (acc, r) => {
      acc.present += r.present;
      acc.half_day += r.half_day;
      acc.absent += r.absent;
      acc.unmarked += r.unmarked;
      return acc;
    },
    { present: 0, half_day: 0, absent: 0, unmarked: 0 } as Record<Status, number>
  );

  const exportExcel = () => {
    if (!attendanceReport?.length) {
      toast.error("No attendance data to export.");
      return;
    }
    const statusLabel: Record<Status, string> = {
      present: "Present",
      half_day: "Half day",
      absent: "Absent",
      unmarked: "Unmarked",
    };
    const header = [
      "Worker",
      "Employee ID",
      "Active",
      "Present",
      "Half day",
      "Absent",
      "Unmarked",
      ...reportDays.map((day) => new Date(day).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })),
    ];
    const rows = attendanceReport.map((r) => [
      r.name,
      r.employee_id ?? "",
      r.active ? "Yes" : "No",
      r.present,
      r.half_day,
      r.absent,
      r.unmarked,
      ...reportDays.map((day) => statusLabel[r.daily[day] ?? "unmarked"]),
    ]);
    const table = [header, ...rows]
      .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
      .join("");
    const html = `<!doctype html><html><head><meta charset="utf-8" /></head><body><h2>Attendance Report - ${escapeHtml(monthLabel)}</h2><table border="1">${table}</table></body></html>`;
    downloadBlob(html, "application/vnd.ms-excel;charset=utf-8", `attendance-${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}.xls`);
    toast.success("Excel report downloaded");
  };

  const exportPdf = () => {
    if (!attendanceReport?.length) {
      toast.error("No attendance data to export.");
      return;
    }
    const rows = attendanceReport.map((r) => `
      <tr>
        <td>${escapeHtml(r.name)}${r.employee_id ? `<br><small>${escapeHtml(r.employee_id)}</small>` : ""}</td>
        <td>${r.present}</td>
        <td>${r.half_day}</td>
        <td>${r.absent}</td>
        <td>${r.unmarked}</td>
      </tr>
    `).join("");
    const popup = window.open("", "_blank");
    if (!popup) {
      toast.error("Allow pop-ups to create the PDF report.");
      return;
    }
    popup.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Attendance Report - ${escapeHtml(monthLabel)}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #17212b; padding: 28px; }
            h1 { margin: 0 0 4px; font-size: 24px; }
            p { margin: 0 0 20px; color: #5f6b78; }
            .summary { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
            .box { border: 1px solid #d9dee5; border-radius: 8px; padding: 10px; }
            .box span { display: block; color: #5f6b78; font-size: 11px; text-transform: uppercase; }
            .box strong { font-size: 22px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #d9dee5; padding: 8px; text-align: right; }
            th:first-child, td:first-child { text-align: left; }
            th { background: #f3f6f8; text-transform: uppercase; font-size: 10px; letter-spacing: .06em; }
            small { color: #66717f; }
            @media print { button { display: none; } body { padding: 0; } }
          </style>
        </head>
        <body>
          <h1>Attendance Report</h1>
          <p>${escapeHtml(monthLabel)} - generated ${escapeHtml(new Date().toLocaleDateString("en-IN"))}</p>
          <div class="summary">
            <div class="box"><span>Present</span><strong>${reportTotals.present}</strong></div>
            <div class="box"><span>Half day</span><strong>${reportTotals.half_day}</strong></div>
            <div class="box"><span>Absent</span><strong>${reportTotals.absent}</strong></div>
            <div class="box"><span>Unmarked</span><strong>${reportTotals.unmarked}</strong></div>
          </div>
          <table>
            <thead><tr><th>Worker</th><th>Present</th><th>Half day</th><th>Absent</th><th>Unmarked</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <script>window.onload = () => { window.print(); };</script>
        </body>
      </html>
    `);
    popup.document.close();
  };

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={heroBackground}
        className="relative overflow-hidden rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm flex items-start justify-between gap-3 flex-wrap"
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-lg bg-primary text-primary-foreground grid place-items-center shadow-sm">
            <CalendarCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-accent-foreground" /> Holidays & events
            </div>
            <h1 className="text-3xl font-bold mt-1">Calendar</h1>
          </div>
        </div>
        <AddHolidayDialog />
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
      <Card className="overflow-hidden border-primary/15 shadow-sm">
        <CardContent className="p-4 md:p-6">
          <div style={calendarBackground} className="-m-4 mb-4 md:-m-6 md:mb-5 p-4 md:p-6 border-b">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button size="icon" variant="ghost" onClick={goPrev}><ChevronLeft className="h-4 w-4" /></Button>
              <Button size="sm" variant="outline" onClick={goToday}><CalendarDays className="h-4 w-4" /> Today</Button>
              <Button size="icon" variant="ghost" onClick={goNext}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <motion.div
              key={monthLabel}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              className="text-xl md:text-2xl font-bold font-display"
            >
              {monthLabel}
            </motion.div>
            <div className="flex flex-wrap justify-end gap-2 text-xs">
              <Legend icon={Landmark} color="bg-primary/15 text-primary border-primary/30" label="Gov" />
              <Legend icon={Building2} color="bg-accent/15 text-accent-foreground border-accent/40" label="Pvt" />
              <Legend icon={Megaphone} color="bg-success/15 text-success border-success/30" label="Event" />
            </div>
          </div>
          </div>

          <div className="grid grid-cols-7 text-[11px] uppercase tracking-wider text-muted-foreground mb-2 rounded-lg bg-muted/50 border">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="px-2 py-1 text-center font-semibold">{d}</div>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={monthLabel}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-7 gap-1.5"
            >
              {cells.map((d, i) => {
                if (!d) return <div key={i} className="aspect-square" />;
                const ds = iso(d);
                const dayHol = (holidays ?? []).filter((h) => h.holiday_date === ds);
                const dayEv = (events ?? []).filter((e) => e.event_date === ds);
                const isToday = ds === todayStr;
                const isSunday = d.getDay() === 0;
                return (
                  <motion.div
                    key={ds}
                    whileHover={{ scale: 1.03 }}
                    transition={{ type: "spring", stiffness: 320, damping: 24 }}
                    className={`aspect-square rounded-lg border p-1.5 flex flex-col gap-0.5 overflow-hidden text-xs shadow-[0_1px_0_rgba(0,0,0,0.03)] ${
                      isToday ? "border-primary border-2 bg-primary/10 ring-2 ring-primary/10" : "border-border bg-card/90"
                    }`}
                  >
                    <div className={`text-right font-semibold ${isSunday ? "text-destructive" : ""}`}>
                      {d.getDate()}
                    </div>
                    <div className="flex-1 space-y-0.5 overflow-hidden">
                      {dayHol.slice(0, 2).map((h) => (
                        <div
                          key={h.id}
                          title={h.name}
                          className={`truncate px-1 py-0.5 rounded text-[10px] font-medium ${
                            h.type === "gov"
                              ? "bg-primary/15 text-primary border border-primary/20"
                              : "bg-accent/20 text-accent-foreground border border-accent/30"
                          }`}
                        >
                          {h.name}
                        </div>
                      ))}
                      {dayEv.slice(0, 1).map((e) => (
                        <div key={e.id} title={e.title}
                          className="truncate px-1 py-0.5 rounded text-[10px] font-medium bg-success/15 text-success">
                          📣 {e.title}
                        </div>
                      ))}
                      {dayHol.length + dayEv.length > 3 && (
                        <div className="text-[10px] text-muted-foreground">+{dayHol.length + dayEv.length - 3} more</div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </CardContent>
      </Card>
      </motion.div>

      <section style={reportBackground} className="space-y-3 rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-lg font-bold font-display flex items-center gap-2">
            <span className="h-9 w-9 rounded-lg bg-primary/15 text-primary grid place-items-center">
              <ClipboardCheck className="h-5 w-5" />
            </span>
            Attendance report
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportPdf} disabled={reportLoading || !attendanceReport?.length}>
              <FileText className="h-4 w-4" /> PDF
            </Button>
            <Button variant="outline" onClick={exportExcel} disabled={reportLoading || !attendanceReport?.length}>
              <FileSpreadsheet className="h-4 w-4" /> Excel
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <ReportStat icon={BadgeCheck} label="Present" value={reportTotals.present} tone="success" delay={0} />
          <ReportStat icon={CircleDot} label="Half day" value={reportTotals.half_day} tone="warning" delay={0.04} />
          <ReportStat icon={XCircle} label="Absent" value={reportTotals.absent} tone="destructive" delay={0.08} />
          <ReportStat icon={Clock3} label="Unmarked" value={reportTotals.unmarked} tone="muted" delay={0.12} />
        </div>
      </section>

      <section style={holidaysBackground} className="rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm">
        <h2 className="text-lg font-bold font-display mb-3 flex items-center gap-2">
          <span className="h-9 w-9 rounded-lg bg-accent/25 text-accent-foreground grid place-items-center">
            <PartyPopper className="h-5 w-5" />
          </span>
          Holidays this month
        </h2>
        {sortedHolidays.length === 0 ? (
          <Card className="border-dashed bg-card/80"><CardContent className="py-8 text-center text-sm text-muted-foreground">
            <CalendarDays className="h-9 w-9 mx-auto mb-2 text-muted-foreground" />
            <div>No holidays added for {monthLabel}.</div>
          </CardContent></Card>
        ) : (
          <div className="space-y-2">
            {sortedHolidays.map((h, i) => (
              <motion.div key={h.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.04 }}
              >
                <Card className="overflow-hidden bg-card/90 transition-shadow hover:shadow-md">
                  <CardContent className="p-3 flex items-center gap-3">
                    <div className={`h-10 w-10 rounded-lg grid place-items-center shadow-sm ${
                      h.type === "gov" ? "bg-primary/15 text-primary" : "bg-accent/20 text-accent-foreground"
                    }`}>
                      {h.type === "gov" ? <Landmark className="h-5 w-5" /> : <Building2 className="h-5 w-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{h.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(h.holiday_date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
                        {h.notes ? ` · ${h.notes}` : ""}
                      </div>
                    </div>
                    <Badge variant="outline" className={
                      h.type === "gov" ? "border-primary/40 text-primary" : "border-accent/50 text-accent-foreground"
                    }>{h.type === "gov" ? "Government" : "Private"}</Badge>
                    <Button size="icon" variant="ghost" onClick={() => {
                      if (confirm(`Remove ${h.name}?`)) del.mutate(h.id);
                    }}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Legend({ icon: Icon, color, label }: { icon: typeof Landmark; color: string; label: string }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${color}`}>
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

function ReportStat({
  icon: Icon,
  label,
  value,
  tone,
  delay,
}: {
  icon: typeof BadgeCheck;
  label: string;
  value: number;
  tone: "success" | "warning" | "destructive" | "muted";
  delay: number;
}) {
  const toneClass = {
    success: "text-success bg-success/10",
    warning: "text-warning-foreground bg-warning/20",
    destructive: "text-destructive bg-destructive/10",
    muted: "text-muted-foreground bg-muted",
  }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
      <Card className="bg-card/90 shadow-sm transition-transform hover:-translate-y-0.5 hover:shadow-md">
        <CardHeader className="pb-2 px-3 md:px-4">
          <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <span className={`h-8 w-8 rounded-lg grid place-items-center shadow-sm ${toneClass}`}>
              <Icon className="h-4 w-4" />
            </span>
            {label}
          </CardTitle>
        </CardHeader>
        <CardContent className="px-3 md:px-4">
          <div className="text-2xl md:text-3xl font-bold font-display tabular-nums">{value}</div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function AddHolidayDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [type, setType] = useState<"gov" | "pvt">("gov");
  const [notes, setNotes] = useState("");

  const add = useMutation({
    mutationFn: async () => {
      if (!name.trim() || !date) throw new Error("Name and date are required");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("holidays").insert({
        name: name.trim(), holiday_date: date, type, notes: notes.trim() || null,
        created_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Holiday added");
      setName(""); setDate(""); setNotes(""); setType("gov"); setOpen(false);
      qc.invalidateQueries({ queryKey: ["holidays"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="shadow-sm"><Plus className="h-4 w-4" /> Add holiday</Button>
      </DialogTrigger>
      <DialogContent className="overflow-hidden">
        <div style={heroBackground} className="-mx-6 -mt-6 mb-2 border-b px-6 py-5">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="h-9 w-9 rounded-lg bg-primary/15 text-primary grid place-items-center">
              <CalendarDays className="h-5 w-5" />
            </span>
            Add a holiday
          </DialogTitle>
          <DialogDescription className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" /> Mark a government or private (factory) holiday.
          </DialogDescription>
        </DialogHeader>
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="hol-name">Name</Label>
            <Input id="hol-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Republic Day" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="hol-date">Date</Label>
              <Input id="hol-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as "gov" | "pvt")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gov">Government</SelectItem>
                  <SelectItem value="pvt">Private / factory</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="hol-notes">Notes (optional)</Label>
            <Input id="hol-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => add.mutate()} disabled={add.isPending}>
            {add.isPending ? "Adding…" : "Add holiday"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
