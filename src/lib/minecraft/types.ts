export const categories = ['blocks', 'items', 'mobs', 'commands', 'recipes', 'mechanics', 'addons', 'json', 'script-api'] as const;
export interface Target { version: string; channel: 'stable' | 'preview' }
export interface Source { id: string; title: string; url: string; source_type: string; license: string; license_url: string | null; attribution: string; published_at: string | null; retrieved_at: string; origin?: 'internal' | 'live' }
export interface Entry { id: string; source_id: string; topic: string; category: string; summary: string; min_version: string | null; max_version: string | null; channel: string; compatibility_status: string; api_module: string | null; api_version: string | null; verified_at: string; source?: Source | undefined }
export interface SearchInput extends Target { query: string; category: string; sourceType: string }
export function validateTarget(target: Target) {
  if (!/^\d{1,3}\.\d{1,3}(?:\.\d{1,3}){0,2}$/.test(target.version)) throw new Error('Enter a Bedrock version, such as 1.21.80 or 26.70.22.');
  if (!['stable', 'preview'].includes(target.channel)) throw new Error('Choose stable or preview.');
  return target;
}
export function approvedUrl(value: string) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && ((u.hostname === 'learn.microsoft.com' && u.pathname.startsWith('/en-us/minecraft/creator')) || u.hostname === 'minecraft.wiki' || u.hostname === 'www.minecraft.net' || u.hostname === 'minecraft.net'); } catch { return false; }
}
export function needsResearch(entries: Entry[], query: string) {
  return entries.length === 0 || /script|api|json|command|version|latest|recent|recipe|component|manifest/i.test(query) || entries.some(e => e.compatibility_status !== 'verified' || Date.now() - Date.parse(e.verified_at) > 30 * 86400000);
}
export function sanitizeCitations(reply: string, sources: Source[]) {
  const allowed = new Set(sources.map(s => s.url));
  return reply.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => allowed.has(url) ? `[${label}](${url})` : `${label} (unverified link omitted)`)
    .replace(/(?<!\()https?:\/\/[^\s<>]+/g, url => allowed.has(url.replace(/[.,]$/, '')) ? url : '(unverified link omitted)');
}
export function documentation(reply: string, target: Target, sources: Source[]) {
  return `# Minecraft Bedrock documentation\n\nTarget: ${target.version} (${target.channel})\n\n${reply}\n\n## Sources\n\n${sources.map(s => `- [${s.title}](${s.url}) — ${s.source_type}; ${s.attribution}; ${s.license}`).join('\n')}\n\nCompatibility must be verified against the target build and manifest dependencies.\n`;
}