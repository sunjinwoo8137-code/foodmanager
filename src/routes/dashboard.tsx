import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { AppHeader } from "@/components/AppHeader";
import { MEAL_ORDER, MEALS, computeVotingState, formatTimeRange, todayISO, type MealType } from "@/lib/meal-schedule";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, X, Clock, Lock, Unlock, CalendarDays } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Food Manager" },
      { name: "description", content: "Vote your meals for the day and check what's coming up." },
    ],
  }),
  component: DashboardPage,
});

type Vote = { meal_type: MealType; meal_date: string; will_eat: boolean };
type Override = { meal_type: MealType; meal_date: string; state: "open" | "closed" };

function DashboardPage() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const [date] = useState(todayISO());
  const [votes, setVotes] = useState<Vote[]>([]);
  const [overrides, setOverrides] = useState<Override[]>([]);
  const [now, setNow] = useState(new Date());
  const [busyMeal, setBusyMeal] = useState<MealType | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/" });
  }, [user, loading, navigate]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const load = async () => {
    if (!user) return;
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowISO = todayISO(tomorrow);
    const [{ data: v }, { data: o }] = await Promise.all([
      supabase.from("votes").select("meal_type, meal_date, will_eat").eq("user_id", user.id).in("meal_date", [date, tomorrowISO]),
      supabase.from("meal_overrides").select("meal_type, meal_date, state").in("meal_date", [date, tomorrowISO]),
    ]);
    setVotes((v ?? []) as Vote[]);
    setOverrides((o ?? []) as Override[]);
  };
  useEffect(() => { void load(); /* eslint-disable-next-line */ }, [user, date]);

  const tomorrow = useMemo(() => { const d = new Date(); d.setDate(d.getDate() + 1); return todayISO(d); }, []);

  const cards = useMemo(() => {
    return MEAL_ORDER.flatMap((m) => [
      { meal: m, mealDate: date, label: "Today" },
      { meal: m, mealDate: tomorrow, label: "Tomorrow" },
    ]);
  }, [date, tomorrow]);

  const findVote = (m: MealType, d: string) => votes.find(v => v.meal_type === m && v.meal_date === d);
  const findOverride = (m: MealType, d: string) => overrides.find(o => o.meal_type === m && o.meal_date === d)?.state ?? null;

  const submitVote = async (meal: MealType, mealDate: string, willEat: boolean) => {
    if (!user) return;
    setBusyMeal(meal);
    const { error } = await supabase.from("votes").upsert(
      { user_id: user.id, meal_type: meal, meal_date: mealDate, will_eat: willEat },
      { onConflict: "user_id,meal_type,meal_date" }
    );
    setBusyMeal(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`${MEALS[meal].label} vote saved`);
    void load();
  };

  if (loading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;

  const todayVotes = votes.filter(v => v.meal_date === date);

  return (
    <div className="min-h-screen">
      <AppHeader />

      <main className="max-w-6xl mx-auto px-5 py-8 space-y-8">
        {/* Greeting + Today's status */}
        <section className="grid lg:grid-cols-[1fr_auto] gap-6 items-end">
          <div>
            <p className="text-sm text-muted-foreground inline-flex items-center gap-1.5"><CalendarDays className="size-4" /> {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
            <h1 className="text-3xl md:text-4xl font-bold mt-1">Hi {profile?.name?.split(" ")[0] ?? "there"} 👋</h1>
            <p className="text-muted-foreground mt-1">Tell the mess whether you'll eat today and tomorrow.</p>
          </div>
          <Card className="rounded-2xl p-4 shadow-soft border-border/60 min-w-[260px]">
            <div className="text-xs uppercase tracking-wider text-muted-foreground font-semibold">Today's status</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {MEAL_ORDER.map(m => {
                const v = todayVotes.find(x => x.meal_type === m);
                return (
                  <div key={m} className="text-center">
                    <div className="text-lg">{MEALS[m].emoji}</div>
                    <div className="text-[10px] uppercase tracking-wide text-muted-foreground mt-0.5">{MEALS[m].label.split(" ")[0]}</div>
                    <div className={`mt-1 text-xs font-semibold ${v ? (v.will_eat ? "text-success" : "text-destructive") : "text-muted-foreground"}`}>
                      {v ? (v.will_eat ? "Eating" : "Skip") : "—"}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </section>

        {/* Today section */}
        <DaySection title="Today" subtitle={new Date().toLocaleDateString(undefined, { weekday: "long" })} mealDate={date}>
          {MEAL_ORDER.map(m => (
            <MealCard
              key={`today-${m}`}
              meal={m}
              mealDate={date}
              vote={findVote(m, date)?.will_eat ?? null}
              override={findOverride(m, date)}
              now={now}
              busy={busyMeal === m}
              onVote={(eat) => submitVote(m, date, eat)}
            />
          ))}
        </DaySection>

        <DaySection title="Tomorrow" subtitle={new Date(Date.now() + 86400000).toLocaleDateString(undefined, { weekday: "long" })} mealDate={tomorrow}>
          {MEAL_ORDER.map(m => (
            <MealCard
              key={`tom-${m}`}
              meal={m}
              mealDate={tomorrow}
              vote={findVote(m, tomorrow)?.will_eat ?? null}
              override={findOverride(m, tomorrow)}
              now={now}
              busy={busyMeal === m}
              onVote={(eat) => submitVote(m, tomorrow, eat)}
            />
          ))}
        </DaySection>
      </main>
    </div>
  );
}

function DaySection({ title, subtitle, children }: { title: string; subtitle: string; mealDate: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="flex items-baseline gap-3 mb-3">
        <h2 className="text-xl font-bold">{title}</h2>
        <span className="text-sm text-muted-foreground">{subtitle}</span>
      </div>
      <div className="grid md:grid-cols-3 gap-4">{children}</div>
    </section>
  );
}

function MealCard({
  meal, mealDate, vote, override, now, busy, onVote,
}: {
  meal: MealType;
  mealDate: string;
  vote: boolean | null;
  override: "open" | "closed" | null;
  now: Date;
  busy: boolean;
  onVote: (willEat: boolean) => void;
}) {
  const info = MEALS[meal];
  const { isOpen, state, opensAt, closesAt } = computeVotingState(mealDate, meal, override, now);

  let statusBadge: { icon: React.ReactNode; text: string; tone: "open" | "closed" | "soon" } = { icon: <Lock className="size-3" />, text: "Closed", tone: "closed" };
  if (isOpen) statusBadge = { icon: <Unlock className="size-3" />, text: state === "admin-open" ? "Open by admin" : "Open", tone: "open" };
  else if (state === "admin-closed") statusBadge = { icon: <Lock className="size-3" />, text: "Closed by admin", tone: "closed" };
  else if (state === "scheduled-closed-not-yet") statusBadge = { icon: <Clock className="size-3" />, text: "Opens soon", tone: "soon" };
  else if (state === "scheduled-closed-passed") statusBadge = { icon: <Lock className="size-3" />, text: "Voting ended", tone: "closed" };

  // Countdown to closing if open, or to opening if not yet
  const target = isOpen ? closesAt : (state === "scheduled-closed-not-yet" ? opensAt : null);
  const countdown = target ? formatCountdown(target.getTime() - now.getTime()) : null;

  return (
    <Card className={`relative overflow-hidden rounded-3xl border-border/60 shadow-soft hover:shadow-elevated transition-all duration-300 hover:-translate-y-0.5 ${vote === true ? "ring-2 ring-success/40" : vote === false ? "ring-2 ring-destructive/30" : ""}`}>
      <div className="absolute inset-x-0 top-0 h-24 bg-gradient-warm opacity-60 pointer-events-none" />
      <div className="relative p-5 space-y-4">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="text-3xl size-12 grid place-items-center rounded-2xl bg-card shadow-soft">{info.emoji}</div>
            <div>
              <div className="font-display font-bold text-lg">{info.label}</div>
              <div className="text-xs text-muted-foreground">{formatTimeRange(meal)}</div>
            </div>
          </div>
          <Badge variant={statusBadge.tone === "open" ? "default" : "secondary"} className={`gap-1 rounded-full ${statusBadge.tone === "open" ? "bg-success/15 text-success hover:bg-success/15 border-success/20" : statusBadge.tone === "soon" ? "bg-warning/20 text-warning-foreground hover:bg-warning/20 border-warning/30" : "bg-muted text-muted-foreground border-border"}`}>
            {statusBadge.icon} {statusBadge.text}
          </Badge>
        </div>

        {countdown && (
          <div className="text-xs text-muted-foreground inline-flex items-center gap-1.5 bg-muted/60 rounded-lg px-2.5 py-1.5">
            <Clock className="size-3.5" />
            <span>{isOpen ? "Closes in" : "Opens in"}</span>
            <span className="font-mono font-semibold text-foreground">{countdown}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button
            disabled={!isOpen || busy}
            onClick={() => onVote(true)}
            className={`rounded-xl font-semibold gap-1.5 transition-all ${vote === true ? "bg-success text-success-foreground hover:bg-success/90 shadow-glow" : "bg-card text-foreground border border-border hover:bg-success/10 hover:text-success hover:border-success/30"}`}
          >
            <Check className="size-4" /> I'll eat
          </Button>
          <Button
            disabled={!isOpen || busy}
            onClick={() => onVote(false)}
            className={`rounded-xl font-semibold gap-1.5 transition-all ${vote === false ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-card text-foreground border border-border hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30"}`}
          >
            <X className="size-4" /> Skip
          </Button>
        </div>

        {vote !== null && (
          <p className="text-xs text-muted-foreground">
            Your choice: <span className={`font-semibold ${vote ? "text-success" : "text-destructive"}`}>{vote ? "Eating" : "Skipping"}</span>{isOpen ? " — you can still change it." : "."}
          </p>
        )}
      </div>
    </Card>
  );
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return "0s";
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${m}m ${s.toString().padStart(2, "0")}s`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, "0")}s`;
  return `${s}s`;
}
