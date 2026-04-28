import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { AppHeader } from "@/components/AppHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MEAL_ORDER, MEALS, computeVotingState, formatTimeRange, todayISO, type MealType } from "@/lib/meal-schedule";
import { Users, CheckCircle2, XCircle, ShieldCheck, Unlock, Lock } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin — Food Manager" },
      { name: "description", content: "Admin dashboard: see vote totals, override voting windows, manage students." },
    ],
  }),
  component: AdminPage,
});

type VoteRow = { user_id: string; meal_type: MealType; meal_date: string; will_eat: boolean };
type Profile = { id: string; roll_number: string; name: string; department: string; created_at: string };
type Override = { id: string; meal_type: MealType; meal_date: string; state: "open" | "closed" };

function AdminPage() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const [date, setDate] = useState(todayISO());
  const [votes, setVotes] = useState<VoteRow[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!loading) {
      if (!user) navigate({ to: "/" });
      else if (!isAdmin) navigate({ to: "/dashboard" });
    }
  }, [user, isAdmin, loading, navigate]);

  const load = async () => {
    const [{ data: v }, { data: p }, { data: o }] = await Promise.all([
      supabase.from("votes").select("user_id, meal_type, meal_date, will_eat").eq("meal_date", date),
      supabase.from("profiles").select("id, roll_number, name, department, created_at").order("created_at", { ascending: true }),
      supabase.from("meal_overrides").select("id, meal_type, meal_date, state").eq("meal_date", date),
    ]);
    setVotes((v ?? []) as VoteRow[]);
    setProfiles((p ?? []) as Profile[]);
    setOverrides((o ?? []) as Override[]);
  };
  useEffect(() => { if (isAdmin) void load(); /* eslint-disable-next-line */ }, [isAdmin, date]);

  const totals = useMemo(() => {
    return MEAL_ORDER.map(m => {
      const eat = votes.filter(v => v.meal_type === m && v.will_eat).length;
      const skip = votes.filter(v => v.meal_type === m && !v.will_eat).length;
      return { meal: m, eat, skip, total: eat + skip };
    });
  }, [votes]);

  const totalStudents = profiles.length;
  const totalVotes = votes.length;

  const setOverride = async (meal: MealType, state: "open" | "closed" | null) => {
    if (state === null) {
      const { error } = await supabase.from("meal_overrides").delete().eq("meal_type", meal).eq("meal_date", date);
      if (error) { toast.error(error.message); return; }
    } else {
      const { error } = await supabase.from("meal_overrides").upsert(
        { meal_type: meal, meal_date: date, state },
        { onConflict: "meal_type,meal_date" }
      );
      if (error) { toast.error(error.message); return; }
    }
    toast.success("Voting state updated");
    void load();
  };

  if (loading || !user || !isAdmin) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="max-w-6xl mx-auto px-5 py-8 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
              <ShieldCheck className="size-3.5" /> Admin control panel
            </div>
            <h1 className="text-3xl md:text-4xl font-bold mt-2">Mess overview</h1>
            <p className="text-muted-foreground">Live vote counts, voting controls and student roster.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-input bg-card px-3 py-1.5 text-sm shadow-soft focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </label>
        </header>

        {/* Summary cards */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Stat label="Registered students" value={totalStudents} icon={<Users className="size-5" />} />
          <Stat label="Votes today" value={totalVotes} icon={<CheckCircle2 className="size-5" />} />
          <Stat label="Eating across meals" value={totals.reduce((a, t) => a + t.eat, 0)} icon={<CheckCircle2 className="size-5 text-success" />} />
          <Stat label="Skipping across meals" value={totals.reduce((a, t) => a + t.skip, 0)} icon={<XCircle className="size-5 text-destructive" />} />
        </section>

        {/* Per-meal control */}
        <section>
          <h2 className="text-lg font-bold mb-3">Per-meal voting & controls</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {totals.map(({ meal, eat, skip, total }) => {
              const ovRow = overrides.find(o => o.meal_type === meal);
              const ovState = ovRow?.state ?? null;
              const status = computeVotingState(date, meal, ovState, now);
              const pctEat = total > 0 ? Math.round((eat / total) * 100) : 0;
              return (
                <Card key={meal} className="rounded-3xl p-5 shadow-soft border-border/60 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="text-2xl">{MEALS[meal].emoji}</div>
                      <div>
                        <div className="font-display font-bold">{MEALS[meal].label}</div>
                        <div className="text-xs text-muted-foreground">{formatTimeRange(meal)}</div>
                      </div>
                    </div>
                    <Badge className={`gap-1 rounded-full ${status.isOpen ? "bg-success/15 text-success border-success/20" : "bg-muted text-muted-foreground border-border"}`}>
                      {status.isOpen ? <Unlock className="size-3" /> : <Lock className="size-3" />}
                      {status.isOpen ? "Open" : "Closed"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <Stat2 label="Eating" value={eat} tone="success" />
                    <Stat2 label="Skipping" value={skip} tone="destructive" />
                    <Stat2 label="Total" value={total} />
                  </div>

                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-gradient-primary transition-all" style={{ width: `${pctEat}%` }} />
                  </div>
                  <div className="text-xs text-muted-foreground">{pctEat}% will eat</div>

                  <div className="border-t border-border/60 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Force open</span>
                      <Switch checked={ovState === "open"} onCheckedChange={(v) => setOverride(meal, v ? "open" : null)} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium">Force closed</span>
                      <Switch checked={ovState === "closed"} onCheckedChange={(v) => setOverride(meal, v ? "closed" : null)} />
                    </div>
                    {ovState && (
                      <Button variant="ghost" size="sm" className="w-full rounded-xl" onClick={() => setOverride(meal, null)}>
                        Clear override (use schedule)
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Students */}
        <section>
          <h2 className="text-lg font-bold mb-3">Registered students</h2>
          <Card className="rounded-3xl shadow-soft border-border/60 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Roll number</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profiles.length === 0 && (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No students yet.</TableCell></TableRow>
                )}
                {profiles.map(p => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-xs">{p.roll_number}</TableCell>
                    <TableCell className="font-medium">{p.name}</TableCell>
                    <TableCell className="text-muted-foreground">{p.department}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">{new Date(p.created_at).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>
      </main>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <Card className="rounded-3xl p-5 shadow-soft border-border/60">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">{label}</div>
          <div className="text-3xl font-bold mt-1">{value}</div>
        </div>
        <div className="size-11 grid place-items-center rounded-2xl bg-secondary text-foreground">{icon}</div>
      </div>
    </Card>
  );
}

function Stat2({ label, value, tone }: { label: string; value: number; tone?: "success" | "destructive" }) {
  const cls = tone === "success" ? "text-success" : tone === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <div className="rounded-2xl bg-muted/60 p-2.5">
      <div className={`text-xl font-bold ${cls}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">{label}</div>
    </div>
  );
}
