'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calendar,
  CheckCircle2,
  Flag,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import { triggerDiscordNotify } from '@/lib/notify';
import {
  MILESTONE_STATUSES,
  TASK_STATUSES,
  type AttachmentItem,
  type Comment,
  type Milestone,
  type MilestoneStatus,
  type Profile,
  type Task,
  type TaskStatus,
} from '@/types/database';
import { BlockerModal } from './BlockerModal';
import { TaskCard } from './TaskCard';

interface TasksViewProps {
  currentUser: Profile;
  profiles: Profile[];
  milestones: Milestone[];
  tasks: Task[];
  comments: Comment[];
  onMilestonesChange: (updater: (prev: Milestone[]) => Milestone[]) => void;
  onTasksChange: (updater: (prev: Task[]) => Task[]) => void;
  onCommentsChange: (updater: (prev: Comment[]) => Comment[]) => void;
  onSoftDeleted: (item: { table: 'tasks'; id: string; title: string }) => void;
}

export function TasksView({
  currentUser,
  profiles,
  milestones,
  tasks,
  comments,
  onMilestonesChange,
  onTasksChange,
  onCommentsChange,
  onSoftDeleted,
}: TasksViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaskStatus>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);
  const [onlyBlocked, setOnlyBlocked] = useState(false);
  const [showArchive, setShowArchive] = useState(false);
  const [blockerTarget, setBlockerTarget] = useState<Task | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Create Milestone form
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [msTitle, setMsTitle] = useState('');
  const [msDate, setMsDate] = useState('');
  const [creatingMs, setCreatingMs] = useState(false);

  // Create Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskMilestoneId, setTaskMilestoneId] = useState<string>('');
  const [taskStatus, setTaskStatus] = useState<TaskStatus>('Todo');
  const [taskOwnerId, setTaskOwnerId] = useState<string>(currentUser.id);
  const [creatingTask, setCreatingTask] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const milestonesById = useMemo(() => {
    const map: Record<string, Milestone> = {};
    for (const m of milestones) map[m.id] = m;
    return map;
  }, [milestones]);

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.deleted_at),
    [tasks]
  );

  const completedCount = useMemo(
    () => activeTasks.filter((t) => t.status === 'Done').length,
    [activeTasks]
  );

  const commentsByTaskId = useMemo(() => {
    const map: Record<string, Comment[]> = {};
    for (const c of comments) {
      if (c.parent_type !== 'task') continue;
      if (!map[c.parent_id]) map[c.parent_id] = [];
      map[c.parent_id].push(c);
    }
    return map;
  }, [comments]);

  const filteredTasks = useMemo(() => {
    return activeTasks
      .filter((t) => {
        if (!showArchive && t.status === 'Done' && statusFilter !== 'Done') {
          return false;
        }
        if (
          selectedMilestoneId !== 'ALL' &&
          t.milestone_id !== selectedMilestoneId
        ) {
          return false;
        }
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        if (onlyMine && t.owner_id !== currentUser.id) return false;
        if (onlyBlocked && !t.is_blocked) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.is_blocked !== b.is_blocked) return a.is_blocked ? -1 : 1;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      });
  }, [
    activeTasks,
    showArchive,
    statusFilter,
    selectedMilestoneId,
    onlyMine,
    onlyBlocked,
    currentUser.id,
  ]);

  async function handleCreateMilestone(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!msTitle.trim() || creatingMs) return;
    setCreatingMs(true);
    setErrorBanner(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('milestones')
        .insert({
          title: msTitle.trim(),
          target_date: msDate || null,
          status: 'Active',
          created_by: currentUser.id,
        })
        .select('*')
        .single();

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      const created = data as Milestone;
      onMilestonesChange((prev) => [created, ...prev]);
      setMsTitle('');
      setMsDate('');
      setShowMilestoneForm(false);
      await logStudioActivity(
        supabase,
        currentUser.id,
        'created milestone',
        created.title
      );
    } finally {
      setCreatingMs(false);
    }
  }

  async function handleCycleMilestoneStatus(ms: Milestone) {
    const idx = MILESTONE_STATUSES.indexOf(ms.status);
    const nextStatus =
      MILESTONE_STATUSES[(idx + 1) % MILESTONE_STATUSES.length] as MilestoneStatus;

    const supabase = createClient();
    const { data, error } = await supabase
      .from('milestones')
      .update({ status: nextStatus })
      .eq('id', ms.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onMilestonesChange((prev) =>
      prev.map((item) => (item.id === ms.id ? (data as Milestone) : item))
    );
  }

  async function handleDeleteMilestone(ms: Milestone) {
    const supabase = createClient();
    const { error } = await supabase.from('milestones').delete().eq('id', ms.id);
    if (error) {
      setErrorBanner(error.message);
      return;
    }
    onMilestonesChange((prev) => prev.filter((item) => item.id !== ms.id));
    if (selectedMilestoneId === ms.id) setSelectedMilestoneId('ALL');
  }

  async function handleCreateTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!taskTitle.trim() || creatingTask) return;
    setCreatingTask(true);
    setErrorBanner(null);

    try {
      const ownerId =
        currentUser.role === 'Lead' ? taskOwnerId : currentUser.id;
      const supabase = createClient();
      const { data, error } = await supabase
        .from('tasks')
        .insert({
          title: taskTitle.trim(),
          milestone_id: taskMilestoneId || null,
          status: taskStatus,
          owner_id: ownerId,
          updated_by: currentUser.id,
        })
        .select('*')
        .single();

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      const created = data as Task;
      onTasksChange((prev) => [created, ...prev]);
      setTaskTitle('');
      await logStudioActivity(
        supabase,
        currentUser.id,
        'created task',
        created.title
      );
    } finally {
      setCreatingTask(false);
    }
  }

  async function handleTaskStatusChange(task: Task, nextStatus: TaskStatus) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tasks')
      .update({
        status: nextStatus,
        updated_by: currentUser.id,
      })
      .eq('id', task.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onTasksChange((prev) =>
      prev.map((t) => (t.id === task.id ? (data as Task) : t))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      `marked task ${nextStatus}:`,
      task.title
    );

    if (nextStatus === 'Ready for Handoff') {
      void triggerDiscordNotify({
        event: 'handoff',
        title: task.title,
        details: 'Task marked Ready for Handoff.',
      });
    }
  }

  async function handleConfirmBlocker(task: Task, reason: string) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tasks')
      .update({
        is_blocked: true,
        blocker_reason: reason,
        updated_by: currentUser.id,
      })
      .eq('id', task.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onTasksChange((prev) =>
      prev.map((t) => (t.id === task.id ? (data as Task) : t))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      'flagged blocker on',
      task.title
    );
    void triggerDiscordNotify({
      event: 'blocker',
      title: task.title,
      details: reason,
    });
  }

  async function handleClearBlocker(task: Task) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tasks')
      .update({
        is_blocked: false,
        blocker_reason: '',
        updated_by: currentUser.id,
      })
      .eq('id', task.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onTasksChange((prev) =>
      prev.map((t) => (t.id === task.id ? (data as Task) : t))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      'cleared blocker on',
      task.title
    );
  }

  async function handleUpdateAttachments(
    task: Task,
    attachments: AttachmentItem[]
  ) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tasks')
      .update({
        attachments_json: attachments,
        updated_by: currentUser.id,
      })
      .eq('id', task.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onTasksChange((prev) =>
      prev.map((t) => (t.id === task.id ? (data as Task) : t))
    );
  }

  async function handleSoftDeleteTask(task: Task) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('tasks')
      .update({
        deleted_at: new Date().toISOString(),
        updated_by: currentUser.id,
      })
      .eq('id', task.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onTasksChange((prev) =>
      prev.map((t) => (t.id === task.id ? (data as Task) : t))
    );
    onSoftDeleted({ table: 'tasks', id: task.id, title: task.title });
    await logStudioActivity(
      supabase,
      currentUser.id,
      'moved task to trash:',
      task.title
    );
  }

  return (
    <div className="space-y-6">
      {errorBanner && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorBanner}
        </div>
      )}

      {/* Milestones Progress Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 text-violet-400" />
            <h1 className="text-sm font-semibold text-zinc-100">
              Milestones &amp; Delivery Targets
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowMilestoneForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#272732] bg-[#111115] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40"
          >
            <Plus className="h-3.5 w-3.5 text-violet-400" />
            New Milestone
          </button>
        </div>

        {showMilestoneForm && (
          <form
            onSubmit={handleCreateMilestone}
            className="grid gap-2.5 rounded-2xl border border-violet-500/30 bg-[#111115] p-4 sm:grid-cols-[1fr_170px_auto]"
          >
            <input
              type="text"
              value={msTitle}
              onChange={(e) => setMsTitle(e.target.value)}
              placeholder="Milestone title (e.g. Vertical Slice Combat)"
              required
              className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/50 focus:outline-none"
            />
            <input
              type="date"
              value={msDate}
              onChange={(e) => setMsDate(e.target.value)}
              className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 font-mono text-xs text-zinc-200 focus:outline-none"
            />
            <button
              type="submit"
              disabled={creatingMs || !msTitle.trim()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {creatingMs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create
            </button>
          </form>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {milestones.map((ms) => {
            const msTasks = activeTasks.filter((t) => t.milestone_id === ms.id);
            const doneCount = msTasks.filter((t) => t.status === 'Done').length;
            const total = msTasks.length;
            const pct = total === 0 ? 0 : Math.round((doneCount / total) * 100);
            const isSelected = selectedMilestoneId === ms.id;
            const canManageMs =
              ms.created_by === currentUser.id || currentUser.role === 'Lead';

            return (
              <div
                key={ms.id}
                onClick={() =>
                  setSelectedMilestoneId(isSelected ? 'ALL' : ms.id)
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedMilestoneId(isSelected ? 'ALL' : ms.id);
                  }
                }}
                className={`cursor-pointer rounded-2xl border bg-[#111115] p-4 transition ${
                  isSelected
                    ? 'border-cyan-500/60 shadow-[0_0_24px_rgba(6,182,212,0.12)]'
                    : 'border-[#272732] hover:border-violet-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-zinc-100">
                      {ms.title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2 font-mono text-[10px] text-zinc-400">
                      {ms.target_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-cyan-400" />
                          {ms.target_date}
                        </span>
                      )}
                      <span>
                        {doneCount}/{total} done
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={!canManageMs}
                      onClick={() => void handleCycleMilestoneStatus(ms)}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                        ms.status === 'Completed'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : ms.status === 'Active'
                            ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300'
                            : 'border-[#272732] bg-[#09090b] text-zinc-400'
                      } ${canManageMs ? 'hover:opacity-80' : 'cursor-default'}`}
                    >
                      {ms.status}
                    </button>
                    {canManageMs && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteMilestone(ms)}
                        className="rounded p-1 text-zinc-600 transition hover:text-rose-400"
                        aria-label={`Delete milestone ${ms.title}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3">
                  <div className="mb-1 flex justify-between font-mono text-[10px] text-zinc-400">
                    <span>Progress</span>
                    <span className="text-cyan-300">{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#09090b] border border-[#272732]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Create Task + Filter Controls */}
      <section className="space-y-3 rounded-2xl border border-[#272732] bg-[#111115] p-4">
        <form
          onSubmit={handleCreateTask}
          className="grid gap-2.5 lg:grid-cols-[1fr_190px_160px_160px_auto]"
        >
          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Add a new studio task or handoff item..."
            required
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none"
          />

          <select
            value={taskMilestoneId}
            onChange={(e) => setTaskMilestoneId(e.target.value)}
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          >
            <option value="">No milestone</option>
            {milestones.map((ms) => (
              <option key={ms.id} value={ms.id}>
                {ms.title}
              </option>
            ))}
          </select>

          <select
            value={taskStatus}
            onChange={(e) => setTaskStatus(e.target.value as TaskStatus)}
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          >
            {TASK_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {currentUser.role === 'Lead' ? (
            <select
              value={taskOwnerId}
              onChange={(e) => setTaskOwnerId(e.target.value)}
              className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:outline-none"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Owner: {p.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="flex items-center rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-400">
              Owner: {currentUser.name}
            </div>
          )}

          <button
            type="submit"
            disabled={creatingTask || !taskTitle.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-2 text-xs font-medium text-white transition hover:from-violet-500 hover:to-cyan-500 disabled:opacity-50"
          >
            {creatingTask ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Add Task
          </button>
        </form>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#272732]/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <Layers className="h-3 w-3" />
              Tasks:
            </span>
            {(['ALL', ...TASK_STATUSES] as const).map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-violet-500/50 bg-violet-500/15 text-violet-200'
                      : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st === 'ALL' ? 'All Active' : st}
                </button>
              );
            })}

            {selectedMilestoneId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMilestoneId('ALL')}
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-300"
              >
                Milestone: {milestonesById[selectedMilestoneId]?.title} ×
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOnlyMine((prev) => !prev)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                onlyMine
                  ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              My Tasks
            </button>
            <button
              type="button"
              onClick={() => setOnlyBlocked((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                onlyBlocked
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                  : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <AlertTriangle className="h-3 w-3" />
              Blocked Only
            </button>
            <button
              type="button"
              onClick={() => setShowArchive((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                showArchive
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Archive className="h-3 w-3" />
              Completed Archive ({completedCount})
            </button>
          </div>
        </div>
      </section>

      {/* Task List */}
      <div className="space-y-3">
        {filteredTasks.length === 0 ? (
          <div className="rounded-2xl border border-[#272732] bg-[#111115] p-10 text-center">
            <CheckCircle2 className="mx-auto h-6 w-6 text-zinc-600" />
            <p className="mt-2 text-sm text-zinc-400">
              No tasks match the current view.
            </p>
          </div>
        ) : (
          filteredTasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              currentUser={currentUser}
              profilesById={profilesById}
              milestone={
                task.milestone_id
                  ? milestonesById[task.milestone_id] ?? null
                  : null
              }
              comments={commentsByTaskId[task.id] ?? []}
              nowMs={nowMs}
              onStatusChange={handleTaskStatusChange}
              onFlagBlocker={(t) => setBlockerTarget(t)}
              onClearBlocker={handleClearBlocker}
              onUpdateAttachments={handleUpdateAttachments}
              onSoftDelete={handleSoftDeleteTask}
              onCommentAdded={(c) => onCommentsChange((prev) => [...prev, c])}
              onCommentDeleted={(id) =>
                onCommentsChange((prev) => prev.filter((c) => c.id !== id))
              }
            />
          ))
        )}
      </div>

      {blockerTarget && (
        <BlockerModal
          task={blockerTarget}
          onClose={() => setBlockerTarget(null)}
          onConfirm={(reason) => handleConfirmBlocker(blockerTarget, reason)}
        />
      )}
    </div>
  );
}
