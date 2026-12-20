'use client';

import { useState } from 'react';
import { Loader2, MessageSquare, Send, Trash2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ROLE_BADGE_STYLES,
  formatRelativeTime,
  getInitials,
} from '@/lib/studio-ui';
import type { Comment, Profile } from '@/types/database';

interface CommentThreadProps {
  parentType: 'task' | 'bug';
  parentId: string;
  comments: Comment[];
  currentUser: Profile;
  profilesById: Record<string, Profile>;
  nowMs: number;
  onCommentAdded: (comment: Comment) => void;
  onCommentDeleted: (commentId: string) => void;
}

export function CommentThread({
  parentType,
  parentId,
  comments,
  currentUser,
  profilesById,
  nowMs,
  onCommentAdded,
  onCommentDeleted,
}: CommentThreadProps) {
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || posting) return;

    setPosting(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from('comments')
        .insert({
          parent_type: parentType,
          parent_id: parentId,
          author_id: currentUser.id,
          body: trimmed,
        })
        .select('*')
        .single();

      if (!error && data) {
        onCommentAdded(data as Comment);
        setBody('');
      }
    } finally {
      setPosting(false);
    }
  }

  async function handleDelete(commentId: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);
    if (!error) {
      onCommentDeleted(commentId);
    }
  }

  return (
    <div className="space-y-2.5 border-t border-[#272732]/70 pt-3">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
        <MessageSquare className="h-3.5 w-3.5 text-cyan-400" />
        <span>Comments ({comments.length})</span>
      </div>

      {comments.length > 0 && (
        <div className="space-y-2">
          {comments.map((comment) => {
            const author = profilesById[comment.author_id];
            const canDelete =
              comment.author_id === currentUser.id ||
              currentUser.role === 'Lead';
            return (
              <div
                key={comment.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#272732]/80 bg-[#09090b] px-3 py-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[9px] font-semibold text-white"
                    style={{
                      backgroundColor: author?.avatar_color ?? '#52525b',
                    }}
                  >
                    {author ? getInitials(author.name) : '?'}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-zinc-200">
                        {author?.name ?? 'Teammate'}
                      </span>
                      {author && (
                        <span
                          className={`rounded border px-1 font-mono text-[9px] ${
                            ROLE_BADGE_STYLES[author.role]
                          }`}
                        >
                          {author.role}
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-zinc-500">
                        {formatRelativeTime(comment.created_at, nowMs)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-300 break-words">
                      {comment.body}
                    </p>
                  </div>
                </div>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(comment.id)}
                    className="shrink-0 p-1 text-zinc-600 transition hover:text-rose-400"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add a quick 1–2 line comment..."
          maxLength={400}
          className="flex-1 rounded-xl border border-[#272732] bg-[#09090b] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-cyan-500/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={posting || !body.trim()}
          className="inline-flex items-center gap-1 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20 disabled:opacity-40"
        >
          {posting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
        </button>
      </form>
    </div>
  );
}
