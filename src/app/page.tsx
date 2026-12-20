import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSupabaseEnv } from '@/lib/supabase/env';
import { StudioShell } from '@/components/shell/StudioShell';
import type {
  ActivityLog,
  Bug,
  Comment,
  Milestone,
  Note,
  Profile,
  Task,
} from '@/types/database';

async function StudioHomeContent() {
  const { isConfigured } = getSupabaseEnv();

  if (!isConfigured) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#09090b] p-6">
        <div className="w-full max-w-lg rounded-2xl border border-[#272732] bg-[#111115] p-6">
          <h1 className="text-lg font-semibold text-zinc-100">
            StudioHub V2 — Environment Setup Required
          </h1>
          <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
            Configure <code className="font-mono text-zinc-200">.env.local</code>{' '}
            from <code className="font-mono text-zinc-200">.env.example</code> and
            execute <code className="font-mono text-zinc-200">supabase/schema.sql</code>{' '}
            in your Supabase SQL Editor.
          </p>
          <div className="mt-5">
            <Link
              href="/login"
              className="inline-flex items-center rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-violet-500"
            >
              Go to Login Screen
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const [
    profileRes,
    profilesRes,
    milestonesRes,
    tasksRes,
    notesRes,
    bugsRes,
    commentsRes,
    activityRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('profiles').select('*').order('name', { ascending: true }),
    supabase
      .from('milestones')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('tasks')
      .select('*')
      .order('updated_at', { ascending: false }),
    supabase
      .from('notes')
      .select('*')
      .order('updated_at', { ascending: false }),
    supabase
      .from('bugs')
      .select('*')
      .order('updated_at', { ascending: false }),
    supabase
      .from('comments')
      .select('*')
      .order('created_at', { ascending: true }),
    supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (profileRes.error || !profileRes.data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#09090b] p-6">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/30 bg-[#111115] p-6">
          <h1 className="text-lg font-semibold text-rose-300">
            Studio Profile Not Found
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Your user account exists, but no row was found in{' '}
            <code className="font-mono text-zinc-200">public.profiles</code>. Ensure{' '}
            <code className="font-mono text-zinc-200">supabase/schema.sql</code> is
            applied and join with a valid studio invite code.
          </p>
          <div className="mt-5">
            <Link
              href="/login"
              className="inline-flex items-center rounded-xl border border-[#272732] bg-[#09090b] px-4 py-2 text-xs font-medium text-zinc-200 hover:border-violet-500/40"
            >
              Return to Login
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <StudioShell
      initialProfile={profileRes.data as Profile}
      initialProfiles={(profilesRes.data ?? []) as Profile[]}
      initialMilestones={(milestonesRes.data ?? []) as Milestone[]}
      initialTasks={(tasksRes.data ?? []) as Task[]}
      initialNotes={(notesRes.data ?? []) as Note[]}
      initialBugs={(bugsRes.data ?? []) as Bug[]}
      initialComments={(commentsRes.data ?? []) as Comment[]}
      initialActivityLogs={(activityRes.data ?? []) as ActivityLog[]}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#09090b]">
          <div className="h-10 w-48 animate-pulse rounded-xl border border-[#272732] bg-[#111115]" />
        </main>
      }
    >
      <StudioHomeContent />
    </Suspense>
  );
}
