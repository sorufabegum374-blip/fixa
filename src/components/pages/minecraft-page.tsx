import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { useSuspenseQuery } from '@tanstack/react-query';
import { BookOpen, Search, ArrowUp, Download, ExternalLink, Globe, Database, Loader2 } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { librarySearch, answerMinecraft } from '@/lib/minecraft/knowledge.functions';
import { categories, documentation, type Entry, type Source, type Target } from '@/lib/minecraft/types';
import { minecraftLibraryOptions } from '@/lib/minecraft/query';
import { SavedProjects } from '@/components/saved-projects';

export function MinecraftPage() {
  const initial = useSuspenseQuery(minecraftLibraryOptions);
  const [entries,setEntries]=useState<Entry[]>(initial.data);
  const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[sourceType,setSourceType]=useState('');
  const [target,setTarget]=useState<Target>({version:'',channel:'stable'});
  const [busy,setBusy]=useState(false),[searching,setSearching]=useState(false),[error,setError]=useState('');
  const [signedIn,setSignedIn]=useState(false),[question,setQuestion]=useState('');
  const [messages,setMessages]=useState<{role:'user'|'assistant';content:string;sources?:Source[];target?:Target;warning?:string}[]>([]);
  const search=useServerFn(librarySearch),answer=useServerFn(answerMinecraft);
  useEffect(()=>{const saved=localStorage.getItem('nova-bedrock-target');if(saved){try{const x=JSON.parse(saved);if(typeof x.version==='string'&&['stable','preview'].includes(x.channel))setTarget(x);}catch{}}
    void supabase.auth.getSession().then(({data})=>setSignedIn(Boolean(data.session)));
    const {data}=supabase.auth.onAuthStateChange((_event,session)=>setSignedIn(Boolean(session)));return()=>data.subscription.unsubscribe();},[]);
  function changeTarget(next:Target){setTarget(next);localStorage.setItem('nova-bedrock-target',JSON.stringify(next));}
  async function find(e:React.FormEvent){e.preventDefault();setSearching(true);setError('');try{setEntries(await search({data:{...target,query,category,sourceType}}));}catch(e){setError(e instanceof Error?e.message:'Search failed.');}finally{setSearching(false);}}
  async function ask(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');const text=question;try{const result=await answer({data:{message:text,target,history:messages.map(m=>({role:m.role,content:m.content}))}});setMessages(prev=>[...prev,{role:'user',content:text},{role:'assistant',content:result.reply,sources:result.sources,target:{...target},warning:result.warning}]);setQuestion('');}catch(e){setError(e instanceof Error?e.message:'Research failed.');}finally{setBusy(false);}}
  function download(message:typeof messages[number]){if(!message.target)return;const url=URL.createObjectURL(new Blob([documentation(message.content,message.target,message.sources||[])],{type:'text/markdown'}));const a=document.createElement('a');a.href=url;a.download=`minecraft-bedrock-${message.target.version}.md`;a.click();URL.revokeObjectURL(url);}
  return <AppShell threads={[]} onNewChat={()=>setMessages([])} onSelectThread={()=>{}} activeThreadId={null}>
    <div className="h-full overflow-y-auto"><main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-7 flex items-start gap-4"><BookOpen className="mt-1 h-8 w-8 shrink-0 text-primary"/><div><h1 className="text-2xl font-semibold">Minecraft Bedrock</h1><p className="mt-1 text-sm text-muted-foreground">Knowledge library & research</p></div></header>
      <div className="mb-7 flex flex-wrap items-end gap-3 border-b border-border pb-6">
        <label className="grid gap-2 text-xs font-medium">Bedrock version<Input aria-label="Bedrock version" placeholder="e.g. 1.21.80" value={target.version} onChange={e=>changeTarget({...target,version:e.target.value})} className="w-44"/></label>
        <label className="grid gap-2 text-xs font-medium">Release channel<Select value={target.channel} onValueChange={v=>changeTarget({...target,channel:v as Target['channel']})}><SelectTrigger className="w-40" aria-label="Release channel"><SelectValue>{target.channel==='stable'?'Stable':'Preview'}</SelectValue></SelectTrigger><SelectContent><SelectItem value="stable">Stable</SelectItem><SelectItem value="preview">Preview</SelectItem></SelectContent></Select></label>
      </div>
      {error&&<p role="alert" className="mb-5 rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}
      <section aria-label="Knowledge library"><h2 className="mb-4 flex items-center gap-2 text-lg font-medium"><Database className="h-5 w-5 text-primary"/>Internal knowledge</h2>
        <form onSubmit={find} className="mb-5 flex flex-wrap gap-2"><Input aria-label="Search knowledge" placeholder="Search blocks, recipes, Script API…" value={query} onChange={e=>setQuery(e.target.value)} className="min-w-48 flex-1"/>
          <Select value={category||'all'} onValueChange={v=>setCategory(v==='all'?'':v)}><SelectTrigger className="w-40" aria-label="Category"><SelectValue>{category||'All categories'}</SelectValue></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map(c=><SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select>
          <Select value={sourceType||'all'} onValueChange={v=>setSourceType(v==='all'?'':v)}><SelectTrigger className="w-40" aria-label="Source type"><SelectValue>{sourceType||'All sources'}</SelectValue></SelectTrigger><SelectContent><SelectItem value="all">All sources</SelectItem><SelectItem value="official">Official</SelectItem><SelectItem value="community">Community</SelectItem></SelectContent></Select>
          <Button type="submit" disabled={searching} aria-label="Search library">{searching?<Loader2 className="h-4 w-4 animate-spin"/>:<Search className="h-4 w-4"/>}</Button>
        </form>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{entries.map(e=><article key={e.id} className="rounded-md border border-border bg-card p-4"><div className="mb-3 flex justify-between gap-2 text-xs text-muted-foreground"><span>{e.category}</span><span>{e.source?.source_type}</span></div><h3 className="mb-2 font-medium">{e.topic}</h3><p className="text-sm leading-relaxed text-muted-foreground">{e.summary}</p><dl className="mt-4 space-y-1 text-xs text-muted-foreground"><div>Compatibility: {e.compatibility_status==='verified'?`${e.min_version||'—'} – ${e.max_version||'—'}`:'not verified for this build'}</div><div>Published: {e.source?.published_at?.slice(0,10)||'not provided'}</div><div>Checked: {e.verified_at.slice(0,10)}</div></dl>{e.source&&<><a href={e.source.url} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-1 text-sm text-primary">Source <ExternalLink className="h-3 w-3"/></a><details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">Attribution & license</summary><p className="mt-2">{e.source.attribution}</p><p className="mt-1">{e.source.license}</p>{e.source.license_url&&<a className="text-primary" href={e.source.license_url} target="_blank" rel="noreferrer">Source terms</a>}</details></>}</article>)}</div>
        {!entries.length&&<p className="py-8 text-sm text-muted-foreground">No matching internal entries.</p>}
      </section>
      <section className="mt-9 border-t border-border pt-7" aria-label="Minecraft research"><h2 className="mb-5 flex items-center gap-2 text-lg font-medium"><Globe className="h-5 w-5 text-primary"/>Minecraft research</h2>
        <div className="space-y-5">{messages.map((m,i)=><article key={i} className="border-l-2 border-border pl-4"><p className="mb-2 text-xs font-medium text-muted-foreground">{m.role==='user'?'You':`Fixa · Bedrock ${m.target?.version}`}</p><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</p>{m.warning&&<p className="mt-3 text-sm text-destructive">{m.warning}</p>}{m.sources&&<><ul className="mt-4 space-y-2">{m.sources.map(s=><li key={s.url} className="text-xs"><a href={s.url} target="_blank" rel="noreferrer" className="text-primary">{s.title} ↗</a><span className="ml-2 text-muted-foreground">{s.source_type} · {s.origin}</span></li>)}</ul><Button variant="ghost" size="sm" className="mt-3" onClick={()=>download(m)}><Download className="mr-2 h-4 w-4"/>Download documentation</Button></>}</article>)}</div>
        {signedIn?<form onSubmit={ask} className="mt-5 flex items-end gap-2"><Textarea aria-label="Minecraft question" placeholder="Ask a Bedrock question…" value={question} onChange={e=>setQuestion(e.target.value)} maxLength={1200} className="min-h-24"/><Button disabled={busy||!question.trim()||!target.version} type="submit" aria-label="Ask Minecraft question">{busy?<Loader2 className="h-4 w-4 animate-spin"/>:<ArrowUp className="h-4 w-4"/>}</Button></form>:<Button variant="outline" asChild className="mt-5"><Link to="/login">Sign in to research Minecraft</Link></Button>}
      </section>
      <SavedProjects/>
    </main></div>
  </AppShell>;
}