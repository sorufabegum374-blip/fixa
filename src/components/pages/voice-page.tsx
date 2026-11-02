import { useState } from 'react';
import { Mic, MicOff, PhoneOff, Phone, Loader2, Play } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { useLiveVoice, type LiveEvent } from '@/hooks/use-live-voice';
import { cn } from '@/lib/utils';

type Line = { id: string; role: 'you' | 'nova'; text: string };

export function VoicePage() {
  const [lines, setLines] = useState<Line[]>([]);
  const onEvent = (event: LiveEvent) => {
    const id = String(event['item_id'] ?? event['response_id'] ?? '');
    if (event.type === 'conversation.item.input_audio_transcription.completed' && typeof event['transcript'] === 'string') {
      const text = event['transcript'].trim();
      if (text) setLines((l) => [...l, { id: `u-${id}-${l.length}`, role: 'you', text }]);
    }
    if (event.type === 'response.output_audio_transcript.done' && typeof event['transcript'] === 'string') {
      const text = event['transcript'].trim();
      if (text) setLines((l) => [...l, { id: `n-${id}-${l.length}`, role: 'nova', text }]);
    }
  };
  const call = useLiveVoice({ onEvent });
  const active = call.status === 'connecting' || call.status === 'connected';

  return (
    <AppShell threads={[]} onNewChat={() => {}} onSelectThread={() => {}} activeThreadId={null}>
      <div className="h-full overflow-y-auto">
        <main className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-10 text-center sm:px-6">
          <h1 className="text-2xl font-semibold tracking-tight">Talk to Nova</h1>
          <p className="mt-1 text-sm text-muted-foreground">A live spoken call — ask about anything, the weather, or Minecraft.</p>

          <div className={cn('my-10 flex h-40 w-40 items-center justify-center rounded-full nova-gradient', call.status === 'connected' && 'nova-glow animate-pulse')}>
            {call.status === 'connecting' ? <Loader2 className="h-12 w-12 animate-spin text-primary-foreground" /> : <Mic className="h-12 w-12 text-primary-foreground" />}
          </div>

          <p className="mb-5 text-sm text-muted-foreground" aria-live="polite">
            {call.status === 'idle' && 'Ready when you are'}
            {call.status === 'connecting' && 'Connecting…'}
            {call.status === 'connected' && (call.muted ? 'Microphone muted' : 'Listening')}
            {call.status === 'stopping' && 'Ending call…'}
            {call.status === 'closed' && 'Call ended'}
          </p>

          <div className="flex gap-3">
            {!active ? (
              <Button onClick={() => { setLines([]); call.start(); }} className="gap-2 nova-gradient nova-glow-sm"><Phone className="h-4 w-4" />Start call</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => call.setMuted(!call.muted)} className="gap-2" disabled={call.status !== 'connected'}>
                  {call.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}{call.muted ? 'Unmute' : 'Mute'}
                </Button>
                <Button variant="destructive" onClick={() => call.stop()} className="gap-2"><PhoneOff className="h-4 w-4" />End call</Button>
              </>
            )}
            {call.playbackBlocked && <Button variant="outline" onClick={() => call.resumePlayback()} className="gap-2"><Play className="h-4 w-4" />Play audio</Button>}
          </div>

          {call.error && <p role="alert" className="mt-5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{call.error}</p>}

          <audio ref={call.audioRef} controls className="mt-6 h-8 w-full max-w-xs opacity-60" />

          {lines.length > 0 && (
            <ul className="mt-8 w-full space-y-2 text-left">
              {lines.map((l) => (
                <li key={l.id} className={cn('rounded-xl px-4 py-2 text-sm', l.role === 'you' ? 'ml-10 bg-primary/15' : 'mr-10 bg-card/70')}>
                  <span className="mr-2 text-xs font-medium text-muted-foreground">{l.role === 'you' ? 'You' : 'Nova'}</span>{l.text}
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </AppShell>
  );
}
