'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug as BugIcon,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import { triggerDiscordNotify } from '@/lib/notify';
import {
  BUG_SEVERITIES,
  type Bug,
  type BugSeverity,
  type Comment,
  type Profile,
} from '@/types/database';
import { BugCard } from './BugCard';

interface BugsViewProps {
  currentUser: Profile;
  profiles: Profile[];
  bugs: Bug[];
  comments: Comment[];
  onBugsChange: (updater: (prev: Bug[]) => Bug[]) => void;
  onCommentsChange: (updater: (prev: Comment[]) => Comment[]) => void;
  onSoftDeleted: (item: { table: 'bugs'; id: string; title: string }) => void;
}

const SEVERITY_ORDER: Record<BugSeverity, number> = {
  Critical: 0,
  Medium: 1,
  Minor: 2,
};

export function BugsView({
  currentUser,
  profiles,
  bugs,
  comments,
  onBugsChange,
  onCommentsChange,
  onSoftDeleted,
}: BugsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [severityFilter, setSeverityFilter] = useState<'ALL' | BugSeverity>(
    'ALL'
  );
  const [showFixed, setShowFixed] = useState(false);
  const [onlyAssignedToMe, setOnlyAssignedToMe] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Report bug form
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<BugSeverity>('Medium');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [reproSteps, setReproSteps] = useState('');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const activeBugs = useMemo(() => bugs.filter((b) => !b.deleted_at), [bugs]);

  const openCriticalCount = useMemo(
    () =>
      activeBugs.filter((b) => !b.is_fixed && b.severity === 'Critical').length,
    [activeBugs]
  );

  const fixedCount = useMemo(
    () => activeBugs.filter((b) => b.is_fixed).length,
    [activeBugs]
  );

  const commentsByBugId = useMemo(() => {
    const map: Record<string, Comment[]> = {};
    for (const c of comments) {
      if (c.parent_type !== 'bug') continue;
      if (!map[c.parent_id]) map[c.parent_id] = [];
      map[c.parent_id].push(c);
    }
    return map;
  }, [comments]);

  const filteredBugs = useMemo(() => {
    return activeBugs
      .filter((b) => {
        if (!showFixed && b.is_fixed) return false;
        if (severityFilter !== 'ALL' && b.severity !== severityFilter) {
          return false;
        }
        if (onlyAssignedToMe && b.assignee_id !== currentUser.id) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.is_fixed !== b.is_fixed) return a.is_fixed ? 1 : -1;
        const sevDiff = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
        if (sevDiff !== 0) return sevDiff;
        return (
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        );
      });
  }, [
    activeBugs,
    showFixed,
    severityFilter,
    onlyAssignedToMe,
    currentUser.id,
  ]);

  async function handleUploadScreenshot(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingMedia(true);
    setErrorBanner(null);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `bugs/${currentUser.id}/${Date.now()}-${safeName}`;
      const { error } = await supabase.storage
        .from('studio-media')
        .upload(path, file, { upsert: false });

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from('studio-media').getPublicUrl(path);
      setMediaUrl(publicUrl);
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleCreateBug(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setErrorBanner(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('bugs')
        .insert({
          reporter_id: currentUser.id,
          assignee_id: assigneeId || null,
          title: title.trim(),
          severity,
          repro_steps: reproSteps.trim(),
          media_url: mediaUrl,
          is_fixed: false,
          updated_by: currentUser.id,
        })
        .select('*')
        .single();

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      const created = data as Bug;
      onBugsChange((prev) => [created, ...prev]);

      await logStudioActivity(
        supabase,
        currentUser.id,
        `reported ${created.severity} bug:`,
        created.title
      );

      if (created.severity === 'Critical') {
        void triggerDiscordNotify({
          event: 'critical_bug',
          title: created.title,
          details: created.repro_steps || 'No repro steps provided.',
        });
      }

      setTitle('');
      setSeverity('Medium');
      setAssigneeId('');
      setReproSteps('');
      setMediaUrl(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleFixed(bug: Bug) {
    setErrorBanner(null);
    const nextFixed = !bug.is_fixed;
    const supabase = createClient();
    const { data, error } = await supabase
      .from('bugs')
      .update({
        is_fixed: nextFixed,
        updated_by: currentUser.id,
      })
      .eq('id', bug.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onBugsChange((prev) =>
      prev.map((item) => (item.id === bug.id ? (data as Bug) : item))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      nextFixed ? 'marked bug fixed:' : 'reopened bug:',
      bug.title
    );
  }

  async function handleChangeAssignee(bug: Bug, nextAssigneeId: string | null) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('bugs')
      .update({
        assignee_id: nextAssigneeId,
        updated_by: currentUser.id,
      })
      .eq('id', bug.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onBugsChange((prev) =>
      prev.map((item) => (item.id === bug.id ? (data as Bug) : item))
    );
  }

  async function handleSoftDeleteBug(bug: Bug) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('bugs')
      .update({
        deleted_at: new Date().toISOString(),
        updated_by: currentUser.id,
      })
      .eq('id', bug.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onBugsChange((prev) =>
      prev.map((item) => (item.id === bug.id ? (data as Bug) : item))
    );
    onSoftDeleted({ table: 'bugs', id: bug.id, title: bug.title });
    await logStudioActivity(
      supabase,
      currentUser.id,
      'moved bug to trash:',
      bug.title
    );
  }

  return (
    <div className="space-y-5">
      {errorBanner && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorBanner}
        </div>
      )}

      {/* Report Bug Form */}
      <form
        onSubmit={handleCreateBug}
        className="space-y-3 rounded-2xl border border-[#272732] bg-[#111115] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BugIcon className="h-4 w-4 text-rose-400" />
            <h1 className="text-sm font-semibold text-zinc-100">
              Bug &amp; Playtest Queue
            </h1>
            {openCriticalCount > 0 && (
              <span className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-rose-300">
                {openCriticalCount} Critical Open
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] text-zinc-500">
            Critical bugs automatically ping Discord
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-[1fr_140px_180px]">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Bug summary (e.g. Player falls through elevator collider on wave 3)"
            required
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none"
          />

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as BugSeverity)}
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          >
            {BUG_SEVERITIES.map((sev) => (
              <option key={sev} value={sev}>
                Severity: {sev}
              </option>
            ))}
          </select>

          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-200 focus:outline-none"
          >
            <option value="">Assign: Unassigned</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                Assign: {p.name}
              </option>
            ))}
          </select>
        </div>

        <textarea
          value={reproSteps}
          onChange={(e) => setReproSteps(e.target.value)}
          rows={2}
          placeholder="Repro steps (1. Load level 2 -> 2. Dash into door -> ...)"
          className="w-full rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/50 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadScreenshot(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingMedia}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#272732] bg-[#09090b] px-3 py-1.5 text-xs text-zinc-300 transition hover:border-cyan-500/40 hover:text-cyan-200 disabled:opacity-50"
            >
              {uploadingMedia ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              {mediaUrl ? 'Replace Screenshot' : 'Attach Screenshot'}
            </button>

            {mediaUrl && (
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] text-cyan-200">
                <span>Screenshot attached</span>
                <button
                  type="button"
                  onClick={() => setMediaUrl(null)}
                  className="text-cyan-300 hover:text-white"
                  aria-label="Remove screenshot"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-rose-500 disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            Report Bug
          </button>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#272732] bg-[#111115] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', ...BUG_SEVERITIES] as const).map((sev) => {
            const active = severityFilter === sev;
            return (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? 'border-rose-500/50 bg-rose-500/15 text-rose-200'
                    : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {sev === 'ALL' ? 'All Severities' : sev}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOnlyAssignedToMe((prev) => !prev)}
            className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
              onlyAssignedToMe
                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Assigned to Me
          </button>

          <button
            type="button"
            onClick={() => setShowFixed((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] transition ${
              showFixed
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-[#272732] bg-[#09090b] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            Include Fixed ({fixedCount})
          </button>
        </div>
      </div>

      {/* Bug Queue */}
      <div className="space-y-3">
        {filteredBugs.length === 0 ? (
          <div className="rounded-2xl border border-[#272732] bg-[#111115] p-10 text-center">
            <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-500/70" />
            <p className="mt-2 text-sm text-zinc-400">
              No bugs match the current filter.
            </p>
          </div>
        ) : (
          filteredBugs.map((bug) => (
            <BugCard
              key={bug.id}
              bug={bug}
              currentUser={currentUser}
              profiles={profiles}
              profilesById={profilesById}
              comments={commentsByBugId[bug.id] ?? []}
              nowMs={nowMs}
              onToggleFixed={handleToggleFixed}
              onChangeAssignee={handleChangeAssignee}
              onSoftDelete={handleSoftDeleteBug}
              onCommentAdded={(c) => onCommentsChange((prev) => [...prev, c])}
              onCommentDeleted={(id) =>
                onCommentsChange((prev) => prev.filter((c) => c.id !== id))
              }
            />
          ))
        )}
      </div>
    </div>
  );
}
