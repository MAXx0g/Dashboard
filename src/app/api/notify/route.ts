import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

type NotifyEvent = 'blocker' | 'handoff' | 'critical_bug';

interface NotifyPayload {
  event?: NotifyEvent;
  title?: string;
  details?: string;
}

const EVENT_CONFIG: Record<
  NotifyEvent,
  { label: string; color: number }
> = {
  blocker: { label: 'Blocker Flagged', color: 0xf43f5e },
  handoff: { label: 'Ready for Handoff', color: 0xf59e0b },
  critical_bug: { label: 'Critical Bug Reported', color: 0xe11d48 },
};

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await request.json()) as NotifyPayload;
    const event = body.event;
    const title = body.title?.trim();

    if (!event || !EVENT_CONFIG[event] || !title) {
      return NextResponse.json(
        { error: 'Missing valid event or title' },
        { status: 400 }
      );
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('name, role, discord_muted')
      .eq('id', user.id)
      .single();

    if (profile?.discord_muted) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: 'Notifications muted by user settings',
      });
    }

    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
    if (!webhookUrl) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: 'DISCORD_WEBHOOK_URL is not configured',
      });
    }

    const cfg = EVENT_CONFIG[event];
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    const fields = [
      {
        name: 'Member',
        value: profile ? `${profile.name} (${profile.role})` : 'Studio Member',
        inline: true,
      },
      {
        name: 'Event',
        value: cfg.label,
        inline: true,
      },
    ];

    if (body.details?.trim()) {
      fields.push({
        name: 'Details',
        value: body.details.trim().slice(0, 1000),
        inline: false,
      });
    }

    const discordRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'StudioHub V2',
        embeds: [
          {
            title: `${cfg.label}: ${title}`.slice(0, 250),
            url: siteUrl || undefined,
            color: cfg.color,
            fields,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });

    if (!discordRes.ok) {
      return NextResponse.json(
        { error: `Discord webhook returned ${discordRes.status}` },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Notification dispatch failed',
      },
      { status: 500 }
    );
  }
}
