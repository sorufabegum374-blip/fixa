import { authHeaders } from '@/lib/auth-client';

import { useState, useEffect, useCallback } from 'react';
import {
  User,
  Bell,
  Palette,
  Shield,
  LogOut,
  Save,
  Loader2,
  Check,
  Brain,
  Trash2,
  Plus,
} from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { NovaMemory } from '@/lib/types';

const sections = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'memory', label: 'Memory', icon: Brain },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Shield },
];

export function SettingsPage() {
  const [active, setActive] = useState('profile');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Memory state
  const [memories, setMemories] = useState<NovaMemory[]>([]);
  const [memLoading, setMemLoading] = useState(false);
  const [memError, setMemError] = useState<string | null>(null);
  const [newMemory, setNewMemory] = useState('');
  const [addingMemory, setAddingMemory] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleSave = () => {
    setSaving(true);
    setSaved(false);
    setTimeout(() => {
      setSaving(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    }, 800);
  };

  const loadMemories = useCallback(async () => {
    setMemLoading(true);
    setMemError(null);
    try {
      const res = await fetch('/api/memories', { headers: await authHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to load');
      setMemories(data.memories || []);
    } catch (err) {
      setMemError(err instanceof Error ? err.message : 'Failed to load memories.');
    } finally {
      setMemLoading(false);
    }
  }, []);

  const handleAddMemory = async () => {
    const trimmed = newMemory.trim();
    if (!trimmed) return;
    setAddingMemory(true);
    setAddError(null);
    try {
      const res = await fetch('/api/memories', {
        method: 'POST',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ content: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Failed to save');
      setMemories((prev) => [data.memory, ...prev]);
      setNewMemory('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to save memory.');
    } finally {
      setAddingMemory(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/memories/${id}`, { method: 'DELETE', headers: await authHeaders() });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data?.error || 'Failed to delete');
      }
      setMemories((prev) => prev.filter((m) => m.id !== id));
    } catch {
      // keep the item if deletion fails
    } finally {
      setDeletingId(null);
    }
  };

  useEffect(() => {
    if (active === 'memory') {
      loadMemories();
    }
  }, [active, loadMemories]);

  return (
    <AppShell
      threads={[]}
      onNewChat={() => {}}
      onSelectThread={() => {}}
      activeThreadId={null}
    >
      <div className="h-full overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
          <h1 className="mb-1 text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="mb-8 text-sm text-muted-foreground">
            Manage your account and preferences.
          </p>

          <div className="grid gap-8 md:grid-cols-[200px_1fr]">
            {/* Section nav */}
            <nav className="flex gap-1 overflow-x-auto md:flex-col">
              {sections.map((s) => {
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    onClick={() => setActive(s.id)}
                    className={cn(
                      'flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors',
                      active === s.id
                        ? 'bg-primary/15 text-foreground'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                    {s.label}
                  </button>
                );
              })}
            </nav>

            {/* Section content */}
            <div className="rounded-2xl border border-border bg-card/60 p-6 backdrop-blur-xl">
              {active === 'profile' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-medium">Profile</h2>
                    <p className="text-sm text-muted-foreground">
                      Update your personal information.
                    </p>
                  </div>
                  <Separator />
                  <div className="flex items-center gap-4">
                    <div className="flex h-16 w-16 items-center justify-center rounded-full nova-gradient text-xl font-semibold text-primary-foreground nova-glow-sm">
                      N
                    </div>
                    <Button variant="outline" size="sm">
                      Change avatar
                    </Button>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Full name</Label>
                      <Input id="name" defaultValue="Nova User" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input id="email" type="email" defaultValue="user@nova.ai" disabled />
                    </div>
                  </div>
                </div>
              )}

              {active === 'appearance' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-medium">Appearance</h2>
                    <p className="text-sm text-muted-foreground">
                      Customize how Nova AI looks.
                    </p>
                  </div>
                  <Separator />
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label>Theme</Label>
                      <Select defaultValue="dark">
                        <SelectTrigger className="w-full sm:w-60">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="dark">Dark (default)</SelectItem>
                          <SelectItem value="system">System</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Light theme is coming soon.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label>Accent color</Label>
                      <div className="flex gap-2">
                        {[
                          'bg-violet-500',
                          'bg-blue-500',
                          'bg-emerald-500',
                          'bg-rose-500',
                          'bg-amber-500',
                        ].map((c, i) => (
                          <button
                            key={c}
                            className={cn(
                              'h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-background transition-all',
                              c,
                              i === 0 ? 'ring-foreground' : 'ring-transparent'
                            )}
                            aria-label={`Accent ${c}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {active === 'memory' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-medium flex items-center gap-2">
                      <Brain className="h-5 w-5 text-primary" />
                      Memory
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Nova remembers what you tell it to. These saved memories
                      are included in future conversations so Nova can
                      personalize its responses. Only save non-sensitive
                      information — never passwords or API keys.
                    </p>
                  </div>
                  <Separator />

                  {/* Add memory form */}
                  <div className="space-y-3">
                    <Label htmlFor="new-memory">Add a memory</Label>
                    <div className="flex gap-2">
                      <Input
                        id="new-memory"
                        value={newMemory}
                        onChange={(e) => setNewMemory(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleAddMemory();
                          }
                        }}
                        placeholder="e.g. I am the developer and owner of Nova AI"
                        disabled={addingMemory}
                      />
                      <Button
                        onClick={handleAddMemory}
                        disabled={!newMemory.trim() || addingMemory}
                        className="nova-gradient nova-glow-sm shrink-0"
                      >
                        {addingMemory ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                      </Button>
                    </div>
                    {addError && (
                      <p className="text-sm text-destructive">{addError}</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      You can also ask Nova to remember something directly in
                      chat — it will save it automatically.
                    </p>
                  </div>

                  <Separator />

                  {/* Memory list */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label>Saved memories</Label>
                      {memories.length > 0 && (
                        <Badge variant="secondary">{memories.length}</Badge>
                      )}
                    </div>

                    {memLoading ? (
                      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Loading memories…
                      </div>
                    ) : memError ? (
                      <p className="text-sm text-destructive">{memError}</p>
                    ) : memories.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border p-6 text-center">
                        <Brain className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
                        <p className="text-sm text-muted-foreground">
                          No memories yet. Add one above or ask Nova to
                          remember something in chat.
                        </p>
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {memories.map((m) => (
                          <li
                            key={m.id}
                            className="group flex items-start gap-3 rounded-lg border border-border bg-background/50 p-3 transition-colors hover:border-primary/30"
                          >
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-foreground">
                                {m.content}
                              </p>
                              <p className="mt-1 text-xs text-muted-foreground">
                                {new Date(m.created_at).toLocaleDateString(
                                  undefined,
                                  {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                  }
                                )}
                              </p>
                            </div>
                            <button
                              onClick={() => handleDeleteMemory(m.id)}
                              disabled={deletingId === m.id}
                              className="shrink-0 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                              aria-label="Delete memory"
                            >
                              {deletingId === m.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {active === 'notifications' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-medium">Notifications</h2>
                    <p className="text-sm text-muted-foreground">
                      Choose what you want to be notified about.
                    </p>
                  </div>
                  <Separator />
                  <div className="space-y-5">
                    {[
                      { label: 'Email updates', desc: 'Product news and announcements' },
                      { label: 'Chat responses', desc: 'Notify when AI replies are ready' },
                      { label: 'Image completion', desc: 'Notify when images finish generating' },
                    ].map((n) => (
                      <div key={n.label} className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">{n.label}</p>
                          <p className="text-xs text-muted-foreground">{n.desc}</p>
                        </div>
                        <Switch defaultChecked />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {active === 'security' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-lg font-medium">Security</h2>
                    <p className="text-sm text-muted-foreground">
                      Manage your account security.
                    </p>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between rounded-lg border border-border p-4">
                    <div>
                      <p className="text-sm font-medium">Two-factor authentication</p>
                      <p className="text-xs text-muted-foreground">
                        Add an extra layer of security.
                      </p>
                    </div>
                    <Badge variant="secondary">Not enabled</Badge>
                  </div>
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="current">Current password</Label>
                      <Input id="current" type="password" placeholder="••••••••" />
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="new">New password</Label>
                        <Input id="new" type="password" placeholder="••••••••" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="confirm">Confirm password</Label>
                        <Input id="confirm" type="password" placeholder="••••••••" />
                      </div>
                    </div>
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-destructive">Sign out</p>
                      <p className="text-xs text-muted-foreground">
                        Sign out of your account on this device.
                      </p>
                    </div>
                    <Button variant="outline" className="text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />
                      Sign out
                    </Button>
                  </div>
                </div>
              )}

              {/* Save bar */}
              {active !== 'memory' && (
                <div className="mt-8 flex items-center justify-end gap-3 border-t border-border pt-5">
                  {saved && (
                    <span className="flex items-center gap-1.5 text-sm text-emerald-400">
                      <Check className="h-4 w-4" /> Saved
                    </span>
                  )}
                  <Button variant="outline">Cancel</Button>
                  <Button onClick={handleSave} disabled={saving} className="nova-gradient nova-glow-sm hover:opacity-95">
                    {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save changes
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
