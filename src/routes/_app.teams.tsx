import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, Users2, Crown, UserPlus, X, Sparkles, Network, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from "@/components/ui/command";
import { Check } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/teams")({
  head: () => ({ meta: [{ title: "Teams — ShramikTrack" }] }),
  component: TeamsPage,
});

type Worker = { id: string; name: string; employee_id: string | null };
type Team = { id: string; name: string; tl_worker_id: string | null; site_id: string | null };
type Member = { id: string; team_id: string; worker_id: string };

const pageArt = {
  backgroundImage:
    "linear-gradient(120deg, color-mix(in oklch, var(--primary) 15%, transparent), transparent 45%), radial-gradient(circle at 88% 18%, color-mix(in oklch, var(--accent) 18%, transparent), transparent 28%), repeating-linear-gradient(135deg, color-mix(in oklch, var(--primary) 7%, transparent) 0 1px, transparent 1px 14px)",
};

const teamArt = {
  backgroundImage:
    "linear-gradient(135deg, color-mix(in oklch, var(--card) 94%, transparent), color-mix(in oklch, var(--card) 84%, transparent)), repeating-linear-gradient(90deg, transparent 0 18px, color-mix(in oklch, var(--border) 55%, transparent) 18px 19px)",
};

function TeamsPage() {
  const qc = useQueryClient();

  const { data: workers } = useQuery({
    queryKey: ["workers-mini"],
    queryFn: async (): Promise<Worker[]> => {
      const { data, error } = await supabase
        .from("workers")
        .select("id, name, employee_id")
        .eq("active", true).eq("archived", false)
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: teams } = useQuery({
    queryKey: ["teams"],
    queryFn: async (): Promise<Team[]> => {
      const { data, error } = await supabase
        .from("teams")
        .select("id, name, tl_worker_id, site_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: members } = useQuery({
    queryKey: ["team-members"],
    queryFn: async (): Promise<Member[]> => {
      const { data, error } = await supabase
        .from("team_members")
        .select("id, team_id, worker_id");
      if (error) throw error;
      return data ?? [];
    },
  });

  const delTeam = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("teams").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["teams"] });
      qc.invalidateQueries({ queryKey: ["team-members"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const workerMap = new Map((workers ?? []).map((w) => [w.id, w]));

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        style={pageArt}
        className="rounded-xl border bg-card/80 p-4 md:p-5 shadow-sm flex items-start justify-between gap-3 flex-wrap"
      >
        <div className="flex items-start gap-3">
          <div className="h-12 w-12 rounded-lg bg-primary text-primary-foreground grid place-items-center shadow-sm">
            <Network className="h-6 w-6" />
          </div>
          <div>
          <div className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5" /> Group workers
          </div>
          <h1 className="text-3xl font-bold mt-1">Teams</h1>
          </div>
        </div>
        <CreateTeamDialog workers={workers ?? []} />
      </motion.div>

      {(teams?.length ?? 0) === 0 ? (
        <Card className="border-dashed bg-card/80"><CardContent className="py-16 text-center space-y-2">
          <Users2 className="h-10 w-10 mx-auto text-muted-foreground" />
          <p className="font-medium">No teams yet</p>
          <p className="text-sm text-muted-foreground">Create your first team with a TL and members.</p>
        </CardContent></Card>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          <AnimatePresence initial={false}>
            {teams!.map((t, i) => {
              const teamMembers = (members ?? []).filter((m) => m.team_id === t.id);
              const tl = t.tl_worker_id ? workerMap.get(t.tl_worker_id) : null;
              return (
                <motion.div key={t.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.25, delay: i * 0.04 }}
                >
                  <Card className="overflow-hidden bg-card/90 shadow-sm transition-shadow hover:shadow-md">
                    <div style={teamArt} className="h-2 border-b" />
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-lg font-bold font-display truncate">{t.name}</div>
                          <div className="text-xs text-muted-foreground">{teamMembers.length} member{teamMembers.length !== 1 ? "s" : ""}</div>
                        </div>
                        <Button size="icon" variant="ghost"
                          onClick={() => { if (confirm(`Delete ${t.name}?`)) delTeam.mutate(t.id); }}>
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>

                      <div className="rounded-lg border bg-gradient-to-br from-warning/15 to-warning/5 p-3 flex items-center gap-3 shadow-sm">
                        <div className="h-9 w-9 rounded-full bg-warning/20 grid place-items-center">
                          <Crown className="h-4 w-4 text-warning-foreground" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">Team Lead</div>
                          <div className="font-semibold truncate">{tl?.name ?? <span className="text-muted-foreground italic">Not set</span>}</div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <div className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5" /> Members
                          </div>
                          <AddMemberPopover team={t} workers={workers ?? []} memberIds={teamMembers.map((m) => m.worker_id)} />
                        </div>
                        {teamMembers.length === 0 ? (
                          <div className="text-xs text-muted-foreground py-2">No members yet.</div>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            <AnimatePresence initial={false}>
                              {teamMembers.map((m) => {
                                const w = workerMap.get(m.worker_id);
                                if (!w) return null;
                                return (
                                  <MemberChip key={m.id} member={m} name={w.name} />
                                );
                              })}
                            </AnimatePresence>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function MemberChip({ member, name }: { member: Member; name: string }) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("team_members").delete().eq("id", member.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team-members"] }),
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.7 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.7 }}
    >
      <Badge variant="secondary" className="pl-2.5 pr-1 py-1 gap-1 text-xs">
        {name}
        <button onClick={() => remove.mutate()} className="ml-1 hover:bg-destructive/20 rounded p-0.5 cursor-pointer">
          <X className="h-3 w-3" />
        </button>
      </Badge>
    </motion.div>
  );
}

function AddMemberPopover({ team, workers, memberIds }: { team: Team; workers: Worker[]; memberIds: string[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const candidates = workers.filter((w) => !memberIds.includes(w.id) && w.id !== team.tl_worker_id);

  const toggle = (id: string) => {
    setPicks((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const add = useMutation({
    mutationFn: async () => {
      if (picks.size === 0) throw new Error("Pick at least one worker");
      const rows = Array.from(picks).map((worker_id) => ({ team_id: team.id, worker_id }));
      const { error } = await supabase.from("team_members").insert(rows);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["team-members"] });
      toast.success(`Added ${picks.size} member${picks.size !== 1 ? "s" : ""}`);
      setPicks(new Set()); setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setPicks(new Set()); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs"><UserPlus className="h-3 w-3" /> Add</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Add members to {team.name}</DialogTitle>
        </DialogHeader>
        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">No workers left to add.</p>
        ) : (
          <Command className="border rounded-md">
            <CommandInput placeholder={`Search ${candidates.length} workers by name or ID…`} />
            <CommandList className="max-h-72">
              <CommandEmpty>No workers found.</CommandEmpty>
              <CommandGroup>
                {candidates.map((w) => {
                  const checked = picks.has(w.id);
                  return (
                    <CommandItem
                      key={w.id}
                      value={`${w.name} ${w.employee_id ?? ""}`}
                      onSelect={() => toggle(w.id)}
                      className="cursor-pointer"
                    >
                      <div className={`h-4 w-4 rounded border grid place-items-center mr-2 ${checked ? "bg-primary border-primary" : "border-input"}`}>
                        {checked && <Check className="h-3 w-3 text-primary-foreground" />}
                      </div>
                      <span className="flex-1 truncate">{w.name}</span>
                      {w.employee_id && <span className="text-xs text-muted-foreground ml-2">{w.employee_id}</span>}
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <span className="text-xs text-muted-foreground mr-auto self-center">
            {picks.size} selected
          </span>
          <Button onClick={() => add.mutate()} disabled={picks.size === 0 || add.isPending}>
            {add.isPending ? "Adding…" : `Add ${picks.size || ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateTeamDialog({ workers }: { workers: Worker[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [tl, setTl] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Team name required");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("teams").insert({
        name: name.trim(),
        tl_worker_id: tl || null,
        created_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Team created");
      setName(""); setTl(""); setOpen(false);
      qc.invalidateQueries({ queryKey: ["teams"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><Plus className="h-4 w-4" /> New team</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Create a team</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="team-name">Team name</Label>
            <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Stitching · Line A" />
          </div>
          <div className="space-y-1.5">
            <Label>Team Lead (TL)</Label>
            <Command className="border rounded-md">
              <CommandInput placeholder={`Search ${workers.length} workers…`} />
              <CommandList className="max-h-56">
                <CommandEmpty>No workers found.</CommandEmpty>
                <CommandGroup>
                  {workers.map((w) => (
                    <CommandItem
                      key={w.id}
                      value={`${w.name} ${w.employee_id ?? ""}`}
                      onSelect={() => setTl(w.id === tl ? "" : w.id)}
                      className="cursor-pointer"
                    >
                      <div className={`h-4 w-4 rounded-full border grid place-items-center mr-2 ${tl === w.id ? "bg-primary border-primary" : "border-input"}`}>
                        {tl === w.id && <Check className="h-3 w-3 text-primary-foreground" />}
                      </div>
                      <span className="flex-1 truncate">{w.name}</span>
                      {w.employee_id && <span className="text-xs text-muted-foreground ml-2">{w.employee_id}</span>}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create team"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
