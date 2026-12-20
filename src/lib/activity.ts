import type { SupabaseClient } from '@supabase/supabase-js';

export async function logStudioActivity(
  supabase: SupabaseClient,
  actorId: string,
  action: string,
  targetTitle: string
): Promise<void> {
  try {
    await supabase.from('activity_logs').insert({
      actor_id: actorId,
      action,
      target_title: targetTitle,
    });
  } catch {
    // Non-blocking audit log
  }
}
