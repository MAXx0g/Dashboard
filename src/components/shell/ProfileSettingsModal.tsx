'use client';

import { useEffect, useState } from 'react';
import {
  BellOff,
  BellRing,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  AVATAR_PALETTE,
  ROLE_BADGE_STYLES,
  generateRandomHexToken,
} from '@/lib/studio-ui';
import {
  PRESENCE_STATUSES,
  STUDIO_ROLES,
  type PresenceStatus,
  type Profile,
  type StudioInvite,
  type StudioRole,
} from '@/types/database';

interface ProfileSettingsModalProps {
  profile: Profile;
  onClose: () => void;
  onProfileUpdated: (updated: Profile) => void;
}

export function ProfileSettingsModal({
  profile,
  onClose,
  onProfileUpdated,
}: ProfileSettingsModalProps) {
  const [name, setName] = useState(profile.name);
  const [currentFocus, setCurrentFocus] = useState(profile.current_focus);
  const [status, setStatus] = useState<PresenceStatus>(profile.status);
  const [manualOverride, setManualOverride] = useState(
    profile.status_manual_override
  );
  const [avatarColor, setAvatarColor] = useState(profile.avatar_color);
  const [discordMuted, setDiscordMuted] = useState(profile.discord_muted);
  const [personalToken, setPersonalToken] = useState(profile.personal_token);

  const [showToken, setShowToken] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  // Lead-only invite management
  const [invites, setInvites] = useState<StudioInvite[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [newInviteCode, setNewInviteCode] = useState('');
  const [newInviteRole, setNewInviteRole] = useState<StudioRole>('Programmer');
  const [newInviteMaxUses, setNewInviteMaxUses] = useState(5);
  const [creatingInvite, setCreatingInvite] = useState(false);

  useEffect(() => {
    if (profile.role !== 'Lead') return;

    let cancelled = false;
    async function loadInvites() {
      setLoadingInvites(true);
      try {
        const supabase = createClient();
        const { data, error: fetchError } = await supabase
          .from('studio_invites')
          .select('*')
          .order('created_at', { ascending: false });

        if (cancelled) return;
        if (fetchError) {
          setError(fetchError.message);
          return;
        }
        setInvites((data ?? []) as StudioInvite[]);
      } finally {
        if (!cancelled) {
          setLoadingInvites(false);
        }
      }
    }

    void loadInvites();
    return () => {
      cancelled = true;
    };
  }, [profile.role]);

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedBanner(false);

    try {
      const supabase = createClient();
      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({
          name: name.trim() || profile.name,
          current_focus: currentFocus.trim(),
          status,
          status_manual_override: manualOverride,
          avatar_color: avatarColor,
          discord_muted: discordMuted,
          last_heartbeat_at: new Date().toISOString(),
        })
        .eq('id', profile.id)
        .select('*')
        .single();

      if (updateError) {
        setError(updateError.message);
        return;
      }

      onProfileUpdated(data as Profile);
      setSavedBanner(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRotateToken() {
    setRotating(true);
    setError(null);
    try {
      const nextToken = generateRandomHexToken(24);
      const supabase = createClient();
      const { data, error: rotateError } = await supabase
        .from('profiles')
        .update({ personal_token: nextToken })
        .eq('id', profile.id)
        .select('*')
        .single();

      if (rotateError) {
        setError(rotateError.message);
        return;
      }

      const updated = data as Profile;
      setPersonalToken(updated.personal_token);
      onProfileUpdated(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to rotate token.');
    } finally {
      setRotating(false);
    }
  }

  async function handleCopyToken() {
    await navigator.clipboard.writeText(personalToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 1800);
  }

  async function handleCreateInvite() {
    const code = newInviteCode.trim().toUpperCase();
    if (!code) return;
    setCreatingInvite(true);
    setError(null);

    try {
      const supabase = createClient();
      const expiresAt = new Date(
        Date.now() + 30 * 24 * 60 * 60 * 1000
      ).toISOString();

      const { data, error: insertError } = await supabase
        .from('studio_invites')
        .insert({
          code,
          default_role: newInviteRole,
          max_uses: Math.max(1, newInviteMaxUses),
          expires_at: expiresAt,
        })
        .select('*')
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setInvites((prev) => [data as StudioInvite, ...prev]);
      setNewInviteCode('');
    } finally {
      setCreatingInvite(false);
    }
  }

  async function handleDeleteInvite(id: string) {
    const supabase = createClient();
    const { error: deleteError } = await supabase
      .from('studio_invites')
      .delete()
      .eq('id', id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setInvites((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#272732] bg-[#111115] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between border-b border-[#272732] pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-zinc-100">
                Profile &amp; Presence Settings
              </h2>
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-[11px] ${
                  ROLE_BADGE_STYLES[profile.role]
                }`}
              >
                {profile.role}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400">
              Manage your live studio presence, heartbeat token, and alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#272732] bg-[#09090b] p-1.5 text-zinc-400 transition hover:text-zinc-100"
            aria-label="Close profile settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {savedBanner && (
          <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            Profile settings updated.
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Display Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500/60 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Presence Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PresenceStatus)}
                className="w-full rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-sm text-zinc-100 focus:border-violet-500/60 focus:outline-none"
              >
                {PRESENCE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Current Focus
            </label>
            <input
              type="text"
              value={currentFocus}
              onChange={(e) => setCurrentFocus(e.target.value)}
              placeholder="e.g. Boss AI state machine & hitbox polish"
              className="w-full rounded-xl border border-[#272732] bg-[#09090b] px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                Avatar Color
              </span>
              <div className="flex items-center gap-2">
                {AVATAR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAvatarColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`h-6 w-6 rounded-full transition ${
                      avatarColor === hex
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111115]'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={manualOverride}
                  onChange={(e) => setManualOverride(e.target.checked)}
                  className="h-4 w-4 rounded border-[#272732] bg-[#09090b] accent-violet-500"
                />
                Pin status manually (bypass 5m Away rule)
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={discordMuted}
                  onChange={(e) => setDiscordMuted(e.target.checked)}
                  className="h-4 w-4 rounded border-[#272732] bg-[#09090b] accent-violet-500"
                />
                <span className="inline-flex items-center gap-1.5">
                  {discordMuted ? (
                    <BellOff className="h-3.5 w-3.5 text-amber-400" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5 text-cyan-400" />
                  )}
                  Mute outgoing Discord pings from my actions
                </span>
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Profile
            </button>
          </div>
        </form>

        {/* Personal Heartbeat Token */}
        <div className="mt-6 rounded-xl border border-[#272732] bg-[#09090b] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Live Tool Presence Token
              </h3>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                Used by <code className="font-mono text-zinc-300">scripts/studio-presence.py</code>{' '}
                to send heartbeats to <code className="font-mono text-zinc-300">/api/heartbeat</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRotateToken()}
              disabled={rotating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${rotating ? 'animate-spin' : ''}`} />
              Rotate Token
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <input
              type={showToken ? 'text' : 'password'}
              readOnly
              value={personalToken}
              className="flex-1 rounded-lg border border-[#272732] bg-[#111115] px-3 py-2 font-mono text-xs text-cyan-300 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowToken((prev) => !prev)}
              className="rounded-lg border border-[#272732] bg-[#111115] p-2 text-zinc-400 transition hover:text-zinc-100"
              aria-label={showToken ? 'Hide token' : 'Reveal token'}
            >
              {showToken ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyToken()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs font-medium text-cyan-300 transition hover:bg-cyan-500/20"
            >
              {copiedToken ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        {/* Lead-Only Invite Manager */}
        {profile.role === 'Lead' && (
          <div className="mt-6 rounded-xl border border-violet-500/25 bg-[#09090b] p-4">
            <div className="mb-3 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-violet-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Studio Invite Codes (Lead)
              </h3>
            </div>

            <div className="grid gap-2 sm:grid-cols-[1fr_130px_90px_auto]">
              <input
                type="text"
                value={newInviteCode}
                onChange={(e) => setNewInviteCode(e.target.value.toUpperCase())}
                placeholder="NEW-CODE-2026"
                className="rounded-lg border border-[#272732] bg-[#111115] px-3 py-2 font-mono text-xs uppercase text-zinc-100 placeholder:text-zinc-600 focus:border-violet-500/50 focus:outline-none"
              />
              <select
                value={newInviteRole}
                onChange={(e) => setNewInviteRole(e.target.value as StudioRole)}
                className="rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-2 text-xs text-zinc-100 focus:outline-none"
              >
                {STUDIO_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={100}
                value={newInviteMaxUses}
                onChange={(e) => setNewInviteMaxUses(Number(e.target.value) || 1)}
                className="rounded-lg border border-[#272732] bg-[#111115] px-2.5 py-2 font-mono text-xs text-zinc-100 focus:outline-none"
                title="Max uses"
              />
              <button
                type="button"
                disabled={creatingInvite || !newInviteCode.trim()}
                onClick={() => void handleCreateInvite()}
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
              >
                {creatingInvite ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Create
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {loadingInvites ? (
                <p className="text-xs text-zinc-500">Loading invites...</p>
              ) : invites.length === 0 ? (
                <p className="text-xs text-zinc-500">No invite codes yet.</p>
              ) : (
                invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded-lg border border-[#272732] bg-[#111115] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <code className="font-mono font-medium text-zinc-100">
                        {inv.code}
                      </code>
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          ROLE_BADGE_STYLES[inv.default_role]
                        }`}
                      >
                        {inv.default_role}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {inv.uses_count}/{inv.max_uses} used
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteInvite(inv.id)}
                      className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                      aria-label={`Delete invite ${inv.code}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
