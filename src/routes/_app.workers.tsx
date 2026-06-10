import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { inr } from "@/lib/format";
import { useSite } from "@/lib/site-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Trash2, Upload, FileText, Download, Archive, ArchiveRestore, Search, Building2, ChevronDown, UserPlus, Users, FolderOpen } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/workers")({
  head: () => ({ meta: [{ title: "Workers — ShramikTrack" }] }),
  component: WorkersPage,
});

type Worker = {
  id: string;
  employee_id: string | null;
  name: string;
  phone: string | null;
  country_code: string;
  daily_wage: number;
  note: string | null;
  active: boolean;
  archived: boolean;
  archived_at: string | null;
  site_id: string | null;
};

type WorkerDoc = {
  id: string;
  worker_id: string;
  label: string;
  file_path: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_at: string;
};

const COUNTRY_CODES = [
  { code: "+91", label: "🇮🇳 +91 India" },
  { code: "+1", label: "🇺🇸 +1 USA/Canada" },
  { code: "+44", label: "🇬🇧 +44 UK" },
  { code: "+61", label: "🇦🇺 +61 Australia" },
  { code: "+971", label: "🇦🇪 +971 UAE" },
  { code: "+966", label: "🇸🇦 +966 Saudi Arabia" },
  { code: "+65", label: "🇸🇬 +65 Singapore" },
  { code: "+60", label: "🇲🇾 +60 Malaysia" },
  { code: "+977", label: "🇳🇵 +977 Nepal" },
  { code: "+880", label: "🇧🇩 +880 Bangladesh" },
  { code: "+94", label: "🇱🇰 +94 Sri Lanka" },
];

const UNASSIGNED = "__unassigned__";

const pageArt = {
  backgroundImage:
    "linear-gradient(120deg, color-mix(in oklch, var(--primary) 15%, transparent), transparent 45%), radial-gradient(circle at 88% 18%, color-mix(in oklch, var(--accent) 18%, transparent), transparent 28%), repeating-linear-gradient(135deg, color-mix(in oklch, var(--primary) 7%, transparent) 0 1px, transparent 1px 14px)",
};

const formArt = {
  backgroundImage:
    "linear-gradient(135deg, color-mix(in oklch, var(--card) 95%, transparent), color-mix(in oklch, var(--card) 85%, transparent)), repeating-linear-gradient(90deg, transparent 0 18px, color-mix(in oklch, var(--border) 55%, transparent) 18px 19px)",
};

