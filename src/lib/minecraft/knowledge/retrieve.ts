// Retrieval: choose which imported knowledge is relevant to the pack being generated and turn it into a compact
// prompt block. Pure and deterministic, no embeddings needed: kind match + keyword overlap.
import type { KnowledgeEntry, Retrieved, SourceKind } from './types';

export type PackKind = 'resource' | 'behavior' | 'addon' | 'shader' | 'script' | 'java';

/** Which imported kinds help which kind of new pack (first = best match). */
const WANTS: Record<PackKind, SourceKind[]> = {
  shader: ['vibrant-visuals'],
  java: ['java-shader'],
  script: ['bedrock-script', 'bedrock-addon', 'bedrock-behavior'],
  addon: ['bedrock-addon', 'bedrock-behavior', 'bedrock-script', 'bedrock-resource', 'world'],
  behavior: ['bedrock-behavior', 'bedrock-addon', 'bedrock-script'],
  resource: ['bedrock-resource', 'bedrock-addon', 'vibrant-visuals'],
};
const tokens = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3));

export function scoreEntry(e: KnowledgeEntry, kind: PackKind, idea: string): number {
  const wants = WANTS[kind], idx = Math.min(...e.kinds.map((k) => { const i = wants.indexOf(k); return i < 0 ? 99 : i; }));
  const kindScore = idx === 99 ? 0 : 12 - idx * 3;
  const want = tokens(idea), have = new Set([...e.tags, ...tokens(e.title), ...tokens(e.summary)]);
  let hits = 0; for (const w of want) if (have.has(w)) hits++;
  if (!kindScore && hits < 3) return 0; // unrelated kinds only help when the idea clearly talks about them
  return kindScore + hits * 2 + Math.min(e.templates.length, 6) * 0.3;
}

function render(e: KnowledgeEntry, withTemplates: number, maxInsights: number): string {
  const lines = [`## ${e.title} (${e.kinds.join(', ')})`, e.summary, ...e.architecture.slice(0, 10).map((a) => `- ${a}`), ...e.insights.slice(0, maxInsights).map((i) => `- ${i.topic}: ${i.text}`)];
  for (const t of e.templates.slice(0, withTemplates)) lines.push(`Template ${t.path} (${t.role}): ${t.json}`);
  if (e.limits.length) lines.push(`Not learned: ${e.limits.join(' ')}`);
  return lines.join('\n');
}

/**
 * Builds the reference block for the AI prompts, at most `maxChars` long. Templates are dropped first when the
 * budget is tight, then insights, so the architecture summary always survives.
 */
export function selectKnowledge(entries: KnowledgeEntry[], o: { kind: PackKind; idea: string; maxChars?: number; maxEntries?: number }): Retrieved {
  const maxChars = o.maxChars ?? 7000, scored = entries.map((e) => ({ e, score: scoreEntry(e, o.kind, o.idea) })).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, o.maxEntries ?? 3);
  if (!scored.length) return { text: '', used: [] };
  for (const [tpl, ins] of [[6, 10], [3, 10], [1, 8], [0, 6], [0, 3]] as const) {
    const text = scored.map((x) => render(x.e, tpl, ins)).join('\n\n');
    if (text.length <= maxChars) return { text, used: scored.map((x) => ({ id: x.e.id, title: x.e.title, score: Math.round(x.score * 10) / 10 })) };
  }
  const top = scored.slice(0, 1);
  return { text: render(top[0]!.e, 0, 3).slice(0, maxChars), used: top.map((x) => ({ id: x.e.id, title: x.e.title, score: Math.round(x.score * 10) / 10 })) };
}
