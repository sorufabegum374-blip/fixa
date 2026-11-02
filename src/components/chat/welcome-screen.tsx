
import { Sparkles, Code, PenLine, Lightbulb, Compass, GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PROMPT_SUGGESTIONS } from '@/lib/data';
import type { PromptSuggestion } from '@/lib/types';
import { Logo } from '@/components/nova-logo';

const iconMap = {
  sparkles: Sparkles,
  code: Code,
  pen: PenLine,
  lightbulb: Lightbulb,
  compass: Compass,
  graduation: GraduationCap,
};

interface WelcomeScreenProps {
  onPickPrompt: (prompt: string) => void;
}

export function WelcomeScreen({ onPickPrompt }: WelcomeScreenProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-4 py-10 animate-fade-in">
      <div className="mb-6 flex flex-col items-center text-center">
        <Logo size="xl" withText={false} className="mb-5" />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          <span className="nova-gradient-text">Nova AI</span>
        </h1>
        <p className="mt-3 max-w-md text-balance text-muted-foreground">
          Your intelligent companion for ideas, writing, code, and creativity.
          How can I help you today?
        </p>
      </div>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2">
        {PROMPT_SUGGESTIONS.map((s: PromptSuggestion) => {
          const Icon = iconMap[s.icon];
          return (
            <button
              key={s.id}
              onClick={() => onPickPrompt(s.prompt)}
              className={cn(
                'group flex items-start gap-3 rounded-xl border border-border bg-card/60 p-4 text-left transition-all',
                'hover:border-primary/40 hover:bg-card hover:nova-glow-sm'
              )}
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/20">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-foreground">{s.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{s.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
