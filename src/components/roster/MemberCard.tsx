'use client';

import { AlertTriangle, CheckSquare, Cpu, Radio } from 'lucide-react';
import {
  ROLE_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  STATUS_DOT_STYLES,
  TOOL_BADGE_STYLES,
  formatRelativeTime,
  getEffectiveStatus,
  getInitials,
  isToolLive,
} from '@/lib/studio-ui';
import type { Profile } from '@/types/database';

interface MemberCardProps {
  member: Profile;
  isCurrentUser: boolean;
  activeTaskCount: number;
  blockedTaskCount: number;
  nowMs: number;
  onSelect: (member: Profile) => void;
}

export function MemberCard({
  member,
  isCurrentUser,
  activeTaskCount,
  blockedTaskCount,
  nowMs,
  onSelect,
}: MemberCardProps) {
  const effectiveStatus = getEffectiveStatus(member, nowMs);
  const toolLive = isToolLive(member, nowMs);
  const hasBlocker = blockedTaskCount > 0 || effectiveStatus === 'Blocked';

  return (
    <button
      type="button"
      onClick={() => onSelect(member)}
      className={`group flex w-full flex-col justify-between rounded-2xl border bg-[#111115] p-4 text-left transition hover:-translate-y-0.5 ${
        hasBlocker
          ? 'border-rose-500/40 hover:border-rose-500/60 shadow-[0_0_24px_rgba(244,63,94,0.06)]'
          : isCurrentUser
            ? 'border-violet-500/35 hover:border-violet-500/60'
            : 'border-[#272732] hover:border-cyan-500/40'
      }`}
    >
      <div>
        {/* Top Row: Avatar + Name + Role */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold text-white shadow-inner"
              style={{ backgroundColor: member.avatar_color }}
            >
              {getInitials(member.name)}
              <span
                className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#111115] ${
                  STATUS_DOT_STYLES[effectiveStatus]
                }`}
              />
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="truncate text-sm font-semibold text-zinc-100 group-hover:text-white">
                  {member.name}
                </h3>
                {isCurrentUser && (
                  <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                    you
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    ROLE_BADGE_STYLES[member.role]
                  }`}
                >
                  {member.role}
                </span>
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${
                    STATUS_BADGE_STYLES[effectiveStatus]
                  }`}
                >
                  {effectiveStatus}
                </span>
              </div>
            </div>
          </div>

          {hasBlocker && (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-1 font-mono text-[10px] font-medium text-rose-300"
              title="Blocker flagged"
            >
              <AlertTriangle className="h-3 w-3" />
              {blockedTaskCount > 0 ? `${blockedTaskCount} Blocked` : 'Blocked'}
            </span>
          )}
        </div>

        {/* Active Tool Pill */}
        <div className="mt-3.5 flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] ${
              TOOL_BADGE_STYLES[member.active_tool]
            }`}
          >
            {toolLive ? (
              <Radio className="h-3 w-3 animate-pulse text-emerald-400" />
            ) : (
              <Cpu className="h-3 w-3 opacity-75" />
            )}
            <span>
              {member.active_tool}
              {toolLive ? ' · Live' : ''}
            </span>
          </span>

          <span className="font-mono text-[10px] text-zinc-500">
            {formatRelativeTime(member.last_heartbeat_at, nowMs)}
          </span>
        </div>

        {/* Current Focus */}
        <div className="mt-3 rounded-xl border border-[#272732]/80 bg-[#09090b] px-3 py-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Current Focus
          </p>
          <p
            className={`mt-0.5 line-clamp-2 text-xs ${
              member.current_focus.trim() ? 'text-zinc-200' : 'italic text-zinc-600'
            }`}
          >
            {member.current_focus.trim() || 'No active focus set'}
          </p>
        </div>
      </div>

      {/* Footer stats */}
      <div className="mt-3.5 flex items-center justify-between border-t border-[#272732]/70 pt-3 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <CheckSquare className="h-3.5 w-3.5 text-cyan-400" />
          <span className="font-mono text-[11px]">
            {activeTaskCount} active {activeTaskCount === 1 ? 'task' : 'tasks'}
          </span>
        </span>
        <span className="font-mono text-[11px] text-zinc-500 group-hover:text-cyan-300">
          Inspect →
        </span>
      </div>
    </button>
  );
}
