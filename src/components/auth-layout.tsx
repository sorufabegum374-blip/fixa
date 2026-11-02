import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/nova-logo';

export function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col">
      {/* Ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 right-0 h-96 w-96 rounded-full bg-primary/20 blur-[120px]" />
        <div className="absolute bottom-0 -left-20 h-80 w-80 rounded-full bg-accent/15 blur-[120px]" />
      </div>

      <div className="relative flex flex-1 flex-col">
        <header className="flex items-center justify-between px-6 py-5">
          <Link to="/chat" className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Back to app
          </Link>
          <Logo size="sm" />
        </header>

        <div className="flex flex-1 items-center justify-center px-4 py-10">
          {children}
        </div>
      </div>
    </div>
  );
}
