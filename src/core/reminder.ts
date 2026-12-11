/**
 * Daily-reminder scheduling math (pure, unit-testable).
 *
 * The reminder fires at a fixed local evening hour. If today's daily board
 * was already played (or the hour has passed), the next reminder is tomorrow's.
 * The native glue in game/notifications.ts turns these dates into scheduled
 * local notifications — no server, account or push service involved.
 */

export const REMINDER_HOUR = 19;
export const REMINDER_DAYS_AHEAD = 7;

/** Stable notification ids so rescheduling replaces instead of stacking. */
export const REMINDER_NOTIFICATION_IDS: number[] = Array.from({ length: REMINDER_DAYS_AHEAD }, (_, i) => 4101 + i);

export function nextReminderDates(now: Date, playedToday: boolean, count = REMINDER_DAYS_AHEAD): Date[] {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), REMINDER_HOUR, 0, 0, 0);
  const startOffset = playedToday || first.getTime() <= now.getTime() ? 1 : 0;
  const dates: Date[] = [];
  for (let i = 0; i < count; i++) {
    dates.push(
      new Date(first.getFullYear(), first.getMonth(), first.getDate() + startOffset + i, REMINDER_HOUR, 0, 0, 0)
    );
  }
  return dates;
}
