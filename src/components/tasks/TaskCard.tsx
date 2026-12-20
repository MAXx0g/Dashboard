'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Lock,
  MessageSquare,
  Paperclip,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AttachmentManager } from '@/components/shared/AttachmentManager';
import { CommentThread } from '@/components/shared/CommentThread';
import {
  ROLE_BADGE_STYLES,
  TASK_STATUS_STYLES,
  formatRelativeTime,
  getInitials,
} from '@/lib/studio-ui';
import {
  TASK_STATUSES,
  type AttachmentItem,
  type Comment,
  type Milestone,
  type Profile,
  type Task,
  type TaskStatus,
} from '@/types/database';

interface TaskCardProps {
  task: Task;
  currentUser: Profile;
  profilesById: Record<string, Profile>;
  milestone: Milestone | null;
  comments: Comment[];
  nowMs: number;
  onStatusChange: (task: Task, status: TaskStatus) => Promise<void>;
  onFlagBlocker: (task: Task) => void;
  onClearBlocker: (task: Task) => Promise<void>;
  onUpdateAttachments: (
    task: Task,
    attachments: AttachmentItem[]
  ) => Promise<void>;
  onSoftDelete: (task: Task) => Promise<void>;
  onCommentAdded: (comment: Comment) => void;
  onCommentDeleted: (commentId: string) => void;
}

export function TaskCard({
  task,
  currentUser,
  profilesById,
  milestone,
  comments,
  nowMs,
  onStatusChange,
  onFlagBlocker,
  onClearBlocker,
  onUpdateAttachments,
  onSoftDelete,
  onCommentAdded,
  onCommentDeleted,
}: TaskCardProps) {
  const [expanded, setExpanded] = useState(false);

  const canEdit =
    task.owner_id === currentUser.id || currentUser.role === 'Lead';
  const owner = profilesById[task.owner_id];
  const updatedBy = task.updated_by ? profilesById[task.updated_by] : owner;
  const attachmentCount = Array.isArray(task.attachments_json)
    ? task.attachments_json.length
    : 0;

  return (
    <article
      className={`rounded-2xl border bg-[#111115] p-4 transition ${
        task.is_blocked
          ? 'border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.06)]'
          : task.status === 'Ready for Handoff'
            ? 'border-amber-500/35'
            : 'border-[#272732]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {milestone && (
              <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 font-mono text-[10px] text-violet-300">
                {milestone.title}
              </span>
            )}
            {task.is_blocked && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-rose-300">
                <AlertTriangle className="h-3 w-3" />
                Blocked
              </span>
            )}
            {!canEdit && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#272732] bg-[#09090b] px-2 py-0.5 font-mono text-[10px] text-zinc-500">
                <Lock className="h-2.5 w-2.5" />
                Read-only
              </span>
            )}
          </div>

          <h3
            className={`text-sm font-semibold ${
              task.status === 'Done'
                ? 'text-zinc-400 line-through'
                : 'text-zinc-100'
            }`}
          >
            {task.title}
          </h3>

          {task.is_blocked && task.blocker_reason && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              <span className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
                Blocker:
              </span>{' '}
              {task.blocker_reason}
            </div>
          )}

          {/* Owner & Audit Trail */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-semibold text-white"
                style={{ backgroundColor: owner?.avatar_color ?? '#52525b' }}
              >
                {owner ? getInitials(owner.name) : '?'}
              </span>
              <span className="text-zinc-200">{owner?.name ?? 'Unknown'}</span>
              {owner && (
                <span
                  className={`rounded border px-1 font-mono text-[9px] ${
                    ROLE_BADGE_STYLES[owner.role]
                  }`}
                >
                  {owner.role}
                </span>
              )}
            </span>

            <span className="font-mono text-[10px] text-zinc-500">
              Updated by {updatedBy?.name ?? 'Studio'} ·{' '}
              {formatRelativeTime(task.updated_at, nowMs)}
            </span>
          </div>
        </div>

        {/* Status Toggle & Actions */}
        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          <div className="flex flex-wrap gap-1 rounded-xl border border-[#272732] bg-[#09090b] p-1">
            {TASK_STATUSES.map((st) => {
              const active = task.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={!canEdit || active}
                  onClick={() => void onStatusChange(task, st)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? `${TASK_STATUS_STYLES[st]} border`
                      : canEdit
                        ? 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                        : 'text-zinc-600 border border-transparent cursor-not-allowed'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {canEdit &&
            (task.is_blocked ? (
              <button
                type="button"
                onClick={() => void onClearBlocker(task)}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                title="Resolve blocker"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Unblock
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onFlagBlocker(task)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#272732] bg-[#09090b] px-2.5 py-1.5 text-[11px] text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
                title="Flag blocker"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Block
              </button>
            ))}

          {canEdit && (
            <button
              type="button"
              onClick={() => void onSoftDelete(task)}
              className="rounded-xl border border-[#272732] bg-[#09090b] p-1.5 text-zinc-500 transition hover:border-rose-500/40 hover:text-rose-400"
              title="Move to 7-Day Trash"
              aria-label={`Delete task ${task.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Attachments & Comments Toggle */}
      <div className="mt-3 flex items-center justify-between border-t border-[#272732]/60 pt-2.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-3 text-[11px] text-zinc-400 transition hover:text-zinc-200"
        >
          <span className="inline-flex items-center gap-1">
            <Paperclip className="h-3 w-3 text-cyan-400" />
            {attachmentCount} {attachmentCount === 1 ? 'attachment' : 'attachments'}
          </span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="h-3 w-3 text-violet-400" />
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-500">
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Open <ChevronDown className="h-3 w-3" />
              </>
            )}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="mt-3 space-y-4">
          <AttachmentManager
            attachments={
              Array.isArray(task.attachments_json) ? task.attachments_json : []
            }
            canEdit={canEdit}
            folder={`tasks/${task.id}`}
            onChange={(next) => onUpdateAttachments(task, next)}
          />
          <CommentThread
            parentType="task"
            parentId={task.id}
            comments={comments}
            currentUser={currentUser}
            profilesById={profilesById}
            nowMs={nowMs}
            onCommentAdded={onCommentAdded}
            onCommentDeleted={onCommentDeleted}
          />
        </div>
      )}
    </article>
  );
}
