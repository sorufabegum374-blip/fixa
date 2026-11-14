import { useRef, useState } from 'react';
import { BookOpen, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { KnowledgeApi } from '@/lib/minecraft/knowledge/use-knowledge';

/** Import packs, shaders, scripts and worlds so Fixa can learn from them and reuse that knowledge when generating. */
export function KnowledgePanel({ kb }: { kb: KnowledgeApi }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    try {
      for (const r of await kb.importFiles([...list])) {
        if (r.error) toast.error(`${r.file}: ${r.error}`);
        else toast.success(`${r.file}: learned from ${r.entries.length} item(s)`);
      }
    } finally { setBusy(false); if (input.current) input.current.value = ''; }
  }
  return (
    <div className="grid gap-2 rounded-lg border border-border/60 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 font-medium"><BookOpen className="h-4 w-4" /> Knowledge ({kb.entries.length})</span>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={kb.enabled} onChange={(e) => kb.setEnabled(e.target.checked)} /> Use when generating</label>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />} Import
          </Button>
          <input ref={input} type="file" multiple hidden accept=".mcpack,.mcaddon,.mcworld,.mctemplate,.zip,.js,.mjs,.ts,.json,.vsh,.fsh,.gsh,.glsl" onChange={(e) => void pick(e.target.files)} />
        </div>
      </div>
      {!kb.entries.length && <p className="text-muted-foreground">Import add-ons, shaders, script files or worlds (.mcpack, .mcaddon, .mcworld, .zip, .js). Fixa learns how they are built and uses it for new packs. Only import files you are allowed to study.</p>}
      {kb.entries.map((e) => (
        <div key={e.id} className="flex items-start justify-between gap-2 rounded-md bg-muted/40 p-2">
          <div className="min-w-0">
            <p className="truncate font-medium">{e.title}</p>
            <p className="text-muted-foreground">{e.summary}</p>
            <div className="mt-1 flex flex-wrap gap-1">{e.kinds.map((k) => <Badge key={k} variant="secondary">{k}</Badge>)}</div>
          </div>
          <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${e.title}`} onClick={() => kb.remove(e.id)}><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
    </div>
  );
}
