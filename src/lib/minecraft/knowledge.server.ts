import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { approvedUrl, needsResearch, sanitizeCitations, type Entry, type SearchInput, type Source, type Target } from './types';

export function publicClient() {
  const url = process.env['SUPABASE_URL']; const key = process.env['SUPABASE_PUBLISHABLE_KEY'];
  if (!url || !key) throw new Error('Knowledge storage is not configured.');
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => { const headers = new Headers(init?.headers); if (headers.get('Authorization') === `Bearer ${key}` && key.startsWith('sb_')) headers.delete('Authorization'); headers.set('apikey', key); return fetch(input, { ...init, headers }); } } });
}
async function admin() { return (await import('@/integrations/supabase/client.server')).supabaseAdmin; }
async function gatewayEmbedding(query: string) {
  const db = await admin();
  const { data: state } = await db.from('minecraft_ai_state').select('reason').eq('integration', 'embeddings').maybeSingle();
  if (state) throw new Error(state.reason);
  const key = process.env['LOVABLE_API_KEY']; if (!key) throw new Error('Semantic search is not configured.');
  const response = await fetch('https://ai.gateway.lovable.dev/v1/embeddings', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'google/gemini-embedding-2', input: query }) });
  const body = await response.json();
  if (!response.ok) { const reason = body.message || body.error?.message || `Semantic search returned ${response.status}.`; if ([402,403].includes(response.status)) await db.from('minecraft_ai_state').upsert({ integration: 'embeddings', status: response.status, reason }); throw new Error(reason); }
  const vector = body.data?.find((item: { index: number }) => item.index === 0)?.embedding;
  if (!Array.isArray(vector) || vector.length !== 3072 || vector.some((n: unknown) => typeof n !== 'number' || !Number.isFinite(n))) throw new Error('Semantic search returned an invalid vector.');
  return JSON.stringify(vector);
}
export async function searchLibrary(input: SearchInput, client: SupabaseClient<Database> = publicClient(), semantic = false) {
  let entries: Entry[];
  if (semantic) {
    const embedding = input.query ? await gatewayEmbedding(input.query) : undefined;
    const { data, error } = await client.rpc('search_minecraft', { query_text: input.query, target_version: input.version, target_channel: input.channel, filter_category: input.category, filter_source: input.sourceType, ...(embedding ? {query_embedding:embedding}: {}) });
    if (error) throw new Error('Could not search the knowledge library.'); entries = (data || []) as Entry[];
  } else {
    let request = client.from('minecraft_entries').select('*').eq('published', true).in('channel', [input.channel, 'both']);
    if (input.category) request = request.eq('category', input.category);
    if (input.query) request = request.textSearch('search_text', input.query, { type: 'websearch', config: 'english' });
    const { data, error } = await request.limit(50); if (error) throw new Error('Could not load the knowledge library.');
    entries = (data || []).filter(e => (!input.version || ((!e.min_version || compare(e.min_version,input.version)<=0) && (!e.max_version || compare(e.max_version,input.version)>=0))));
  }
  const { data: sources, error } = await client.from('minecraft_sources').select('*'); if (error) throw new Error('Could not load source attribution.');
  return entries.map(e => ({ ...e, source: sources?.find(s => s.id === e.source_id) as Source | undefined })).filter(e => !input.sourceType || e.source?.source_type === input.sourceType).slice(0,12);
}
function compare(a: string,b: string) { const aa=a.split('.').map(Number),bb=b.split('.').map(Number); for(let i=0;i<4;i++){const d=(aa[i]||0)-(bb[i]||0);if(d)return d;} return 0; }
export async function liveResearch(query: string, target: Target) {
  const key = process.env['FIRECRAWL_API_KEY'], lovable = process.env['LOVABLE_API_KEY'];
  if (!key || !lovable) throw new Error('Live research is not connected.');
  const response = await fetch('https://connector-gateway.lovable.dev/firecrawl/v2/search', { method:'POST', headers: { Authorization:`Bearer ${lovable}`, 'X-Connection-Api-Key':key, 'Content-Type':'application/json' }, body: JSON.stringify({ query:`${query} Minecraft Bedrock ${target.version} ${target.channel} (site:learn.microsoft.com/en-us/minecraft/creator OR site:minecraft.wiki OR site:minecraft.net)`, limit:4, scrapeOptions:{formats:['markdown']} }) });
  const body = await response.json(); if (!response.ok || body.success === false) throw new Error(body.message || body.error || `Live research returned ${response.status}.`);
  const rows: {url:string;title?:string;markdown?:string;description?:string;metadata?:{publishedTime?:string}}[] = Array.isArray(body.data) ? body.data : body.data?.web || [];
  return rows.filter((r: {url:string})=>approvedUrl(r.url)).map((r: {url:string;title?:string;markdown?:string;description?:string;metadata?:{publishedTime?:string}}) => ({ source: { id:r.url,title:r.title || r.url,url:r.url,source_type:r.url.includes('minecraft.wiki')?'community':'official',license:'Reuse terms unverified; live reference only',license_url:null,attribution:r.url.includes('minecraft.wiki')?'Minecraft Wiki contributors':'Microsoft / Minecraft',published_at:r.metadata?.publishedTime || null,retrieved_at:new Date().toISOString(),origin:'live' } as Source, evidence:(r.markdown || r.description || '').slice(0,14000) }));
}
/** Free, keyless search of Microsoft's official Minecraft Creator docs (used when Firecrawl is unavailable). */
export async function learnResearch(query: string) {
  const res = await fetch(`https://learn.microsoft.com/api/search?search=${encodeURIComponent(`Minecraft Bedrock ${query}`.slice(0,200))}&locale=en-us&%24top=10`);
  if (!res.ok) throw new Error(`Documentation search returned ${res.status}.`);
  const body = await res.json() as { results?: { title: string; url: string; description?: string }[] };
  const hits = (body.results || []).filter(r => r.url.startsWith('https://learn.microsoft.com/en-us/minecraft/creator')).slice(0,3);
  return Promise.all(hits.map(async r => {
    let text = r.description || '';
    try { const page = await fetch(r.url, { redirect: 'follow' }); if (page.ok) { const html = await page.text(); const main = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html; text = main.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim(); } } catch { /* keep description */ }
    return { source: { id:r.url,title:r.title,url:r.url,source_type:'official',license:'Reuse terms unverified; live reference only',license_url:null,attribution:'Microsoft / Minecraft',published_at:null,retrieved_at:new Date().toISOString(),origin:'live' } as Source, evidence: text.slice(0,12000) };
  }));
}
export async function minecraftAnswer(message: string, target: Target, history: {role:'user'|'assistant';content:string}[], client: SupabaseClient<Database>) {
  const input = { ...target, query:message, category:'', sourceType:'' };
  // Keyword retrieval always precedes paid semantic and live lookups.
  let entries = await searchLibrary(input,client);
  let warning = '';
  try { const semantic = await searchLibrary(input,client,true); entries = [...entries,...semantic.filter(e=>!entries.some(x=>x.id===e.id))]; } catch(e) {
    warning = e instanceof Error ? e.message : 'Semantic search unavailable.';
    const db = await admin();
    const { data: blocked } = await db.from('minecraft_ai_state').select('reason').eq('integration','embeddings').maybeSingle();
    if (blocked) throw new Error(blocked.reason);
  }
  let live: Awaited<ReturnType<typeof liveResearch>> = [];
  if (needsResearch(entries,message)) { try { live=await liveResearch(message,target); } catch { /* fall back to free official docs search */ } }
  if (!live.some(r=>r.source.source_type==='official' && r.evidence.length>200)) { try { live=[...live,...await learnResearch(message)]; } catch(e) { warning += ` ${e instanceof Error?e.message:'Documentation search unavailable.'}`; } }
  const sources: Source[] = [...entries.flatMap(e=>e.source?[{...e.source,origin:'internal' as const}]:[]),...live.map(r=>r.source)].filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i);
  const context = JSON.stringify({target,internal:entries,live,warning});
  if (!live.some(r=>r.source.source_type==='official' && r.evidence.length>200) && /script|api|json|manifest|component/i.test(message)) return { reply:`I could not verify official documentation for Bedrock ${target.version} (${target.channel}). I will not generate unverified API methods or version-sensitive files. ${warning}`,sources,warning };
  const { chat } = await import('@/lib/nova.server');
  const response = await chat({message,history},client,context);
  const result = await response.json(); if(!response.ok) throw new Error(result.error || 'Minecraft answer failed.');
  return {reply:sanitizeCitations(result.reply,sources),sources,warning};
}