'use client';

import { RotateCcw, Trash2, X } from 'lucide-react';

export interface DeletedItemToast {
  table: 'tasks' | 'notes' | 'bugs';
  id: string;
  title: string;
}

interface UndoToastProps {
  item: DeletedItemToast;
  restoring: boolean;
  onUndo: () => Promise<void>;
  onDismiss: () => void;
}

export function UndoToast({
  item,
  restoring,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  const kindLabel =
    item.table === 'tasks' ? 'task' : item.table === 'notes' ? 'note' : 'bug';

  return (
    <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-[#272732] bg-[#111115] px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
      <Trash2 className="h-4 w-4 shrink-0 text-amber-400" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-zinc-100">
          Moved {kindLabel} to 7-Day Trash
        </p>
        <p className="truncate text-[11px] text-zinc-400">{item.title}</p>
      </div>

      <button
        type="button"
        disabled={restoring}
        onClick={() => void onUndo()}
        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25 disabled:opacity-50"
      >
        <RotateCcw className="h-3 w-3" />
        Undo
      </button>

      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 text-zinc-500 hover:text-zinc-200"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
