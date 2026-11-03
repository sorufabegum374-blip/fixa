import { useQuery } from '@tanstack/react-query';
import { Info } from 'lucide-react';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { authHeaders } from '@/lib/auth-client';
import { AUTO_MODEL, FAMILY_LABELS, type ModelFamily, type ModelInfo, type ProviderId } from '@/lib/ai/registry';

export interface ModelsResponse {
  providers: { id: ProviderId; label: string; free: boolean; limits: string; signupUrl: string; secret: string; configured: boolean }[];
  models: (ModelInfo & { available: boolean; status?: string })[];
}

export function useModels() {
  return useQuery({
    queryKey: ['ai-models'],
    queryFn: async (): Promise<ModelsResponse> => {
      const res = await fetch('/api/models', { headers: await authHeaders() });
      if (!res.ok) throw new Error('Could not load models');
      return res.json();
    },
    staleTime: 60_000,
  });
}

const BUILT_IN_ORDER: ModelFamily[] = ['openai', 'anthropic', 'google'];
/** Optional personal-key providers: only listed in the menu once a key is added. */
const PERSONAL = new Set<ProviderId>(['openai', 'anthropic']);

function ModelItem({ m }: { m: ModelsResponse['models'][number] }) {
  return (
    <SelectItem value={m.id} disabled={!m.available} className="text-xs">
      {m.label} · {m.strengths.join(', ')}{m.status === 'rate-limited' ? ' · busy, retry in ~1 min' : ''}
    </SelectItem>
  );
}

export function ModelPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useModels();
  const providers = data?.providers ?? [];
  const models = data?.models ?? [];
  const builtIn = providers.find((p) => p.id === 'lovable');
  return (
    <div className="flex items-center gap-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label="AI model" className="h-8 w-[220px] text-xs">
          <SelectValue placeholder="Model" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO_MODEL}>Auto (best free model available)</SelectItem>
          {BUILT_IN_ORDER.map((fam) => {
            const list = models.filter((m) => m.provider === 'lovable' && m.family === fam);
            if (!list.length) return null;
            return (
              <SelectGroup key={`built-in-${fam}`}>
                <SelectLabel className="text-xs">
                  {FAMILY_LABELS[fam]} · built-in{builtIn?.configured === false ? ' — not available' : ' — ready, no API key needed'}
                </SelectLabel>
                {list.map((m) => <ModelItem key={m.id} m={m} />)}
              </SelectGroup>
            );
          })}
          {providers.filter((p) => p.id !== 'lovable' && (!PERSONAL.has(p.id) || p.configured)).map((p) => (
            <SelectGroup key={p.id}>
              <SelectLabel className="text-xs">
                {p.label}{p.configured ? '' : ' — key not added'}
              </SelectLabel>
              {models.filter((m) => m.provider === p.id).map((m) => <ModelItem key={m.id} m={m} />)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      <Popover>
        <PopoverTrigger className="rounded-md p-1 text-muted-foreground hover:text-foreground" aria-label="Usage limits">
          <Info className="h-4 w-4" />
        </PopoverTrigger>
        <PopoverContent className="w-80 space-y-3 text-xs">
          <p className="font-medium">Usage limits — none of these are unlimited</p>
          {providers.map((p) => (
            <div key={p.id}>
              <p className="font-medium">{p.label} {p.configured ? '✓ ready' : '· not set up'}</p>
              <p className="text-muted-foreground">{p.limits}</p>
            </div>
          ))}
          <p className="text-muted-foreground">If a free model hits its limit or fails, Nova switches to the next free model and tells you. Built-in OpenAI, Claude and Gemini models need no API key; they use your workspace AI allowance and are never used unless you pick them.</p>
        </PopoverContent>
      </Popover>
    </div>
  );
}
