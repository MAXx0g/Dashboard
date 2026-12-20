import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import {
  ACTIVE_TOOLS,
  PRESENCE_STATUSES,
  type ActiveTool,
  type PresenceStatus,
} from '@/types/database';

interface HeartbeatBody {
  active_tool?: string;
  status?: string;
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization') ?? '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const token = match?.[1]?.trim();

    if (!token) {
      return NextResponse.json(
        { error: 'Missing Authorization: Bearer <personal_token> header' },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as HeartbeatBody;
    const rawTool = body.active_tool ?? 'Manual';

    if (!ACTIVE_TOOLS.includes(rawTool as ActiveTool)) {
      return NextResponse.json(
        {
          error: `Invalid active_tool. Expected one of: ${ACTIVE_TOOLS.join(', ')}`,
        },
        { status: 400 }
      );
    }

    if (
      body.status !== undefined &&
      !PRESENCE_STATUSES.includes(body.status as PresenceStatus)
    ) {
      return NextResponse.json(
        {
          error: `Invalid status. Expected one of: ${PRESENCE_STATUSES.join(', ')}`,
        },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: profile, error: lookupError } = await admin
      .from('profiles')
      .select('id, name, status, status_manual_override')
      .eq('personal_token', token)
      .single();

    if (lookupError || !profile) {
      return NextResponse.json(
        { error: 'Invalid personal_token' },
        { status: 401 }
      );
    }

    const nowIso = new Date().toISOString();
    const updatePayload: {
      active_tool: ActiveTool;
      last_heartbeat_at: string;
      status?: PresenceStatus;
    } = {
      active_tool: rawTool as ActiveTool,
      last_heartbeat_at: nowIso,
    };

    if (body.status) {
      updatePayload.status = body.status as PresenceStatus;
    } else if (!profile.status_manual_override && profile.status === 'Away') {
      updatePayload.status = 'In Flow';
    }

    const { data: updated, error: updateError } = await admin
      .from('profiles')
      .update(updatePayload)
      .eq('id', profile.id)
      .select('id, name, active_tool, status, last_heartbeat_at')
      .single();

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Heartbeat processing failed',
      },
      { status: 500 }
    );
  }
}
