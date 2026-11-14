// Knowledge import: types shared by the archive reader, the analyzers, the store and the retrieval step.
export interface ImportedFile {
  path: string;
  size: number;
  /** Decoded text for small text-like files (json, js, glsl, lang, ...). */
  text?: string;
  /** Raw bytes, kept only for files that need a binary parser (level.dat). */
  bytes?: Uint8Array;
}

export type SourceKind = 'vibrant-visuals' | 'bedrock-addon' | 'bedrock-behavior' | 'bedrock-resource' | 'bedrock-script' | 'java-shader' | 'world';

export interface Insight { topic: string; text: string }
export interface Template { path: string; role: string; json: string }

/** What Fixa learned from one imported pack, shader or world. Plain JSON, safe to store anywhere. */
export interface KnowledgeEntry {
  id: string;
  title: string;
  /** Primary kind first; a pack can have several (an add-on with scripts, a resource pack with Vibrant Visuals). */
  kinds: SourceKind[];
  tags: string[];
  /** Where it came from, e.g. the world a pack was embedded in. */
  origin?: string | undefined;
  summary: string;
  /** File layout, packs, dependencies, capabilities and how the parts are wired together. */
  architecture: string[];
  /** What the pack does and the conventions it uses (identifiers, components, events, GLSL stages, ...). */
  insights: Insight[];
  /** Shrunk real JSON files (exact key names and value shapes) that new packs can follow. */
  templates: Template[];
  /** Things the analyzer could not learn (binary world data, encrypted packs, ...). */
  limits: string[];
  stats: { files: number; textFiles: number; bytes: number };
  importedAt: string;
}

export interface Retrieved { text: string; used: { id: string; title: string; score: number }[] }
