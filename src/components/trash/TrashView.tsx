'use client';

import { useMemo, useState } from 'react';
import {
  Bug as BugIcon,
  Clock,
  FileText,
  Layers,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import type { Bug, Note, Profile, Task } from '@/types/database';

interface TrashViewProps {
  currentUser: Profile;
  profiles: Profile[];
  tasks: Task[];
  notes: Note[];
  bugs: Bug[];
  onTasksChange: (updater: (prev: Task[]) => Task[]) => void;
  onNotesChange: (updater: (prev: Note[]) => Note[]) => void;
  onBugsChange: (updater: (prev: Bug[]) => Bug[]) => void;
}

type TrashKind = 'task' | 'note' | 'bug';

interface TrashEntry {
  id: string;
  kind: TrashKind;
  title: string;
  deletedAt: string;
  ownerId: string;
  canManage: boolean;
  daysRemaining: number;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function TrashView({
  currentUser,
  profiles,
  tasks,
  notes,
  bugs,
  onTasksChange,
  onNotesChange,
  onBugsChange,
}: TrashViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const entries = useMemo<TrashEntry[]>(() => {
    const isLead = currentUser.role === 'Lead';
    const items: TrashEntry[] = [];

    for (const t of tasks) {
      if (!t.deleted_at) continue;
      const elapsed = nowMs - new Date(t.deleted_at).getTime();
      const daysRemaining = Math.max(
        0,
        Math.ceil((SEVEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000))
      );
      items.push({
        id: t.id,
        kind: 'task',
        title: t.title,
        deletedAt: t.deleted_at,
        ownerId: t.owner_id,
        canManage: t.owner_id === currentUser.id || isLead,
        daysRemaining,
      });
    }

    for (const n of notes) {
      if (!n.deleted_at) continue;
      const elapsed = nowMs - new Date(n.deleted_at).getTime();
      const daysRemaining = Math.max(
        0,
        Math.ceil((SEVEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000))
      );
      items.push({
        id: n.id,
        kind: 'note',
        title: n.title,
        deletedAt: n.deleted_at,
        ownerId: n.owner_id,
        canManage: n.owner_id === currentUser.id || isLead,
        daysRemaining,
      });
    }

    for (const b of bugs) {
      if (!b.deleted_at) continue;
      const elapsed = nowMs - new Date(b.deleted_at).getTime();
      const daysRemaining = Math.max(
        0,
        Math.ceil((SEVEN_DAYS_MS - elapsed) / (24 * 60 * 60 * 1000))
      );
      items.push({
        id: b.id,
        kind: 'bug',
        title: b.title,
        deletedAt: b.deleted_at,
        ownerId: b.reporter_id,
        canManage:
          b.reporter_id === currentUser.id ||
          b.assignee_id === currentUser.id ||
          isLead,
        daysRemaining,
      });
    }

    return items.sort(
      (a, b) =>
        new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime()
    );
  }, [tasks, notes, bugs, currentUser.id, currentUser.role, nowMs]);

  async function handleRestore(entry: TrashEntry) {
    if (!entry.canManage || busyId) return;
    setBusyId(entry.id);
    setErrorBanner(null);

    try {
      const supabase = createClient();
      const table =
        entry.kind === 'task'
          ? 'tasks'
          : entry.kind === 'note'
            ? 'notes'
            : 'bugs';

      const { data, error } = await supabase
        .from(table)
        .update({ deleted_at: null, updated_by: currentUser.id })
        .eq('id', entry.id)
        .select('*')
        .single();

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      if (entry.kind === 'task') {
        onTasksChange((prev) =>
          prev.map((t) => (t.id === entry.id ? (data as Task) : t))
        );
      } else if (entry.kind === 'note') {
        onNotesChange((prev) =>
          prev.map((n) => (n.id === entry.id ? (data as Note) : n))
        );
      } else {
        onBugsChange((prev) =>
          prev.map((b) => (b.id === entry.id ? (data as Bug) : b))
        );
      }

      await logStudioActivity(
        supabase,
        currentUser.id,
        `restored ${entry.kind} from trash:`,
        entry.title
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteForever(entry: TrashEntry) {
    if (!entry.canManage || busyId) return;
    setBusyId(entry.id);
    setErrorBanner(null);

    try {
      const supabase = createClient();
      const table =
        entry.kind === 'task'
          ? 'tasks'
          : entry.kind === 'note'
            ? 'notes'
            : 'bugs';

      const { error } = await supabase.from(table).delete().eq('id', entry.id);

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      if (entry.kind === 'task') {
        onTasksChange((prev) => prev.filter((t) => t.id !== entry.id));
      } else if (entry.kind === 'note') {
        onNotesChange((prev) => prev.filter((n) => n.id !== entry.id));
      } else {
        onBugsChange((prev) => prev.filter((b) => b.id !== entry.id));
      }

      await logStudioActivity(
        supabase,
        currentUser.id,
        `permanently deleted ${entry.kind}:`,
        entry.title
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {errorBanner && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorBanner}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#272732] bg-[#111115] p-4">
        <div className="flex items-center gap-2">
          <Trash2 className="h-4 w-4 text-amber-400" />
          <h1 className="text-sm font-semibold text-zinc-100">
            7-Day Trash
          </h1>
          <span className="rounded-md border border-[#272732] bg-[#09090b] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
            {entries.length}
          </span>
        </div>
        <p className="text-xs text-zinc-500">
          Items can be restored or permanently deleted by their owner or a Lead.
        </p>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-[#272732] bg-[#111115] p-12 text-center">
          <Trash2 className="mx-auto h-7 w-7 text-zinc-600" />
          <p className="mt-2 text-sm text-zinc-400">Trash is empty.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => {
            const owner = profilesById[entry.ownerId];
            const Icon =
              entry.kind === 'task'
                ? Layers
                : entry.kind === 'note'
                  ? FileText
                  : BugIcon;
            return (
              <div
                key={`${entry.kind}-${entry.id}`}
                className="flex flex-col gap-3 rounded-2xl border border-[#272732] bg-[#111115] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 rounded-lg border border-[#272732] bg-[#09090b] p-2 text-zinc-400">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[#272732] bg-[#09090b] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-400">
                        {entry.kind}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-amber-300">
                        <Clock className="h-3 w-3" />
                        {entry.daysRemaining > 0
                          ? `${entry.daysRemaining}d left`
                          : 'Past 7-day window'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-sm font-medium text-zinc-200">
                      {entry.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500">
                      Owner: {owner?.name ?? 'Member'}
                    </p>
                  </div>
                </div>

                {entry.canManage ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => void handleRestore(entry)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Restore
                    </button>
                    <button
                      type="button"
                      disabled={busyId === entry.id}
                      onClick={() => void handleDeleteForever(entry)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Forever
                    </button>
                  </div>
                ) : (
                  <span className="font-mono text-[11px] text-zinc-500">
                    Owner/Lead only
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
