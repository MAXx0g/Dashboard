import type {
  ActiveTool,
  BugSeverity,
  PresenceStatus,
  Profile,
  StudioRole,
  TaskStatus,
} from '@/types/database';

export const AVATAR_PALETTE = [
  '#8b5cf6',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#3b82f6',
] as const;

export const ROLE_BADGE_STYLES: Record<StudioRole, string> = {
  Lead: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  Programmer: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
  Artist: 'border-fuchsia-500/40 bg-fuchsia-500/15 text-fuchsia-300',
  Designer: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  Audio: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  QA: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
};

export const STATUS_DOT_STYLES: Record<PresenceStatus, string> = {
  'In Flow': 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.7)]',
  Testing: 'bg-cyan-400 shadow-[0_0_8px_rgba(6,182,212,0.7)]',
  Blocked: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]',
  Away: 'bg-zinc-500',
};

export const STATUS_BADGE_STYLES: Record<PresenceStatus, string> = {
  'In Flow': 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  Testing: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  Blocked: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  Away: 'border-zinc-700 bg-zinc-800/60 text-zinc-400',
};

export const TOOL_BADGE_STYLES: Record<ActiveTool, string> = {
  'Claude CLI': 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  Antigravity: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  ChatGPT: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  'Roblox Studio': 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  Manual: 'border-zinc-700 bg-zinc-800/70 text-zinc-300',
};

export const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  Todo: 'border-zinc-700 bg-zinc-800/70 text-zinc-300',
  'In Progress': 'border-violet-500/40 bg-violet-500/15 text-violet-300',
  'Ready for Handoff': 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  Done: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
};

export const BUG_SEVERITY_STYLES: Record<BugSeverity, string> = {
  Critical: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
  Medium: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  Minor: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300',
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function generateRandomHexToken(bytes = 24): string {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return Array.from(buffer, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isHeartbeatStale(lastHeartbeatAt: string, minutes = 5): boolean {
  const last = new Date(lastHeartbeatAt).getTime();
  if (Number.isNaN(last)) return true;
  return Date.now() - last > minutes * 60 * 1000;
}

export function getEffectiveStatus(
  profile: Pick<Profile, 'status' | 'last_heartbeat_at' | 'status_manual_override'>,
  nowMs = Date.now()
): PresenceStatus {
  if (profile.status_manual_override) {
    return profile.status;
  }
  const last = new Date(profile.last_heartbeat_at).getTime();
  if (Number.isNaN(last) || nowMs - last > 5 * 60 * 1000) {
    return 'Away';
  }
  return profile.status;
}

export function isToolLive(
  profile: Pick<Profile, 'active_tool' | 'last_heartbeat_at'>,
  nowMs = Date.now()
): boolean {
  if (profile.active_tool === 'Manual') return false;
  const last = new Date(profile.last_heartbeat_at).getTime();
  if (Number.isNaN(last)) return false;
  return nowMs - last <= 5 * 60 * 1000;
}

export function formatRelativeTime(isoDate: string, nowMs = Date.now()): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'unknown';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}
