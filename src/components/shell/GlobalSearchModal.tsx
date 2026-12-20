'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bug as BugIcon,
  FileText,
  Layers,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  BUG_SEVERITY_STYLES,
  ROLE_BADGE_STYLES,
  TASK_STATUS_STYLES,
} from '@/lib/studio-ui';
import type {
  Bug,
  Note,
  Profile,
  Task,
  WorkspaceTab,
} from '@/types/database';

interface GlobalSearchModalProps {
  profiles: Profile[];
  tasks: Task[];
  notes: Note[];
  bugs: Bug[];
  onClose: () => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSelectMember: (memberId: string) => void;
}

export function GlobalSearchModal({
  profiles,
  tasks,
  notes,
  bugs,
  onClose,
  onNavigateTab,
  onSelectMember,
}: GlobalSearchModalProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    inputRef.current?.focus();
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (text: string) => !q || text.toLowerCase().includes(q);

    return {
      members: profiles
        .filter((p) =>
          match(`${p.name} ${p.role} ${p.current_focus} ${p.active_tool}`)
        )
        .slice(0, 5),
      tasks: tasks
        .filter(
          (t) =>
            !t.deleted_at &&
            match(`${t.title} ${t.status} ${t.blocker_reason}`)
        )
        .slice(0, 6),
      notes: notes
        .filter((n) => !n.deleted_at && match(`${n.title} ${n.content}`))
        .slice(0, 5),
      bugs: bugs
        .filter(
          (b) =>
            !b.deleted_at &&
            match(`${b.title} ${b.severity} ${b.repro_steps}`)
        )
        .slice(0, 5),
    };
  }, [query, profiles, tasks, notes, bugs]);

  const totalCount =
    results.members.length +
    results.tasks.length +
    results.notes.length +
    results.bugs.length;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-sm">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[#272732] bg-[#111115] shadow-2xl">
        {/* Search Input */}
        <div className="flex items-center gap-3 border-b border-[#272732] px-4 py-3">
          <Search className="h-4 w-4 text-cyan-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search teammates, tasks, notes, or bugs..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#272732] bg-[#09090b] p-1 text-zinc-400 hover:text-zinc-100"
            aria-label="Close global search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-4">
          {totalCount === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No matching teammates, tasks, notes, or bugs.
            </p>
          ) : (
            <>
              {results.members.length > 0 && (
                <div>
                  <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <Users className="h-3 w-3 text-violet-400" />
                    Teammates
                  </h3>
                  <div className="space-y-1">
                    {results.members.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectMember(m.id);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-transparent px-3 py-2 text-left text-xs transition hover:border-[#272732] hover:bg-[#09090b]"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-zinc-100">
                            {m.name}
                          </span>
                          {m.current_focus && (
                            <span className="ml-2 text-zinc-500">
                              — {m.current_focus}
                            </span>
                          )}
                        </div>
                        <span
                          className={`ml-2 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            ROLE_BADGE_STYLES[m.role]
                          }`}
                        >
                          {m.role}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.tasks.length > 0 && (
                <div>
                  <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <Layers className="h-3 w-3 text-cyan-400" />
                    Tasks
                  </h3>
                  <div className="space-y-1">
                    {results.tasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab('tasks');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-transparent px-3 py-2 text-left text-xs transition hover:border-[#272732] hover:bg-[#09090b]"
                      >
                        <span className="truncate font-medium text-zinc-200">
                          {t.title}
                        </span>
                        <span
                          className={`ml-2 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            TASK_STATUS_STYLES[t.status]
                          }`}
                        >
                          {t.status}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.notes.length > 0 && (
                <div>
                  <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <FileText className="h-3 w-3 text-amber-400" />
                    Notes
                  </h3>
                  <div className="space-y-1">
                    {results.notes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab('notes');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-transparent px-3 py-2 text-left text-xs transition hover:border-[#272732] hover:bg-[#09090b]"
                      >
                        <span className="truncate font-medium text-zinc-200">
                          {n.title}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-[10px] text-zinc-500">
                          {n.is_locked ? 'Locked' : n.is_core ? 'Core' : 'Note'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {results.bugs.length > 0 && (
                <div>
                  <h3 className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    <BugIcon className="h-3 w-3 text-rose-400" />
                    Bugs
                  </h3>
                  <div className="space-y-1">
                    {results.bugs.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab('bugs');
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl border border-transparent px-3 py-2 text-left text-xs transition hover:border-[#272732] hover:bg-[#09090b]"
                      >
                        <span className="truncate font-medium text-zinc-200">
                          {b.title}
                        </span>
                        <span
                          className={`ml-2 shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                            BUG_SEVERITY_STYLES[b.severity]
                          }`}
                        >
                          {b.severity}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#272732] bg-[#09090b] px-4 py-2 font-mono text-[10px] text-zinc-500">
          <span>Click any result to jump there</span>
          <span>ESC to close</span>
        </div>
      </div>
    </div>
  );
}
