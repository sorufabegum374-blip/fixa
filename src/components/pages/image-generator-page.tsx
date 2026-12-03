import { authHeaders } from '@/lib/auth-client';

import { useState, type FormEvent } from 'react';
import { Image as ImageIcon, Wand2, Loader2, Download, AlertCircle } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

interface GeneratedImage {
  id: string;
  prompt: string;
  url: string;
  createdAt: number;
}

const STYLE_OPTIONS = [
  { value: 'photorealistic', label: 'Photorealistic' },
  { value: 'digital-art', label: 'Digital Art' },
  { value: 'anime', label: 'Anime' },
  { value: '3d-render', label: '3D Render' },
  { value: 'oil-painting', label: 'Oil Painting' },
  { value: 'cyberpunk', label: 'Cyberpunk' },
];

const SIZE_OPTIONS = [
  { value: 'square', label: '1:1 Square' },
  { value: 'portrait', label: '9:16 Portrait' },
  { value: 'landscape', label: '16:9 Landscape' },
];

export function ImageGeneratorPage() {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState('photorealistic');
  const [size, setSize] = useState('square');
  const [engine, setEngine] = useState<'builtin' | 'stability'>('builtin');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [images, setImages] = useState<GeneratedImage[]>([]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(engine === 'stability' ? '/api/image?provider=stability' : '/api/image', {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prompt, style, size }),
      });
      const text = await res.text();
      let data: { url?: string; error?: string } | null = null;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error('The image service returned an unexpected response. Please try again.');
      }
      if (!res.ok) throw new Error(data?.error || 'Generation failed');
      if (!data?.url) throw new Error('The image service returned no image. Please try again.');
      const imageUrl: string = data.url;

      setImages((prev) => [
        {
          id: `img-${Date.now()}`,
          prompt,
          url: imageUrl,
          createdAt: Date.now(),
        },
        ...prev,
      ]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const sizeAspect =
    size === 'portrait' ? 'aspect-[9/16]' : size === 'landscape' ? 'aspect-[16/9]' : 'aspect-square';

  return (
    <AppShell
      threads={[]}
      onNewChat={() => {}}
      onSelectThread={() => {}}
      activeThreadId={null}
    >
      <div className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
          {/* Header */}
          <div className="mb-8 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <ImageIcon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Image Generator</h1>
              <p className="text-sm text-muted-foreground">
                Describe anything and bring it to life.
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
            {/* Controls */}
            <div className="rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl">
              <form onSubmit={handleGenerate} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="prompt">Prompt</Label>
                  <Input
                    id="prompt"
                    placeholder="A serene mountain lake at sunrise…"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Image AI</Label>
                  <Select value={engine} onValueChange={(v) => setEngine(v as 'builtin' | 'stability')}>
                    <SelectTrigger className="w-full">
                      <SelectValue>{engine === 'stability' ? 'Stability AI (your key)' : 'Built-in (no key needed)'}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="builtin">Built-in (no key needed)</SelectItem>
                      <SelectItem value="stability">Stability AI (your key)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Style</Label>
                  <Select value={style} onValueChange={setStyle}>
                    <SelectTrigger className="w-full">
                      <SelectValue>{STYLE_OPTIONS.find((o) => o.value === style)?.label}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {STYLE_OPTIONS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Aspect ratio</Label>
                  <Select value={size} onValueChange={setSize}>
                    <SelectTrigger className="w-full">
                      <SelectValue>{SIZE_OPTIONS.find((o) => o.value === size)?.label}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {SIZE_OPTIONS.map((s) => (
                        <SelectItem key={s.value} value={s.value}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="w-full nova-gradient nova-glow-sm hover:opacity-95"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Wand2 className="mr-2 h-4 w-4" />
                      Generate Image
                    </>
                  )}
                </Button>
              </form>
            </div>

            {/* Gallery */}
            <div className="min-h-[300px]">
              {loading && (
                <div
                  className={cn(
                    'flex w-full items-center justify-center rounded-2xl border border-dashed border-border bg-card/40',
                    sizeAspect
                  )}
                >
                  <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="text-sm">Creating your image…</p>
                  </div>
                </div>
              )}

              {!loading && images.length === 0 && (
                <div
                  className={cn(
                    'flex w-full items-center justify-center rounded-2xl border border-dashed border-border bg-card/40',
                    sizeAspect
                  )}
                >
                  <div className="flex flex-col items-center gap-3 text-muted-foreground">
                    <ImageIcon className="h-10 w-10 opacity-40" />
                    <p className="text-sm">Your generated images will appear here.</p>
                  </div>
                </div>
              )}

              {images.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {images.map((img) => (
                    <div
                      key={img.id}
                      className="group overflow-hidden rounded-2xl border border-border bg-card animate-fade-in"
                    >
                      <div className={cn('relative w-full overflow-hidden', sizeAspect)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={img.url}
                          alt={img.prompt}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/80 to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100">
                          <a
                            href={img.url}
                            download
                            className="flex items-center gap-1.5 rounded-lg bg-foreground/10 px-2.5 py-1.5 text-xs text-primary-foreground backdrop-blur-sm transition-colors hover:bg-foreground/20"
                          >
                            <Download className="h-3.5 w-3.5" /> Download
                          </a>
                        </div>
                      </div>
                      <div className="p-3">
                        <p className="line-clamp-2 text-xs text-muted-foreground">{img.prompt}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
