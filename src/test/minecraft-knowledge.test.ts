import { describe, it, expect } from 'vitest';
import { approvedUrl, needsResearch, sanitizeCitations, validateTarget, documentation, type Source, type Entry } from '@/lib/minecraft/types';
const source:Source={id:'wiki',url:'https://minecraft.wiki/w/Commands',title:'Commands',source_type:'community',license:'Original summary only',license_url:null,attribution:'Minecraft Wiki contributors',published_at:null,retrieved_at:'2026-10-30'};
const entry:Entry={id:'one',source_id:'wiki',category:'blocks',topic:'Blocks',summary:'Original summary',min_version:'1.21.80',max_version:null,channel:'stable',compatibility_status:'verified',api_module:null,api_version:null,verified_at:new Date().toISOString()};
describe('Minecraft evidence rules',()=>{
  it('requires a concrete selected Bedrock version',()=>{expect(()=>validateTarget({version:'latest',channel:'stable'})).toThrow();expect(validateTarget({version:'1.21.80',channel:'stable'}).version).toBe('1.21.80');});
  it('keeps preview as a distinct release channel',()=>{expect(validateTarget({version:'26.70.22',channel:'preview'}).channel).toBe('preview');expect(()=>validateTarget({version:'26.70.22',channel:'java' as 'stable'})).toThrow();});
  it('only permits approved Minecraft documentation sources',()=>{expect(approvedUrl('https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/')).toBe(true);expect(approvedUrl('https://minecraft.wiki.evil.example/page')).toBe(false);expect(approvedUrl('http://minecraft.wiki/w/Commands')).toBe(false);});
  it('uses live research for missing internal knowledge',()=>{expect(needsResearch([],'blocks')).toBe(true);expect(needsResearch([entry],'blocks')).toBe(false);});
  it('revalidates version-sensitive Script API claims',()=>{expect(needsResearch([entry],'Script API module version')).toBe(true);});
  it('does not claim unverified compatibility is established',()=>{expect(needsResearch([{...entry,compatibility_status:'unknown'}],'blocks')).toBe(true);});
  it('removes invented citations while preserving retrieved source links',()=>{const text=sanitizeCitations('[Commands](https://minecraft.wiki/w/Commands) [Fake](https://evil.example/api)',[source]);expect(text).toContain('[Commands](https://minecraft.wiki/w/Commands)');expect(text).not.toContain('evil.example');});
  it('includes selected version and attribution in generated documentation',()=>{const text=documentation('Answer',{version:'1.21.80',channel:'stable'},[source]);expect(text).toContain('Target: 1.21.80 (stable)');expect(text).toContain(source.url);expect(text).toContain('Minecraft Wiki contributors');});
});