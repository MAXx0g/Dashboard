'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bug as BugIcon,
  Cpu,
  FileText,
  Gamepad2,
  Layers,
  LogOut,
  Radio,
  Search,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import {
  STATUS_DOT_STYLES,
  TOOL_BADGE_STYLES,
  getInitials,
} from '@/lib/studio-ui';
import {
  ACTIVE_TOOLS,
  type ActiveTool,
  type ActivityLog,
  type Bug,
  type Comment,
  type Milestone,
  type Note,
  type Profile,
  type Task,
  type WorkspaceTab,
} from '@/types/database';
import { BugsView } from '@/components/bugs/BugsView';
import { NotesView } from '@/components/notes/NotesView';
import { RosterView } from '@/components/roster/RosterView';
import { UndoToast, type DeletedItemToast } from '@/components/shared/UndoToast';
import { TasksView } from '@/components/tasks/TasksView';
import { TrashView } from '@/components/trash/TrashView';
import { GlobalSearchModal } from './GlobalSearchModal';
import { ProfileSettingsModal } from './ProfileSettingsModal';

interface StudioShellProps {
  initialProfile: Profile;
  initialProfiles: Profile[];
  initialMilestones: Milestone[];
  initialTasks: Task[];
  initialNotes: Note[];
  initialBugs: Bug[];
  initialComments: Comment[];
  initialActivityLogs: ActivityLog[];
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof Users;
}> = [
  { id: 'roster', label: 'Roster', icon: Users },
  { id: 'tasks', label: 'Milestones & Tasks', icon: Layers },
  { id: 'notes', label: 'Notes & Scratchpads', icon: FileText },
  { id: 'bugs', label: 'Bug Queue', icon: BugIcon },
  { id: 'trash', label: '7-Day Trash', icon: Trash2 },
];

function upsertById<T extends { id: string }>(items: T[], item: T): T[] {
  const index = items.findIndex((existing) => existing.id === item.id);
  if (index === -1) return [item, ...items];
  const next = [...items];
  next[index] = item;
  return next;
}

function appendUniqueById<T extends { id: string }>(items: T[], item: T): T[] {
  if (items.some((existing) => existing.id === item.id)) return items;
  return [...items, item];
}

function removeById<T extends { id: string }>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

