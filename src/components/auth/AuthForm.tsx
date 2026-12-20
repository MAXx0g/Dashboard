'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Gamepad2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  Sparkles,
  User,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { ROLE_BADGE_STYLES } from '@/lib/studio-ui';
import type { StudioRole } from '@/types/database';

interface AuthFormProps {
  isConfigured: boolean;
  initialError?: string;
}

interface InviteCheckResult {
  valid: boolean;
  default_role: StudioRole | null;
  message: string;
}

export function AuthForm({ isConfigured, initialError }: AuthFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [inviteCheck, setInviteCheck] = useState<InviteCheckResult | null>(null);
  const [checkingInvite, setCheckingInvite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  async function verifyInviteCode(rawCode: string): Promise<InviteCheckResult | null> {
    const normalized = rawCode.trim().toUpperCase();
    if (!normalized) {
      setInviteCheck(null);
      return null;
    }

    setCheckingInvite(true);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc('validate_studio_invite', {
        invite_code: normalized,
      });

      if (rpcError) {
        const result: InviteCheckResult = {
          valid: false,
          default_role: null,
          message: rpcError.message,
        };
        setInviteCheck(result);
        return result;
      }

      const row = Array.isArray(data) ? data[0] : data;
      const result: InviteCheckResult = {
        valid: Boolean(row?.valid),
        default_role: (row?.default_role as StudioRole | null) ?? null,
        message: row?.message ?? 'Unable to verify invite code.',
      };
      setInviteCheck(result);
      return result;
    } catch (err) {
      const result: InviteCheckResult = {
        valid: false,
        default_role: null,
        message: err instanceof Error ? err.message : 'Invite verification failed.',
      };
      setInviteCheck(result);
      return result;
    } finally {
      setCheckingInvite(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!isConfigured) {
      setError('Supabase environment variables are not configured yet.');
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();

      if (mode === 'signin') {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (signInError) {
          setError(signInError.message);
          return;
        }

        router.push('/');
        router.refresh();
        return;
      }

      const normalizedCode = inviteCode.trim().toUpperCase();
      if (!normalizedCode) {
        setError('A valid studio invite code is required to join.');
        return;
      }

      if (!name.trim()) {
        setError('Please enter your studio display name.');
        return;
      }

      const check = await verifyInviteCode(normalizedCode);
      if (!check?.valid) {
        setError(check?.message ?? 'Invalid or expired studio invite code.');
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            name: name.trim(),
            invite_code: normalizedCode,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      if (data.session) {
        router.push('/');
        router.refresh();
        return;
      }

      setNotice(
        `Account created with role ${check.default_role ?? 'Member'}. Check your inbox to confirm your email, then sign in.`
      );
      setMode('signin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl border border-[#272732] bg-[#111115] p-6 sm:p-8 shadow-[0_0_50px_rgba(139,92,246,0.08)]">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/40 bg-violet-500/15 text-violet-300 shadow-[0_0_20px_rgba(139,92,246,0.25)]">
            <Gamepad2 className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-semibold tracking-tight text-zinc-100">
                StudioHub
              </h1>
              <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-300">
                V2
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Private Indie Dev Workspace
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#272732] bg-[#09090b] px-2.5 py-1 font-mono text-[11px] text-zinc-400">
          <Lock className="h-3 w-3 text-violet-400" />
          Invite Only
        </span>
      </div>

      {!isConfigured && (
        <div className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-200">
          <p className="font-medium text-amber-300">Supabase Not Configured</p>
          <p className="mt-1 text-amber-200/80 leading-relaxed">
            Copy <code className="font-mono text-amber-100">.env.example</code> to{' '}
            <code className="font-mono text-amber-100">.env.local</code>, add your
            Supabase credentials, and run{' '}
            <code className="font-mono text-amber-100">supabase/schema.sql</code>.
          </p>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="mb-6 grid grid-cols-2 rounded-xl border border-[#272732] bg-[#09090b] p-1">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setError(null);
            setNotice(null);
          }}
          className={`rounded-lg py-2 text-xs font-medium transition ${
            mode === 'signin'
              ? 'bg-[#1a1a22] text-zinc-100 shadow-sm border border-[#272732]'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setError(null);
            setNotice(null);
          }}
          className={`rounded-lg py-2 text-xs font-medium transition ${
            mode === 'signup'
              ? 'bg-violet-500/20 text-violet-200 border border-violet-500/40'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          Join with Invite
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'signup' && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Studio Invite Code
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(e.target.value.toUpperCase());
                      if (inviteCheck) setInviteCheck(null);
                    }}
                    onBlur={() => {
                      if (inviteCode.trim() && isConfigured) {
                        void verifyInviteCode(inviteCode);
                      }
                    }}
                    placeholder="GLITCH-2026"
                    className="w-full rounded-xl border border-[#272732] bg-[#09090b] py-2.5 pl-9 pr-3 font-mono text-sm uppercase tracking-wider text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none focus:ring-1 focus:ring-violet-500/40"
                    required
                  />
                </div>
                <button
                  type="button"
                  disabled={!inviteCode.trim() || checkingInvite || !isConfigured}
                  onClick={() => void verifyInviteCode(inviteCode)}
                  className="rounded-xl border border-[#272732] bg-[#18181f] px-3.5 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40 hover:text-violet-200 disabled:opacity-50"
                >
                  {checkingInvite ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Verify'
                  )}
                </button>
              </div>
              {inviteCheck && (
                <div className="mt-2 flex items-center justify-between text-xs">
                  <span
                    className={
                      inviteCheck.valid ? 'text-emerald-400' : 'text-rose-400'
                    }
                  >
                    {inviteCheck.message}
                  </span>
                  {inviteCheck.valid && inviteCheck.default_role && (
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                        ROLE_BADGE_STYLES[inviteCheck.default_role]
                      }`}
                    >
                      Role: {inviteCheck.default_role}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Display Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex (Systems)"
                  className="w-full rounded-xl border border-[#272732] bg-[#09090b] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none focus:ring-1 focus:ring-violet-500/40"
                  required
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="dev@studio.gg"
              autoComplete="email"
              className="w-full rounded-xl border border-[#272732] bg-[#09090b] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none focus:ring-1 focus:ring-violet-500/40"
              required
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-zinc-300">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
              minLength={6}
              className="w-full rounded-xl border border-[#272732] bg-[#09090b] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none focus:ring-1 focus:ring-violet-500/40"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting || !isConfigured}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-600 py-2.5 text-sm font-medium text-white shadow-[0_0_24px_rgba(139,92,246,0.3)] transition hover:from-violet-500 hover:to-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {mode === 'signin' ? 'Entering Studio...' : 'Joining Studio...'}
            </>
          ) : mode === 'signin' ? (
            <>
              <Sparkles className="h-4 w-4" />
              Enter StudioHub
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              Redeem Invite &amp; Join
            </>
          )}
        </button>
      </form>
    </div>
  );
}
