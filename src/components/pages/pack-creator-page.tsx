import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { saveNewProject, saveNewVersion, type SavedProject } from '@/lib/minecraft/saved-projects';
import { savedProjectsKey } from '@/components/saved-projects';
import { Boxes, Code2, Download, FileCode, Loader2, Palette, Package, Sun } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { buildArchive } from '@/lib/minecraft/archive';
import type { PackFile } from '@/lib/minecraft/pack';

type Kind = 'resource' | 'behavior' | 'addon' | 'shader' | 'script';
type Pack = { name: string; description: string; files: PackFile[] };

const KINDS: { id: Kind; label: string; hint: string; icon: typeof Palette; example: string }[] = [
  { id: 'resource', label: 'Resource pack', hint: 'Textures, sounds, UI text', icon: Palette, example: 'Rename diamonds to "Crystals" and make the sky look warmer at sunset' },
  { id: 'behavior', label: 'Behavior pack', hint: 'Mobs, items, recipes', icon: FileCode, example: 'Add a crafting recipe for saddles and make zombies drop feathers' },
  { id: 'addon', label: 'Full add-on', hint: 'Blocks, items, mobs, armor', icon: Boxes, example: 'A friendly "Nova Golem" mob that follows players and drops glowstone' },
  { id: 'script', label: 'Script API', hint: 'JavaScript gameplay', icon: Code2, example: 'Show a welcome form when a player joins and give them a starter kit' },
  { id: 'shader', label: 'Shaders', hint: 'Fog, lighting, water', icon: Sun, example: 'Cinematic shaders with golden sunsets, misty fog and clear blue water' },
];

