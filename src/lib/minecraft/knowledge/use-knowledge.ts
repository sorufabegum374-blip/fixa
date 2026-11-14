// React hook: import files, keep them in browser storage, and build the reference block for a generation.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createStorageStore, importBytes, selectKnowledge, type KnowledgeEntry, type KnowledgeStore, type PackKind, type Retrieved } from './index';

export interface ImportReport { file: string; entries: KnowledgeEntry[]; error?: string }
export interface KnowledgeApi {
  entries: KnowledgeEntry[];
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  importFiles: (files: File[]) => Promise<ImportReport[]>;
  remove: (id: string) => void;
  clear: () => void;
  /** Reference text for the AI prompts (empty when disabled or nothing is relevant). */
  buildFor: (kind: PackKind, idea: string) => Retrieved;
}

export function useKnowledge(): KnowledgeApi {
  const store = useRef<KnowledgeStore | null>(null);
  const [entries, setEntries] = useState<KnowledgeEntry[]>([]);
  const [enabled, setEnabledState] = useState(true);
  useEffect(() => {
    try { store.current = createStorageStore(window.localStorage); setEntries(store.current.list()); setEnabledState(window.localStorage.getItem('fixa.knowledge.enabled') !== '0'); } catch { /* storage blocked: the hook stays empty */ }
  }, []);
  const refresh = () => setEntries(store.current?.list() ?? []);
  const setEnabled = useCallback((v: boolean) => { setEnabledState(v); try { window.localStorage.setItem('fixa.knowledge.enabled', v ? '1' : '0'); } catch { /* ignore */ } }, []);
  const importFiles = useCallback(async (files: File[]) => {
    const reports: ImportReport[] = [];
    for (const f of files) {
      try {
        const found = await importBytes(f.name, new Uint8Array(await f.arrayBuffer()));
        store.current?.add(found); reports.push({ file: f.name, entries: found });
      } catch (e) { reports.push({ file: f.name, entries: [], error: e instanceof Error ? e.message : 'Import failed.' }); }
    }
    refresh();
    return reports;
  }, []);
  const remove = useCallback((id: string) => { store.current?.remove(id); refresh(); }, []);
  const clear = useCallback(() => { store.current?.clear(); refresh(); }, []);
  const buildFor = useCallback((kind: PackKind, idea: string) => (enabled ? selectKnowledge(entries, { kind, idea }) : { text: '', used: [] }), [enabled, entries]);
  return { entries, enabled, setEnabled, importFiles, remove, clear, buildFor };
}
