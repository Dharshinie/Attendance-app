import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Building2, Plus, Trash2, Settings2 } from "lucide-react";
import { toast } from "sonner";

export type Site = {
  id: string;
  name: string;
  address: string | null;
  color: string;
};

const LS_KEY = "shramik:current_site";
const ALL = "__all__";

type Ctx = {
  sites: Site[];
  currentSiteId: string | null; // null = All sites
  setCurrentSiteId: (id: string | null) => void;
  isLoading: boolean;
};

const SiteContext = createContext<Ctx | null>(null);

export function SiteProvider({ children }: { children: ReactNode }) {
  const [currentSiteId, setCurrentSiteIdState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const v = localStorage.getItem(LS_KEY);
    return v && v !== ALL ? v : null;
  });

  const { data, isLoading } = useQuery({
    queryKey: ["sites"],
    queryFn: async (): Promise<Site[]> => {
      const { data, error } = await supabase
        .from("sites")
        .select("id, name, address, color")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const setCurrentSiteId = (id: string | null) => {
    setCurrentSiteIdState(id);
    if (typeof window !== "undefined") {
      localStorage.setItem(LS_KEY, id ?? ALL);
    }
  };

  // If selected site is removed, fall back to All
  useEffect(() => {
    if (!data) return;
    if (currentSiteId && !data.some((s) => s.id === currentSiteId)) {
      setCurrentSiteId(null);
    }
  }, [data, currentSiteId]);

  const value = useMemo<Ctx>(
    () => ({ sites: data ?? [], currentSiteId, setCurrentSiteId, isLoading }),
    [data, currentSiteId, isLoading]
  );

  return <SiteContext.Provider value={value}>{children}</SiteContext.Provider>;
}

export function useSite() {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error("useSite must be used within SiteProvider");
  return ctx;
}

export function SiteSwitcher() {
  const { sites, currentSiteId, setCurrentSiteId } = useSite();
  const current = sites.find((s) => s.id === currentSiteId);

  return (
    <div className="flex items-center gap-1.5">
      <div
        className="h-7 w-7 rounded-md grid place-items-center border"
        style={{ backgroundColor: (current?.color ?? "#64748b") + "22", borderColor: (current?.color ?? "#64748b") + "55" }}
      >
        <Building2 className="h-3.5 w-3.5" style={{ color: current?.color ?? "#64748b" }} />
      </div>
      <Select
        value={currentSiteId ?? ALL}
        onValueChange={(v) => setCurrentSiteId(v === ALL ? null : v)}
      >
        <SelectTrigger className="h-9 min-w-[160px] max-w-[220px]">
          <SelectValue placeholder="All sites" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All sites</SelectItem>
          {sites.map((s) => (
            <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <ManageSitesDialog />
    </div>
  );
}

function ManageSitesDialog() {
  const qc = useQueryClient();
  const { sites } = useSite();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [color, setColor] = useState("#0f766e");

  const add = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Site name required.");
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from("sites").insert({
        name: name.trim(),
        address: address.trim() || null,
        color,
        created_by: u.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Site added");
      setName(""); setAddress(""); setColor("#0f766e");
      qc.invalidateQueries({ queryKey: ["sites"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("sites").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Site removed");
      qc.invalidateQueries({ queryKey: ["sites"] });
      qc.invalidateQueries({ queryKey: ["workers"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9" title="Manage sites">
          <Settings2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage sites</DialogTitle>
          <DialogDescription>
            Sites are shop locations or manufacturing floors. Workers are assigned to a site.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => { e.preventDefault(); add.mutate(); }}
          className="space-y-3 border-b pb-4"
        >
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="site-name">Name</Label>
              <Input id="site-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mumbai Floor 1" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="site-color">Color</Label>
              <input
                id="site-color"
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-10 w-14 rounded-md border border-input bg-background cursor-pointer"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="site-addr">Address (optional)</Label>
            <Input id="site-addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Andheri East, Mumbai" />
          </div>
          <Button type="submit" disabled={add.isPending} size="sm">
            <Plus className="h-4 w-4" /> {add.isPending ? "Adding…" : "Add site"}
          </Button>
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto">
          {sites.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No sites yet.</p>
          ) : sites.map((s) => (
            <div key={s.id} className="flex items-center gap-3 p-2 rounded-md border">
              <div className="h-7 w-7 rounded-md" style={{ backgroundColor: s.color }} />
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{s.name}</div>
                {s.address && <div className="text-xs text-muted-foreground truncate">{s.address}</div>}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (confirm(`Remove ${s.name}? Workers will be unassigned (kept).`)) remove.mutate(s.id);
                }}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
