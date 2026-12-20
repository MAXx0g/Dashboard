import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForm';
import { getSupabaseEnv } from '@/lib/supabase/env';

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const { isConfigured } = getSupabaseEnv();

  const initialError =
    params.error === 'auth_callback_failed'
      ? 'Email confirmation link expired or failed. Please try signing in.'
      : undefined;

  return <AuthForm isConfigured={isConfigured} initialError={initialError} />;
}

export default function LoginPage(props: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#09090b] px-4 py-12">
      {/* Subtle studio ambient glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-violet-600/15 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 right-1/4 h-80 w-80 rounded-full bg-cyan-500/10 blur-[120px]" />

      <div className="relative z-10 flex w-full flex-col items-center">
        <Suspense
          fallback={
            <div className="h-[460px] w-full max-w-md animate-pulse rounded-2xl border border-[#272732] bg-[#111115]" />
          }
        >
          <LoginContent searchParams={props.searchParams} />
        </Suspense>

        <p className="mt-6 text-center font-mono text-[11px] text-zinc-500">
          StudioHub V2 · Seeded Lead Invite:{' '}
          <span className="text-zinc-300">GLITCH-2026</span>
        </p>
      </div>
    </main>
  );
}
