import { useRef, useState, type PointerEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, AudioLines, Boxes, Brain, ImageIcon, MessageSquare, Play, Wrench } from 'lucide-react';
import orb from '@/assets/fixa-glass-orb.jpg';
import { Logo } from '@/components/nova-logo';
import { FixaIntro } from '@/components/intro/fixa-intro';
import { cn } from '@/lib/utils';

const FEATURES = [
  { icon: MessageSquare, title: 'Chat with every frontier model', body: 'GPT-6 Astra, Claude Opus 5.5, Gemini and more — switch in one tap, no API keys.', span: 'md:col-span-2' },
  { icon: AudioLines, title: 'Live voice', body: 'Talk naturally. Fixa listens and answers in real time.', span: '' },
  { icon: ImageIcon, title: 'Image studio', body: 'From photoreal to anime, rendered in seconds.', span: '' },
  { icon: Boxes, title: 'Minecraft Pack Creator', body: 'Describe an idea, get a validated Bedrock add-on — manifests, textures and all.', span: 'md:col-span-2' },
  { icon: Wrench, title: 'Bedrock tools', body: 'Commands, fixes and research, grounded in real sources.', span: '' },
  { icon: Brain, title: 'Remembers you', body: 'Save what matters and Fixa carries it into every chat.', span: 'md:col-span-2' },
];

const MODELS = ['GPT-6 Astra', 'Claude Opus 5.5', 'Claude Sonnet 5', 'GPT-5.5', 'Gemini 3 Flash', 'Claude Haiku 4.5', 'GPT-5.4 Mini', 'Qwen', 'Gemma'];

function GlassCard({ icon: Icon, title, body, className }: { icon: typeof MessageSquare; title: string; body: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !ref.current) return;
    ref.current.style.setProperty('--mx', `${e.clientX - r.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - r.top}px`);
  };
  return (
    <div
      ref={ref}
      onPointerMove={move}
      className={cn('liquid-glass group overflow-hidden rounded-3xl p-7 transition-transform duration-500 hover:-translate-y-1', className)}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: 'radial-gradient(22rem circle at var(--mx) var(--my), oklch(1 0 0 / 0.09), transparent 60%)' }}
      />
      <div className="rgb-ring mb-6 inline-flex h-11 w-11 rounded-2xl">
        <div className="glass-core flex h-full w-full items-center justify-center rounded-[inherit]">
          <Icon className="h-5 w-5" />
        </div>
      </div>
      <h3 className="text-lg font-medium tracking-tight">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
  );
}

export function LandingPage() {
  const [replay, setReplay] = useState(0);
  const [ready, setReady] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const onHeroMove = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTilt({ x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 });
  };

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden">
      <FixaIntro replayKey={replay} onDone={() => setReady(true)} />

      {/* Nav */}
      <header className="fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <nav className="liquid-glass flex w-full max-w-5xl items-center justify-between rounded-full py-2 pl-5 pr-2">
          <Logo size="sm" />
          <div className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#features" className="transition-colors hover:text-foreground">Features</a>
            <a href="#models" className="transition-colors hover:text-foreground">Models</a>
            <button type="button" onClick={() => { setReady(false); setReplay((n) => n + 1); }} className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground">
              <Play className="h-3 w-3" /> Replay intro
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <Link to="/login" className="rounded-full px-4 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground">Sign in</Link>
            <Link to="/chat" className="nova-gradient rounded-full px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90">Open Fixa</Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section onPointerMove={onHeroMove} className="relative flex min-h-[100dvh] flex-col items-center justify-center px-6 pt-24 text-center">
        <img
          src={orb}
          alt="Iridescent liquid glass sculpture refracting red, green and blue light"
          width={1536}
          height={1536}
          className="pointer-events-none absolute left-1/2 top-1/2 h-[min(92vmin,860px)] w-[min(92vmin,860px)] object-contain opacity-45 mix-blend-screen transition-transform duration-700 ease-out"
          style={{ transform: `translate(calc(-50% + ${tilt.x * -30}px), calc(-50% + ${tilt.y * -30}px)) rotate(${tilt.x * 8}deg)` }}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_40%_35%_at_50%_58%,var(--background)_0%,transparent_100%)] opacity-80" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-background to-transparent" />

        <div className={cn('relative transition-all duration-1000', ready ? 'translate-y-0 opacity-100 blur-0' : 'translate-y-6 opacity-0 blur-md')}>
          <div className="liquid-glass mx-auto mb-8 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs text-muted-foreground">
            <span className="rgb-line h-1.5 w-1.5 rounded-full" />
            Now with GPT-6 Astra &amp; Claude Opus 5.5 — no API keys
          </div>
          <h1 className="font-display mx-auto max-w-4xl text-[clamp(3.2rem,9vw,7.5rem)] leading-[0.92] tracking-tight">
            Intelligence,
            <br />
            <span className="rgb-text italic">in liquid glass.</span>
          </h1>
          <p className="mx-auto mt-7 max-w-xl text-balance text-base text-muted-foreground sm:text-lg">
            Fixa brings the world's best AI models into one beautifully calm space — for chat, voice, images and Minecraft creation.
          </p>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <Link to="/chat" className="rgb-ring group rounded-full">
              <span className="nova-gradient inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-medium">
                Start chatting <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
            <Link to="/signup" className="liquid-glass rounded-full px-7 py-3.5 text-sm font-medium transition-colors hover:bg-secondary">
              Create free account
            </Link>
          </div>
        </div>
      </section>

      {/* Model marquee */}
      <section id="models" className="relative border-y border-border py-6">
        <div className="flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
          <div className="flex shrink-0 animate-[marquee_40s_linear_infinite] gap-12 pr-12">
            {[...MODELS, ...MODELS].map((m, i) => (
              <span key={i} className="whitespace-nowrap font-display text-2xl text-muted-foreground/80">{m}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-6 py-28">
        <p className="text-xs uppercase tracking-[0.4em] text-muted-foreground">Everything, one place</p>
        <h2 className="font-display mt-4 max-w-2xl text-5xl leading-[1] tracking-tight sm:text-6xl">
          Crafted to feel <span className="italic nova-gradient-text">effortless.</span>
        </h2>
        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-3">
          {FEATURES.map((f) => <GlassCard key={f.title} icon={f.icon} title={f.title} body={f.body} className={f.span} />)}
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-6 pb-28">
        <div className="liquid-glass-strong relative mx-auto max-w-5xl overflow-hidden rounded-[2.5rem] px-8 py-20 text-center">
          <div className="rgb-line absolute inset-x-0 top-0 h-px" />
          <h2 className="font-display text-5xl tracking-tight sm:text-6xl">Meet Fixa.</h2>
          <p className="mx-auto mt-4 max-w-md text-muted-foreground">Sign in and start your first conversation in seconds.</p>
          <Link to="/chat" className="nova-gradient mt-9 inline-flex items-center gap-2 rounded-full px-7 py-3.5 text-sm font-medium transition-opacity hover:opacity-90">
            Open Fixa <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="flex flex-col items-center justify-between gap-4 border-t border-border px-8 py-8 text-xs text-muted-foreground sm:flex-row">
        <Logo size="sm" />
        <p>© {new Date().getFullYear()} Fixa. Built with care.</p>
      </footer>
    </div>
  );
}
