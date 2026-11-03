// Version compatibility registry. Conservative values: when unsure we pick the older, widely supported option.
export type Ver = [number, number, number];
export const MIN_SUPPORTED: Ver = [1, 21, 0];
export const LATEST_KNOWN: Ver = [26, 60, 0];
const VV: Ver = [1, 21, 90]; // Vibrant Visuals, @minecraft/server 2.x, custom components v2

export function cmp(a: Ver, b: Ver) { for (let i = 0; i < 3; i++) { const d = a[i]! - b[i]!; if (d) return d; } return 0; }
export const atLeast = (v: Ver, min: Ver) => cmp(v, min) >= 0;

export function profile(v: Ver) {
  const modern = atLeast(v, VV);
  return {
    supported: atLeast(v, MIN_SUPPORTED),
    future: cmp(v, LATEST_KNOWN) > 0,
    formats: {
      block: modern ? '1.21.90' : atLeast(v, [1, 21, 40]) ? '1.21.40' : '1.20.80',
      item: modern ? '1.21.90' : atLeast(v, [1, 21, 40]) ? '1.21.40' : '1.20.80',
      entity: '1.21.0',
      recipe: '1.20.10',
      clientEntity: '1.10.0',
    },
    script: { '@minecraft/server': modern ? '2.0.0' : '1.11.0', '@minecraft/server-ui': modern ? '2.0.0' : '1.2.0' } as Record<string, string>,
    vibrantVisuals: modern,
    customComponentsV2: modern,
  };
}

export function compatibilityNotes(v: Ver, kind: string) {
  const p = profile(v), notes: string[] = [];
  if (!p.supported) notes.push(`Bedrock ${v.join('.')} is older than the supported minimum ${MIN_SUPPORTED.join('.')}; files target ${MIN_SUPPORTED.join('.')} formats and may not load.`);
  if (p.future) notes.push(`Bedrock ${v.join('.')} is newer than Fixa's verified data (${LATEST_KNOWN.join('.')}); newest features are not assumed.`);
  if (kind === 'shader' && !p.vibrantVisuals) notes.push('Vibrant Visuals (PBR, atmospherics, color grading) needs Bedrock 1.21.90+ on a supported device; only classic fog effects will apply.');
  if (kind === 'shader') notes.push('Bedrock uses RenderDragon: custom .material.bin/GLSL shaders and Java shader packs are not supported.');
  return notes;
}

export function promptGuide(v: Ver) {
  const p = profile(v);
  return `Use format_version "${p.formats.block}" for blocks, "${p.formats.item}" for items, "${p.formats.entity}" for server entities, "${p.formats.clientEntity}" for client entities, "${p.formats.recipe}" for recipes. ` +
    `Script API modules: ${Object.entries(p.script).map(([k, x]) => `${k}@${x}`).join(', ')}. ` +
    (p.customComponentsV2 ? '' : 'Do not use custom components v2. ') + (p.vibrantVisuals ? '' : 'Do not use Vibrant Visuals/PBR files. ');
}
