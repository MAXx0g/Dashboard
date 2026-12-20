'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Filter,
  Loader2,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import {
  STATUS_BADGE_STYLES,
  getEffectiveStatus,
} from '@/lib/studio-ui';
import {
  PRESENCE_STATUSES,
  STUDIO_ROLES,
  type ActivityLog,
  type Note,
  type PresenceStatus,
  type Profile,
  type StudioRole,
  type Task,
} from '@/types/database';
import { ActivityFeed } from './ActivityFeed';
import { MemberCard } from './MemberCard';
import { MemberDrawer } from './MemberDrawer';

interface RosterViewProps {
  currentUser: Profile;
  profiles: Profile[];
  tasks: Task[];
  notes: Note[];
  activityLogs: ActivityLog[];
  selectedMemberId: string | null;
  onSelectMember: (memberId: string | null) => void;
  onProfileUpdated: (updated: Profile) => void;
  onOpenSettings: () => void;
}

export function RosterView({
  currentUser,
  profiles,
  tasks,
  notes,
  activityLogs,
  selectedMemberId,
  onSelectMember,
  onProfileUpdated,
  onOpenSettings,
}: RosterViewProps) {
  const [roleFilter, setRoleFilter] = useState<'All' | StudioRole>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | PresenceStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Quick status & focus controls for signed-in user
  const [focusDraft, setFocusDraft] = useState(currentUser.current_focus);
  const [savingFocus, setSavingFocus] = useState(false);
  const [focusSaved, setFocusSaved] = useState(false);

  // Tick every 30s so 5-minute Away transition updates automatically
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) {
      map[p.id] = p;
    }
    return map;
  }, [profiles]);

  const taskStatsByOwner = useMemo(() => {
    const stats: Record<string, { active: number; blocked: number }> = {};
    for (const task of tasks) {
      if (task.deleted_at || task.status === 'Done') continue;
      if (!stats[task.owner_id]) {
        stats[task.owner_id] = { active: 0, blocked: 0 };
      }
      stats[task.owner_id].active += 1;
      if (task.is_blocked) {
        stats[task.owner_id].blocked += 1;
      }
    }
    return stats;
  }, [tasks]);

  const roleCounts = useMemo(() => {
    const counts: Record<string, number> = { All: profiles.length };
    for (const r of STUDIO_ROLES) counts[r] = 0;
    for (const p of profiles) {
      counts[p.role] = (counts[p.role] ?? 0) + 1;
    }
    return counts;
  }, [profiles]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { All: profiles.length };
    for (const s of PRESENCE_STATUSES) counts[s] = 0;
    for (const p of profiles) {
      const eff = getEffectiveStatus(p, nowMs);
      counts[eff] = (counts[eff] ?? 0) + 1;
    }
    return counts;
  }, [profiles, nowMs]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...profiles]
      .sort((a, b) => {
        if (a.id === currentUser.id) return -1;
        if (b.id === currentUser.id) return 1;
        return a.name.localeCompare(b.name);
      })
      .filter((member) => {
        if (roleFilter !== 'All' && member.role !== roleFilter) return false;
        const eff = getEffectiveStatus(member, nowMs);
        if (statusFilter !== 'All' && eff !== statusFilter) return false;
        if (q) {
          const hay = `${member.name} ${member.role} ${member.current_focus} ${member.active_tool}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
  }, [profiles, currentUser.id, roleFilter, statusFilter, searchQuery, nowMs]);

  const selectedMember = selectedMemberId
    ? profilesById[selectedMemberId] ?? null
    : null;

  async function handleQuickStatus(nextStatus: PresenceStatus) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('profiles')
      .update({
        status: nextStatus,
        last_heartbeat_at: new Date().toISOString(),
      })
      .eq('id', currentUser.id)
      .select('*')
      .single();

    if (!error && data) {
      onProfileUpdated(data as Profile);
      await logStudioActivity(
        supabase,
        currentUser.id,
        'set status to',
        nextStatus
      );
    }
  }

  async function handleSaveFocus(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingFocus(true);
    setFocusSaved(false);
    try {
      const supabase = createClient();
      const trimmed = focusDraft.trim();
      const { data, error } = await supabase
        .from('profiles')
        .update({
          current_focus: trimmed,
          last_heartbeat_at: new Date().toISOString(),
        })
        .eq('id', currentUser.id)
        .select('*')
        .single();

      if (!error && data) {
        onProfileUpdated(data as Profile);
        setFocusSaved(true);
        if (trimmed) {
          await logStudioActivity(
            supabase,
            currentUser.id,
            'updated focus to',
            trimmed
          );
        }
        setTimeout(() => setFocusSaved(false), 1800);
      }
    } finally {
      setSavingFocus(false);
    }
  }

  const totalBlocked = useMemo(
    () =>
      profiles.filter(
        (p) =>
          getEffectiveStatus(p, nowMs) === 'Blocked' ||
          (taskStatsByOwner[p.id]?.blocked ?? 0) > 0
      ).length,
    [profiles, nowMs, taskStatsByOwner]
  );

  return (
    <div className="space-y-5">
      {/* Quick Self-Presence Bar */}
      <section className="rounded-2xl border border-[#272732] bg-[#111115] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-violet-400" />
              My Status:
            </span>
            {PRESENCE_STATUSES.map((st) => {
              const active = currentUser.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => void handleQuickStatus(st)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? STATUS_BADGE_STYLES[st]
                      : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSaveFocus}
            className="flex flex-1 items-center gap-2 lg:max-w-md"
          >
            <input
              type="text"
              value={focusDraft}
              onChange={(e) => setFocusDraft(e.target.value)}
              placeholder="What are you working on right now?"
              className="flex-1 rounded-xl border border-[#272732] bg-[#09090b] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingFocus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-medium text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
            >
              {savingFocus ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : focusSaved ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : null}
              {focusSaved ? 'Saved' : 'Set Focus'}
            </button>
          </form>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-col gap-3 rounded-2xl border border-[#272732] bg-[#111115] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-violet-400" />
            <h1 className="text-sm font-semibold text-zinc-100">
              Live Studio Roster
            </h1>
            <span className="rounded-md border border-[#272732] bg-[#09090b] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
              {filteredProfiles.length}/{profiles.length}
            </span>
            {totalBlocked > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] text-rose-300">
                <AlertTriangle className="h-3 w-3" />
                {totalBlocked} Blocked
              </span>
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter name, tool, focus..."
              className="w-full rounded-xl border border-[#272732] bg-[#09090b] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/50 focus:outline-none"
            />
          </div>
        </div>

        {/* Role & Status Filter Pills */}
        <div className="flex flex-col gap-2.5 border-t border-[#272732]/70 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              <Filter className="h-3 w-3" />
              Role:
            </span>
            {(['All', ...STUDIO_ROLES] as const).map((role) => {
              const active = roleFilter === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => setRoleFilter(role)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-violet-500/50 bg-violet-500/15 text-violet-200'
                      : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {role}{' '}
                  <span className="font-mono text-[10px] opacity-70">
                    {roleCounts[role] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              Status:
            </span>
            {(['All', ...PRESENCE_STATUSES] as const).map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                      : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {st}{' '}
                  <span className="font-mono text-[10px] opacity-70">
                    {statusCounts[st] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Roster Grid + Activity Feed */}
      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div>
          {filteredProfiles.length === 0 ? (
            <div className="rounded-2xl border border-[#272732] bg-[#111115] p-10 text-center">
              <p className="text-sm text-zinc-400">
                No teammates match the active filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRoleFilter('All');
                  setStatusFilter('All');
                  setSearchQuery('');
                }}
                className="mt-3 rounded-lg border border-[#272732] bg-[#09090b] px-3 py-1.5 text-xs text-zinc-300 hover:border-violet-500/40"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredProfiles.map((member) => {
                const stats = taskStatsByOwner[member.id] ?? {
                  active: 0,
                  blocked: 0,
                };
                return (
                  <MemberCard
                    key={member.id}
                    member={member}
                    isCurrentUser={member.id === currentUser.id}
                    activeTaskCount={stats.active}
                    blockedTaskCount={stats.blocked}
                    nowMs={nowMs}
                    onSelect={(m) => onSelectMember(m.id)}
                  />
                );
              })}
            </div>
          )}
        </div>

        <ActivityFeed
          logs={activityLogs}
          profilesById={profilesById}
          nowMs={nowMs}
        />
      </div>

      {/* Slide-over Member Drawer */}
      {selectedMember && (
        <MemberDrawer
          member={selectedMember}
          isCurrentUser={selectedMember.id === currentUser.id}
          tasks={tasks}
          notes={notes}
          nowMs={nowMs}
          onClose={() => onSelectMember(null)}
          onOpenSettings={onOpenSettings}
        />
      )}
    </div>
  );
}
