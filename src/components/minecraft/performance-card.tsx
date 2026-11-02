import type { ReactNode } from 'react';
import { Cpu, Smartphone, AlertTriangle, Lightbulb } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PERFORMANCE_TIERS, type PerformanceAnalysis, type PerformanceTier } from '@/lib/minecraft/performance';

interface PerformanceCardProps {
  analysis: PerformanceAnalysis;
  selectedTier: PerformanceTier;
  onSelectTier: (tier: PerformanceTier) => void;
}

const TIERS = Object.keys(PERFORMANCE_TIERS) as PerformanceTier[];

export function PerformanceCard({ analysis, selectedTier, onSelectTier }: PerformanceCardProps) {
  const budget = PERFORMANCE_TIERS[selectedTier];
  const overBudget = analysis.estimatedRamMb > budget.maxRecommendedRamMb;

  return (
    <div className="rounded-2xl border border-border bg-card/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-5 w-5 text-primary" />
          <h2 className="text-base font-medium">Performance profile</h2>
        </div>
        <div className="flex gap-1 rounded-lg border border-border bg-background/60 p-1" role="group" aria-label="Performance tier">
          {TIERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onSelectTier(t)}
              aria-pressed={selectedTier === t}
              className={cn(
                'rounded-md px-3 py-1 text-xs font-medium transition-colors',
                selectedTier === t ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <p className="mb-4 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{budget.targetDevice}.</span> {budget.description}
      </p>

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Estimated RAM" value={`${analysis.estimatedRamMb} MB`} warn={overBudget} hint={`Budget ${budget.maxRecommendedRamMb} MB`} />
        <Stat label="Texture memory" value={`${analysis.textureMemoryMb} MB`} />
        <Stat label="Custom entities" value={String(analysis.entityCountEstimate)} warn={analysis.entityCountEstimate > budget.maxEntityComplexity} />
        <Stat
          label="Galaxy A10"
          value={analysis.compatibleWithTestingDevice ? 'Compatible' : 'Not compatible'}
          warn={!analysis.compatibleWithTestingDevice}
          icon={<Smartphone className="h-3.5 w-3.5" />}
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
        {analysis.hasScriptApi && <span className="rounded border border-border px-2 py-0.5">Script API</span>}
        {analysis.hasPbr && <span className="rounded border border-border px-2 py-0.5">PBR / Vibrant Visuals</span>}
        {analysis.hasParticles && <span className="rounded border border-border px-2 py-0.5">Particles</span>}
      </div>

      {(analysis.warnings.length > 0 || analysis.optimizationSuggestions.length > 0 || analysis.deviceRecommendations.length > 0) && (
        <div className="mt-4 grid gap-3 text-xs md:grid-cols-2">
          <div className="space-y-1">
            {analysis.warnings.map((w, i) => (
              <p key={i} className="flex gap-1.5 text-destructive">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
              </p>
            ))}
            {analysis.deviceRecommendations.map((d, i) => (
              <p key={i} className="flex gap-1.5 text-muted-foreground">
                <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {d}
              </p>
            ))}
          </div>
          <div className="space-y-1">
            {analysis.optimizationSuggestions.map((s, i) => (
              <p key={i} className="flex gap-1.5 text-muted-foreground">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> {s}
              </p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, hint, warn, icon }: { label: string; value: string; hint?: string; warn?: boolean; icon?: ReactNode }) {
  return (
    <div className={cn('rounded-lg border bg-background/60 p-3', warn ? 'border-destructive/50' : 'border-border')}>
      <p className="flex items-center gap-1 text-[11px] uppercase tracking-wider text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className={cn('mt-1 text-sm font-semibold', warn ? 'text-destructive' : 'text-foreground')}>{value}</p>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
