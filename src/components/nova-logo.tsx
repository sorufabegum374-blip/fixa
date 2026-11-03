import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  withText?: boolean;
}

const sizeMap = {
  sm: { mark: 'h-7 w-7 rounded-[9px]', text: 'text-lg' },
  md: { mark: 'h-9 w-9 rounded-[11px]', text: 'text-xl' },
  lg: { mark: 'h-12 w-12 rounded-[14px]', text: 'text-2xl' },
  xl: { mark: 'h-20 w-20 rounded-[24px]', text: 'text-4xl' },
};

/** Fixa brand mark: a liquid-glass squircle with a spectral RGB ring and a faceted "F". */
export function FixaMark({ className }: { className?: string }) {
  return (
    <div className={cn('rgb-ring shrink-0', className)}>
      <div className="liquid-glass-strong flex h-full w-full items-center justify-center rounded-[inherit] border-0">
        <svg viewBox="0 0 24 24" fill="none" className="h-[55%] w-[55%] text-foreground" aria-hidden="true">
          <path d="M6 3.5h11.5a.5.5 0 0 1 .4.8l-1.9 2.5a1 1 0 0 1-.8.4H10v3.3h5.2a.5.5 0 0 1 .4.8l-1.9 2.5a1 1 0 0 1-.8.4H10V20a.5.5 0 0 1-.8.4l-3-2.2a1 1 0 0 1-.4-.8V4a.5.5 0 0 1 .5-.5Z" fill="currentColor" />
          <path d="M6 3.5h11.5a.5.5 0 0 1 .4.8L16 6.8" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.6" />
        </svg>
      </div>
    </div>
  );
}

export function Logo({ className, size = 'md', withText = true }: LogoProps) {
  const s = sizeMap[size];
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <FixaMark className={s.mark} />
      {withText && (
        <span className={cn('font-display tracking-tight', s.text)}>
          <span className="nova-gradient-text">Fixa</span>
        </span>
      )}
    </div>
  );
}
