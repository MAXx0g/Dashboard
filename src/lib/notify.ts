export type StudioNotifyEvent = 'blocker' | 'handoff' | 'critical_bug';

export async function triggerDiscordNotify(payload: {
  event: StudioNotifyEvent;
  title: string;
  details?: string;
}): Promise<void> {
  try {
    await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking notification
  }
}
