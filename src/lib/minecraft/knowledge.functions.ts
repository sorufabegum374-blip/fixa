import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { categories, validateTarget, type SearchInput, type Target } from './types';
function validateSearch(input: SearchInput) {
  if(typeof input.query!=='string' || input.query.length>1200) throw new Error('Search must be under 1,200 characters.');
  if(input.version) validateTarget(input);
  if(!['stable','preview'].includes(input.channel) || (input.category && !categories.some(c=>c===input.category)) || !['','official','community'].includes(input.sourceType)) throw new Error('Invalid knowledge filters.');
  return input;
}
export const librarySearch = createServerFn({method:'POST'}).inputValidator(validateSearch).handler(async({data})=> { const {searchLibrary}=await import('./knowledge.server');return searchLibrary(data); });
export const answerMinecraft = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:{message:string;target:Target;history:{role:'user'|'assistant';content:string}[]})=>{
  validateTarget(input.target); if(typeof input.message!=='string' || !input.message.trim() || input.message.length>1200) throw new Error('Enter a question under 1,200 characters.');
  return {...input,history:(input.history||[]).filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-20)};
}).handler(async({data,context})=>{const {minecraftAnswer}=await import('./knowledge.server');return minecraftAnswer(data.message,data.target,data.history,context.supabase);});