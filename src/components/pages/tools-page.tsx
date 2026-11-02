
import { Link } from '@tanstack/react-router';
import {
  MessageSquare,
  Image as ImageIcon,
  FileText,
  Languages,
  Code,
  Search,
  Brain,
  Mic,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { AI_TOOLS } from '@/lib/data';
import { FreeToolsPanel } from '@/components/free-tools-panel';
import type { AITool } from '@/lib/types';
import { cn } from '@/lib/utils';

const iconMap = {
  messageSquare: MessageSquare,
  image: ImageIcon,
  fileText: FileText,
  languages: Languages,
  code: Code,
  brain: Brain,
  mic: Mic,
  search: Search,
};

export function ToolsPage() {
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
          <div className="mb-8">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">AI Tools</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              A growing suite of AI-powered tools. New tools are added regularly.
            </p>
          </div>

          <FreeToolsPanel />
          {/* Tools grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AI_TOOLS.map((tool: AITool) => {
              const Icon = iconMap[tool.icon];
              const available = tool.status === 'available';
              const content = (
                <div
                  className={cn(
                    'group flex h-full flex-col rounded-2xl border border-border bg-card/60 p-5 backdrop-blur-xl transition-all',
                    available
                      ? 'hover:border-primary/40 hover:bg-card hover:nova-glow-sm'
                      : 'opacity-75'
                  )}
                >
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/20">
                      <Icon className="h-5 w-5" />
                    </div>
                    {tool.status === 'coming-soon' && (
                      <Badge variant="secondary" className="text-xs">
                        Coming soon
                      </Badge>
                    )}
                  </div>
                  <div className="mb-1 flex items-center gap-2">
                    <h3 className="font-medium text-foreground">{tool.name}</h3>
                  </div>
                  <p className="mb-4 flex-1 text-sm text-muted-foreground">
                    {tool.description}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{tool.category}</span>
                    {available && (
                      <span className="flex items-center gap-1 text-sm font-medium text-primary transition-transform group-hover:translate-x-0.5">
                        Open <ArrowRight className="h-4 w-4" />
                      </span>
                    )}
                  </div>
                </div>
              );

              return available ? (
                <Link key={tool.id} to={tool.href}>
                  {content}
                </Link>
              ) : (
                <div key={tool.id}>{content}</div>
              );
            })}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
