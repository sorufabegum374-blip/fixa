import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, ExternalLink, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { API_SLOTS, SLOT_CATEGORIES, maskKey } from "@/lib/api-slots";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authHeaders } from "@/lib/auth-client";

const USED = new Set(["openai", "anthropic", "gemini", "groq", "openrouter", "mistral", "deepseek", "xai", "together", "stability", "runway", "elevenlabs"]);

export const Route = createFileRoute("/_authenticated/api-slots")({
  head: () => ({
    meta: [
      { title: "API Slots — Fixa" },
      { name: "description", content: "Connect your own chat, image, video and voice AI keys to Fixa." },
      { property: "og:title", content: "API Slots — Fixa" },
      { property: "og:description", content: "Connect your own chat, image, video and voice AI keys to Fixa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApiSlotsPage,
});

function ApiSlotsPage() {
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<Record<string, { ok: boolean | null; message: string }>>({});

  async function test(key: string) {
    setStatus((s) => ({ ...s, [key]: { ok: null, message: "Testing…" } }));
    try {
      const r = await fetch("/api/slot-check", { method: "POST", headers: await authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ slot: key }) });
      const d = await r.json();
      setStatus((s) => ({ ...s, [key]: { ok: d.ok ?? null, message: d.message ?? d.error ?? "Test failed." } }));
    } catch {
      setStatus((s) => ({ ...s, [key]: { ok: false, message: "Test failed. Try again." } }));
    }
  }

  useEffect(() => {
    supabase.from("api_slots").select("slot_key, api_key").then(({ data }) => {
      const m: Record<string, string> = {};
      data?.forEach((r) => (m[r.slot_key] = r.api_key));
      setSaved(m);
    });
  }, []);

  async function save(key: string) {
    const value = (drafts[key] ?? "").trim();
    if (!value) return;
    setBusy(key);
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) { setBusy(null); toast.error('Please sign in again'); return; }
    const { error } = await supabase
      .from("api_slots")
      .upsert({ user_id: u.user.id, slot_key: key, api_key: value, updated_at: new Date().toISOString() }, { onConflict: "user_id,slot_key" });
    setBusy(null);
    if (error) { toast.error("Could not save key"); return; }
    setSaved((s) => ({ ...s, [key]: value }));
    setDrafts((d) => ({ ...d, [key]: "" }));
    toast.success("Key saved");
    void test(key);
  }

  async function remove(key: string) {
    setBusy(key);
    const { error } = await supabase.from("api_slots").delete().eq("slot_key", key);
    setBusy(null);
    if (error) { toast.error("Could not remove key"); return; }
    setSaved((s) => {
      const n = { ...s };
      delete n[key];
      return n;
    });
  }

  const filled = Object.keys(saved).length;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <Link to="/chat" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <h1 className="font-display text-4xl">
        API <span className="rgb-text italic">Slots</span>
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {filled} of {API_SLOTS.length} keys saved. Keys are private to your account.
      </p>

      {SLOT_CATEGORIES.map((cat) => (
        <section key={cat} className="mt-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">{cat}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {API_SLOTS.filter((s) => s.category === cat).map((slot) => {
              const has = saved[slot.key];
              return (
                <div key={slot.key} className="liquid-glass rounded-2xl p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2 font-medium">
                      {slot.name}
                      {has && <Check className="h-4 w-4 text-primary" />}
                    </div>
                    <a href={slot.docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                      Get key <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="mb-2 text-xs text-muted-foreground">{USED.has(slot.key) ? "Used by Fixa" : "Saved only — not used by Fixa yet"}</p>
                  {has && <p className="mb-2 font-mono text-xs text-muted-foreground">{maskKey(has)}</p>}
                  {status[slot.key] && (
                    <p className={`mb-2 text-xs ${status[slot.key]!.ok === true ? "text-emerald-400" : status[slot.key]!.ok === false ? "text-destructive" : "text-muted-foreground"}`}>{status[slot.key]!.message}</p>
                  )}
                  {slot.key === 'runway' && <Link to="/video-generator" className="mb-2 block text-sm text-primary">Open Video Generator</Link>}
                  {slot.key === 'elevenlabs' && <Link to="/audio-generator" className="mb-2 block text-sm text-primary">Open Audio Generator</Link>}
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      placeholder={has ? "Replace key" : slot.hint}
                      value={drafts[slot.key] ?? ""}
                      onChange={(e) => setDrafts((d) => ({ ...d, [slot.key]: e.target.value }))}
                    />
                    <Button size="sm" disabled={busy === slot.key || !drafts[slot.key]?.trim()} onClick={() => save(slot.key)}>
                      Save
                    </Button>
                    {has && (
                      <Button size="sm" variant="outline" onClick={() => test(slot.key)}>Test</Button>
                    )}
                    {has && (
                      <Button size="sm" variant="ghost" disabled={busy === slot.key} onClick={() => remove(slot.key)} aria-label="Remove key">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
