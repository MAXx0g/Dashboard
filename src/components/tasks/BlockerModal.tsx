'use client';

import { useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import type { Task } from '@/types/database';

interface BlockerModalProps {
  task: Task;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

export function BlockerModal({ task, onClose, onConfirm }: BlockerModalProps) {
  const [reason, setReason] = useState(task.blocker_reason || '');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reason.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(reason.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#111115] p-5 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-rose-300">
            <AlertTriangle className="h-4 w-4" />
            <h3 className="text-sm font-semibold">Flag Task Blocker</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#272732] bg-[#09090b] p-1 text-zinc-400 hover:text-zinc-100"
            aria-label="Close blocker modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-zinc-400">
          Task: <span className="font-medium text-zinc-200">{task.title}</span>
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Blocker Reason
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              placeholder="e.g. Waiting on rigged boss mesh or missing collision audio cue..."
              className="w-full rounded-xl border border-[#272732] bg-[#09090b] p-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-rose-500/60 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#272732] bg-[#09090b] px-3.5 py-2 text-xs text-zinc-300 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !reason.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-rose-500 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Flag Blocker
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
