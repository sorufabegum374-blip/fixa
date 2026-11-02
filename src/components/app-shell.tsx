
import { useState, useCallback } from 'react';
import { PanelLeft, Sparkles } from 'lucide-react';
import { Sidebar } from '@/components/sidebar';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/nova-logo';

interface AppShellProps {
  children: React.ReactNode;
  threads: { id: string; title: string; createdAt: number }[];
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  activeThreadId: string | null;
}

export function AppShell({
  children,
  threads,
  onNewChat,
  onSelectThread,
  activeThreadId,
}: AppShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNewChat = useCallback(() => {
    onNewChat();
    setSidebarOpen(false);
  }, [onNewChat]);

  const handleSelectThread = useCallback(
    (id: string) => {
      onSelectThread(id);
      setSidebarOpen(false);
    },
    [onSelectThread]
  );

  return (
    <div className="flex h-[100dvh] overflow-hidden">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        threads={threads}
        onNewChat={handleNewChat}
        onSelectThread={handleSelectThread}
        activeThreadId={activeThreadId}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (mobile) */}
        <header className="flex h-16 items-center gap-3 border-b border-border bg-card/60 px-4 backdrop-blur-xl lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <PanelLeft className="h-5 w-5" />
          </Button>
          <Logo size="sm" />
        </header>

        <main className="min-h-0 flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
