// Shared domain types for Nova AI.
// These describe the shape of data that flows through the UI.
// AI provider integration is wired up later; these types let the
// UI be built now without fake responses.

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
}

export interface ChatThread {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
}

export interface PromptSuggestion {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  icon: 'sparkles' | 'code' | 'pen' | 'lightbulb' | 'compass' | 'graduation';
}

export interface AITool {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: 'messageSquare' | 'image' | 'fileText' | 'languages' | 'code' | 'brain' | 'mic' | 'search';
  status: 'available' | 'coming-soon';
  href: string;
}

export interface GeneratedImage {
  id: string;
  prompt: string;
  url: string;
  createdAt: number;
}

export interface NovaMemory {
  id: string;
  content: string;
  category: string;
  created_at: string;
}
