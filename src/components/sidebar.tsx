
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import {
  Plus,
  MessageSquare,
  Image as ImageIcon,
  Wrench,
  Settings,
  History,
  PanelLeftClose,
  Trash2,
  BookOpen,
  Mic,
  Package,
  LogOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/nova-logo';
import { Button } from '@/components/ui/button';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  threads: { id: string; title: string; createdAt: number }[];
  onNewChat: () => void;
  onSelectThread: (id: string) => void;
  activeThreadId: string | null;
}

const navItems = [
  { label: 'New Chat', icon: Plus, href: '/chat', action: 'new' as const },
  { label: 'Voice Chat', icon: Mic, href: '/voice' },
  { label: 'Image Generator', icon: ImageIcon, href: '/image-generator' },
  { label: 'AI Tools', icon: Wrench, href: '/tools' },
  { label: 'Minecraft Bedrock', icon: BookOpen, href: '/minecraft' },
  { label: 'Pack Creator', icon: Package, href: '/pack-creator' },
  { label: 'Bedrock Tools', icon: Wrench, href: '/bedrock-tools' },
  { label: 'Settings', icon: Settings, href: '/settings' },
];

export function Sidebar({
  open,
  onClose,
  threads,
  onNewChat,
  onSelectThread,
  activeThreadId,
}: SidebarProps) {
  const pathname = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<{ email?: string | undefined; name?: string | undefined } | null>(null);
  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUser({ email: data.user.email, name: (data.user.user_metadata?.['full_name'] as string | undefined) ?? undefined });
    });
  }, []);
  const signOut = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: '/login', replace: true });
  };
  const display = user?.name || user?.email || 'Fixa User';

  return (
    <>
      {/* Mobile backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-background/70 backdrop-blur-sm transition-opacity lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={cn(
          'fixed left-0 top-0 z-50 flex h-full w-72 flex-col border-r border-border bg-card/80 backdrop-blur-xl transition-transform duration-300 lg:static lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <Link to="/chat" className="transition-opacity hover:opacity-90">
            <Logo size="md" />
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground lg:hidden"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <PanelLeftClose className="h-5 w-5" />
          </Button>
        </div>

        {/* New Chat button */}
        <div className="p-3">
          <Button
            onClick={onNewChat}
            className="w-full justify-start gap-2 nova-gradient nova-glow-sm hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </Button>
        </div>

        {/* Nav */}
        <nav className="px-3 pb-2">
          {navItems.slice(1).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                to={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors',
                  active
                    ? 'bg-primary/15 text-foreground'
                    : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Chat History */}
        <div className="mt-2 flex-1 overflow-y-auto px-3">
          <div className="flex items-center gap-2 px-3 pb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <History className="h-3.5 w-3.5" />
            Chat History
          </div>
          {threads.length === 0 ? (
            <p className="px-3 text-xs text-muted-foreground/70">
              No conversations yet. Start a new chat to see history here.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {threads.map((thread) => (
                <li key={thread.id}>
                  <button
                    onClick={() => onSelectThread(thread.id)}
                    className={cn(
                      'group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                      activeThreadId === thread.id
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                    )}
                  >
                    <MessageSquare className="h-4 w-4 shrink-0 opacity-60" />
                    <span className="flex-1 truncate">{thread.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer / user */}
        <div className="flex items-center gap-1 border-t border-border p-3">
          <Link
            to="/settings"
            className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 transition-colors hover:bg-secondary"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-sm font-medium nova-gradient-text">
              {display.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="truncate text-sm font-medium">{display}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email ?? ''}</p>
            </div>
          </Link>
          <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-muted-foreground" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </aside>
    </>
  );
}
