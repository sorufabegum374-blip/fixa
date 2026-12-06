
import { useCallback, useEffect, useRef, useState, type UIEvent } from 'react';
import { ArrowDown } from 'lucide-react';
import type { ChatMessage } from '@/lib/types';
import { WelcomeScreen } from '@/components/chat/welcome-screen';
import { MessageBubble } from '@/components/chat/message-bubble';
import { ChatInput } from '@/components/chat/chat-input';
import { LoadingDots } from '@/components/loading-dots';
import { Logo } from '@/components/nova-logo';
import { ModelPicker, useModels } from '@/components/chat/model-picker';
import { authHeaders } from '@/lib/auth-client';
import { AUTO_MODEL } from '@/lib/ai/registry';
import { Button } from '@/components/ui/button';

let idCounter = 0;
const nextId = () => `m-${Date.now()}-${idCounter++}`;

interface ChatPanelProps {
  threadId: string | null;
}

export function ChatPanel({ threadId }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [activity, setActivity] = useState<string | null>(null);
  const [showScrollToLatest, setShowScrollToLatest] = useState(false);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const element = scrollRef.current;
    if (!element) return;
    followLatestRef.current = true;
    element.scrollTo({ top: element.scrollHeight, behavior });
    setShowScrollToLatest(false);
  }, []);

  const handleScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    const nearBottom = element.scrollHeight - element.clientHeight - element.scrollTop < 96;
    followLatestRef.current = nearBottom;
    setShowScrollToLatest(!nearBottom);
  }, []);

  // Reset when switching threads.
  useEffect(() => {
    abortRef.current?.abort();
    setMessages([]);
    setIsStreaming(false);
    setActivity(null);
    followLatestRef.current = true;
    setShowScrollToLatest(false);
    return () => { abortRef.current?.abort(); };
  }, [threadId]);

  // Follow streamed text only while the reader is already near the latest message.
  useEffect(() => {
    if (followLatestRef.current) scrollToLatest('auto');
  }, [messages, isStreaming, activity, scrollToLatest]);

  const [model, setModel] = useState<string>(AUTO_MODEL);
  useEffect(() => { setModel(localStorage.getItem('nova:model') ?? AUTO_MODEL); }, []);
  const [modelNote, setModelNote] = useState<string | null>(null);
  const { data: modelData } = useModels();
  const chosen = modelData?.models.find((m) => m.id === model);
  const allowImage = model === AUTO_MODEL ? Boolean(modelData?.models.some((m) => m.vision && m.available)) : Boolean(chosen?.vision);
  const pickModel = (v: string) => { setModel(v); localStorage.setItem('nova:model', v); };

  const handleSend = useCallback(
    async (text: string, image?: string) => {
      const history = messages.filter((m) => !m.content.startsWith('⚠️')).map((m) => ({ role: m.role, content: m.content }));
      const userMsg: ChatMessage = { id: nextId(), role: 'user', content: image ? `${text}\n\n_(image attached)_` : text, createdAt: Date.now() };
      const replyId = nextId();
      setMessages((prev) => [...prev, userMsg]);
      setIsStreaming(true);
      setActivity(/\b(code|coding|program|programming|script|function|debug|bug|typescript|javascript|python|html|css|sql|java)\b/i.test(text) ? 'Working on code' : 'Thinking');
      followLatestRef.current = true;
      setShowScrollToLatest(false);
      setModelNote(null);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      let acc = '';
      const setReply = (content: string) =>
        setMessages((prev) => {
          const rest = prev.filter((m) => m.id !== replyId);
          return [...rest, { id: replyId, role: 'assistant', content, createdAt: Date.now() }];
        });
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          signal: ctrl.signal,
          headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ message: text, history, model, image, stream: true }),
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error || `Request failed (${res.status})`);
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i); buf = buf.slice(i + 1);
            if (!line.trim()) continue;
            const ev = JSON.parse(line) as { type: string; delta?: string; reply?: string; error?: string; label?: string; note?: string };
            if (ev.type === 'model') setModelNote(ev.note ?? `Answering with ${ev.label}`);
            else if (ev.type === 'activity') setActivity(ev.label ?? 'Thinking');
            else if (ev.type === 'text') { setActivity(null); acc += ev.delta ?? ''; setReply(acc); }
            else if (ev.type === 'done') { setActivity(null); setReply(ev.reply ?? acc); }
            else if (ev.type === 'error') throw new Error(ev.error);
          }
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Something went wrong.';
        setReply(acc ? `${acc}\n\n⚠️ ${message}` : `⚠️ ${message}`);
      } finally {
        if (abortRef.current === ctrl) {
          setActivity(null);
          setIsStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [messages, model]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setActivity(null);
    setIsStreaming(false);
  }, []);

  const handlePickPrompt = useCallback((prompt: string) => {
    setDraft(prompt);
  }, []);

  const hasMessages = messages.length > 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Scrollable message area */}
      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} onScroll={handleScroll} className="h-full min-h-0 overflow-y-auto overscroll-contain touch-pan-y">
          {hasMessages ? (
            <div className="mx-auto w-full max-w-3xl">
              {messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
              {isStreaming && (
                <div role="status" aria-live="polite" aria-atomic="true" className="flex items-center gap-3 px-4 py-5 sm:px-6 animate-fade-in">
                  <Logo size="sm" withText={false} />
                  <LoadingDots className="ml-1" />
                  <span className="text-sm text-muted-foreground">{activity ?? 'Thinking'}</span>
                </div>
              )}
              <div className="h-4" />
            </div>
          ) : (
            <WelcomeScreen onPickPrompt={handlePickPrompt} />
          )}
        </div>
        {showScrollToLatest && hasMessages && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Scroll to latest"
            aria-label="Scroll to latest message"
            onClick={() => scrollToLatest()}
            className="absolute bottom-3 right-4 z-10 rounded-full shadow-lg"
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
        )}
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 px-4 pt-2">
        <ModelPicker value={model} onChange={pickModel} />
        {modelNote && <p role="status" className="text-xs text-muted-foreground">{modelNote}</p>}
      </div>
      <ChatInput
        allowImage={allowImage}
        onSend={handleSend}
        onStop={handleStop}
        isStreaming={isStreaming}
        draft={draft}
        onDraftConsumed={() => setDraft(undefined)}
      />
    </div>
  );
}
