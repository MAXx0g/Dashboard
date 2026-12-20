'use client';

import { useEffect } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Cpu,
  FileText,
  Lock,
  Radio,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ROLE_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  STATUS_DOT_STYLES,
  TASK_STATUS_STYLES,
  TOOL_BADGE_STYLES,
  formatRelativeTime,
  getEffectiveStatus,
  getInitials,
  isToolLive,
} from '@/lib/studio-ui';
import type { Note, Profile, Task } from '@/types/database';

interface MemberDrawerProps {
  member: Profile;
  isCurrentUser: boolean;
  tasks: Task[];
  notes: Note[];
  nowMs: number;
  onClose: () => void;
  onOpenSettings: () => void;
}

export function MemberDrawer({
  member,
  isCurrentUser,
  tasks,
  notes,
  nowMs,
  onClose,
  onOpenSettings,
}: MemberDrawerProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const effectiveStatus = getEffectiveStatus(member, nowMs);
  const toolLive = isToolLive(member, nowMs);

  const memberTasks = tasks.filter(
    (t) => t.owner_id === member.id && !t.deleted_at
  );
  const activeTasks = memberTasks.filter((t) => t.status !== 'Done');
  const blockedTasks = activeTasks.filter((t) => t.is_blocked);
  const recentNotes = notes
    .filter((n) => n.owner_id === member.id && !n.deleted_at)
    .slice(0, 6);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/65 backdrop-blur-xs">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label={`${member.name} studio details`}
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#272732] bg-[#09090b] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#272732] bg-[#111115] p-5">
          <div className="flex items-center gap-3.5 min-w-0">
            <span
              className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold text-white"
              style={{ backgroundColor: member.avatar_color }}
            >
              {getInitials(member.name)}
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#111115] ${
                  STATUS_DOT_STYLES[effectiveStatus]
                }`}
              />
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-zinc-100">
                  {member.name}
                </h2>
                {isCurrentUser && (
                  <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                    You
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                    ROLE_BADGE_STYLES[member.role]
                  }`}
                >
                  {member.role}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] ${
                    STATUS_BADGE_STYLES[effectiveStatus]
                  }`}
                >
                  {effectiveStatus}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                    TOOL_BADGE_STYLES[member.active_tool]
                  }`}
                >
                  {toolLive ? (
                    <Radio className="h-3 w-3 animate-pulse text-emerald-400" />
                  ) : (
                    <Cpu className="h-3 w-3 opacity-75" />
                  )}
                  {member.active_tool}
                  {toolLive ? ' · Live' : ''}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isCurrentUser && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#272732] bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:border-violet-500/40 hover:text-violet-200"
              >
                <Settings className="h-3.5 w-3.5" />
                Edit
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#272732] bg-[#09090b] p-1.5 text-zinc-400 transition hover:text-zinc-100"
              aria-label="Close member drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Drawer Body */}
        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {/* Focus & Heartbeat */}
          <div className="rounded-2xl border border-[#272732] bg-[#111115] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Current Focus
              </span>
              <span className="font-mono text-[10px] text-zinc-500">
                Heartbeat {formatRelativeTime(member.last_heartbeat_at, nowMs)}
              </span>
            </div>
            <p
              className={`mt-1.5 text-sm ${
                member.current_focus.trim()
                  ? 'text-zinc-100'
                  : 'italic text-zinc-500'
              }`}
            >
              {member.current_focus.trim() || 'No focus description set.'}
            </p>
          </div>

          {/* Blockers */}
          <section>
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                Blockers ({blockedTasks.length})
              </h3>
            </div>
            {blockedTasks.length === 0 ? (
              <div className="rounded-xl border border-[#272732] bg-[#111115] px-4 py-3 text-xs text-zinc-500">
                No active blockers flagged.
              </div>
            ) : (
              <div className="space-y-2">
                {blockedTasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3"
                  >
                    <p className="text-xs font-medium text-rose-200">
                      {task.title}
                    </p>
                    {task.blocker_reason && (
                      <p className="mt-1 text-xs text-rose-300/80">
                        {task.blocker_reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Active Tasks */}
          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
              <CheckSquare className="h-3.5 w-3.5 text-cyan-400" />
              Active Tasks ({activeTasks.length})
            </h3>
            {activeTasks.length === 0 ? (
              <div className="rounded-xl border border-[#272732] bg-[#111115] px-4 py-3 text-xs text-zinc-500">
                No active tasks assigned.
              </div>
            ) : (
              <div className="space-y-2">
                {activeTasks.map((task) => (
                  <div
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#272732] bg-[#111115] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-zinc-200">
                        {task.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
                        Updated {formatRelativeTime(task.updated_at, nowMs)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                        TASK_STATUS_STYLES[task.status]
                      }`}
                    >
                      {task.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Notes */}
          <section>
            <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
              <FileText className="h-3.5 w-3.5 text-violet-400" />
              Recent Notes ({recentNotes.length})
            </h3>
            {recentNotes.length === 0 ? (
              <div className="rounded-xl border border-[#272732] bg-[#111115] px-4 py-3 text-xs text-zinc-500">
                No scratchpads or notes yet.
              </div>
            ) : (
              <div className="space-y-2">
                {recentNotes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-[#272732] bg-[#111115] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-zinc-100">
                        {note.title}
                      </p>
                      <div className="flex shrink-0 items-center gap-1">
                        {note.is_core && (
                          <span className="inline-flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            Core
                          </span>
                        )}
                        {note.is_locked && (
                          <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[9px] text-amber-300">
                            <Lock className="h-2.5 w-2.5" />
                            Locked
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                      {note.content.trim() || 'Empty note'}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
