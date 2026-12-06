import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Copy, Download, FolderOpen, History, Loader2, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { buildArchive } from '@/lib/minecraft/archive';
import { archiveFileName, deleteProject, duplicateProject, listProjects, listVersions, loadVersion, renameProject, type ProjectVersion, type SavedProject } from '@/lib/minecraft/saved-projects';

const KIND_LABEL: Record<string, string> = { resource: 'Resource pack', behavior: 'Behavior pack', addon: 'Add-on', shader: 'Shaders', script: 'Script API', java: 'Java shader pack' };
export const savedProjectsKey = ['saved-projects'] as const;

export async function downloadVersion(project: Pick<SavedProject, 'name' | 'kind'>, version: ProjectVersion) {
  const snap = await loadVersion(supabase, version);
  const blob = await buildArchive(snap.files, project.kind === 'addon');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = archiveFileName(project.name, project.kind, version.version); a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function useSignedIn() {
  const [state, setState] = useState<boolean | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setState(Boolean(data.session)));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setState(Boolean(s)));
    return () => data.subscription.unsubscribe();
  }, []);
  return state;
}

export function SavedProjects() {
  const signedIn = useSignedIn();
  const qc = useQueryClient();
  const projects = useQuery({ queryKey: savedProjectsKey, queryFn: () => listProjects(supabase), enabled: signedIn === true });
  const [toDelete, setToDelete] = useState<SavedProject | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: savedProjectsKey });

  const dup = useMutation({ mutationFn: (p: SavedProject) => duplicateProject(supabase, p), onSuccess: (p) => { toast.success(`Created “${p.name}”`); void refresh(); }, onError: (e) => toast.error(e.message) });
  const del = useMutation({ mutationFn: (p: SavedProject) => deleteProject(supabase, p), onSuccess: (_r, p) => { toast.success(`Deleted “${p.name}”`); setToDelete(null); void refresh(); }, onError: (e) => toast.error(e.message) });

  return (
    <section className="mt-9 border-t border-border pt-7" aria-label="Saved projects">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-medium"><FolderOpen className="h-5 w-5 text-primary" />Saved projects</h2>
        {signedIn && <Button variant="ghost" size="sm" onClick={() => void refresh()} aria-label="Refresh saved projects"><RefreshCw className="h-4 w-4" /></Button>}
      </div>
      {signedIn === null || (signedIn && projects.isLoading) ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading your projects…</p>
      ) : !signedIn ? (
        <Button variant="outline" asChild><Link to="/login">Sign in to see your saved projects</Link></Button>
      ) : projects.isError ? (
        <div role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">Couldn't load your projects. <button className="underline" onClick={() => void projects.refetch()}>Try again</button></div>
      ) : !projects.data?.length ? (
        <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          <p>No saved projects yet.</p>
          <Button variant="outline" size="sm" asChild className="mt-3"><Link to="/pack-creator">Create a pack</Link></Button>
        </div>
      ) : (
        <ul className="space-y-3">
          {projects.data.map((p) => <ProjectRow key={p.id} project={p} onDuplicate={() => dup.mutate(p)} duplicating={dup.isPending && dup.variables?.id === p.id} onDelete={() => setToDelete(p)} />)}
        </ul>
      )}
      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{toDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>This removes the project and all {toDelete?.latest_version} version(s). It can't be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={del.isPending} onClick={(e) => { e.preventDefault(); if (toDelete) del.mutate(toDelete); }}>{del.isPending ? 'Deleting…' : 'Delete'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function ProjectRow({ project, onDuplicate, duplicating, onDelete }: { project: SavedProject; onDuplicate: () => void; duplicating: boolean; onDelete: () => void }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [showHistory, setShowHistory] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const versions = useQuery({ queryKey: ['saved-project-versions', project.id, project.latest_version], queryFn: () => listVersions(supabase, project.id) });
  const rename = useMutation({
    mutationFn: () => renameProject(supabase, project.id, name),
    onSuccess: () => { toast.success('Project renamed'); setEditing(false); void qc.invalidateQueries({ queryKey: savedProjectsKey }); },
    onError: (e) => toast.error(e.message),
  });

  async function download(v: ProjectVersion) {
    setDownloading(v.id);
    try { await downloadVersion(project, v); toast.success(`Downloaded version ${v.version}`); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Download failed.'); }
    finally { setDownloading(null); }
  }
  const latest = versions.data?.[0];

  return (
    <li className="rounded-md border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {editing ? (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); rename.mutate(); }}>
              <Input autoFocus aria-label="Project name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-8 max-w-xs" />
              <Button type="submit" size="icon" variant="ghost" disabled={rename.isPending || !name.trim()} aria-label="Save name">{rename.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</Button>
              <Button type="button" size="icon" variant="ghost" onClick={() => { setEditing(false); setName(project.name); }} aria-label="Cancel rename"><X className="h-4 w-4" /></Button>
            </form>
          ) : <h3 className="truncate font-medium">{project.name}</h3>}
          <p className="mt-1 text-xs text-muted-foreground">{KIND_LABEL[project.kind]} · v{project.latest_version} · updated {new Date(project.updated_at).toLocaleString()}</p>
          {project.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{project.description}</p>}
        </div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" disabled={!latest || !!downloading} onClick={() => latest && void download(latest)} aria-label={`Download ${project.name}`}>{downloading === latest?.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />}Download</Button>
          <Button size="sm" variant="ghost" onClick={() => setShowHistory((s) => !s)} aria-label={`Version history for ${project.name}`}><History className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Rename ${project.name}`}><Pencil className="h-4 w-4" /></Button>
          <Button size="sm" variant="ghost" disabled={duplicating} onClick={onDuplicate} aria-label={`Duplicate ${project.name}`}>{duplicating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}</Button>
          <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Delete ${project.name}`}><Trash2 className="h-4 w-4 text-destructive" /></Button>
        </div>
      </div>
      {showHistory && (
        <div className="mt-4 border-t border-border pt-3" aria-label="Version history">
          {versions.isLoading ? <p className="text-xs text-muted-foreground">Loading versions…</p>
            : versions.isError ? <p className="text-xs text-destructive">Couldn't load versions.</p>
            : <ul className="space-y-1">{versions.data!.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 text-xs">
                  <span><span className="font-medium">v{v.version}</span> · {new Date(v.created_at).toLocaleString()} · {v.file_count} files{v.min_engine && ` · Bedrock ${v.min_engine}`}{v.note && ` · ${v.note}`}</span>
                  <Button size="sm" variant="ghost" disabled={!!downloading} onClick={() => void download(v)} aria-label={`Download version ${v.version}`}>{downloading === v.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}</Button>
                </li>))}</ul>}
        </div>
      )}
    </li>
  );
}
