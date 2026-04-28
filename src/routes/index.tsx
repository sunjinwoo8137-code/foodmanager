import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, rollToEmail } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { UtensilsCrossed, Sparkles, ShieldCheck, Leaf } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Food Manager — Sign in" },
      { name: "description", content: "Sign in or register with your roll number to declare meals and reduce hostel food waste." },
    ],
  }),
  component: LandingPage,
});

const signupSchema = z.object({
  roll_number: z.string().trim().min(2, "Roll number required").max(40).regex(/^[A-Za-z0-9_-]+$/, "Letters, digits, _ or - only"),
  name: z.string().trim().min(2, "Name required").max(80),
  department: z.string().trim().min(2, "Department required").max(80),
  password: z.string().min(6, "Min 6 characters").max(72),
});

const loginSchema = z.object({
  roll_number: z.string().trim().min(1),
  password: z.string().min(1),
});

function LandingPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "signup">("login");

  useEffect(() => {
    if (!loading && user) navigate({ to: "/dashboard" });
  }, [user, loading, navigate]);

  return (
    <main className="min-h-screen">
      <header className="px-6 py-5 flex items-center justify-between max-w-7xl mx-auto">
        <Link to="/" className="flex items-center gap-2 font-display font-bold text-lg">
          <span className="size-9 rounded-2xl bg-gradient-primary grid place-items-center shadow-glow">
            <UtensilsCrossed className="size-5 text-primary-foreground" />
          </span>
          Food Manager
        </Link>
        <div className="hidden sm:flex items-center gap-2">
          <Button
            variant={mode === "login" ? "secondary" : "ghost"}
            onClick={() => setMode("login")}
            className="rounded-xl"
          >
            Log in
          </Button>
          <Button
            variant={mode === "signup" ? "default" : "ghost"}
            onClick={() => setMode("signup")}
            className={mode === "signup" ? "rounded-xl bg-gradient-primary text-primary-foreground shadow-glow" : "rounded-xl"}
          >
            Register
          </Button>
        </div>
      </header>

      <section className="max-w-7xl mx-auto px-6 pt-6 pb-16 grid lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-7">
          <div className="inline-flex items-center gap-2 rounded-full bg-accent/60 px-3 py-1 text-xs font-medium text-accent-foreground">
            <Leaf className="size-3.5" /> Cut hostel food waste, one meal at a time
          </div>
          <h1 className="font-display text-5xl md:text-7xl font-semibold leading-[1.02] tracking-tight">
            Declare your meals.<br />
            <em className="font-serif italic font-normal bg-gradient-primary bg-clip-text text-transparent">Save tomorrow's food.</em>
          </h1>
          <p className="text-lg text-muted-foreground max-w-md leading-relaxed">
            A simple way for hostel students to tell the mess in advance whether they'll eat — so the kitchen cooks just enough.
          </p>
          <div className="grid sm:grid-cols-3 gap-3 pt-2">
            <Feature icon={<Sparkles className="size-4" />} label="Quick voting" />
            <Feature icon={<ShieldCheck className="size-4" />} label="Secure login" />
            <Feature icon={<Leaf className="size-4" />} label="Less waste" />
          </div>
        </div>

        <Card className="p-7 md:p-9 shadow-elevated rounded-3xl border-border/60 glass">
          <div className="mb-6 space-y-1.5">
            <h2 className="font-display text-3xl font-semibold tracking-tight">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {mode === "login"
                ? "Sign in with your roll number to declare today's meals."
                : "Join your hostel mess and help reduce food waste."}
            </p>
          </div>
          {mode === "login" ? <LoginForm /> : <SignupForm onDone={() => setMode("login")} />}
          <div className="mt-6 pt-5 border-t border-border/60 text-center text-sm text-muted-foreground">
            {mode === "login" ? (
              <>New here?{" "}
                <button onClick={() => setMode("signup")} className="font-semibold text-primary hover:underline underline-offset-4">
                  Create an account
                </button>
              </>
            ) : (
              <>Already registered?{" "}
                <button onClick={() => setMode("login")} className="font-semibold text-primary hover:underline underline-offset-4">
                  Log in instead
                </button>
              </>
            )}
          </div>
        </Card>
      </section>
    </main>
  );
}

function Feature({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-card/70 px-3 py-2.5 text-sm font-medium shadow-soft">
      <span className="text-primary">{icon}</span> {label}
    </div>
  );
}

function LoginForm() {
  const [roll, setRoll] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ roll_number: roll, password });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: rollToEmail(roll),
      password,
    });
    setBusy(false);
    if (error) { toast.error("Invalid roll number or password"); return; }
    toast.success("Welcome back!");
    navigate({ to: "/dashboard" });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="roll">Roll number</Label>
        <Input id="roll" placeholder="e.g. CS2021045" value={roll} onChange={(e) => setRoll(e.target.value)} autoComplete="username" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pw">Password</Label>
        <Input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </div>
      <Button type="submit" disabled={busy} size="lg" className="w-full bg-gradient-primary text-primary-foreground hover:opacity-95 shadow-glow rounded-xl font-semibold">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

function SignupForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState({ roll_number: "", name: "", department: "", password: "" });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signupSchema.safeParse(form);
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    setBusy(true);
    const email = rollToEmail(form.roll_number);
    const { error } = await supabase.auth.signUp({
      email,
      password: form.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          roll_number: form.roll_number.trim(),
          name: form.name.trim(),
          department: form.department.trim(),
        },
      },
    });
    setBusy(false);
    if (error) {
      if (error.message.toLowerCase().includes("already")) toast.error("Roll number already registered. Please log in.");
      else toast.error(error.message);
      return;
    }
    toast.success("Account created! You can sign in now.");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Roll number</Label>
        <Input placeholder="e.g. CS2021045" value={form.roll_number} onChange={(e) => setForm({ ...form, roll_number: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Full name</Label>
        <Input placeholder="Jane Doe" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Department</Label>
        <Input placeholder="Computer Science" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label>Password</Label>
        <Input type="password" placeholder="Min 6 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      </div>
      <Button type="submit" disabled={busy} size="lg" className="w-full bg-gradient-primary text-primary-foreground hover:opacity-95 shadow-glow rounded-xl font-semibold">
        {busy ? "Creating…" : "Create account"}
      </Button>
      <p className="text-xs text-muted-foreground text-center">The first registered user becomes admin automatically.</p>
    </form>
  );
}
