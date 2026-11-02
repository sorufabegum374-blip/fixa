
import { useRef, useEffect, useState, type FormEvent } from 'react';
import { ArrowUp, Square, ImagePlus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ChatInputProps {
  onSend: (text: string, image?: string) => void;
  /** Show the image attach button (selected model can see images). */
  allowImage?: boolean;
  footer?: React.ReactNode;
  onStop?: () => void;
  isStreaming: boolean;
  disabled?: boolean;
  /** Prefilled value, e.g. when a prompt suggestion is picked. */
  draft?: string | undefined;
  onDraftConsumed?: () => void;
}

export function ChatInput({
  onSend,
  onStop,
  isStreaming,
  disabled,
  draft,
  onDraftConsumed,
  allowImage,
  footer,
}: ChatInputProps) {
  const [value, setValue] = useState('');
  const [image, setImage] = useState<string | undefined>();
  const [imageError, setImageError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pickImage = (file?: File) => {
    setImageError(null);
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type) || file.size > 4_000_000) {
      setImageError('Use a PNG, JPEG, WebP or GIF under 4 MB.');
      return;
    }
    const r = new FileReader();
    r.onload = () => setImage(String(r.result));
    r.readAsDataURL(file);
  };
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Autofill from a picked suggestion.
  useEffect(() => {
    if (draft !== undefined) {
      setValue(draft);
      onDraftConsumed?.();
      textareaRef.current?.focus();
    }
  }, [draft, onDraftConsumed]);

  // Auto-resize the textarea.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [value]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || disabled || isStreaming) return;
    onSend(trimmed, image);
    setValue('');
    setImage(undefined);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="border-t border-border bg-background/80 px-4 py-4 backdrop-blur-xl">
      <form
        onSubmit={handleSubmit}
        className="mx-auto w-full max-w-3xl"
      >
        <div
          className={cn(
            'flex items-end gap-2 rounded-2xl border border-border bg-card p-2 transition-all',
            'focus-within:border-primary/50 focus-within:nova-glow-sm'
          )}
        >
          {allowImage && (
            <>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }} />
              <button type="button" onClick={() => fileRef.current?.click()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground" aria-label="Attach image">
                <ImagePlus className="h-4 w-4" />
              </button>
            </>
          )}
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
            placeholder="Message Nova AI…"
            disabled={disabled}
            className="max-h-[200px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground disabled:opacity-50"
          />
          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground transition-colors hover:bg-secondary/70"
              aria-label="Stop generating"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!value.trim() || disabled}
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all',
                value.trim() && !disabled
                  ? 'nova-gradient nova-glow-sm hover:opacity-90'
                  : 'bg-secondary text-muted-foreground'
              )}
              aria-label="Send message"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
        {image && allowImage && (
          <div className="mt-2 flex items-center gap-2">
            <img src={image} alt="Attached" className="h-12 w-12 rounded-lg border border-border object-cover" />
            <button type="button" onClick={() => setImage(undefined)} className="text-xs text-muted-foreground hover:text-foreground" aria-label="Remove image"><X className="h-4 w-4" /></button>
          </div>
        )}
        {imageError && <p role="alert" className="mt-2 text-xs text-destructive">{imageError}</p>}
        <div className="mt-2 text-center text-xs text-muted-foreground/70">
          {footer ?? 'Nova AI may produce inaccurate information.'}
        </div>
      </form>
    </div>
  );
}
