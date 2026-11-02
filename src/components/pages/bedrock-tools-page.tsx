import { useState } from 'react';
import { FileSearch, Loader2, Terminal, Wrench } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { readArchive } from '@/lib/minecraft/archive';
import { cn } from '@/lib/utils';

type Mode = 'command' | 'fix' | 'check';
const MODES = [
  { id: 'command' as const, label: 'Command Helper', icon: Terminal, placeholder: 'e.g. Give every player a diamond sword named "Nova Blade"' },
  { id: 'fix' as const, label: 'Error Fixer', icon: Wrench, placeholder: 'Paste the content-log error and the broken file here…' },
  { id: 'check' as const, label: 'Pack Checker', icon: FileSearch, placeholder: '' },
];

export function BedrockToolsPage() {
  const [mode, setMode] = useState<Mode>('command');
  const [text, setText] = useState(''), [version, setVersion] = useState('1.21.0');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [reply, setReply] = useState(''), [report, setReport] = useState<{ errors: string[]; warnings: string[] } | null>(null);

  async function call(payload: object) {
    const { data: s } = await supabase.auth.getSession();
    const res = await fetch('/api/bedrock-tool', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(s.session ? { Authorization: `Bearer ${s.session.access_token}` } : {}) }, body: JSON.stringify({ version, ...payload }) });
    const data = await res.json(); if (!res.ok) throw new Error(data.error || 'Request failed.'); return data;
  }
  async function run(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError(''); setReply('');
    try { setReply((await call({ mode, text })).reply); } catch (err) { setError(err instanceof Error ? err.message : 'Request failed.'); } finally { setBusy(false); }
  }
  async function check(file: File) {
    setBusy(true); setError(''); setReport(null);
    try { setReport(await call({ mode: 'check', files: await readArchive(await file.arrayBuffer()) })); } catch (err) { setError(err instanceof Error ? err.message : 'Could not read that pack.'); } finally { setBusy(false); }
  }
  const current = MODES.find((m) => m.id === mode)!;

  return (
    <AppShell threads={[]} onNewChat={() => {}} onSelectThread={() => {}} activeThreadId={null}>
      <div className="h-full overflow-y-auto"><main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <header className="mb-6"><h1 className="text-2xl font-semibold tracking-tight">Bedrock Tools</h1><p className="mt-1 text-sm text-muted-foreground">Commands, error fixes and pack checks for your Bedrock version.</p></header>
        <div className="mb-5 grid grid-cols-3 gap-2">{MODES.map((m) => { const Icon = m.icon; return (
          <button key={m.id} type="button" onClick={() => { setMode(m.id); setReply(''); setReport(null); setError(''); }} className={cn('flex items-center justify-center gap-2 rounded-xl border p-3 text-sm', mode === m.id ? 'border-primary bg-primary/10' : 'border-border bg-card/60 hover:border-primary/40')}><Icon className="h-4 w-4 text-primary" /><span className="hidden sm:inline">{m.label}</span></button>); })}</div>
        <label className="mb-4 grid w-40 gap-2 text-xs font-medium">Bedrock version<Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.21.0" /></label>
        {mode === 'check' ? (
          <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="mb-3 text-sm text-muted-foreground">Upload a .mcpack, .mcaddon or .zip to check manifests, UUIDs, JSON, scripts and textures. Free, no AI used.</p>
            <Input type="file" accept=".mcpack,.mcaddon,.zip" aria-label="Pack file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void check(f); }} />
          </div>
        ) : (
          <form onSubmit={run} className="space-y-3">
            <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={current.placeholder} aria-label={current.label} />
            <Button type="submit" disabled={busy || !text.trim()} className="nova-gradient">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{mode === 'command' ? 'Get command' : 'Fix it'}</Button>
          </form>
        )}
        {busy && mode === 'check' && <p className="mt-4 text-sm text-muted-foreground">Checking…</p>}
        {error && <p role="alert" className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
        {reply && <pre className="mt-6 whitespace-pre-wrap rounded-xl border border-border bg-card/60 p-4 text-sm">{reply}</pre>}
        {report && (
          <section className="mt-6 space-y-3 rounded-xl border border-border bg-card/60 p-4 text-sm">
            <p className="font-medium">{report.errors.length ? `${report.errors.length} problem(s) found` : 'No blocking problems found'}</p>
            {report.errors.map((x) => <p key={x} className="text-destructive">✕ {x}</p>)}
            {report.warnings.map((x) => <p key={x} className="text-muted-foreground">⚠ {x}</p>)}
          </section>
        )}
      </main></div>
    </AppShell>
  );
}
