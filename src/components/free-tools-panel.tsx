import { authHeaders } from '@/lib/auth-client';
import { useState } from 'react';
import { CloudSun, BookOpen, Server, Search, Loader2, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Tool = 'weather' | 'wikipedia' | 'minecraft-server' | 'search';
const TOOLS: { id: Tool; label: string; icon: typeof Search; placeholder: string }[] = [
  { id: 'weather', label: 'Weather', icon: CloudSun, placeholder: 'City, e.g. Dhaka' },
  { id: 'wikipedia', label: 'Wikipedia', icon: BookOpen, placeholder: 'Topic, e.g. Creeper' },
  { id: 'minecraft-server', label: 'MC server status', icon: Server, placeholder: 'play.example.net' },
  { id: 'search', label: 'Web search', icon: Search, placeholder: 'Ask anything' },
];

/* eslint-disable @typescript-eslint/no-explicit-any */
function Result({ tool, r }: { tool: Tool; r: any }) {
  if (tool === 'weather') return (
    <div>
      <p className="font-medium">{r.place}</p>
      <p className="text-3xl font-semibold">{Math.round(r.now.temperatureC)}°C <span className="text-base font-normal text-muted-foreground">{r.now.condition}</span></p>
      <p className="text-xs text-muted-foreground">Feels like {Math.round(r.now.feelsLikeC)}°C · Humidity {r.now.humidity}% · Wind {r.now.windKmh} km/h</p>
      <div className="mt-3 grid grid-cols-3 gap-2">{r.forecast.map((d: any) => (
        <div key={d.date} className="rounded-lg bg-background/60 p-2 text-xs"><p className="font-medium">{d.date}</p><p>{Math.round(d.minC)}° / {Math.round(d.maxC)}°</p><p className="text-muted-foreground">{d.condition}</p></div>
      ))}</div>
    </div>
  );
  if (tool === 'wikipedia') return (
    <div className="flex gap-3">{r.image && <img src={r.image} alt="" className="h-20 w-20 rounded-lg object-cover" />}
      <div><p className="font-medium">{r.title}</p><p className="text-sm text-muted-foreground">{r.summary}</p>{r.url && <a href={r.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-primary">Read more <ExternalLink className="h-3 w-3" /></a>}</div></div>
  );
  if (tool === 'minecraft-server') return (
    <div><p className="font-medium">{r.address} <span className={cn('ml-2 rounded px-2 py-0.5 text-xs', r.online ? 'bg-primary/20 text-primary' : 'bg-destructive/20 text-destructive')}>{r.online ? 'Online' : 'Offline'}</span></p>
      {r.online && <p className="text-sm text-muted-foreground">{r.players ? `${r.players.online}/${r.players.max} players` : ''} {r.version ? `· v${r.version}` : ''}</p>}
      {r.motd && <p className="mt-1 text-xs text-muted-foreground">{r.motd}</p>}</div>
  );
  return (
    <div>{r.answer ? <p className="text-sm">{r.answer}</p> : r.results.length === 0 && <p className="text-sm text-muted-foreground">No instant answer found.</p>}
      {r.source && <a href={r.source} target="_blank" rel="noreferrer" className="text-xs text-primary">Source</a>}
      <ul className="mt-2 space-y-1">{r.results.map((x: any) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline">{x.title}</a></li>)}</ul></div>
  );
}

export function FreeToolsPanel() {
  const [tool, setTool] = useState<Tool>('weather');
  const [query, setQuery] = useState('');
  const [edition, setEdition] = useState<'bedrock' | 'java'>('bedrock');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ tool: Tool; r: unknown } | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setResult(null);
    try {
      const res = await fetch('/api/free-tools', { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ tool, query, edition }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lookup failed.');
      setResult({ tool, r: data.result });
    } catch (err) { setError(err instanceof Error ? err.message : 'Lookup failed.'); } finally { setBusy(false); }
  }

  return (
    <section className="mb-10 rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl">
      <h2 className="mb-1 text-lg font-medium">Free live tools</h2>
      <p className="mb-4 text-sm text-muted-foreground">Instant lookups — no account needed. Nova also uses these during voice calls.</p>
      <div className="mb-4 flex flex-wrap gap-2">
        {TOOLS.map((t) => { const Icon = t.icon; return (
          <Button key={t.id} type="button" size="sm" variant={tool === t.id ? 'default' : 'outline'} onClick={() => { setTool(t.id); setResult(null); setError(''); }} className="gap-1.5"><Icon className="h-4 w-4" />{t.label}</Button>
        ); })}
      </div>
      <form onSubmit={run} className="flex flex-wrap gap-2">
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={TOOLS.find((t) => t.id === tool)!.placeholder} className="min-w-0 flex-1" aria-label="Lookup" />
        {tool === 'minecraft-server' && (
          <select value={edition} onChange={(e) => setEdition(e.target.value as 'bedrock' | 'java')} className="rounded-md border border-input bg-background px-2 text-sm" aria-label="Edition">
            <option value="bedrock">Bedrock</option><option value="java">Java</option>
          </select>
        )}
        <Button type="submit" disabled={busy || !query.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Go'}</Button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      {result && <div className="mt-4 rounded-xl border border-border p-4"><Result tool={result.tool} r={result.r} /></div>}
    </section>
  );
}