function WorkersPage() {
  const qc = useQueryClient();
  const { sites, currentSiteId } = useSite();
  const [employeeId, setEmployeeId] = useState("");
  const [name, setName] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [wage, setWage] = useState("");
  const [note, setNote] = useState("");
  const [siteId, setSiteId] = useState<string>(UNASSIGNED);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"active" | "archived">("active");

  const { data, isLoading } = useQuery({
    queryKey: ["workers"],
    queryFn: async (): Promise<Worker[]> => {
      const { data, error } = await supabase
        .from("workers")
        .select("id, employee_id, name, phone, country_code, daily_wage, note, active, archived, archived_at, site_id")
        .order("archived", { ascending: true })
        .order("active", { ascending: false })
        .order("name");
      if (error) throw error;
      return (data ?? []).map((w) => ({ ...w, daily_wage: Number(w.daily_wage) }));
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const wageNum = parseFloat(wage);
      if (!name.trim() || !wageNum || wageNum <= 0) throw new Error("Name and a positive daily wage are required.");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("workers").insert({
        employee_id: employeeId.trim() || null,
        name: name.trim(),
        country_code: countryCode,
        phone: phone.trim() || null,
        daily_wage: wageNum,
        note: note.trim() || null,
        site_id: siteId === UNASSIGNED ? (currentSiteId ?? null) : siteId,
        created_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Worker added");
      setEmployeeId(""); setName(""); setPhone(""); setWage(""); setNote(""); setCountryCode("+91"); setSiteId(UNASSIGNED);
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("workers").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workers"] }),
  });

  const archive = useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      const { error } = await supabase.from("workers").update({
        archived,
        archived_at: archived ? new Date().toISOString() : null,
        active: archived ? false : true,
      }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_d, v) => {
      toast.success(v.archived ? "Worker archived" : "Worker restored");
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateField = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Worker> }) => {
      const { error } = await supabase.from("workers").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("workers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Worker deleted");
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((w) => {
      if (tab === "active" ? w.archived : !w.archived) return false;
      if (currentSiteId && w.site_id !== currentSiteId) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.employee_id ?? "").toLowerCase().includes(q) ||
        (w.phone ?? "").toLowerCase().includes(q)
      );
    });
  }, [data, search, tab, currentSiteId]);

  const siteName = (id: string | null) => sites.find((s) => s.id === id)?.name ?? "Unassigned";
  const siteColor = (id: string | null) => sites.find((s) => s.id === id)?.color ?? "#94a3b8";

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={pageArt}
        className="rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm flex items-end justify-between gap-3 flex-wrap"
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-lg bg-primary text-primary-foreground grid place-items-center shadow-sm">
            <Users className="h-6 w-6" />
          </div>
          <div>
          <h1 className="text-3xl font-bold">Workers</h1>
          <p className="text-muted-foreground text-sm">
            Master list across {sites.length || "all"} sites · add, archive, upload documents.
          </p>
          </div>
        </div>
        {currentSiteId && (
          <Badge variant="outline" className="gap-1.5">
            <Building2 className="h-3 w-3" /> Filtered: {siteName(currentSiteId)}
          </Badge>
        )}
      </motion.div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
      <Card className="overflow-hidden shadow-sm">
        <CardHeader style={formArt} className="border-b">
          <CardTitle className="flex items-center gap-2">
            <span className="h-9 w-9 rounded-lg bg-primary/15 text-primary grid place-items-center">
              <UserPlus className="h-5 w-5" />
            </span>
            Add a worker
          </CardTitle>
          <CardDescription>They'll appear in today's log immediately.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="emp-id">Employee ID (optional)</Label>
              <Input id="emp-id" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} placeholder="EMP-001" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ramesh Kumar" required />
            </div>
            <div className="space-y-1.5">
              <Label>Phone (optional)</Label>
              <div className="flex gap-2">
                <Select value={countryCode} onValueChange={setCountryCode}>
                  <SelectTrigger className="w-[130px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {COUNTRY_CODES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98xxxxxxxx" inputMode="tel" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wage">Daily wage (₹)</Label>
              <Input id="wage" type="number" min="1" step="1" value={wage} onChange={(e) => setWage(e.target.value)} placeholder="600" required />
            </div>
            <div className="space-y-1.5">
              <Label>Site</Label>
              <Select value={siteId} onValueChange={setSiteId}>
                <SelectTrigger><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>
                    {currentSiteId ? `Current: ${siteName(currentSiteId)}` : "Unassigned"}
                  </SelectItem>
                  {sites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="note">Wage note (optional)</Label>
              <Textarea
                id="note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. ₹50 increment from June, or ₹100/day deduction for tool damage"
                rows={2}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={add.isPending}>{add.isPending ? "Adding…" : "Add worker"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      </motion.div>

      <Card className="overflow-hidden shadow-sm">
        <CardHeader className="space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <CardTitle className="flex items-center gap-2">
              <span className="h-9 w-9 rounded-lg bg-accent/20 text-accent-foreground grid place-items-center">
                <FolderOpen className="h-5 w-5" />
              </span>
              Master list
            </CardTitle>
            <Tabs value={tab} onValueChange={(v) => setTab(v as "active" | "archived")}>
              <TabsList>
                <TabsTrigger value="active">Active</TabsTrigger>
                <TabsTrigger value="archived">Archived</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, employee ID, or phone…"
              className="pl-9"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={tab}>
            <TabsContent value={tab} className="space-y-3 mt-0">
              {isLoading ? (
                <div className="text-muted-foreground">Loading…</div>
              ) : filtered.length === 0 ? (
                <div className="text-muted-foreground text-sm text-center py-8">
                  No {tab} workers{currentSiteId ? ` at ${siteName(currentSiteId)}` : ""}.
                </div>
              ) : filtered.map((w, i) => (
                <motion.div key={w.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.025 }}>
                <WorkerRow
                  worker={w}
                  sites={sites}
                  siteColor={siteColor(w.site_id)}
                  onToggleActive={(active) => toggleActive.mutate({ id: w.id, active })}
                  onSaveField={(patch) => updateField.mutate({ id: w.id, patch })}
                  onArchive={() => archive.mutate({ id: w.id, archived: true })}
                  onRestore={() => archive.mutate({ id: w.id, archived: false })}
                  onRemove={() => {
                    if (confirm(`Permanently delete ${w.name}? This removes attendance, advances, and documents.`)) remove.mutate(w.id);
                  }}
                />
                </motion.div>
              ))}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function WorkerRow({
  worker, sites, siteColor,
  onToggleActive, onSaveField, onArchive, onRestore, onRemove,
}: {
  worker: Worker;
  sites: { id: string; name: string; color: string }[];
  siteColor: string;
  onToggleActive: (active: boolean) => void;
  onSaveField: (patch: Partial<Worker>) => void;
  onArchive: () => void;
  onRestore: () => void;
  onRemove: () => void;
}) {
  const [noteDraft, setNoteDraft] = useState(worker.note ?? "");
  const [open, setOpen] = useState(false);
  const noteDirty = (noteDraft ?? "") !== (worker.note ?? "");

  return (
    <div className="group rounded-lg border bg-card/90 shadow-sm transition-all hover:bg-muted/30 hover:shadow-md">
      {/* Summary row */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 text-left"
      >
        <span
          className="h-9 w-9 rounded-lg shrink-0 shadow-sm border grid place-items-center"
          style={{ backgroundColor: siteColor }}
          aria-hidden
        >
          <Building2 className="h-4 w-4 text-white drop-shadow" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-medium truncate">{worker.name}</span>
            {worker.employee_id && (
              <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                {worker.employee_id}
              </span>
            )}
            {worker.archived && (
              <Badge variant="outline" className="text-[10px] h-4 px-1 shrink-0">Archived</Badge>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate mt-0.5">
            {inr(worker.daily_wage)}/day
            {worker.phone ? ` · ${worker.country_code} ${worker.phone}` : ""}
          </div>
        </div>
        {!worker.archived && (
          <div
            className="flex items-center shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <Switch
              id={`a-${worker.id}`}
              checked={worker.active}
              onCheckedChange={onToggleActive}
            />
          </div>
        )}
        <ChevronDown
          className={`h-4 w-4 text-muted-foreground shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Expanded details */}
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-3 border-t">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 sm:items-end pt-3">
            <div className="space-y-1">
              <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Site</Label>
              <Select
                value={worker.site_id ?? UNASSIGNED}
                onValueChange={(v) => onSaveField({ site_id: v === UNASSIGNED ? null : v })}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                  {sites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex gap-2">
              {worker.archived ? (
                <>
                  <Button variant="outline" size="sm" onClick={onRestore} className="flex-1 sm:flex-none">
                    <ArchiveRestore className="h-4 w-4" /> Restore
                  </Button>
                  <Button variant="ghost" size="icon" onClick={onRemove}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </>
              ) : (
                <Button variant="ghost" size="sm" onClick={onArchive} className="flex-1 sm:flex-none text-muted-foreground">
                  <Archive className="h-4 w-4" /> Archive
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`n-${worker.id}`} className="text-[10px] uppercase tracking-wide text-muted-foreground">
              Wage note
            </Label>
            <div className="flex gap-2 items-start">
              <Textarea
                id={`n-${worker.id}`}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add a note about wage changes…"
                rows={2}
                className="flex-1 text-sm"
              />
              {noteDirty && (
                <Button size="sm" onClick={() => onSaveField({ note: noteDraft.trim() || null })}>Save</Button>
              )}
            </div>
          </div>

          <DocumentsPanel workerId={worker.id} />
        </div>
      )}
    </div>
  );
}

function DocumentsPanel({ workerId }: { workerId: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [label, setLabel] = useState("");

  const { data: docs, isLoading } = useQuery({
    queryKey: ["worker_documents", workerId],
    queryFn: async (): Promise<WorkerDoc[]> => {
      const { data, error } = await supabase
        .from("worker_documents")
        .select("id, worker_id, label, file_path, mime_type, size_bytes, uploaded_at")
        .eq("worker_id", workerId)
        .order("uploaded_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const docLabel = label.trim() || file.name;
      const ext = file.name.includes(".") ? file.name.split(".").pop() : "";
      const path = `${workerId}/${crypto.randomUUID()}${ext ? "." + ext : ""}`;
      const { error: upErr } = await supabase.storage
        .from("worker-documents")
        .upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (upErr) throw upErr;
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("worker_documents").insert({
        worker_id: workerId,
        label: docLabel,
        file_path: path,
        mime_type: file.type || null,
        size_bytes: file.size,
        uploaded_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Document uploaded");
      setLabel("");
      if (fileRef.current) fileRef.current.value = "";
      qc.invalidateQueries({ queryKey: ["worker_documents", workerId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const open = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("worker-documents")
      .createSignedUrl(path, 60 * 10);
    if (error || !data) {
      toast.error(error?.message ?? "Could not generate link");
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const del = useMutation({
    mutationFn: async (doc: WorkerDoc) => {
      await supabase.storage.from("worker-documents").remove([doc.file_path]);
      const { error } = await supabase.from("worker_documents").delete().eq("id", doc.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Document removed");
      qc.invalidateQueries({ queryKey: ["worker_documents", workerId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-2 pt-2 border-t">
      <div className="flex items-center justify-between">
        <Label className="text-xs text-muted-foreground flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5" /> Documents
        </Label>
        <span className="text-[10px] text-muted-foreground">{docs?.length ?? 0} on file</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label e.g. Aadhaar, Contract"
          className="h-9 flex-1 min-w-[160px]"
        />
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload.mutate(f);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileRef.current?.click()}
          disabled={upload.isPending}
        >
          <Upload className="h-4 w-4" /> {upload.isPending ? "Uploading…" : "Upload"}
        </Button>
      </div>

      {isLoading ? (
        <div className="text-xs text-muted-foreground">Loading documents…</div>
      ) : (docs?.length ?? 0) === 0 ? (
        <div className="text-xs text-muted-foreground italic">No documents yet.</div>
      ) : (
        <ul className="space-y-1">
          {docs!.map((d) => (
            <li key={d.id} className="flex items-center gap-2 text-sm p-2 rounded-md bg-muted/50 border transition-colors hover:bg-muted">
              <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="truncate">{d.label}</div>
                <div className="text-[10px] text-muted-foreground">
                  {d.mime_type ?? "file"} · {formatSize(d.size_bytes)} · {new Date(d.uploaded_at).toLocaleDateString()}
                </div>
              </div>
              <Button variant="ghost" size="icon" onClick={() => open(d.file_path)} title="Open">
                <Download className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => { if (confirm(`Remove "${d.label}"?`)) del.mutate(d); }}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function formatSize(b: number | null): string {
  if (!b) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}
