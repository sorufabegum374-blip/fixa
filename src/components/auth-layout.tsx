import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '@/components/nova-logo';
import orb from '@/assets/fixa-glass-orb.jpg';

export function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] flex-col">
      {/* Ambient glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <img src={orb} alt="" width={1536} height={1536} className="absolute -right-40 -top-40 h-[42rem] w-[42rem] animate-float object-contain opacity-40 mix-blend-screen" />
      </div>

      <div className="relative flex flex-1 flex-col">
        <header className="flex items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Back to home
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
