'use client';

import { useState } from 'react';
import {
  Bug as BugIcon,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  MessageSquare,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { CommentThread } from '@/components/shared/CommentThread';
import {
  BUG_SEVERITY_STYLES,
  ROLE_BADGE_STYLES,
  formatRelativeTime,
  getInitials,
} from '@/lib/studio-ui';
import type { Bug, Comment, Profile } from '@/types/database';

interface BugCardProps {
  bug: Bug;
  currentUser: Profile;
  profiles: Profile[];
  profilesById: Record<string, Profile>;
  comments: Comment[];
  nowMs: number;
  onToggleFixed: (bug: Bug) => Promise<void>;
  onChangeAssignee: (bug: Bug, assigneeId: string | null) => Promise<void>;
  onSoftDelete: (bug: Bug) => Promise<void>;
  onCommentAdded: (comment: Comment) => void;
  onCommentDeleted: (commentId: string) => void;
}

export function BugCard({
  bug,
  currentUser,
  profiles,
  profilesById,
  comments,
  nowMs,
  onToggleFixed,
  onChangeAssignee,
  onSoftDelete,
  onCommentAdded,
  onCommentDeleted,
}: BugCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const canEdit =
    bug.reporter_id === currentUser.id ||
    bug.assignee_id === currentUser.id ||
    currentUser.role === 'Lead';

  const reporter = profilesById[bug.reporter_id];
  const assignee = bug.assignee_id ? profilesById[bug.assignee_id] : null;
  const updatedBy = bug.updated_by ? profilesById[bug.updated_by] : reporter;

  return (
    <article
      className={`rounded-2xl border bg-[#111115] p-4 transition ${
        !bug.is_fixed && bug.severity === 'Critical'
          ? 'border-rose-500/45 shadow-[0_0_24px_rgba(244,63,94,0.08)]'
          : bug.is_fixed
            ? 'border-[#272732] opacity-80'
            : 'border-[#272732]'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${
                BUG_SEVERITY_STYLES[bug.severity]
              }`}
            >
              <BugIcon className="h-3 w-3" />
              {bug.severity}
            </span>
            {bug.is_fixed ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Fixed
              </span>
            ) : (
              <span className="rounded-md border border-[#272732] bg-[#09090b] px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                Open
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
              bug.is_fixed ? 'text-zinc-400 line-through' : 'text-zinc-100'
            }`}
          >
            {bug.title}
          </h3>

          {bug.repro_steps.trim() && (
            <div className="rounded-xl border border-[#272732]/80 bg-[#09090b] px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Repro Steps
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-xs text-zinc-300">
                {bug.repro_steps}
              </p>
            </div>
          )}

          {bug.media_url && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="group relative h-20 w-36 overflow-hidden rounded-xl border border-[#272732] bg-[#09090b]"
                title="Preview bug screenshot"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={bug.media_url}
                  alt={`Screenshot for ${bug.title}`}
                  className="h-full w-full object-cover transition group-hover:scale-105"
                />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-semibold text-white"
                style={{ backgroundColor: reporter?.avatar_color ?? '#52525b' }}
              >
                {reporter ? getInitials(reporter.name) : '?'}
              </span>
              <span>Reported by {reporter?.name ?? 'Member'}</span>
              {reporter && (
                <span
                  className={`rounded border px-1 font-mono text-[9px] ${
                    ROLE_BADGE_STYLES[reporter.role]
                  }`}
                >
                  {reporter.role}
                </span>
              )}
            </span>

            <span className="font-mono text-[10px] text-zinc-500">
              Updated by {updatedBy?.name ?? 'Studio'} ·{' '}
              {formatRelativeTime(bug.updated_at, nowMs)}
            </span>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {canEdit ? (
            <select
              value={bug.assignee_id ?? ''}
              onChange={(e) =>
                void onChangeAssignee(bug, e.target.value || null)
              }
              className="rounded-xl border border-[#272732] bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none"
              aria-label="Assign bug"
            >
              <option value="">Unassigned</option>
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  Assigned: {p.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-xl border border-[#272732] bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-400">
              {assignee ? `Assigned: ${assignee.name}` : 'Unassigned'}
            </span>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => void onToggleFixed(bug)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                bug.is_fixed
                  ? 'border-zinc-700 bg-[#09090b] text-zinc-300 hover:border-amber-500/40 hover:text-amber-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {bug.is_fixed ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reopen
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Fixed
                </>
              )}
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => void onSoftDelete(bug)}
              className="rounded-xl border border-[#272732] bg-[#09090b] p-1.5 text-zinc-500 transition hover:border-rose-500/40 hover:text-rose-400"
              title="Move bug to 7-Day Trash"
              aria-label={`Delete bug ${bug.title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expandable Comments */}
      <div className="mt-3 flex items-center justify-between border-t border-[#272732]/60 pt-2.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-2 text-[11px] text-zinc-400 transition hover:text-zinc-200"
        >
          <MessageSquare className="h-3 w-3 text-violet-400" />
          <span>
            {comments.length} {comments.length === 1 ? 'comment' : 'comments'}
          </span>
          <span className="inline-flex items-center gap-1 text-zinc-500">
            {expanded ? (
              <>
                Hide <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Discuss <ChevronDown className="h-3 w-3" />
              </>
            )}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="mt-3">
          <CommentThread
            parentType="bug"
            parentId={bug.id}
            comments={comments}
            currentUser={currentUser}
            profilesById={profilesById}
            nowMs={nowMs}
            onCommentAdded={onCommentAdded}
            onCommentDeleted={onCommentDeleted}
          />
        </div>
      )}

      {lightboxOpen && bug.media_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              className="absolute -right-2 -top-2 rounded-full border border-[#272732] bg-[#111115] p-1.5 text-zinc-200 hover:text-white"
              aria-label="Close screenshot preview"
            >
              <X className="h-4 w-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bug.media_url}
              alt={bug.title}
              className="max-h-[85vh] rounded-xl border border-[#272732] object-contain"
            />
          </div>
        </div>
      )}
    </article>
  );
}
