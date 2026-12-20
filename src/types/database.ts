export const STUDIO_ROLES = [
  'Lead',
  'Programmer',
  'Artist',
  'Designer',
  'Audio',
  'QA',
] as const;
export type StudioRole = (typeof STUDIO_ROLES)[number];

export const PRESENCE_STATUSES = [
  'In Flow',
  'Testing',
  'Blocked',
  'Away',
] as const;
export type PresenceStatus = (typeof PRESENCE_STATUSES)[number];

export const ACTIVE_TOOLS = [
  'Claude CLI',
  'Antigravity',
  'ChatGPT',
  'Roblox Studio',
  'Manual',
] as const;
export type ActiveTool = (typeof ACTIVE_TOOLS)[number];

export const TASK_STATUSES = [
  'Todo',
  'In Progress',
  'Ready for Handoff',
  'Done',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const MILESTONE_STATUSES = ['Planned', 'Active', 'Completed'] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const BUG_SEVERITIES = ['Critical', 'Medium', 'Minor'] as const;
export type BugSeverity = (typeof BUG_SEVERITIES)[number];

export interface AttachmentItem {
  id: string;
  name: string;
  url: string;
  kind: 'image' | 'link';
}

export interface StudioInvite {
  id: string;
  code: string;
  default_role: StudioRole;
  max_uses: number;
  uses_count: number;
  expires_at: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  name: string;
  role: StudioRole;
  status: PresenceStatus;
  current_focus: string;
  active_tool: ActiveTool;
  last_heartbeat_at: string;
  personal_token: string;
  avatar_color: string;
  status_manual_override: boolean;
  discord_muted: boolean;
  created_at: string;
}

export interface Milestone {
  id: string;
  title: string;
  target_date: string | null;
  status: MilestoneStatus;
  created_by: string | null;
  created_at: string;
}

export interface Task {
  id: string;
  owner_id: string;
  milestone_id: string | null;
  title: string;
  status: TaskStatus;
  is_blocked: boolean;
  blocker_reason: string;
  attachments_json: AttachmentItem[];
  updated_by: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export interface Note {
  id: string;
  owner_id: string;
  title: string;
  content: string;
  is_locked: boolean;
  is_core: boolean;
  attachments_json: AttachmentItem[];
  updated_by: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export interface Bug {
  id: string;
  reporter_id: string;
  assignee_id: string | null;
  title: string;
  severity: BugSeverity;
  repro_steps: string;
  media_url: string | null;
  is_fixed: boolean;
  updated_by: string | null;
  updated_at: string;
  deleted_at: string | null;
}

export interface Comment {
  id: string;
  parent_type: 'task' | 'bug';
  parent_id: string;
  author_id: string;
  body: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  action: string;
  target_title: string;
  created_at: string;
}

export type WorkspaceTab = 'roster' | 'tasks' | 'notes' | 'bugs' | 'trash';