export function StudioShell({
  initialProfile,
  initialProfiles,
  initialMilestones,
  initialTasks,
  initialNotes,
  initialBugs,
  initialComments,
  initialActivityLogs,
}: StudioShellProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [profiles, setProfiles] = useState<Profile[]>(initialProfiles);
  const [milestones, setMilestones] = useState<Milestone[]>(initialMilestones);
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [bugs, setBugs] = useState<Bug[]>(initialBugs);
  const [comments, setComments] = useState<Comment[]>(initialComments);
  const [activityLogs, setActivityLogs] =
    useState<ActivityLog[]>(initialActivityLogs);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('roster');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [updatingTool, setUpdatingTool] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [realtimeLive, setRealtimeLive] = useState(false);

  // Undo toast state
  const [deletedToast, setDeletedToast] = useState<DeletedItemToast | null>(
    null
  );
  const [restoringToast, setRestoringToast] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel('studiohub-realtime-v2')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setProfiles((prev) => removeById(prev, oldId));
            return;
          }
          const updated = payload.new as Profile;
          setProfiles((prev) => upsertById(prev, updated));
          if (updated.id === initialProfile.id) {
            setProfile(updated);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'milestones' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setMilestones((prev) => removeById(prev, oldId));
            return;
          }
          setMilestones((prev) => upsertById(prev, payload.new as Milestone));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setTasks((prev) => removeById(prev, oldId));
            return;
          }
          setTasks((prev) => upsertById(prev, payload.new as Task));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setNotes((prev) => removeById(prev, oldId));
            return;
          }
          setNotes((prev) => upsertById(prev, payload.new as Note));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bugs' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setBugs((prev) => removeById(prev, oldId));
            return;
          }
          setBugs((prev) => upsertById(prev, payload.new as Bug));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldId = (payload.old as { id?: string }).id;
            if (oldId) setComments((prev) => removeById(prev, oldId));
            return;
          }
          setComments((prev) =>
            appendUniqueById(prev, payload.new as Comment)
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'activity_logs' },
        (payload) => {
          const entry = payload.new as ActivityLog;
          setActivityLogs((prev) => {
            if (prev.some((item) => item.id === entry.id)) return prev;
            return [entry, ...prev].slice(0, 50);
          });
        }
      )
      .subscribe((status) => {
        setRealtimeLive(status === 'SUBSCRIBED');
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [initialProfile.id]);

  function handleProfileUpdated(updated: Profile) {
    setProfile(updated);
    setProfiles((prev) => upsertById(prev, updated));
  }

  function showUndoToast(item: DeletedItemToast) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setDeletedToast(item);
    toastTimerRef.current = setTimeout(() => {
      setDeletedToast(null);
    }, 7000);
  }

  async function handleUndoDelete() {
    if (!deletedToast || restoringToast) return;
    setRestoringToast(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from(deletedToast.table)
        .update({ deleted_at: null, updated_by: profile.id })
        .eq('id', deletedToast.id)
        .select('*')
        .single();

      if (!error && data) {
        if (deletedToast.table === 'tasks') {
          setTasks((prev) => upsertById(prev, data as Task));
        } else if (deletedToast.table === 'notes') {
          setNotes((prev) => upsertById(prev, data as Note));
        } else {
          setBugs((prev) => upsertById(prev, data as Bug));
        }
        await logStudioActivity(
          supabase,
          profile.id,
          'restored from trash:',
          deletedToast.title
        );
        setDeletedToast(null);
      }
    } finally {
      setRestoringToast(false);
    }
  }

  async function handleSelectTool(tool: ActiveTool) {
    if (updatingTool || tool === profile.active_tool) return;
    setUpdatingTool(true);
    const previous = profile;
    const optimistic: Profile = {
      ...profile,
      active_tool: tool,
      last_heartbeat_at: new Date().toISOString(),
    };
    handleProfileUpdated(optimistic);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('profiles')
        .update({
          active_tool: tool,
          last_heartbeat_at: new Date().toISOString(),
        })
        .eq('id', profile.id)
        .select('*')
        .single();

      if (error) {
        handleProfileUpdated(previous);
        return;
      }
      handleProfileUpdated(data as Profile);
      await logStudioActivity(
        supabase,
        profile.id,
        'switched active tool to',
        tool
      );
    } finally {
      setUpdatingTool(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.push('/login');
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const openBugsCount = useMemo(
    () => bugs.filter((b) => !b.deleted_at && !b.is_fixed).length,
    [bugs]
  );

  const trashCount = useMemo(
    () =>
      tasks.filter((t) => t.deleted_at).length +
      notes.filter((n) => n.deleted_at).length +
      bugs.filter((b) => b.deleted_at).length,
    [tasks, notes, bugs]
  );

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#272732] bg-[#09090b]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-500/40 bg-violet-500/15 text-violet-300 shadow-[0_0_16px_rgba(139,92,246,0.25)]">
              <Gamepad2 className="h-4 w-4" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight">
                StudioHub
              </span>
              <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-cyan-300">
                V2
              </span>
              <span
                className={`hidden sm:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                  realtimeLive
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#272732] bg-[#111115] text-zinc-500'
                }`}
                title="Supabase Realtime status"
              >
                <Radio
                  className={`h-2.5 w-2.5 ${realtimeLive ? 'animate-pulse' : ''}`}
                />
                {realtimeLive ? 'Realtime' : 'Connecting'}
              </span>
            </div>
          </div>

          {/* 1-Tap Manual Active Tool Pill */}
          <div className="hidden lg:flex items-center gap-1 rounded-full border border-[#272732] bg-[#111115] p-1">
            <span className="flex items-center gap-1 px-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <Cpu className="h-3 w-3 text-cyan-400" />
              Tool
            </span>
            {ACTIVE_TOOLS.map((tool) => {
              const active = profile.active_tool === tool;
              return (
                <button
                  key={tool}
                  type="button"
                  disabled={updatingTool}
                  onClick={() => void handleSelectTool(tool)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? `${TOOL_BADGE_STYLES[tool]} border`
                      : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                  }`}
                >
                  {tool}
                </button>
              );
            })}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-white"
            >
              <Search className="h-3.5 w-3.5 text-cyan-400" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline rounded border border-[#272732] bg-[#09090b] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex items-center gap-2 rounded-xl border border-[#272732] bg-[#111115] px-2.5 py-1.5 text-xs transition hover:border-violet-500/40"
            >
              <span
                className="relative flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                style={{ backgroundColor: profile.avatar_color }}
              >
                {getInitials(profile.name)}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#111115] ${
                    STATUS_DOT_STYLES[profile.status]
                  }`}
                />
              </span>
              <span className="hidden sm:inline font-medium text-zinc-200">
                {profile.name}
              </span>
              <Settings className="h-3.5 w-3.5 text-zinc-400" />
            </button>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="rounded-xl border border-[#272732] bg-[#111115] p-2 text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300 disabled:opacity-50"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Workspace Tab Navigation */}
        <div className="border-t border-[#272732]/70 bg-[#09090b]">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const badgeCount =
                item.id === 'bugs'
                  ? openBugsCount
                  : item.id === 'trash'
                    ? trashCount
                    : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    isActive
                      ? 'border border-violet-500/40 bg-violet-500/15 text-violet-200'
                      : 'border border-transparent text-zinc-400 hover:bg-[#111115] hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                        item.id === 'bugs'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {/* Mobile Active Tool Selector */}
        <div className="mb-5 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#272732] bg-[#111115] p-2.5 lg:hidden">
          <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Active Tool:
          </span>
          {ACTIVE_TOOLS.map((tool) => {
            const active = profile.active_tool === tool;
            return (
              <button
                key={tool}
                type="button"
                disabled={updatingTool}
                onClick={() => void handleSelectTool(tool)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? `${TOOL_BADGE_STYLES[tool]} border`
                    : 'border border-[#272732] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tool}
              </button>
            );
          })}
        </div>

        {activeTab === 'roster' && (
          <RosterView
            currentUser={profile}
            profiles={profiles}
            tasks={tasks}
            notes={notes}
            activityLogs={activityLogs}
            selectedMemberId={selectedMemberId}
            onSelectMember={setSelectedMemberId}
            onProfileUpdated={handleProfileUpdated}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'tasks' && (
          <TasksView
            currentUser={profile}
            profiles={profiles}
            milestones={milestones}
            tasks={tasks}
            comments={comments}
            onMilestonesChange={setMilestones}
            onTasksChange={setTasks}
            onCommentsChange={setComments}
            onSoftDeleted={showUndoToast}
          />
        )}

        {activeTab === 'notes' && (
          <NotesView
            currentUser={profile}
            profiles={profiles}
            notes={notes}
            onNotesChange={setNotes}
            onSoftDeleted={showUndoToast}
          />
        )}

        {activeTab === 'bugs' && (
          <BugsView
            currentUser={profile}
            profiles={profiles}
            bugs={bugs}
            comments={comments}
            onBugsChange={setBugs}
            onCommentsChange={setComments}
            onSoftDeleted={showUndoToast}
          />
        )}

        {activeTab === 'trash' && (
          <TrashView
            currentUser={profile}
            profiles={profiles}
            tasks={tasks}
            notes={notes}
            bugs={bugs}
            onTasksChange={setTasks}
            onNotesChange={setNotes}
            onBugsChange={setBugs}
          />
        )}
      </main>

      {settingsOpen && (
        <ProfileSettingsModal
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onProfileUpdated={handleProfileUpdated}
        />
      )}

      {searchOpen && (
        <GlobalSearchModal
          profiles={profiles}
          tasks={tasks}
          notes={notes}
          bugs={bugs}
          onClose={() => setSearchOpen(false)}
          onNavigateTab={setActiveTab}
          onSelectMember={(memberId) => {
            setActiveTab('roster');
            setSelectedMemberId(memberId);
          }}
        />
      )}

      {deletedToast && (
        <UndoToast
          item={deletedToast}
          restoring={restoringToast}
          onUndo={handleUndoDelete}
          onDismiss={() => setDeletedToast(null)}
        />
      )}
    </div>
  );
}
