// Storage for imported knowledge. The interface is tiny so the same code can later sit on a database table;
// today it uses any localStorage-like object (browser) or memory (tests, server).
import type { KnowledgeEntry } from './types';

export interface KnowledgeStore { list(): KnowledgeEntry[]; add(entries: KnowledgeEntry[]): void; remove(id: string): void; clear(): void }
export interface StorageLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export const KNOWLEDGE_KEY = 'fixa.knowledge.v1';
const MAX_ENTRIES = 40;

const valid = (e: any): e is KnowledgeEntry => e && typeof e.id === 'string' && typeof e.title === 'string' && Array.isArray(e.kinds) && Array.isArray(e.tags) && Array.isArray(e.architecture) && Array.isArray(e.insights) && Array.isArray(e.templates);

export function createStorageStore(storage: StorageLike, key = KNOWLEDGE_KEY): KnowledgeStore {
  const read = (): KnowledgeEntry[] => { try { const v = JSON.parse(storage.getItem(key) ?? '[]'); return Array.isArray(v) ? v.filter(valid) : []; } catch { return []; } };
  const write = (list: KnowledgeEntry[]) => {
    try { storage.setItem(key, JSON.stringify(list)); }
    catch { // quota: retry without templates (the biggest part), the architecture notes still help
      try { storage.setItem(key, JSON.stringify(list.map((e) => ({ ...e, templates: e.templates.slice(0, 3) })))); }
      catch { throw new Error('Browser storage is full. Remove some imported knowledge and try again.'); }
    }
  };
  return {
    list: read,
    add(entries) { const byId = new Map(read().map((e) => [e.id, e])); for (const e of entries) byId.set(e.id, e); write([...byId.values()].slice(-MAX_ENTRIES)); },
    remove(id) { write(read().filter((e) => e.id !== id)); },
    clear() { storage.removeItem(key); },
  };
}

export function createMemoryStore(): KnowledgeStore {
  const m = new Map<string, string>();
  return createStorageStore({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) });
}
