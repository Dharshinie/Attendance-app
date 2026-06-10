import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Heart, ThumbsUp, Plus, Megaphone, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";

type EventRow = {
  id: string;
  title: string;
  description: string | null;
  event_date: string | null;
  created_at: string;
  created_by: string;
};
type ReactRow = { event_id: string; user_id: string; reaction: "like" | "heart" };

export function EventsFeed() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [date, setDate] = useState("");

  const { data: me } = useQuery({
    queryKey: ["auth-user"],
    queryFn: async () => (await supabase.auth.getUser()).data.user,
  });

  const { data: events } = useQuery({
    queryKey: ["events"],
    queryFn: async (): Promise<EventRow[]> => {
      const { data, error } = await supabase
        .from("events")
        .select("id, title, description, event_date, created_at, created_by")
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: reactions } = useQuery({
    queryKey: ["event-reactions"],
    queryFn: async (): Promise<ReactRow[]> => {
      const { data, error } = await supabase
        .from("event_reactions")
        .select("event_id, user_id, reaction");
      if (error) throw error;
      return (data ?? []) as ReactRow[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("Title is required");
      if (!me) throw new Error("Not signed in");
      const { error } = await supabase.from("events").insert({
        title: title.trim(),
        description: desc.trim() || null,
        event_date: date || null,
        created_by: me.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Event posted");
      setTitle(""); setDesc(""); setDate(""); setOpen(false);
      qc.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("events").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["events"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleReact = useMutation({
    mutationFn: async ({ event_id, reaction }: { event_id: string; reaction: "like" | "heart" }) => {
      if (!me) throw new Error("Not signed in");
      const exists = (reactions ?? []).some(
        (r) => r.event_id === event_id && r.user_id === me.id && r.reaction === reaction
      );
      if (exists) {
        const { error } = await supabase
          .from("event_reactions")
          .delete()
          .eq("event_id", event_id)
          .eq("user_id", me.id)
          .eq("reaction", reaction);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("event_reactions")
          .insert({ event_id, user_id: me.id, reaction });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["event-reactions"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const reactionCounts = (eventId: string) => {
    const list = (reactions ?? []).filter((r) => r.event_id === eventId);
    return {
      likes: list.filter((r) => r.reaction === "like").length,
      hearts: list.filter((r) => r.reaction === "heart").length,
      mineLike: !!me && list.some((r) => r.user_id === me.id && r.reaction === "like"),
      mineHeart: !!me && list.some((r) => r.user_id === me.id && r.reaction === "heart"),
    };
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold font-display flex items-center gap-2">
          <Megaphone className="h-5 w-5 text-accent" /> Team announcements
        </h2>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="shadow-sm"><Plus className="h-4 w-4" /> Post</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>Post an announcement</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="evt-title">Title</Label>
                <Input id="evt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Diwali bonus 🎉" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="evt-desc">Message (optional)</Label>
                <Textarea id="evt-desc" value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="evt-date">Event date (optional)</Label>
                <Input id="evt-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={() => create.mutate()} disabled={create.isPending}>
                {create.isPending ? "Posting…" : "Post"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {(events?.length ?? 0) === 0 ? (
        <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">
          No announcements yet. Post the first one above.
        </CardContent></Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          <AnimatePresence initial={false}>
            {events!.map((ev, i) => {
              const c = reactionCounts(ev.id);
              return (
                <motion.div
                  key={ev.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.25, delay: i * 0.04 }}
                >
                  <Card className="hover:shadow-md transition-shadow overflow-hidden">
                    <CardContent className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold leading-tight">{ev.title}</div>
                          {ev.event_date && (
                            <div className="text-[11px] uppercase tracking-wider text-accent font-medium mt-0.5">
                              {new Date(ev.event_date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            </div>
                          )}
                        </div>
                        {me?.id === ev.created_by && (
                          <Button size="icon" variant="ghost" className="h-7 w-7 -mr-1 -mt-1"
                            onClick={() => del.mutate(ev.id)}>
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        )}
                      </div>
                      {ev.description && (
                        <p className="text-sm text-muted-foreground whitespace-pre-wrap">{ev.description}</p>
                      )}
                      <div className="flex items-center gap-2 pt-1">
                        <ReactBtn
                          active={c.mineLike}
                          count={c.likes}
                          onClick={() => toggleReact.mutate({ event_id: ev.id, reaction: "like" })}
                          tone="primary"
                        >
                          <ThumbsUp className={`h-3.5 w-3.5 ${c.mineLike ? "fill-current" : ""}`} />
                        </ReactBtn>
                        <ReactBtn
                          active={c.mineHeart}
                          count={c.hearts}
                          onClick={() => toggleReact.mutate({ event_id: ev.id, reaction: "heart" })}
                          tone="destructive"
                        >
                          <Heart className={`h-3.5 w-3.5 ${c.mineHeart ? "fill-current" : ""}`} />
                        </ReactBtn>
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

function ReactBtn({
  active, count, onClick, children, tone,
}: {
  active: boolean; count: number; onClick: () => void; children: React.ReactNode;
  tone: "primary" | "destructive";
}) {
  const activeCls = tone === "primary"
    ? "bg-primary/10 text-primary border-primary/30"
    : "bg-destructive/10 text-destructive border-destructive/30";
  return (
    <motion.button
      whileTap={{ scale: 0.85 }}
      whileHover={{ y: -1 }}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
        active ? activeCls : "bg-secondary text-secondary-foreground border-border hover:bg-secondary/80"
      }`}
    >
      {children}
      <motion.span key={count} initial={{ scale: 1.4 }} animate={{ scale: 1 }} transition={{ duration: 0.2 }}>
        {count}
      </motion.span>
    </motion.button>
  );
}
