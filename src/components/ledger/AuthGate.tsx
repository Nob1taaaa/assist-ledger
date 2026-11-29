import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) throw signInError;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  if (checking) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Checking sign-in…</div>;
  if (!supabase || !session) {
    return (
      <main className="grid min-h-screen place-items-center px-4">
        <section className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-6">
          <div><p className="font-mono text-[11px] uppercase tracking-wider text-primary">Private workspace</p><h1 className="mt-2 text-xl font-semibold">Sign in to Assist Ledger</h1></div>
          {!supabase ? <p className="text-sm text-destructive">Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in `.env.local`.</p> : null}
          <form onSubmit={(event) => void signIn(event)} className="space-y-3">
            <label className="block text-xs text-muted-foreground">Email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
            <label className="block text-xs text-muted-foreground">Password<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground" /></label>
            {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
            <button disabled={!supabase || busy} className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          <p className="text-xs text-muted-foreground">Create the initial account from Supabase Dashboard → Authentication → Users.</p>
        </section>
      </main>
    );
  }
  return <div className="min-h-screen">{children}</div>;
}
