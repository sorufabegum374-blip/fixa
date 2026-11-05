import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { Film, AudioLines, Loader2, Download } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { authHeaders } from '@/lib/auth-client';

export function MediaGeneratorPage({ kind }: { kind: 'video' | 'audio' }) {
  const [prompt, setPrompt] = useState('');
  const [voice, setVoice] = useState('george');
  const [ratio, setRatio] = useState('1280:720');
  const [duration, setDuration] = useState('5');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [task, setTask] = useState<{ id: string; proof: string } | null>(null);
  const [retry, setRetry] = useState(0);
  const objectUrl = useRef('');
  const controller = useRef<AbortController | null>(null);
  const isVideo = kind === 'video';
  const title = isVideo ? 'Video Generator' : 'Audio Generator';
  const provider = isVideo ? 'Runway' : 'ElevenLabs';

  useEffect(() => () => { controller.current?.abort(); if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);

  useEffect(() => {
    if (!task) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/video', { method: 'POST', signal: abort.signal, headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ action: 'status', ...task }) });
        const data = await response.json();
        if (!response.ok || data.error) throw new Error(data.error || 'Could not check your video.');
        if (data.status === 'SUCCEEDED') {
          if (!data.url) throw new Error('Runway returned no video.');
          setUrl(data.url); setTask(null); setBusy(false); setStatus('Ready');
        } else if (data.status === 'CANCELLED') { setTask(null); setBusy(false); setStatus('Cancelled'); }
        else { setStatus(data.status === 'RUNNING' ? 'Generating…' : 'Queued…'); setRetry(v => v + 1); }
      } catch (e) {
        if (abort.signal.aborted) return;
        setError(e instanceof Error ? e.message : 'Video check failed.'); setBusy(false);
      }
    }, 5000);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [task, retry]);

  async function generate(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setStatus('Connecting…');
    const abort = new AbortController(); controller.current = abort;
    try {
      const response = await fetch(`/api/${kind}`, { method: 'POST', signal: abort.signal, headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(isVideo ? { action: 'generate', prompt, ratio, duration: Number(duration) } : { text: prompt, voice }) });
      if (!response.ok) { const data = await response.json(); throw new Error(data.error || 'Generation failed.'); }
      if (isVideo) {
        const data = await response.json(); if (!data.id || !data.proof) throw new Error('No video task returned.');
        setTask(data); setStatus('Queued…');
      } else {
        const blob = await response.blob(); if (!blob.size) throw new Error('No audio returned.');
        if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
        objectUrl.current = URL.createObjectURL(blob); setUrl(objectUrl.current); setStatus('Ready'); setBusy(false);
      }
    } catch (e) { if (!abort.signal.aborted) { setError(e instanceof Error ? e.message : 'Generation failed.'); setBusy(false); setStatus(''); } }
  }

  return <AppShell threads={[]} onNewChat={() => {}} onSelectThread={() => {}} activeThreadId={null}>
    <main className="h-full overflow-y-auto px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center gap-3">{isVideo ? <Film className="h-8 w-8 text-primary" /> : <AudioLines className="h-8 w-8 text-primary" />}<div><h1 className="font-display text-3xl">{title}</h1><p className="text-sm text-muted-foreground">{provider} · Your key</p></div></div>
        <div className="grid gap-8 lg:grid-cols-2">
          <form onSubmit={generate} className="space-y-5">
            <div className="space-y-2"><Label htmlFor="media-prompt">{isVideo ? 'Prompt' : 'Text'}</Label><Textarea id="media-prompt" value={prompt} onChange={e => setPrompt(e.target.value)} maxLength={isVideo ? 1000 : 5000} rows={7} placeholder={isVideo ? 'A red kite drifting over a green hillside…' : 'Write your narration…'} /></div>
            {isVideo ? <>
              <div className="space-y-2"><Label>Aspect ratio</Label><Select value={ratio} onValueChange={setRatio}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="1280:720">16:9 Landscape</SelectItem><SelectItem value="720:1280">9:16 Portrait</SelectItem></SelectContent></Select></div>
              <div className="space-y-2"><Label>Duration</Label><Select value={duration} onValueChange={setDuration}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="5">5 seconds</SelectItem><SelectItem value="10">10 seconds</SelectItem></SelectContent></Select></div>
            </> : <div className="space-y-2"><Label>Voice</Label><Select value={voice} onValueChange={setVoice}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="george">George</SelectItem><SelectItem value="sarah">Sarah</SelectItem><SelectItem value="roger">Roger</SelectItem></SelectContent></Select></div>}
            <p className="text-xs text-muted-foreground">Uses your {provider} account credits.</p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy || Boolean(task) || !prompt.trim()} className="w-full">{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Generate {isVideo ? 'video' : 'audio'}</Button>
            {task && !busy && <Button type="button" variant="outline" onClick={() => { setBusy(true); setError(''); setRetry(v => v + 1); }}>Resume status check</Button>}
            <Link to="/api-slots" className="block text-sm text-muted-foreground hover:text-foreground">API Slots</Link>
          </form>
          <section className="min-w-0 space-y-4">
            <p role="status" className="text-sm text-muted-foreground">{status}</p>
            {url ? <>{isVideo ? <video key={url} src={url} controls playsInline className="w-full rounded-lg" /> : <audio key={url} src={url} controls className="w-full" />}<Button asChild variant="outline"><a href={url} download={`fixa.${isVideo ? 'mp4' : 'mp3'}`}><Download className="mr-2 h-4 w-4" />Download</a></Button></> : <div className="liquid-glass flex aspect-video items-center justify-center rounded-lg text-muted-foreground">{busy ? <Loader2 className="h-10 w-10 animate-spin" /> : isVideo ? <Film className="h-12 w-12" /> : <AudioLines className="h-12 w-12" />}</div>}
          </section>
        </div>
      </div>
    </main>
  </AppShell>;
}