export function PackCreatorPage() {
  const [kind, setKind] = useState<Kind>('addon');
  const [idea, setIdea] = useState('');
  const [version, setVersion] = useState('1.21.0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pack, setPack] = useState<Pack | null>(null);
  const [report, setReport] = useState<{ errors: string[]; warnings: string[]; placeholders: string[] }>({ errors: [], warnings: [], placeholders: [] });
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedProject | null>(null);
  const [saving, setSaving] = useState(false);
  const qc = useQueryClient();

  async function save(asNewVersion: boolean) {
    if (!pack || saving) return;
    setSaving(true);
    try {
      const snap = { name: pack.name, description: pack.description, kind, files: pack.files };
      if (asNewVersion && saved) {
        const v = await saveNewVersion(supabase, saved, snap, version, idea.slice(0, 200));
        setSaved({ ...saved, latest_version: v.version });
        toast.success(`Saved as version ${v.version}`);
      } else {
        const p = await saveNewProject(supabase, snap, version, idea.slice(0, 200));
        setSaved(p);
        toast.success(`Saved “${p.name}” to your projects`);
      }
      void qc.invalidateQueries({ queryKey: savedProjectsKey });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save project.');
    } finally { setSaving(false); }
  }

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setPack(null); setSaved(null);
    try {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) throw new Error('Please sign in to create packs.');
      const res = await fetch('/api/pack', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.session.access_token}` }, body: JSON.stringify({ kind, idea, version }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Pack generation failed.');
      setPack(data.pack); setOpen(data.pack.files[0]?.path ?? null);
      setReport({ errors: data.errors ?? [], warnings: data.warnings ?? [], placeholders: data.placeholders ?? [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pack generation failed.');
    } finally { setBusy(false); }
  }

  async function download() {
    if (!pack) return;
    const blob = await buildArchive(pack.files, kind === 'addon');
    const ext = kind === 'addon' ? 'mcaddon' : 'mcpack';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${pack.name.replace(/[^\w-]+/g, '_') || 'nova_pack'}.${ext}`; a.click();
    URL.revokeObjectURL(url);
  }

  const current = pack?.files.find((f) => f.path === open);

  return (
    <AppShell threads={[]} onNewChat={() => {}} onSelectThread={() => {}} activeThreadId={null}>
      <div className="h-full overflow-y-auto">
        <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          <header className="mb-7 flex items-start gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary"><Package className="h-6 w-6" /></div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Pack Creator</h1>
              <p className="mt-1 text-sm text-muted-foreground">Describe your idea — Nova builds a ready-to-import Bedrock pack. Saved packs live in <Link to="/minecraft" className="text-primary underline">Minecraft › Saved projects</Link>.</p>
            </div>
          </header>

          <form onSubmit={generate} className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {KINDS.map((k) => {
                const Icon = k.icon;
                return (
                  <button type="button" key={k.id} onClick={() => setKind(k.id)}
                    className={cn('rounded-2xl border p-4 text-left transition-all', kind === k.id ? 'border-primary bg-primary/10 nova-glow-sm' : 'border-border bg-card/60 hover:border-primary/40')}>
                    <Icon className="mb-3 h-5 w-5 text-primary" />
                    <p className="text-sm font-medium">{k.label}</p>
                    <p className="text-xs text-muted-foreground">{k.hint}</p>
                  </button>
                );
              })}
            </div>
            <Textarea value={idea} onChange={(e) => setIdea(e.target.value)} rows={4} placeholder={KINDS.find((k) => k.id === kind)!.example} aria-label="Pack idea" />
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-2 text-xs font-medium">Minimum Bedrock version
                <Input value={version} onChange={(e) => setVersion(e.target.value)} className="w-40" placeholder="1.21.0" />
              </label>
              <Button type="submit" disabled={busy || !idea.trim()} className="nova-gradient nova-glow-sm hover:opacity-95">
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? 'Building pack…' : 'Create pack'}
              </Button>
            </div>
          </form>

          {error && <p role="alert" className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

          {pack && (
            <section className="mt-8 rounded-2xl border border-border bg-card/60 p-5">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-medium">{pack.name}</h2>
                  <p className="text-sm text-muted-foreground">{pack.description}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {saved && <Button variant="outline" disabled={saving} onClick={() => void save(true)} className="gap-2">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save as v{saved.latest_version + 1}</Button>}
                  <Button variant="outline" disabled={saving} onClick={() => void save(false)} className="gap-2">{saving && !saved ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saved ? 'Save as new project' : 'Save to projects'}</Button>
                  <Button onClick={download} className="gap-2"><Download className="h-4 w-4" />{report.errors.length ? 'Download anyway' : 'Download'} .{kind === 'addon' ? 'mcaddon' : 'mcpack'}</Button>
                </div>
              </div>
              <div className="mb-4 space-y-1 rounded-lg border border-border bg-background/60 p-3 text-xs" aria-label="Validation report">
                <p className="font-medium">{report.errors.length ? `✕ ${report.errors.length} problem(s) — may not import` : '✓ Manifests, UUIDs, JSON and file links checked'}</p>
                {report.errors.map((x) => <p key={x} className="text-destructive">✕ {x}</p>)}
                {report.warnings.map((x) => <p key={x} className="text-muted-foreground">⚠ {x}</p>)}
                {report.placeholders.length > 0 && <p className="text-muted-foreground">🎨 {report.placeholders.length} placeholder texture(s) added — replace them with your own art.</p>}
              </div>
              <div className="grid gap-4 md:grid-cols-[240px_1fr]">
                <ul className="space-y-1 text-sm">
                  {pack.files.map((f) => (
                    <li key={f.path}>
                      <button onClick={() => setOpen(f.path)} className={cn('w-full truncate rounded-md px-2 py-1.5 text-left font-mono text-xs', open === f.path ? 'bg-primary/15 text-foreground' : 'text-muted-foreground hover:bg-secondary')}>{f.path}</button>
                    </li>
                  ))}
                </ul>
                {current?.encoding === 'base64'
                  ? <div className="rounded-lg bg-background p-4"><img src={`data:image/png;base64,${current.content}`} alt={current.path} className="h-32 w-32 [image-rendering:pixelated]" /></div>
                  : <pre className="max-h-[480px] overflow-auto rounded-lg bg-background p-4 text-xs"><code>{current?.content}</code></pre>}
              </div>
            </section>
          )}
        </main>
      </div>
    </AppShell>
  );
}
