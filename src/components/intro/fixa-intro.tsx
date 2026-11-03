import { useEffect, useState } from 'react';
import orb from '@/assets/fixa-glass-orb.jpg';

const LETTERS = ['F', 'i', 'x', 'a'];
const SEEN_KEY = 'fixa:intro-seen';
const DURATION_MS = 4600;

/**
 * Cinematic opening: a spectral light line ignites, bursts, the liquid-glass
 * orb materialises and the wordmark assembles in 3D. Plays once per session;
 * `replayKey` changes force a replay.
 */
export function FixaIntro({ replayKey = 0, onDone }: { replayKey?: number; onDone?: () => void }) {
  const [state, setState] = useState<'playing' | 'leaving' | 'gone'>('playing');

  useEffect(() => {
    if (replayKey === 0 && sessionStorage.getItem(SEEN_KEY)) {
      setState('gone');
      onDone?.();
      return;
    }
    setState('playing');
    sessionStorage.setItem(SEEN_KEY, '1');
    const t1 = window.setTimeout(() => setState('leaving'), DURATION_MS - 700);
    const t2 = window.setTimeout(() => { setState('gone'); onDone?.(); }, DURATION_MS);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayKey]);

  const skip = () => { setState('gone'); onDone?.(); };

  if (state === 'gone') return null;

  return (
    <div
      role="dialog"
      aria-label="Fixa intro"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-background"
      style={state === 'leaving' ? { animation: 'intro-veil 0.7s cubic-bezier(0.7,0,0.3,1) forwards' } : undefined}
    >
      {/* Light line that ignites then bursts */}
      <div
        className="rgb-line absolute left-1/2 top-1/2 h-px w-[70vw] -translate-x-1/2 -translate-y-1/2 origin-center"
        style={{ animation: 'intro-line 0.9s cubic-bezier(0.8,0,0.2,1) forwards, intro-line-out 0.6s 0.95s cubic-bezier(0.7,0,0.8,0.2) forwards, rgb-slide 2s linear infinite' }}
      />
      {/* Flash */}
      <div
        className="pointer-events-none absolute inset-0 bg-foreground opacity-0"
        style={{ animation: 'intro-flash 0.9s 1s ease-out forwards' }}
      />

      {/* Orb */}
      <img
        src={orb}
        alt=""
        width={1536}
        height={1536}
        className="pointer-events-none absolute h-[min(78vmin,720px)] w-[min(78vmin,720px)] object-contain opacity-0 mix-blend-screen"
        style={{ animation: 'intro-orb 1.6s 1.05s cubic-bezier(0.16,1,0.3,1) forwards' }}
      />

      {/* Wordmark */}
      <div className="relative flex flex-col items-center" style={{ perspective: '900px' }}>
        <h1 className="font-display flex text-[clamp(5rem,20vw,14rem)] leading-none tracking-tight text-glow">
          {LETTERS.map((l, i) => (
            <span
              key={l + i}
              className="inline-block opacity-0"
              style={{ animation: `intro-letter 1s ${1.5 + i * 0.12}s cubic-bezier(0.16,1,0.3,1) forwards`, transformOrigin: '50% 100%' }}
            >
              {l}
            </span>
          ))}
        </h1>
        <div
          className="rgb-line mt-2 h-px w-40 opacity-0"
          style={{ animation: 'intro-up 0.8s 2.3s ease-out forwards, rgb-slide 3s linear infinite' }}
        />
        <p
          className="mt-5 text-xs uppercase tracking-[0.5em] text-muted-foreground opacity-0"
          style={{ animation: 'intro-up 0.9s 2.5s ease-out forwards' }}
        >
          Intelligence · in liquid glass
        </p>
      </div>

      <button
        type="button"
        onClick={skip}
        className="liquid-glass absolute bottom-8 right-8 rounded-full px-4 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        Skip intro
      </button>
    </div>
  );
}
