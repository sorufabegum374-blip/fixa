
import { useCallback, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { ChatPanel } from '@/components/chat/chat-panel';

let threadCounter = 0;

function newThreadId() {
  threadCounter += 1;
  return `local-${Date.now()}-${threadCounter}`;
}

export function ChatPage() {
  const [threads, setThreads] = useState<
    { id: string; title: string; createdAt: number }[]
  >([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const handleNewChat = useCallback(() => {
    setActiveThreadId(null);
  }, []);

  const handleSelectThread = useCallback((id: string) => {
    setActiveThreadId(id);
  }, []);

  return (
    <AppShell
      threads={threads}
      onNewChat={handleNewChat}
      onSelectThread={handleSelectThread}
      activeThreadId={activeThreadId}
    >
      <ChatPanel key={activeThreadId ?? 'new'} threadId={activeThreadId} />
    </AppShell>
  );
}
