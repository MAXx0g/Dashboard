'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  FileText,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AttachmentManager } from '@/components/shared/AttachmentManager';
import { createClient } from '@/lib/supabase/client';
import { logStudioActivity } from '@/lib/activity';
import {
  ROLE_BADGE_STYLES,
  formatRelativeTime,
  getInitials,
} from '@/lib/studio-ui';
import type { AttachmentItem, Note, Profile } from '@/types/database';

interface NotesViewProps {
  currentUser: Profile;
  profiles: Profile[];
  notes: Note[];
  onNotesChange: (updater: (prev: Note[]) => Note[]) => void;
  onSoftDeleted: (item: { table: 'notes'; id: string; title: string }) => void;
}

interface NoteEditorPaneProps {
  note: Note;
  currentUser: Profile;
  profilesById: Record<string, Profile>;
  nowMs: number;
  onSave: (
    note: Note,
    patch: { title: string; content: string; is_core: boolean }
  ) => Promise<void>;
  onToggleLock: (note: Note) => Promise<void>;
  onUpdateAttachments: (
    note: Note,
    attachments: AttachmentItem[]
  ) => Promise<void>;
  onSoftDelete: (note: Note) => Promise<void>;
}

function NoteEditorPane({
  note,
  currentUser,
  profilesById,
  nowMs,
  onSave,
  onToggleLock,
  onUpdateAttachments,
  onSoftDelete,
}: NoteEditorPaneProps) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [isCore, setIsCore] = useState(note.is_core);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  const canManage =
    note.owner_id === currentUser.id || currentUser.role === 'Lead';
  const canEditContent = canManage && !note.is_locked;
  const owner = profilesById[note.owner_id];
  const updatedBy = note.updated_by ? profilesById[note.updated_by] : owner;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEditContent || saving) return;
    setSaving(true);
    setSavedFlash(false);
    try {
      await onSave(note, {
        title: title.trim() || note.title,
        content,
        is_core: isCore,
      });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1800);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-[#272732] bg-[#111115] p-5">
      {/* Header Badges & Lock Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#272732] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {owner && (
            <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
              <span
                className="flex h-5 w-5 items-center justify-center rounded-md text-[9px] font-semibold text-white"
                style={{ backgroundColor: owner.avatar_color }}
              >
                {getInitials(owner.name)}
              </span>
              <span>{owner.name}</span>
              <span
                className={`rounded border px-1 font-mono text-[9px] ${
                  ROLE_BADGE_STYLES[owner.role]
                }`}
              >
                {owner.role}
              </span>
            </span>
          )}
          {note.is_core && (
            <span className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/10 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
              <Sparkles className="h-3 w-3" />
              Core Note
            </span>
          )}
          {note.is_locked && (
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-amber-300">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {canManage && (
            <button
              type="button"
              onClick={() => void onToggleLock(note)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                note.is_locked
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                  : 'border-[#272732] bg-[#09090b] text-zinc-300 hover:border-amber-500/40 hover:text-amber-300'
              }`}
            >
              {note.is_locked ? (
                <>
                  <Unlock className="h-3.5 w-3.5" />
                  Unlock
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" />
                  Lock
                </>
              )}
            </button>
          )}

          {canEditContent && (
            <button
              type="button"
              onClick={() => void onSoftDelete(note)}
              className="rounded-xl border border-[#272732] bg-[#09090b] p-1.5 text-zinc-500 transition hover:border-rose-500/40 hover:text-rose-400"
              title="Move note to 7-Day Trash"
              aria-label={`Delete note ${note.title}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {note.is_locked && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-400" />
          <span>
            This note is locked and read-only.{' '}
            {canManage
              ? 'Click Unlock above to edit or move to trash.'
              : 'Only the note creator or a Lead can unlock it.'}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!canEditContent}
            className="w-full rounded-xl border border-[#272732] bg-[#09090b] px-3.5 py-2 text-sm font-semibold text-zinc-100 focus:border-violet-500/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-80"
          />
        </div>

        <div>
          <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-zinc-500">
            Content
          </label>
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={!canEditContent}
            rows={11}
            placeholder="Write design pillars, architecture specs, or dev scratchpad notes..."
            className="w-full rounded-xl border border-[#272732] bg-[#09090b] p-3.5 font-mono text-xs leading-relaxed text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-80"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label
            className={`inline-flex items-center gap-2 text-xs ${
              canEditContent
                ? 'cursor-pointer text-zinc-300'
                : 'cursor-not-allowed text-zinc-500'
            }`}
          >
            <input
              type="checkbox"
              checked={isCore}
              disabled={!canEditContent}
              onChange={(e) => setIsCore(e.target.checked)}
              className="h-4 w-4 rounded border-[#272732] bg-[#09090b] accent-cyan-500"
            />
            Pin to Core / Scope Lock Reader
          </label>

          {canEditContent && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : savedFlash ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : null}
              {savedFlash ? 'Saved' : 'Save Changes'}
            </button>
          )}
        </div>
      </form>

      <div className="mt-5 border-t border-[#272732] pt-4">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          Attachments &amp; Previews
        </p>
        <AttachmentManager
          attachments={
            Array.isArray(note.attachments_json) ? note.attachments_json : []
          }
          canEdit={canEditContent}
          folder={`notes/${note.id}`}
          onChange={(next) => onUpdateAttachments(note, next)}
        />
      </div>

      <div className="mt-4 border-t border-[#272732]/70 pt-3 font-mono text-[10px] text-zinc-500">
        Last updated by {updatedBy?.name ?? 'Studio'} ·{' '}
        {formatRelativeTime(note.updated_at, nowMs)}
      </div>
    </div>
  );
}

export function NotesView({
  currentUser,
  profiles,
  notes,
  onNotesChange,
  onSoftDeleted,
}: NotesViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [scratchpadScope, setScratchpadScope] = useState<'all' | 'mine'>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newIsCore, setNewIsCore] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const profilesById = useMemo(() => {
    const map: Record<string, Profile> = {};
    for (const p of profiles) map[p.id] = p;
    return map;
  }, [profiles]);

  const activeNotes = useMemo(
    () =>
      notes
        .filter((n) => !n.deleted_at)
        .sort(
          (a, b) =>
            new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
        ),
    [notes]
  );

  const coreNotes = useMemo(
    () => activeNotes.filter((n) => n.is_core),
    [activeNotes]
  );

  const scratchpads = useMemo(
    () =>
      activeNotes.filter((n) => {
        if (n.is_core) return false;
        if (scratchpadScope === 'mine' && n.owner_id !== currentUser.id) {
          return false;
        }
        return true;
      }),
    [activeNotes, scratchpadScope, currentUser.id]
  );

  const selectedNote = useMemo(() => {
    if (selectedNoteId) {
      const found = activeNotes.find((n) => n.id === selectedNoteId);
      if (found) return found;
    }
    return coreNotes[0] ?? scratchpads[0] ?? activeNotes[0] ?? null;
  }, [selectedNoteId, activeNotes, coreNotes, scratchpads]);

  async function handleCreateNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    setErrorBanner(null);

    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('notes')
        .insert({
          owner_id: currentUser.id,
          title: newTitle.trim(),
          content: '',
          is_core: newIsCore,
          is_locked: false,
          updated_by: currentUser.id,
        })
        .select('*')
        .single();

      if (error) {
        setErrorBanner(error.message);
        return;
      }

      const created = data as Note;
      onNotesChange((prev) => [created, ...prev]);
      setSelectedNoteId(created.id);
      setNewTitle('');
      setNewIsCore(false);
      await logStudioActivity(
        supabase,
        currentUser.id,
        created.is_core ? 'created core note' : 'created scratchpad',
        created.title
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveNote(
    note: Note,
    patch: { title: string; content: string; is_core: boolean }
  ) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('notes')
      .update({
        ...patch,
        updated_by: currentUser.id,
      })
      .eq('id', note.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onNotesChange((prev) =>
      prev.map((item) => (item.id === note.id ? (data as Note) : item))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      'updated note',
      patch.title
    );
  }

  async function handleToggleLock(note: Note) {
    setErrorBanner(null);
    const nextLocked = !note.is_locked;
    const supabase = createClient();
    const { data, error } = await supabase
      .from('notes')
      .update({
        is_locked: nextLocked,
        updated_by: currentUser.id,
      })
      .eq('id', note.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onNotesChange((prev) =>
      prev.map((item) => (item.id === note.id ? (data as Note) : item))
    );
    await logStudioActivity(
      supabase,
      currentUser.id,
      nextLocked ? 'locked note' : 'unlocked note',
      note.title
    );
  }

  async function handleUpdateAttachments(
    note: Note,
    attachments: AttachmentItem[]
  ) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('notes')
      .update({
        attachments_json: attachments,
        updated_by: currentUser.id,
      })
      .eq('id', note.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onNotesChange((prev) =>
      prev.map((item) => (item.id === note.id ? (data as Note) : item))
    );
  }

  async function handleSoftDeleteNote(note: Note) {
    setErrorBanner(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from('notes')
      .update({
        deleted_at: new Date().toISOString(),
        updated_by: currentUser.id,
      })
      .eq('id', note.id)
      .select('*')
      .single();

    if (error) {
      setErrorBanner(error.message);
      return;
    }

    onNotesChange((prev) =>
      prev.map((item) => (item.id === note.id ? (data as Note) : item))
    );
    onSoftDeleted({ table: 'notes', id: note.id, title: note.title });
    if (selectedNoteId === note.id) setSelectedNoteId(null);
    await logStudioActivity(
      supabase,
      currentUser.id,
      'moved note to trash:',
      note.title
    );
  }

  return (
    <div className="space-y-5">
      {errorBanner && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {errorBanner}
        </div>
      )}

      {/* New Note Creator */}
      <form
        onSubmit={handleCreateNote}
        className="flex flex-col gap-2.5 rounded-2xl border border-[#272732] bg-[#111115] p-4 sm:flex-row sm:items-center"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New scratchpad or Core design pillar title..."
          required
          className="flex-1 rounded-xl border border-[#272732] bg-[#09090b] px-3.5 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none"
        />

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={newIsCore}
            onChange={(e) => setNewIsCore(e.target.checked)}
            className="h-3.5 w-3.5 rounded accent-cyan-500"
          />
          Core Pillar
        </label>

        <button
          type="submit"
          disabled={creating || !newTitle.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 px-4 py-2 text-xs font-medium text-white transition hover:from-violet-500 hover:to-cyan-500 disabled:opacity-50"
        >
          {creating ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          Create Note
        </button>
      </form>

      {/* Split View: Core Reader + Scratchpads List | Active Note Pane */}
      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          {/* Core / Locked Notes Reader List */}
          <section className="rounded-2xl border border-cyan-500/25 bg-[#111115] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-cyan-400" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                  Core / Locked Reader
                </h2>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                {coreNotes.length}
              </span>
            </div>

            {coreNotes.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No Core notes pinned yet. Pin design pillars or scope locks here.
              </p>
            ) : (
              <div className="space-y-2">
                {coreNotes.map((note) => {
                  const active = selectedNote?.id === note.id;
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-cyan-500/50 bg-cyan-500/10'
                          : 'border-[#272732] bg-[#09090b] hover:border-cyan-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-zinc-100">
                          {note.title}
                        </span>
                        {note.is_locked && (
                          <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <p className="mt-1 line-clamp-1 text-[11px] text-zinc-500">
                        {note.content.trim() || 'Empty core note'}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Personal Scratchpads / Dev Logs */}
          <section className="rounded-2xl border border-[#272732] bg-[#111115] p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-violet-400" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                  Scratchpads &amp; Dev Logs
                </h2>
              </div>

              <div className="flex rounded-lg border border-[#272732] bg-[#09090b] p-0.5 text-[10px]">
                <button
                  type="button"
                  onClick={() => setScratchpadScope('all')}
                  className={`rounded-md px-2 py-0.5 ${
                    scratchpadScope === 'all'
                      ? 'bg-[#1a1a22] text-zinc-100'
                      : 'text-zinc-500'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setScratchpadScope('mine')}
                  className={`rounded-md px-2 py-0.5 ${
                    scratchpadScope === 'mine'
                      ? 'bg-[#1a1a22] text-zinc-100'
                      : 'text-zinc-500'
                  }`}
                >
                  Mine
                </button>
              </div>
            </div>

            {scratchpads.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No scratchpads in this view.
              </p>
            ) : (
              <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
                {scratchpads.map((note) => {
                  const active = selectedNote?.id === note.id;
                  const owner = profilesById[note.owner_id];
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-violet-500/50 bg-violet-500/10'
                          : 'border-[#272732] bg-[#09090b] hover:border-violet-500/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium text-zinc-100">
                          {note.title}
                        </span>
                        {note.is_locked && (
                          <Lock className="h-3 w-3 shrink-0 text-amber-400" />
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10px] text-zinc-500">
                        <span>{owner?.name ?? 'Member'}</span>
                        <span className="font-mono">
                          {formatRelativeTime(note.updated_at, nowMs)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Active Note Reader/Editor */}
        <div>
          {selectedNote ? (
            <NoteEditorPane
              key={`${selectedNote.id}-${selectedNote.updated_at}-${selectedNote.is_locked}`}
              note={selectedNote}
              currentUser={currentUser}
              profilesById={profilesById}
              nowMs={nowMs}
              onSave={handleSaveNote}
              onToggleLock={handleToggleLock}
              onUpdateAttachments={handleUpdateAttachments}
              onSoftDelete={handleSoftDeleteNote}
            />
          ) : (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-[#272732] bg-[#111115] p-10 text-center">
              <FileText className="h-8 w-8 text-zinc-600" />
              <p className="mt-3 text-sm text-zinc-400">
                Create or select a note to read or edit.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
