'use client';

import { Activity, Clock } from 'lucide-react';
import {
  ROLE_BADGE_STYLES,
  formatRelativeTime,
  getInitials,
} from '@/lib/studio-ui';
import type { ActivityLog, Profile } from '@/types/database';

interface ActivityFeedProps {
  logs: ActivityLog[];
  profilesById: Record<string, Profile>;
  nowMs: number;
}

export function ActivityFeed({ logs, profilesById, nowMs }: ActivityFeedProps) {
  return (
    <aside className="flex flex-col rounded-2xl border border-[#272732] bg-[#111115]">
      <div className="flex items-center justify-between border-b border-[#272732] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-zinc-100">
            Recent Activity
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          Live
        </span>
      </div>

      <div className="max-h-[540px] divide-y divide-[#272732]/60 overflow-y-auto px-4">
        {logs.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs text-zinc-500">
              No studio activity recorded yet.
            </p>
            <p className="mt-1 text-[11px] text-zinc-600">
              Updates to focus, tasks, notes, and bugs appear here in real time.
            </p>
          </div>
        ) : (
          logs.map((entry) => {
            const actor = entry.actor_id ? profilesById[entry.actor_id] : undefined;
            return (
              <div key={entry.id} className="flex items-start gap-3 py-3">
                <span
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-semibold text-white"
                  style={{ backgroundColor: actor?.avatar_color ?? '#3f3f46' }}
                >
                  {actor ? getInitials(actor.name) : '?'}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-medium text-zinc-200">
                      {actor?.name ?? 'Studio Member'}
                    </span>
                    {actor && (
                      <span
                        className={`rounded border px-1 py-0.2 font-mono text-[9px] ${
                          ROLE_BADGE_STYLES[actor.role]
                        }`}
                      >
                        {actor.role}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {entry.action}{' '}
                    <span className="font-medium text-zinc-200">
                      {entry.target_title}
                    </span>
                  </p>
                  <div className="mt-1 flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                    <Clock className="h-2.5 w-2.5" />
                    <span>{formatRelativeTime(entry.created_at, nowMs)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
