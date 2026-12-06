// Phase 8 – Saved Projects. Browser-side data layer over Cloud tables + private storage.
// Every call runs as the signed-in user, so row-level security keeps projects private.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PackFile } from './pack';

export const BUCKET = 'saved-projects';
export const PROJECT_KINDS = ['resource', 'behavior', 'addon', 'shader', 'script', 'java'] as const;
export type ProjectKind = (typeof PROJECT_KINDS)[number];

export type SavedProject = {
  id: string; user_id: string; name: string; kind: ProjectKind; description: string;
  latest_version: number; created_at: string; updated_at: string;
};
export type ProjectVersion = {
  id: string; project_id: string; version: number; storage_path: string;
  file_count: number; min_engine: string; note: string; created_at: string;
};
export type ProjectSnapshot = { name: string; description: string; kind: ProjectKind; files: PackFile[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = SupabaseClient<any>;

export function cleanName(name: string) {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!n) throw new Error('Project name cannot be empty.');
  return n;
}

export function versionPath(userId: string, projectId: string, version: number) {
  return `${userId}/${projectId}/v${version}.json`;
}

export function copyName(name: string) {
  return cleanName(/\(copy\)$/.test(name) ? `${name} 2` : `${name} (copy)`);
}

export function archiveFileName(name: string, kind: ProjectKind, version?: number) {
  const base = name.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'fixa_pack';
  const extension = kind === 'java' ? 'zip' : kind === 'addon' ? 'mcaddon' : 'mcpack';
  return `${base}${version ? `_v${version}` : ''}.${extension}`;
}

async function currentUserId(db: Client) {
  const { data } = await db.auth.getUser();
  if (!data.user) throw new Error('Please sign in to manage saved projects.');
  return data.user.id;
}

async function uploadSnapshot(db: Client, path: string, snap: ProjectSnapshot) {
  const blob = new Blob([JSON.stringify(snap)], { type: 'application/json' });
  const { error } = await db.storage.from(BUCKET).upload(path, blob, { contentType: 'application/json', upsert: false });
  if (error) throw new Error(`Could not store project files: ${error.message}`);
}

async function addVersion(db: Client, userId: string, project: SavedProject, snap: ProjectSnapshot, version: number, engine: string, note: string) {
  const path = versionPath(userId, project.id, version);
  await uploadSnapshot(db, path, snap);
  const { data, error } = await db.from('saved_project_versions')
    .insert({ project_id: project.id, user_id: userId, version, storage_path: path, file_count: snap.files.length, min_engine: engine, note: note.slice(0, 200) })
    .select().single();
  if (error) { await db.storage.from(BUCKET).remove([path]); throw new Error(error.message); }
  return data as ProjectVersion;
}

export async function listProjects(db: Client): Promise<SavedProject[]> {
  const { data, error } = await db.from('saved_projects').select('*').order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedProject[];
}

export async function listVersions(db: Client, projectId: string): Promise<ProjectVersion[]> {
  const { data, error } = await db.from('saved_project_versions').select('*').eq('project_id', projectId).order('version', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ProjectVersion[];
}

/** Creates a new project with version 1. */
export async function saveNewProject(db: Client, snap: ProjectSnapshot, engine = '', note = 'Initial version') {
  const userId = await currentUserId(db);
  const { data, error } = await db.from('saved_projects')
    .insert({ user_id: userId, name: cleanName(snap.name), kind: snap.kind, description: snap.description.slice(0, 500) })
    .select().single();
  if (error) throw new Error(error.message);
  const project = data as SavedProject;
  try { await addVersion(db, userId, project, snap, 1, engine, note); }
  catch (e) { await db.from('saved_projects').delete().eq('id', project.id); throw e; }
  return { ...project, latest_version: 1 };
}

/** Appends a new version to an existing project. */
export async function saveNewVersion(db: Client, project: SavedProject, snap: ProjectSnapshot, engine = '', note = '') {
  const userId = await currentUserId(db);
  const versions = await listVersions(db, project.id);
  const next = Math.max(0, ...versions.map((v) => v.version)) + 1;
  return addVersion(db, userId, project, snap, next, engine, note);
}

export async function renameProject(db: Client, id: string, name: string) {
  const { error } = await db.from('saved_projects').update({ name: cleanName(name), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function loadVersion(db: Client, v: Pick<ProjectVersion, 'storage_path'>): Promise<ProjectSnapshot> {
  const { data, error } = await db.storage.from(BUCKET).download(v.storage_path);
  if (error || !data) throw new Error('Could not load project files.');
  const snap = JSON.parse(await data.text()) as ProjectSnapshot;
  if (!Array.isArray(snap.files)) throw new Error('Saved project files are damaged.');
  return snap;
}

/** Copies the latest version into a brand-new project. */
export async function duplicateProject(db: Client, project: SavedProject) {
  const [latest] = await listVersions(db, project.id);
  if (!latest) throw new Error('This project has no saved versions to copy.');
  const snap = await loadVersion(db, latest);
  return saveNewProject(db, { ...snap, name: copyName(project.name), kind: project.kind, description: project.description }, latest.min_engine, `Copied from ${project.name} v${latest.version}`);
}

export async function deleteProject(db: Client, project: SavedProject) {
  const versions = await listVersions(db, project.id);
  if (versions.length) {
    const { error } = await db.storage.from(BUCKET).remove(versions.map((v) => v.storage_path));
    if (error) throw new Error(`Could not delete project files: ${error.message}`);
  }
  const { error } = await db.from('saved_projects').delete().eq('id', project.id);
  if (error) throw new Error(error.message);
}
