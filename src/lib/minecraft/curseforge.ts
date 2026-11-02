import JSZip from 'jszip';
import { buildArchive } from './archive';
import type { PackFile } from './pack';

export interface CurseForgeMetadata {
  projectName: string;
  summary: string;
  descriptionMarkdown: string;
  gameVersions: string[];
  license: string;
  authors: string[];
  category: 'Add-Ons' | 'Customization';
  releaseType: 'release' | 'beta' | 'alpha';
}

/** File-safe slug used for the inner pack file name (e.g. "Ethereal Skies" -> "ethereal_skies"). */
export function packSlug(name: string) {
  return name.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'nova_pack';
}

/** Builds the Markdown description shown on the CurseForge project page. */
export function generateCurseForgeDescription(name: string, description: string, version: string, license: string) {
  return [
    `# ${name}`,
    '',
    description || 'A Minecraft Bedrock pack.',
    '',
    '## Compatibility',
    `- Minecraft Bedrock ${version} or newer`,
    '',
    '## Installation',
    '1. Download the .mcpack / .mcaddon file.',
    '2. Open it — Minecraft imports it automatically.',
    '3. Activate it in your world settings under Resource Packs / Behavior Packs.',
    '',
    '## License',
    license,
    '',
    '_Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft._',
  ].join('\n');
}

/** Outer release ZIP: the playable pack plus README, changelog and CurseForge metadata. */
export async function buildCurseForgeBundle(files: PackFile[], meta: CurseForgeMetadata, isAddon: boolean): Promise<Blob> {
  const ext = isAddon ? 'mcaddon' : 'mcpack';
  const packBlob = await buildArchive(files, isAddon);
  const outer = new JSZip();
  outer.file(`${packSlug(meta.projectName)}.${ext}`, new Uint8Array(await packBlob.arrayBuffer()));
  outer.file('README.md', meta.descriptionMarkdown);
  outer.file(
    'CHANGELOG.md',
    [`# Changelog`, '', `## ${meta.gameVersions[0] ?? ''} — ${new Date().toISOString().slice(0, 10)}`, `- ${meta.releaseType} build of ${meta.projectName}.`, ''].join('\n'),
  );
  outer.file(
    'curseforge-metadata.json',
    JSON.stringify(
      {
        name: meta.projectName,
        summary: meta.summary,
        category: meta.category,
        gameVersions: meta.gameVersions,
        license: meta.license,
        authors: meta.authors,
        releaseType: meta.releaseType,
        file: `${packSlug(meta.projectName)}.${ext}`,
      },
      null,
      2,
    ),
  );
  return outer.generateAsync({ type: 'blob' });
}
