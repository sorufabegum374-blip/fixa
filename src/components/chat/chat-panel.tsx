
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '@/lib/types';
import { WelcomeScreen } from '@/components/chat/welcome-screen';
import { MessageBubble } from '@/components/chat/message-bubble';
import { ChatInput } from '@/components/chat/chat-input';
import { LoadingDots } from '@/components/loading-dots';
import { Logo } from '@/components/nova-logo';
import { ModelPicker, useModels } from '@/components/chat/model-picker';
import { authHeaders } from '@/lib/auth-client';
import { AUTO_MODEL } from '@/lib/ai/registry';

let idCounter = 0;
const nextId = () => `m-${Date.now()}-${idCounter++}`;

interface ChatPanelProps {
  threadId: string | null;
}

export function ChatPanel({ threadId }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Reset when switching threads.
  useEffect(() => {
    abortRef.current?.abort();
    setMessages([]);
    setIsStreaming(false);
    return () => { abortRef.current?.abort(); };
  }, [threadId]);

  // Auto-scroll to bottom on new content.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const abortRef = useRef<AbortController | null>(null);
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
            else if (ev.type === 'text') { acc += ev.delta ?? ''; setReply(acc); }
            else if (ev.type === 'done') setReply(ev.reply ?? acc);
            else if (ev.type === 'error') throw new Error(ev.error);
          }
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        const message = err instanceof Error ? err.message : 'Something went wrong.';
        setReply(acc ? `${acc}\n\n⚠️ ${message}` : `⚠️ ${message}`);
      } finally {
        if (abortRef.current === ctrl) {
          setIsStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [messages, model]
  );

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const handlePickPrompt = useCallback((prompt: string) => {
    setDraft(prompt);
  }, []);

  const hasMessages = messages.length > 0;

  return (
    <div className="flex h-full flex-col">
      {/* Scrollable message area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {hasMessages ? (
          <div className="mx-auto w-full max-w-3xl">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {isStreaming && !messages.some((m) => m.role === 'assistant' && m === messages[messages.length - 1]) && (
              <div className="flex items-center gap-3 px-4 py-5 sm:px-6 animate-fade-in">
                <Logo size="sm" withText={false} />
                <LoadingDots className="ml-1" />
                <span className="text-sm text-muted-foreground">Nova is thinking…</span>
              </div>
            )}
            <div ref={bottomRef} className="h-4" />
          </div>
        ) : (
          <WelcomeScreen onPickPrompt={handlePickPrompt} />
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
