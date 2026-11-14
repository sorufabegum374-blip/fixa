// Public entry point of the knowledge engine.
import { analyzeImport } from './analyze';
import { isZip, readArchive } from './zip-reader';
import type { ImportedFile, KnowledgeEntry } from './types';

export * from './types';
export { analyzeImport, shrinkJson } from './analyze';
export { readArchive, listZip, isZip } from './zip-reader';
export { selectKnowledge, scoreEntry, type PackKind } from './retrieve';
export { createStorageStore, createMemoryStore, KNOWLEDGE_KEY, type KnowledgeStore, type StorageLike } from './store';

const MAX_UPLOAD = 300_000_000;

/**
 * Imports one uploaded file: a .zip/.mcpack/.mcaddon/.mcworld/.mctemplate archive, or a single loose script or
 * shader file. Returns everything Fixa learned from it (one archive can contain several packs).
 */
export async function importBytes(name: string, data: Uint8Array): Promise<KnowledgeEntry[]> {
  if (data.length > MAX_UPLOAD) throw new Error('This file is larger than 300 MB. Import the packs inside it separately.');
  let files: ImportedFile[];
  if (isZip(data)) files = await readArchive(data);
  else if (/\.(?:m?js|ts|json|vsh|fsh|gsh|glsl|lang)$/i.test(name) && data.length <= 400_000) files = [{ path: name, size: data.length, text: new TextDecoder('utf-8').decode(data).replace(/^\uFEFF/, '') }];
  else throw new Error('Unsupported file. Upload a .mcpack, .mcaddon, .mcworld, .zip, or a single .js/.ts/.json/.vsh/.fsh file.');
  return analyzeImport(files, name);
}
