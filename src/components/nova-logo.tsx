import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  withText?: boolean;
}

const sizeMap = {
  sm: { mark: 'h-7 w-7', text: 'text-lg' },
  md: { mark: 'h-9 w-9', text: 'text-xl' },
  lg: { mark: 'h-12 w-12', text: 'text-2xl' },
  xl: { mark: 'h-20 w-20', text: 'text-4xl' },
};

export function Logo({ className, size = 'md', withText = true }: LogoProps) {
  const s = sizeMap[size];
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'relative flex items-center justify-center rounded-xl nova-gradient nova-glow-sm shrink-0',
          s.mark
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-1/2 w-1/2 text-primary-foreground"
          aria-hidden="true"
        >
          {/* Fixa star burst */}
          <path
            d="M12 2c.4 3.8 1.9 5.3 5.7 5.7-3.8.4-5.3 1.9-5.7 5.7-.4-3.8-1.9-5.3-5.7-5.7C9.1 7.3 10.6 5.8 11 2z"
            fill="currentColor"
          />
          <path
            d="M12 13c.25 2.4 1.2 3.35 3.6 3.6-2.4.25-3.35 1.2-3.6 3.6-.25-2.4-1.2-3.35-3.6-3.6 2.4-.25 3.35-1.2 3.6-3.6z"
            fill="currentColor"
            opacity="0.7"
          />
        </svg>
      </div>
      {withText && (
        <span className={cn('font-semibold tracking-tight', s.text)}>
          <span className="nova-gradient-text">Fixa</span>{' '}
          <span className="text-foreground/80">AI</span>
        </span>
      )}
    </div>
  );
}
