import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Lock, Loader2 } from "lucide-react";
import { AuthLayout } from "@/components/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Choose a new password — Nova AI" },
      { name: "description", content: "Set a new password for your Nova AI account." },
      { property: "og:title", content: "Choose a new password — Nova AI" },
      { property: "og:description", content: "Set a new password for your Nova AI account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [ready, setReady] = useState<"checking" | "ok" | "invalid">("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const isRecovery = window.location.hash.includes("type=recovery") || new URLSearchParams(window.location.search).has("code");
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") setReady("ok");
    });
    // The recovery link signs the user in with a short-lived session.
    const t = setTimeout(async () => {
      const { data: s } = await supabase.auth.getSession();
      setReady((r) => (r === "ok" ? r : s.session && isRecovery ? "ok" : s.session ? "ok" : "invalid"));
    }, 800);
    return () => { clearTimeout(t); data.subscription.unsubscribe(); };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The passwords don't match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(error.message);
    navigate({ to: "/chat", replace: true });
  };

  return (
    <AuthLayout>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card/70 p-6 backdrop-blur-xl nova-glow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
        {ready === "checking" && <p className="mt-6 text-sm text-muted-foreground">Checking your reset link…</p>}
        {ready === "invalid" && (
          <p role="alert" className="mt-6 text-sm text-destructive">
            This reset link is invalid or has expired. <Link to="/forgot-password" className="underline">Request a new one</Link>.
          </p>
        )}
        {ready === "ok" && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            {[["new-password", "New password", password, setPassword], ["confirm-password", "Confirm new password", confirm, setConfirm]].map(([id, label, value, set]) => (
              <div key={id as string} className="space-y-2">
                <Label htmlFor={id as string}>{label as string}</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input id={id as string} type="password" autoComplete="new-password" value={value as string} onChange={(e) => (set as (v: string) => void)(e.target.value)} className="pl-9" />
                </div>
              </div>
            ))}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy} className="w-full nova-gradient">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save new password
            </Button>
          </form>
        )}
      </div>
    </AuthLayout>
  );
}
